-- Wedding invitation app: Supabase/Postgres foundation
-- Run in the Supabase SQL Editor for this project.
create extension if not exists pgcrypto;

create type public.staff_role as enum ('admin', 'security');
create type public.rsvp_status as enum ('attending', 'declined', 'pending');

create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  couple_names text not null,
  event_date date not null,
  venue text not null,
  address text,
  start_time text,
  rsvp_deadline date,
  created_at timestamptz not null default now()
);

create table public.staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  role public.staff_role not null,
  created_at timestamptz not null default now(),
  unique(user_id, event_id)
);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  invite_token_hash text not null unique,
  invitee_name text not null,
  guest_limit integer not null default 1 check (guest_limit between 1 and 20),
  created_at timestamptz not null default now()
);

create table public.rsvps (
  id uuid primary key default gen_random_uuid(),
  invitation_id uuid not null unique references public.invitations(id) on delete cascade,
  status public.rsvp_status not null,
  guest_count integer not null default 1 check (guest_count between 1 and 20),
  contact text,
  submitted_at timestamptz not null default now()
);

create table public.checkins (
  invitation_id uuid primary key references public.invitations(id) on delete cascade,
  checked_in_by uuid not null references auth.users(id),
  checked_in_at timestamptz not null default now()
);

create index invitations_event_id_idx on public.invitations(event_id);
create index rsvps_status_idx on public.rsvps(status);

create or replace function public.current_staff_role(target_event uuid)
returns public.staff_role
language sql stable security definer
set search_path = public
as $$
  select role from public.staff
  where user_id = auth.uid() and event_id = target_event
  limit 1;
$$;

alter table public.events enable row level security;
alter table public.staff enable row level security;
alter table public.invitations enable row level security;
alter table public.rsvps enable row level security;
alter table public.checkins enable row level security;

-- Admins may view/manage their event; security staff get only the check-in
-- workflow through the RPC below, not the full guest list.
create policy "staff can view own staff row" on public.staff
for select to authenticated using (user_id = auth.uid());

create policy "event staff can view event" on public.events
for select to authenticated using (
  exists (select 1 from public.staff s where s.user_id = auth.uid() and s.event_id = id)
);

create policy "admins manage invitations" on public.invitations
for all to authenticated using (public.current_staff_role(event_id) = 'admin')
with check (public.current_staff_role(event_id) = 'admin');

create policy "admins view rsvps" on public.rsvps
for select to authenticated using (
  exists (select 1 from public.invitations i
    where i.id = invitation_id and public.current_staff_role(i.event_id) = 'admin')
);

create policy "staff view checkins" on public.checkins
for select to authenticated using (
  exists (select 1 from public.invitations i
    where i.id = invitation_id and public.current_staff_role(i.event_id) in ('admin','security'))
);

create or replace function public.submit_rsvp(
  invite_hash text,
  response_status public.rsvp_status,
  party_size integer,
  contact_info text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare inv public.invitations%rowtype;
begin
  if party_size < 1 or party_size > 20 then
    raise exception 'Invalid guest count';
  end if;

  select * into inv from public.invitations
    where invite_token_hash = invite_hash;
  if not found then raise exception 'Invitation not found'; end if;
  if party_size > inv.guest_limit then
    raise exception 'Guest count exceeds invitation limit';
  end if;

  insert into public.rsvps(invitation_id, status, guest_count, contact)
  values (inv.id, response_status, party_size, nullif(trim(contact_info), ''))
  on conflict (invitation_id) do update set
    status = excluded.status,
    guest_count = excluded.guest_count,
    contact = excluded.contact,
    submitted_at = now();

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.security_checkin(invite_hash text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare inv public.invitations%rowtype;
declare rsvp public.rsvps%rowtype;
declare staff_role public.staff_role;
begin
  select * into inv from public.invitations where invite_token_hash = invite_hash;
  if not found then return jsonb_build_object('ok', false, 'reason', 'invalid_invitation'); end if;

  staff_role := public.current_staff_role(inv.event_id);
  if staff_role is null then
    raise exception 'Not authorized for this event';
  end if;

  select * into rsvp from public.rsvps where invitation_id = inv.id;
  if not found or rsvp.status <> 'attending' then
    return jsonb_build_object('ok', false, 'reason', 'not_confirmed');
  end if;

  insert into public.checkins(invitation_id, checked_in_by)
  values (inv.id, auth.uid())
  on conflict (invitation_id) do nothing;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'already_checked_in');
  end if;

  return jsonb_build_object('ok', true, 'invitee', inv.invitee_name, 'guest_count', rsvp.guest_count);
end;
$$;

revoke all on function public.submit_rsvp(text, public.rsvp_status, integer, text) from public;
grant execute on function public.submit_rsvp(text, public.rsvp_status, integer, text) to anon, authenticated;
revoke all on function public.security_checkin(text) from public;
grant execute on function public.security_checkin(text) to authenticated;
