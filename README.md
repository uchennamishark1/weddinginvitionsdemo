# Wedding Invitation App

A wedding invitation website with RSVP, organizer management, and venue check-in.

## Current status

The published HTML/CSS/JavaScript front end is still a prototype. It stores responses in the visitor's browser and does not yet connect to the secure database schema below. Do not use it for real guest data or event check-in until backend integration and deployment are completed.

## Backend foundation

`supabase/schema.sql` defines the initial Supabase/Postgres data model and access controls:
- Events, invitation records, RSVP responses, staff roles, and check-ins.
- Public RSVP submission through a database function that checks the invitation token and guest limit.
- Separate admin and security staff roles.
- Atomic check-in that refuses a second check-in for the same invitation.

### Setup required before it is live

1. Create a Supabase project and run `supabase/schema.sql` in its SQL Editor.
2. Create the event and invite records, then assign authenticated staff users to the event in the `staff` table (admin or security).
3. Connect the front end to the Supabase project using its project URL and public anon/publishable key. Never put the service-role key in browser code.
4. Finish and test the login, admin UI, invitation-token QR generation/scanning, and deployment before entering real guest data.

The SQL file is a backend foundation, not a claim that a live backend has been connected.