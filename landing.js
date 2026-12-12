(function(){
  var qs=new URLSearchParams(location.search);
  if(qs.has('code')||qs.has('event')){location.replace('/invitation'+location.search+location.hash);return;}
  var menu=document.getElementById('menuToggle'),nav=document.getElementById('nav');
  if(menu&&nav)menu.addEventListener('click',function(){nav.classList.toggle('open');menu.setAttribute('aria-expanded',nav.classList.contains('open')?'true':'false')});
  var year=document.getElementById('year');if(year)year.textContent=new Date().getFullYear();
  var form=document.getElementById('enquiryForm'),status=document.getElementById('formStatus'),submit=document.getElementById('submitEnquiry');
  if(!form)return;
  function say(message,kind){status.textContent=message;status.className='form-status '+(kind||'');}
  form.addEventListener('submit',async function(e){
    e.preventDefault();if(!window.supabase||!window.supabase.createClient){say('The enquiry form is temporarily unavailable. Please refresh and try again.','error');return;}
    var values=new FormData(form),email=String(values.get('email')||'').trim();
    var payload={full_name:String(values.get('full_name')||'').trim(),phone:String(values.get('phone')||'').trim(),email:email||null,event_type:String(values.get('event_type')||''),event_date:values.get('event_date')||null,guest_count:values.get('guest_count')?Number(values.get('guest_count')):null,message:String(values.get('message')||'').trim()||null};
    if(payload.event_date&&payload.event_date<new Date().toISOString().slice(0,10)){say('Please choose a future event date.','error');return;}
    submit.disabled=true;submit.textContent='Sending your enquiry…';say('Sending securely…');
    try{var db=window.supabase.createClient(window.WEDDING_SUPABASE_URL,window.WEDDING_SUPABASE_KEY);var result=await db.from('event_enquiries').insert(payload);if(result.error)throw result.error;form.reset();say('Thank you! Your event enquiry has been received. We will contact you using the details provided.','success');}
    catch(err){say('We could not send your enquiry right now. Please try again in a moment.','error');}
    finally{submit.disabled=false;submit.innerHTML='Send event enquiry <span>→</span>';}
  });
})();