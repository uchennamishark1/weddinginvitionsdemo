const $=s=>document.querySelector(s);
const {createClient}=window.supabase;
const db=createClient(window.WEDDING_SUPABASE_URL,window.WEDDING_SUPABASE_KEY);
const eventId=window.WEDDING_EVENT_ID;
const tokenFromUrl=new URLSearchParams(location.search).get('invite');
const enc=new TextEncoder();
async function hashToken(token){const bytes=await crypto.subtle.digest('SHA-256',enc.encode(token));return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');}
function escapeHtml(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function setMsg(el,msg){if(el)el.textContent=msg;}
function showAdmin(){ $('#invite').hidden=true;$('#admin').style.display='block';window.scrollTo(0,0);}
function showInvite(){ $('#admin').style.display='none';$('#invite').hidden=false;window.scrollTo(0,0);}
$('#adminToggle').addEventListener('click',showAdmin);
$('#backBtn').addEventListener('click',showInvite);
if(!tokenFromUrl){$('#rsvpNote').textContent='Use the personal invitation link sent by the couple to submit your RSVP.';}
else{$('#rsvpNote').textContent='Your invitation link is recognized. Your response will be saved securely.';}
$('#rsvpForm').addEventListener('submit',async e=>{
 e.preventDefault();
 if(!tokenFromUrl){setMsg($('#rsvpNote'),'This form requires your personal invitation link. Please open the link provided by the couple.');return;}
 const form=new FormData(e.currentTarget);const count=Number(form.get('guests'));const btn=e.currentTarget.querySelector('button[type=submit]');btn.disabled=true;btn.textContent='Sending…';
 try{
  const {data,error}=await db.rpc('submit_rsvp',{invite_hash:await hashToken(tokenFromUrl),response_status:form.get('attendance'),party_size:count,contact_info:form.get('contact')||null});
  if(error)throw error;
  $('#rsvpForm').hidden=true;$('#confirmation').style.display='block';
  setMsg($('#confirmText'),'Your response has been securely recorded.');setMsg($('#confirmCode'),data?.invite_code?'Your personal invitation code: '+data.invite_code+' — save it and show it at the gate.':'Keep your personal invitation link for event-day check-in.');
 }catch(err){setMsg($('#rsvpNote'),err.message||'Could not submit RSVP. Check your invitation link and try again.');}
 finally{btn.disabled=false;btn.textContent='Send RSVP';}
});
$('#loginForm').addEventListener('submit',async e=>{
 e.preventDefault();const email=new FormData(e.currentTarget).get('email');setMsg($('#loginMessage'),'Sending secure sign-in link…');
 const {error}=await db.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin+location.pathname}});
 setMsg($('#loginMessage'),error?error.message:'Check your email for the sign-in link, then return to this page.');
});
$('#signOut').addEventListener('click',async()=>{await db.auth.signOut();location.href=location.pathname;});
async function refreshStaff(){
 const {data:{user}}=await db.auth.getUser();
 if(!user){$('#staffPanel').hidden=true;$('#loginForm').hidden=false;return;}
 const {data:staff,error}=await db.from('staff').select('role,event_id').eq('user_id',user.id).eq('event_id',eventId).maybeSingle();
 if(error||!staff){$('#staffPanel').hidden=true;$('#loginForm').hidden=false;setMsg($('#authStatus'),'Signed in as '+user.email+', but this account has not been assigned a staff role for this event. Ask the event owner to assign admin or security access.');return;}
 $('#loginForm').hidden=true;$('#staffPanel').hidden=false;$('#adminTools').hidden=staff.role!=='admin';$('#securityTools').hidden=staff.role!=='security'&&staff.role!=='admin';setMsg($('#authStatus'),'Signed in as '+user.email+' · Role: '+staff.role);
 if(staff.role==='admin')await loadGuests();
}
async function loadGuests(){
 const {data:invs,error}=await db.from('invitations').select('id,invitee_name,guest_limit,invite_token_hash,invite_token,invite_code,created_at').eq('event_id',eventId).order('created_at',{ascending:false});
 if(error){setMsg($('#guestList'),error.message);return;}
 const {data:rsvps}=await db.from('rsvps').select('invitation_id,status,guest_count,contact,submitted_at');
 const rs=new Map((rsvps||[]).map(r=>[r.invitation_id,r]));
 $('#guestList').innerHTML=(invs||[]).map(inv=>{const r=rs.get(inv.id);return '<div class="guest"><span><b>'+escapeHtml(inv.invitee_name)+'</b><br><small>Code: <strong>'+escapeHtml(inv.invite_code||'—')+'</strong> · '+escapeHtml(r?r.status:'No RSVP')+' · '+escapeHtml(r?r.guest_count:0)+' attending · limit '+inv.guest_limit+'</small></span><button type="button" data-invite="'+inv.id+'">Copy link + code</button></div>';}).join('')||'<p>No invitations yet.</p>';
 $('#guestList').querySelectorAll('[data-invite]').forEach(b=>b.addEventListener('click',async()=>{const inv=invs.find(i=>i.id===b.dataset.invite);const link=location.origin+location.pathname+'?invite='+encodeURIComponent(inv.invite_token);await navigator.clipboard.writeText('Personal invitation link: '+link+'\nInvitation code: '+inv.invite_code+'\nKeep both for the wedding day.');b.textContent='Copied link + code';}));
}
$('#inviteForm').addEventListener('submit',async e=>{
 e.preventDefault();const f=new FormData(e.currentTarget);const bytes=crypto.getRandomValues(new Uint8Array(24));const token=[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('');const hash=await hashToken(token);const code='CE-'+[...crypto.getRandomValues(new Uint8Array(6))].map(b=>b%10).join('');
 const {error}=await db.from('invitations').insert({event_id:eventId,invite_token_hash:hash,invite_token:token,invite_code:code,invitee_name:f.get('invitee'),guest_limit:Number(f.get('limit'))});
 if(error){setMsg($('#newInvite'),error.message);return;}
 const link=location.origin+location.pathname+'?invite='+encodeURIComponent(token);setMsg($('#newInvite'),'Invitation created for '+f.get('invitee')+'. Link: '+link+' | Code: '+code);const shareText='Personal invitation link: '+link+'\nInvitation code: '+code+'\nKeep both for the wedding day.';const copy=document.createElement('button');copy.type='button';copy.className='btn';copy.textContent='Copy guest link + code';copy.onclick=async()=>{await navigator.clipboard.writeText(shareText);copy.textContent='Copied link + code';};$('#newInvite').append(document.createTextNode(' '),copy);await loadGuests();
});
$('#checkForm').addEventListener('submit',async e=>{
 e.preventDefault();const token=new FormData(e.currentTarget).get('token').trim();const {data,error}=await db.rpc('security_checkin',{invite_hash:token});
 if(error){setMsg($('#checkResult'),error.message);return;}
 if(data?.ok)setMsg($('#checkResult'),'Checked in: '+data.invitee+' · party of '+data.guest_count+'.');
 else setMsg($('#checkResult'),data?.reason==='already_checked_in'?'This invitation has already been checked in.':data?.reason==='not_confirmed'?'This guest has not confirmed attendance.':'Invitation not found.');
});
$('#refreshData').addEventListener('click',refreshStaff);
db.auth.onAuthStateChange(()=>{refreshStaff();});
(async()=>{const {data:{session}}=await db.auth.getSession();if(session){const hash=location.hash;if(hash.includes('access_token'))history.replaceState(null,'',location.pathname);await refreshStaff();}})();
