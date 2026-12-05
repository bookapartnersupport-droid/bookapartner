/* Book A Partner — live Supabase frontend adapter */
(function(){
  'use strict';
  const SUPABASE_URL='https://wmawmdwjjbvlqsugthhe.supabase.co';
  const SUPABASE_KEY='sb_publishable_mm_Qov_zXz5tUrlifTj_Ww_rD53yRmI';
  const EDGE_ACTIONS=SUPABASE_URL+'/functions/v1/booking-actions';
  const EDGE_CREATE=SUPABASE_URL+'/functions/v1/booking-create';
  let sb=null,realtimeChannel=null,liveSelected=null,partnerAuthEntryMode=null,authEntryTarget=null;
  function loadClient(){if(window.supabase&&window.supabase.createClient){sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});return Promise.resolve(sb);}return new Promise(function(resolve,reject){var s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';s.onload=function(){try{sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});resolve(sb);}catch(e){reject(e);}};s.onerror=function(){reject(new Error('Supabase client could not load.'));};document.head.appendChild(s);});}
  async function client(){return sb||await loadClient();}
  async function session(){const c=await client();try{var r=await c.auth.getSession();if(r.error||!r.data?.session)return null;var s=r.data.session;var u=await c.auth.getUser(s.access_token);if(u.error||!u.data?.user)return null;return s;}catch(e){console.warn('BAP session check failed',e);return null;}}
  async function requireSession(role){const s=await session();if(!s){openLiveAuth(role||'customer');throw new Error('Please login first.');}if(role){const c=await client();const p=await c.from('user_profiles').select('role,full_name,phone,city').eq('id',s.user.id).maybeSingle();if(p.error)throw p.error;if(p.data&&p.data.role!==role&&p.data.role!=='admin')throw new Error('This account is not a '+role+' account.');}return s;}
  function setUser(s,p){localStorage.setItem('bap_current_user',JSON.stringify({id:s.user.id,email:s.user.email||'',phone:p?.phone||s.user.phone||'',name:p?.full_name||s.user.user_metadata?.full_name||'',role:p?.role||s.user.user_metadata?.role||'customer',loggedIn:true,loginTime:new Date().toISOString()}));if(typeof window.updateLoginNav==='function')window.updateLoginNav();}
  function esc(v){return String(v??'').replace(/[&<>'"]/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'})[c];});}
  function openLiveAuth(preferredRole,target){var modal=document.getElementById('loginModal');if(!modal)return;if(target)authEntryTarget=target;modal.classList.add('show');var box=modal.querySelector('.loginBox');if(!box)return;var old=box.querySelector('#bapLiveAuth');if(old){old.style.display='block';return;}var original=box.querySelector('#phoneStep');if(original)original.style.display='none';var otp=box.querySelector('#otpStep');if(otp)otp.style.display='none';var terms=box.querySelector('.loginTerms');var wrap=document.createElement('div');wrap.id='bapLiveAuth';wrap.style.marginTop='12px';wrap.innerHTML='<div style="display:flex;gap:8px;margin-bottom:12px"><button type="button" id="bapLoginTab" class="loginPrimary" style="flex:1">Login</button><button type="button" id="bapSignupTab" class="backLogin" style="flex:1">Create Account</button></div><label>Account Type</label><select id="bapAuthRole" style="width:100%;height:48px;margin:6px 0 10px;padding:0 12px;border:1px solid #ddd;border-radius:10px"><option value="customer">I want to Book — Customer</option><option value="partner">I want to Earn — Partner</option></select><div id="bapAuthNameWrap" style="display:none"><label>Full Name</label><input id="bapAuthName" type="text" placeholder="Your full name" style="width:100%;height:48px;margin:6px 0 10px;padding:0 12px;border:1px solid #ddd;border-radius:10px"></div><div id="bapAuthPhoneWrap" style="display:none"><label>Mobile</label><input id="bapAuthPhone" type="tel" maxlength="10" placeholder="10-digit mobile" style="width:100%;height:48px;margin:6px 0 10px;padding:0 12px;border:1px solid #ddd;border-radius:10px"></div><label>Email</label><input id="bapAuthEmail" type="email" autocomplete="email" placeholder="you@example.com" style="width:100%;height:48px;margin:6px 0 10px;padding:0 12px;border:1px solid #ddd;border-radius:10px"><label>Password</label><input id="bapAuthPassword" type="password" autocomplete="current-password" placeholder="Minimum 8 characters" style="width:100%;height:48px;margin:6px 0 10px;padding:0 12px;border:1px solid #ddd;border-radius:10px"><button id="bapAuthSubmit" type="button" class="loginPrimary" style="width:100%">Login</button><div id="bapAuthMsg" style="min-height:20px;margin-top:9px;text-align:center;font-size:13px;font-weight:700"></div>';if(terms)box.insertBefore(wrap,terms);else box.appendChild(wrap);var mode='login',role=preferredRole||'customer';function sync(){document.getElementById('bapAuthRole').value=role;document.getElementById('bapAuthNameWrap').style.display=mode==='signup'?'block':'none';document.getElementById('bapAuthPhoneWrap').style.display=(mode==='signup'&&role==='customer')?'block':'none';document.getElementById('bapAuthSubmit').textContent=mode==='signup'?'Create Account':'Login';var lt=document.getElementById('bapLoginTab'),st=document.getElementById('bapSignupTab');if(lt)lt.className=mode==='login'?'loginPrimary':'backLogin';if(st)st.className=mode==='signup'?'loginPrimary':'backLogin';}document.getElementById('bapLoginTab').onclick=function(){mode='login';sync();};document.getElementById('bapSignupTab').onclick=function(){mode='signup';sync();};document.getElementById('bapAuthRole').onchange=function(){role=this.value;sync();};document.getElementById('bapAuthSubmit').onclick=function(){liveAuthSubmit(mode);};sync();}
  async function liveAuthSubmit(mode){var role=document.getElementById('bapAuthRole').value,email=document.getElementById('bapAuthEmail').value.trim(),password=document.getElementById('bapAuthPassword').value,msg=document.getElementById('bapAuthMsg');if(!/^\S+@\S+\.\S+$/.test(email)){msg.textContent='Enter a valid email.';msg.style.color='#dc2626';return;}if(password.length<8){msg.textContent='Password must be at least 8 characters.';msg.style.color='#dc2626';return;}try{var c=await client(),r;if(mode==='signup'){var name=document.getElementById('bapAuthName').value.trim(),phone=document.getElementById('bapAuthPhone').value.trim();if(!name)throw new Error('Full name is required.');if(role==='customer'&&!/^[6-9]\d{9}$/.test(phone))throw new Error('Enter a valid 10-digit mobile number.');r=await c.auth.signUp({email,password,options:{data:{role,full_name:name,mobile:phone}}});if(r.error)throw r.error;if(!r.data.user)throw new Error('Account could not be created.');if(!r.data.session)throw new Error('Email confirmation is enabled. Turn it off for this MVP or verify the email.');var prof=await c.from('user_profiles').upsert({id:r.data.user.id,full_name:name,phone:phone||null,city:'Gurgaon NCR',role},{onConflict:'id'});if(prof.error)throw prof.error;setUser(r.data.session,{role,full_name:name,phone});}else{r=await c.auth.signInWithPassword({email,password});if(r.error)throw r.error;var p=await c.from('user_profiles').select('role,full_name,phone,city').eq('id',r.data.user.id).maybeSingle();if(p.error)throw p.error;var actual=p.data?.role||r.data.user.user_metadata?.role||'customer';if(actual!==role&&actual!=='admin')throw new Error('Account role mismatch. Choose '+actual+'.');setUser(r.data.session,p.data||{role:actual});}msg.style.color='#16a34a';msg.textContent=mode==='signup'?'Account created successfully.':'Login successful.';setTimeout(function(){if(typeof window.closeLogin==='function')window.closeLogin();var u=JSON.parse(localStorage.getItem('bap_current_user')||'null');if(typeof window.go==='function'){if(authEntryTarget==='join')window.go('join');else if(authEntryTarget==='book')window.go('book');else if(u?.role==='partner')window.go('partnerDashboard');else window.go('home');}partnerAuthEntryMode=null;authEntryTarget=null;},350);}catch(e){console.error(e);msg.style.color='#dc2626';msg.textContent=e.message||String(e);}}
  function patchLogin(){
    window.bapOpenPartnerAuth=function(mode){
      var u=JSON.parse(localStorage.getItem('bap_current_user')||'null');
      if(u?.loggedIn&&u.role==='customer'){
        alert('You are already logged in as a Customer. Please logout first to use Start Earning.');
        return;
      }
      window.openLivePartnerAuth(mode||'signup');
    };
    window.openLivePartnerAuth=function(mode){
      var u=JSON.parse(localStorage.getItem('bap_current_user')||'null');
      if(u?.loggedIn&&u.role==='customer'){
        alert('You are already logged in as a Customer. Please logout first to use Start Earning.');
        return;
      }
      if(u?.loggedIn&&u.role==='partner'){
        if(typeof window.go==='function') window.go('partnerDashboard');
        return;
      }
      partnerAuthEntryMode=mode||'login';
      authEntryTarget='join';
      openLiveAuth('partner','join');
      setTimeout(function(){
        var b=document.getElementById(mode==='signup'?'bapSignupTab':'bapLoginTab');
        if(b)b.click();
      },0);
    };
    window.openLiveCustomerAuth=function(mode){
      var u=JSON.parse(localStorage.getItem('bap_current_user')||'null');
      if(u?.loggedIn&&u.role==='partner'){
        alert('You are already logged in as a Partner. Please logout first to use Find a Partner.');
        return;
      }
      if(u?.loggedIn&&u.role==='customer'){
        if(typeof window.go==='function') window.go('book');
        return;
      }
      partnerAuthEntryMode=mode||'login';
      authEntryTarget='book';
      openLiveAuth('customer','book');
      setTimeout(function(){
        var b=document.getElementById(mode==='signup'?'bapSignupTab':'bapLoginTab');
        if(b)b.click();
      },0);
    };
    window.openLogin=function(){
      partnerAuthEntryMode=null;
      authEntryTarget=null;
      openLiveAuth(null);
    };
    window.handleAccountClick=function(){
      var u=JSON.parse(localStorage.getItem('bap_current_user')||'null');
      if(u?.loggedIn&&u.role==='partner'){
        if(typeof window.openPartnerAccountMenu==='function'){
          window.openPartnerAccountMenu();
        }else if(typeof window.go==='function'){
          window.go('partnerDashboard');
        }
        return;
      }
      if(u?.loggedIn&&u.role==='customer'){
        if(typeof window.openAccountMenu==='function') window.openAccountMenu();
        return;
      }
      openLiveAuth('customer');
    };
    window.logoutCustomer=async function(){
      try{
        var c=await client();
        await c.auth.signOut({scope:'local'});
      }catch(e){console.error('BAP logout:',e);}
      localStorage.removeItem('bap_current_user');
      if(typeof window.closeAccountMenu==='function') window.closeAccountMenu();
      window.updateLoginNav();
    };
    window.updateLoginNav=function(){
      var b=document.getElementById('loginNavBtn'),u=JSON.parse(localStorage.getItem('bap_current_user')||'null');
      if(b)b.textContent=u?.loggedIn?(u.role==='partner'?'Partner Account':'My Account'):'Login';
    };
  }
  function ensureDuration(){if(document.getElementById('bapDuration'))return;var time=document.getElementById('time');if(!time)return;var parent=time.closest('div')||time.parentElement;if(!parent)return;var wrap=document.createElement('div');wrap.style.marginTop='10px';wrap.innerHTML='<label style="display:block;font-weight:700">Duration</label><select id="bapDuration" style="width:100%;height:48px;padding:0 12px;border:1px solid #ddd;border-radius:10px"><option value="1">1 hour</option><option value="2">2 hours (5% discount)</option><option value="3">3 hours (10% discount)</option><option value="4">4 hours (15% discount)</option><option value="5">5 hours (20% discount)</option><option value="6">6 hours (20% discount)</option><option value="8">8 hours (20% discount)</option></select>';parent.appendChild(wrap);}
  function price(rate,duration){var d=Math.max(1,Number(duration||1)),pct=d===1?0:d===2?5:d===3?10:d===4?15:20,gross=Number(rate||0)*d,total=Math.round(gross*(1-pct/100)*100)/100;return{gross,discountPercent:pct,total};}
  async function searchPartners(){
    ensureDuration();
    var service=document.getElementById('service')?.value||'';
    var age=document.getElementById('age')?.value||'';
    var gender=document.getElementById('customerGenderPreference')?.value||'';
    var area=document.getElementById('area')?.value||'';
    var lat=Number(document.getElementById('locationLat')?.value)||null;
    var lng=Number(document.getElementById('locationLng')?.value)||null;
    if(!['Gurgaon','Gurgaon NCR','Gurugram','Delhi','Noida'].includes(area)){alert('Please select Gurgaon, Delhi or Noida.');return;}
    var location=document.getElementById('location')?.value?.trim()||'';
    if(!service||!location||!lat||!lng){alert('Please select your exact meeting address from Google suggestions so nearby partners can be found accurately.');return;}
    try{
      await requireSession('customer');
      var c=await client(),minAge=null,maxAge=null;
      if(age==='21–25'){minAge=21;maxAge=25;}
      else if(age==='26–30'){minAge=26;maxAge=30;}
      else if(age==='31–35'){minAge=31;maxAge=35;}
      else if(age==='36–45'){minAge=36;maxAge=45;}
      else if(age==='46+'){minAge=46;}
      var r=await c.rpc('bap_search_available_partners',{
        p_service:service,p_gender:gender||null,p_min_age:minAge,p_max_age:maxAge,p_city:area,p_lat:lat,p_lng:lng
      });
      if(r.error)throw r.error;
      var rows=r.data||[],results=document.getElementById('results');
      if(!results)return;
      results.innerHTML='<h2>Available Partners</h2><p class="muted">Live verified partners from Supabase • '+esc(service)+' • '+esc(area)+' • Sorted by nearest available location'+'</p><div class="partners">'+rows.map(function(p){
        return '<div class="card"><div class="partner"><div class="avatar">'+esc((p.full_name||'P')[0])+'</div><div><b>'+esc(p.full_name)+'</b> <span class="pill verified">✓ VERIFIED</span><div class="muted">Age '+esc(p.age)+' • '+esc(p.area||p.city||'-')+'</div><div class="rating">★★★★★ '+esc(p.rating||'New')+' ('+esc(p.review_count||0)+')</div><span class="pill available">● AVAILABLE</span></div></div><div class="price">₹'+esc(p.hourly_rate)+' <small>/ hour</small></div><div>'+((p.services||[]).map(function(s){return '<span class="pill">'+esc(s)+'</span>';}).join(''))+'</div><div class="transportBox">🚗 Free up to 10 km • maximum ₹150 beyond 10 km</div><button class="pink full" onclick="BAP_liveSelectPartner(\''+p.id+'\')">Request Booking</button></div>';
      }).join('')+(rows.length?'':'<div class="card">No approved partners match these filters right now.</div>')+'</div>';
    }catch(e){
      console.error('Live partner search failed:',e);
      if(e.message!=='Please login first.')alert(e.message||String(e));
    }
  }
  async function selectPartnerLive(id){try{
await requireSession('customer');
var c=await client();
var r=await c.rpc('bap_get_available_partner',{p_partner_id:id});
if(r.error)throw r.error;
var p=(r.data||[])[0];
if(!p)throw new Error('Partner is no longer available.');
ensureDuration();
var d=Number(document.getElementById('bapDuration')?.value||1),pr=price(p.hourly_rate,d),loc=document.getElementById('location')?.value?.trim()||'';
liveSelected={partner:p,service:document.getElementById('service').value,date:document.getElementById('date').value,time:document.getElementById('time').value,location:loc,area:document.getElementById('area').value||p.area||'Gurgaon NCR',duration:d,price:pr};window.BAP_selectedPartner=p;
var sum=document.getElementById('bookingSummary');
if(sum)sum.innerHTML='<div class="summary"><b>'+esc(p.full_name)+'</b> <span class="pill verified">✓ VERIFIED</span><p>⭐ '+esc(Number(p.rating||0).toFixed(1))+' / 5 ('+esc(p.review_count||0)+' reviews)</p><p>'+esc(liveSelected.service)+'</p><p>📅 '+esc(liveSelected.date||'Select date')+' • 🕐 '+esc(liveSelected.time||'Select time')+'</p><p>📍 '+esc(liveSelected.location)+'</p><p>Duration: '+d+' hour(s)</p><p><strong>₹'+pr.total+'</strong> <span class="muted">('+pr.discountPercent+'% duration discount)</span></p><p class="muted">Secure payment is required before the partner can accept the booking. Payment is held according to the platform booking policy.</p></div>';
if(typeof window.go==='function')window.go('details');
}catch(e){alert(e.message||String(e));}}
  async function showManualUpiPayment(booking){
var uri='upi://pay?pa=siggnn%40okicici&pn=Harish%20Sharma&am='+encodeURIComponent(Number(booking.total_amount).toFixed(2))+'&cu=INR&tn='+encodeURIComponent('Book A Partner '+booking.id);
return await new Promise(function(resolve,reject){
var wrap=document.createElement('div');wrap.id='bapUpiModal';wrap.style.cssText='position:fixed;inset:0;z-index:99999;background:#000b;display:grid;place-items:center;padding:16px;font-family:Arial,sans-serif';
wrap.innerHTML='<div style="background:#fff;color:#171b2b;border-radius:18px;padding:22px;width:min(420px,100%);max-height:92vh;overflow:auto;text-align:center"><h2>Pay Book A Partner</h2><p>Amount: <b>₹'+Number(booking.total_amount).toFixed(2)+'</b></p><p style="font-size:13px;color:#667">Scan with any UPI app · Payee: Harish Sharma</p><div style="display:flex;justify-content:center;margin:14px auto"><img alt="UPI QR" width="240" height="240" src="https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=8&data='+encodeURIComponent(uri)+'"></div><p style="font-size:12px;color:#667">UPI ID: siggnn@okicici · Bandhan Bank ending 4494</p><button id="bapOpenUpi" style="background:#6428c8;color:white;border:0;border-radius:9px;padding:11px 16px;font-weight:bold">Open UPI App</button><p style="font-size:13px;text-align:left">After paying, enter UPI UTR / reference number:</p><input id="bapUpiUtr" maxlength="24" placeholder="UPI transaction reference" style="width:100%;padding:12px;border:1px solid #ccc;border-radius:9px;box-sizing:border-box"><p style="font-size:11px;color:#a65b00">Never enter your UPI PIN. Payment is confirmed only after admin verifies bank credit.</p><div style="display:flex;gap:8px;margin-top:14px"><button id="bapUpiCancel" style="flex:1;padding:11px;border:0;border-radius:9px">Cancel</button><button id="bapUpiSubmit" style="flex:1;padding:11px;background:#15803d;color:white;border:0;border-radius:9px;font-weight:bold">I Have Paid</button></div></div>';
document.body.appendChild(wrap);document.getElementById('bapOpenUpi').onclick=function(){location.href=uri;};
document.getElementById('bapUpiCancel').onclick=function(){wrap.remove();reject(new Error('Payment cancelled. Booking remains unpaid.'));};
document.getElementById('bapUpiSubmit').onclick=function(){var v=document.getElementById('bapUpiUtr').value.trim().replace(/\s/g,'').toUpperCase();if(!/^[A-Z0-9]{8,24}$/.test(v)){alert('Enter a valid UPI UTR/reference number.');return;}wrap.remove();resolve(v);};
});
}
async function createBookingLive(){
try{
var s=await requireSession('customer');
/* Recover the legacy review screen into a real live selection. This also makes
   the payment button enforce customer login instead of silently doing nothing. */
if(!liveSelected && window.BAP_selectedPartner){
  var serviceEl=document.getElementById('service'),dateEl=document.getElementById('date'),timeEl=document.getElementById('time'),locEl=document.getElementById('location');
  var service=serviceEl?.value||'',date=dateEl?.value||'',time=timeEl?.value||'',location=locEl?.value?.trim()||'';
  var p=window.BAP_selectedPartner;
  var d=Number(document.getElementById('bapDuration')?.value||1),pr=price(Number(p.hourly_rate||0),d);
  liveSelected={partner:p,service,date,time,location,area:document.getElementById('area')?.value||p.area||'Gurgaon NCR',duration:d,price:pr};
}
if(!liveSelected){
  var serviceEl=document.getElementById('service'),dateEl=document.getElementById('date'),timeEl=document.getElementById('time'),locEl=document.getElementById('location');
  var service=serviceEl?.value||'',date=dateEl?.value||'',time=timeEl?.value||'',location=locEl?.value?.trim()||'';
  var nameEl=document.querySelector('#bookingSummary .summary b')||document.querySelector('#bookingSummary b');
  var partnerName=nameEl?.textContent?.trim()||'';
  if(!service||!date||!time||!location||!partnerName)throw new Error('Please select the partner, date, time and meeting location again.');
  var storedPartnerId=localStorage.getItem('bap_selected_partner_id')||'';
  var storedRate=Number(localStorage.getItem('bap_selected_partner_rate')||0);
  if(!storedPartnerId)throw new Error('Partner selection expired. Please go back and select the partner again.');
  var d=Number(document.getElementById('bapDuration')?.value||1),rate=storedRate;
  if(!rate){var rateText=(document.querySelector('#bookingSummary .summary strong')||document.querySelector('#bookingSummary strong'))?.textContent||'';rate=Number((rateText.match(/[0-9]+(?:\\.[0-9]+)?/)||['0'])[0]);}
  if(!rate)throw new Error('Partner rate is missing. Please go back and select the partner again.');
  var p={id:storedPartnerId,full_name:partnerName,hourly_rate:rate,rating:Number(localStorage.getItem('bap_selected_partner_rating')||0),review_count:Number(localStorage.getItem('bap_selected_partner_reviews')||0),area:document.getElementById('area')?.value||'Gurgaon NCR'};
  var pr=price(rate,d);
  liveSelected={partner:p,service,date,time,location,area:document.getElementById('area')?.value||p.area||'Gurgaon NCR',duration:d,price:pr};
}
if(!liveSelected.date||!liveSelected.time||!liveSelected.location){alert('Please select date, time and meeting location.');return;}
var res=await fetch(EDGE_CREATE,{method:'POST',headers:{Authorization:'Bearer '+s.access_token,apikey:SUPABASE_KEY,'Content-Type':'application/json'},body:JSON.stringify({partner_id:liveSelected.partner.id,service:liveSelected.service,city:liveSelected.area,area:liveSelected.area,meeting_location:liveSelected.location,booking_date:liveSelected.date,booking_time:liveSelected.time,duration_hours:liveSelected.duration,partner_rate:Number(liveSelected.partner.hourly_rate),transport_charge:0,idempotency_key:'book_'+s.user.id+'_'+crypto.randomUUID()})});
var body=await res.json().catch(function(){return{};});if(!res.ok)throw new Error(body.error||'Booking request failed.');
localStorage.setItem('bap_last_live_booking_id',body.booking.id);
var utr=await showManualUpiPayment(body.booking);
var submitRes=await fetch(SUPABASE_URL+'/functions/v1/manual-upi-submit',{method:'POST',headers:{Authorization:'Bearer '+s.access_token,apikey:SUPABASE_KEY,'Content-Type':'application/json'},body:JSON.stringify({booking_id:body.booking.id,upi_reference:utr})});
var submitted=await submitRes.json().catch(function(){return{};});if(!submitRes.ok)throw new Error(submitted.error||'UPI reference submission failed.');
var success=document.getElementById('successText');if(success)success.innerHTML='<b>Booking #'+esc(body.booking.id)+'</b><br><br><span class="pill">PAYMENT UNDER REVIEW</span><br><br>'+esc(body.booking.service)+'<br>'+esc(body.booking.booking_date)+' • '+esc(body.booking.booking_time)+'<br>'+esc(body.booking.meeting_location)+'<br><br>Partner: '+esc(liveSelected.partner.full_name)+'<br><strong>₹'+esc(body.booking.total_amount)+'</strong><br><br><small>Your UPI reference has been submitted. The partner will receive the booking only after admin verifies the bank credit.</small>';
if(typeof window.go==='function')window.go('success');liveSelected=null;await renderCustomerBookings();
}catch(e){alert(e.message||String(e));}
}
async function loadRazorpayCheckout(){
if(window.Razorpay)return;
await new Promise(function(resolve,reject){var s=document.createElement('script');s.src='https://checkout.razorpay.com/v1/checkout.js';s.onload=resolve;s.onerror=function(){reject(new Error('Razorpay Checkout could not load.'));};document.head.appendChild(s);});
}

  async function callAction(action,id,payload){var s=await requireSession(),res=await fetch(EDGE_ACTIONS,{method:'POST',headers:{Authorization:'Bearer '+s.access_token,apikey:SUPABASE_KEY,'Content-Type':'application/json'},body:JSON.stringify(Object.assign({action,booking_id:id},payload||{}))}),body=await res.json().catch(function(){return{};});if(!res.ok)throw new Error(body.error||'Action failed.');return body;}
  function statusLabel(b){return String(b.status||'').replace(/_/g,' ');}
  async function requestChange(id,payload){return callAction('request_change',id,payload||{});}
  async function respondChange(id,requestId,decision){return callAction('respond_change',id,{change_request_id:requestId,decision});}
  async function requestExtension(id,extraDuration,extraAmount){return callAction('request_extension',id,{extra_duration:Number(extraDuration),extra_amount:Number(extraAmount)});}
  async function respondExtension(id,extensionId,decision){return callAction('respond_extension',id,{extension_id:extensionId,decision});}
  async function reportLate(id,reason){return callAction('report_late',id,{reason:reason||'Late arrival reported'});}
  async function reportNoShow(id,reason){return callAction('report_no_show',id,{reason:reason||'No-show reported'});}
  async function blockUser(id,reason){return callAction('block_user',id,{reason:reason||'Blocked from future interaction'});}
  async function requestDeletion(reason){return callAction('request_deletion',null,{reason:reason||null});}
    async function renderNotifications(){var host=document.getElementById('bookingList');if(!host)return;var s=await session();if(!s)return;var c=await client(),r=await c.from('notifications').select('id,type,title,body,priority,read_at,created_at,booking_id').eq('user_id',s.user.id).order('created_at',{ascending:false}).limit(20);if(r.error)return;var box=document.getElementById('bapNotifications');if(!box){box=document.createElement('div');box.id='bapNotifications';box.className='card';box.style.marginBottom='12px';host.parentNode.insertBefore(box,host);}box.innerHTML='<h3 style="margin-top:0">Notifications</h3>'+((r.data||[]).map(function(n){return '<div style="padding:9px 0;border-bottom:1px solid #eee"><b>'+esc(n.title)+'</b> <span class="pill">'+esc(n.priority||'normal')+'</span><div class="muted">'+esc(n.body)+'</div><small class="muted">'+esc(new Date(n.created_at).toLocaleString())+'</small></div>';}).join('')||'<p class="muted">No notifications yet.</p>');}
async function renderComplaints(){var host=document.getElementById('bookingList');if(!host)return;var s=await session();if(!s)return;var c=await client(),r=await c.from('complaints').select('id,booking_id,category,status,severity,description,created_at,payout_hold').eq('reporter_user_id',s.user.id).order('created_at',{ascending:false}).limit(20);if(r.error)return;var box=document.getElementById('bapComplaints');if(!box){box=document.createElement('div');box.id='bapComplaints';box.className='card';box.style.marginBottom='12px';host.parentNode.insertBefore(box,host);}box.innerHTML='<h3 style="margin-top:0">My Complaints</h3>'+((r.data||[]).map(function(x){return '<div style="padding:9px 0;border-bottom:1px solid #eee"><b>#'+esc(x.id)+'</b> <span class="pill">'+esc(x.status||'Open')+'</span><div>'+esc(x.category)+' • '+esc(x.severity||'normal')+'</div><div class="muted">'+esc(x.description)+'</div></div>';}).join('')||'<p class="muted">No complaints filed.</p>');}
  async function renderCustomerBookings(){var el=document.getElementById('bookingList');if(!el)return;var s=await session();if(!s){el.innerHTML='<p class="muted">Login to view your live bookings.</p>';return;}var c=await client(),r=await c.from('bookings').select('*,partners!inner(full_name,area,rating)').eq('customer_id',s.user.id).order('created_at',{ascending:false});if(r.error){el.innerHTML='<p class="muted">'+esc(r.error.message)+'</p>';return;}if(!r.data?.length){el.innerHTML='<p class="muted">No live bookings yet.</p>';return;}var ids=r.data.map(function(x){return x.id}),cr=await c.from('booking_change_requests').select('*').in('booking_id',ids).eq('status','pending').neq('requested_by',s.user.id),ex=await c.from('booking_extensions').select('*').in('booking_id',ids).eq('status','pending').neq('requested_by',s.user.id),crm={};(cr.data||[]).forEach(function(x){crm[x.booking_id]=x});var exm={};(ex.data||[]).forEach(function(x){exm[x.booking_id]=x});el.innerHTML=r.data.map(function(b){var a='';if(b.payment_status==='pending'&&b.status==='requested')a+='<button class="green" onclick="BAP_pay(\''+b.id+'\')">Pay Now</button> ';if(['requested','accepted','confirmed'].includes(b.status))a+='<button class="light" onclick="BAP_cancelLive(\''+b.id+'\')">Cancel</button> ';if(b.status==='confirmed'||b.status==='accepted')a+='<button class="dark" onclick="go(\'chat\');BAP_openChat(\''+b.id+'\')">Open Chat</button> ';if(b.status==='confirmed'||b.status==='accepted')a+='<button class="green" onclick="BAP_meetingOK(\''+b.id+'\')">Meeting OK</button> ';if(b.status==='confirmed'||b.status==='accepted')a+='<button class="light" onclick="BAP_change(\''+b.id+'\')">Request Change</button> <button class="light" onclick="BAP_extend(\''+b.id+'\')">Extend</button> <button class="light" onclick="BAP_late(\''+b.id+'\')">Report Late</button> <button class="light" onclick="BAP_noshow(\''+b.id+'\')">Report No-show</button> <button class="light" onclick="BAP_block(\''+b.id+'\')">Block User</button> ';if(crm[b.id])a+='<button class="green" onclick="BAP_respondChange(\''+b.id+'\',\''+crm[b.id].id+'\',\'accept\')">Accept Change</button> <button class="light" onclick="BAP_respondChange(\''+b.id+'\',\''+crm[b.id].id+'\',\'reject\')">Reject Change</button> ';if(exm[b.id])a+='<button class="green" onclick="BAP_respondExtension(\''+b.id+'\',\''+exm[b.id].id+'\',\'accept\')">Accept Extension</button> <button class="light" onclick="BAP_respondExtension(\''+b.id+'\',\''+exm[b.id].id+'\',\'reject\')">Reject Extension</button> ';if(b.status==='completed'||b.status==='disputed')a+='<button class="light" onclick="BAP_issue(\''+b.id+'\')">Report Issue</button> ';return '<div class="card" style="margin-top:10px"><b>#'+esc(b.id)+'</b> <span class="pill">'+esc(statusLabel(b))+'</span><p>'+esc(b.service)+' • '+esc(b.partners?.full_name||'Partner')+'</p><p class="muted">📅 '+esc(b.booking_date)+' • 🕐 '+esc(b.booking_time)+'<br>📍 '+esc(b.meeting_location)+'</p><p>₹'+esc(b.total_amount)+' • '+esc(b.payment_status)+' • '+esc(b.payout_status)+'</p>'+a+'</div>';}).join('');}
  async function renderPartnerLive(){
var profile=document.getElementById('partnerProfileCard'),req=document.getElementById('partnerRequests');
if(!profile||!req)return;
profile.innerHTML='';req.innerHTML='';
var s=await session();
if(!s){profile.innerHTML='<b>Partner login required.</b><p>Please sign in with your live Partner account.</p>';return;}
var c=await client();
var role=await c.from('user_profiles').select('role,full_name').eq('id',s.user.id).maybeSingle();
if(role.error){profile.innerHTML='<b>Could not load your account.</b><p>'+esc(role.error.message)+'</p>';return;}
if(!role.data || (role.data.role!=='partner' && role.data.role!=='admin')){profile.innerHTML='<b>Partner account required.</b><p>This dashboard only uses the authenticated live Partner account.</p>';return;}
var p=await c.from('partners').select('*').eq('user_id',s.user.id).maybeSingle();
if(p.error){profile.innerHTML='<b>Could not load partner profile.</b><p>'+esc(p.error.message)+'</p>';return;}
if(!p.data){
  var a=await c.from('partner_applications').select('id,full_name,verification_status,created_at,updated_at').eq('user_id',s.user.id).order('created_at',{ascending:false}).limit(1).maybeSingle();
  if(a.error){profile.innerHTML='<b>Partner onboarding is incomplete.</b><p>'+esc(a.error.message)+'</p>';return;}
  if(a.data){
    var st=String(a.data.verification_status||'pending').toLowerCase();
    var label=st==='approved'?'Approved':st==='rejected'?'Rejected':'Pending review';
    profile.innerHTML='<b>'+esc(a.data.full_name||role.data.full_name||'Partner')+'</b><span class="pill">'+esc(label)+'</span><p>Your live partner application is '+esc(label.toLowerCase())+'.</p><p class="muted">No booking dashboard data is shown until a real approved partner record exists.</p>';
  }else{
    profile.innerHTML='<b>Partner onboarding not submitted.</b><p>Complete the Partner Application to enter live verification.</p><button class="pink" onclick="go(\'join\')">Complete Partner Application</button>';
  }
  return;
}
profile.innerHTML='<b>'+esc(p.data.full_name)+'</b> <span class="pill verified">✓ '+esc(p.data.verification_status)+'</span><p>'+esc(p.data.area||p.data.city||'')+' • ₹'+esc(p.data.hourly_rate)+'/hour</p><p>Rating: '+esc(p.data.rating||'New')+' ('+esc(p.data.review_count||0)+')</p>';
var r=await c.from('bookings').select('*').eq('partner_id',p.data.id).in('payment_status',['held','received']).order('created_at',{ascending:false});
if(r.error){req.innerHTML='<p class="muted">'+esc(r.error.message)+'</p>';return;}
if(!r.data?.length){req.innerHTML='<p class="muted">No live booking requests yet.</p>';return;}
var ids=r.data.map(function(x){return x.id}),cr=await c.from('booking_change_requests').select('*').in('booking_id',ids).eq('status','pending').neq('requested_by',s.user.id),ex=await c.from('booking_extensions').select('*').in('booking_id',ids).eq('status','pending').neq('requested_by',s.user.id),crm={};(cr.data||[]).forEach(function(x){crm[x.booking_id]=x});var exm={};(ex.data||[]).forEach(function(x){exm[x.booking_id]=x});
req.innerHTML=r.data.map(function(b){var a='';if(b.status==='requested'&&b.payment_status==='held')a='<button class="green" onclick="BAP_accept(\''+b.id+'\')">Accept</button> <button class="light" onclick="BAP_reject(\''+b.id+'\')">Reject</button>';else if(b.status==='requested')a='<span class="pill">Waiting for customer payment</span>';if(['confirmed','accepted'].includes(b.status))a+='<button class="dark" onclick="BAP_arrive(\''+b.id+'\')">Mark Arrived</button> <button class="light" onclick="BAP_cancelLive(\''+b.id+'\')">Cancel</button> <button class="light" onclick="BAP_change(\''+b.id+'\')">Request Change</button> <button class="light" onclick="BAP_extend(\''+b.id+'\')">Extend</button> <button class="light" onclick="BAP_late(\''+b.id+'\')">Report Late</button> <button class="light" onclick="BAP_noshow(\''+b.id+'\')">Report No-show</button> <button class="light" onclick="BAP_block(\''+b.id+'\')">Block User</button>';if(crm[b.id])a+='<button class="green" onclick="BAP_respondChange(\''+b.id+'\',\''+crm[b.id].id+'\',\'accept\')">Accept Change</button> <button class="light" onclick="BAP_respondChange(\''+b.id+'\',\''+crm[b.id].id+'\',\'reject\')">Reject Change</button>';if(exm[b.id])a+='<button class="green" onclick="BAP_respondExtension(\''+b.id+'\',\''+exm[b.id].id+'\',\'accept\')">Accept Extension</button> <button class="light" onclick="BAP_respondExtension(\''+b.id+'\',\''+exm[b.id].id+'\',\'reject\')">Reject Extension</button>';if(b.status==='completed'||b.status==='disputed')a+='<button class="light" onclick="BAP_issue(\''+b.id+'\')">Report Issue</button>';return '<div class="card" style="margin-top:10px"><b>#'+esc(b.id)+'</b> <span class="pill">'+esc(statusLabel(b))+'</span><p>'+esc(b.service)+' • '+esc(b.booking_date)+' • '+esc(b.booking_time)+'</p><p>📍 '+esc(b.meeting_location)+'</p><p>₹'+esc(b.total_amount)+' • Partner earning after 15% commission: ₹'+(Number(b.total_amount||0)*0.85).toFixed(2)+'</p>'+a+'</div>';}).join('');
}  async function renderChat(id){var s=await requireSession(),c=await client(),t=await c.from('chat_threads').select('id').eq('booking_id',id).maybeSingle();if(t.error)throw t.error;if(!t.data)throw new Error('Chat becomes available after partner acceptance.');var m=await c.from('chat_messages').select('id,sender_user_id,message,sent_at,attachment_path').eq('thread_id',t.data.id).is('deleted_at',null).order('sent_at',{ascending:true});if(m.error)throw m.error;var box=document.querySelector('.chat');if(!box)return;box.innerHTML=(m.data||[]).map(function(x){return '<div class="msg '+(x.sender_user_id===s.user.id?'me':'')+'"><b>'+(x.sender_user_id===s.user.id?'You':'Partner')+'</b><br>'+esc(x.message)+'<small style="display:block;opacity:.6">'+new Date(x.sent_at).toLocaleString()+'</small></div>';}).join('');box.scrollTop=box.scrollHeight;box.dataset.bookingId=id;}
  async function sendChat(){var input=document.getElementById('chatInput'),box=document.querySelector('.chat'),id=box?.dataset.bookingId||localStorage.getItem('bap_last_live_booking_id');if(!input?.value.trim()||!id)return;try{var s=await requireSession(),c=await client(),t=await c.from('chat_threads').select('id').eq('booking_id',id).maybeSingle();if(!t.data)throw new Error('Chat is not open for this booking yet.');var r=await c.from('chat_messages').insert({thread_id:t.data.id,sender_user_id:s.user.id,message:input.value.trim()}).select().single();if(r.error)throw r.error;input.value='';await renderChat(id);}catch(e){alert(e.message||String(e));}}
  function subscribeLive(){if(!sb)return;if(realtimeChannel)sb.removeChannel(realtimeChannel);realtimeChannel=sb.channel('bap-live-'+Math.random().toString(36).slice(2));realtimeChannel.on('postgres_changes',{event:'*',schema:'public',table:'bookings'},function(){renderCustomerBookings();renderPartnerLive();renderNotifications();renderComplaints();}).on('postgres_changes',{event:'*',schema:'public',table:'chat_messages'},function(){var box=document.querySelector('.chat');if(box?.dataset.bookingId)renderChat(box.dataset.bookingId);}).subscribe();}
  function install(){patchLogin();ensureDuration();window.BAP_liveSelectPartner=selectPartnerLive;window.BAP_liveSelectPartnerByName=async function(name){var c=await client(),s=await requireSession('customer'),r=await c.from('partners').select('id').eq('full_name',name).eq('active',true).eq('verification_status','approved').maybeSingle();if(r.error)throw r.error;if(!r.data)throw new Error('Partner is no longer available.');return selectPartnerLive(r.data.id);};window.BAP_pay=async function(id){try{var s=await requireSession('customer');var or=await fetch(SUPABASE_URL+'/functions/v1/payment-create-order',{method:'POST',headers:{Authorization:'Bearer '+s.access_token,apikey:SUPABASE_KEY,'Content-Type':'application/json'},body:JSON.stringify({booking_id:id})});var o=await or.json().catch(function(){return{};});if(!or.ok)throw new Error(o.error||'Payment order could not be created.');await loadRazorpayCheckout();var response=await new Promise(function(resolve,reject){var rzp=new Razorpay({key:o.key_id,amount:o.amount,currency:o.currency||'INR',name:'Book A Partner',description:'Booking payment',order_id:o.order_id,handler:resolve,modal:{ondismiss:function(){reject(new Error('Payment window closed.'));}}});rzp.on('payment.failed',function(x){reject(new Error(x?.error?.description||'Payment failed.'));});rzp.open();});var vr=await fetch(SUPABASE_URL+'/functions/v1/payment-verify',{method:'POST',headers:{Authorization:'Bearer '+s.access_token,apikey:SUPABASE_KEY,'Content-Type':'application/json'},body:JSON.stringify({booking_id:id,razorpay_payment_id:response.razorpay_payment_id,razorpay_order_id:response.razorpay_order_id,razorpay_signature:response.razorpay_signature})});var v=await vr.json().catch(function(){return{};});if(!vr.ok)throw new Error(v.error||'Payment verification failed.');alert('Payment successful. Booking is now active for partner response.');await renderCustomerBookings();}catch(e){alert(e.message||String(e));}};
  window.BAP_cancelLive=async function(id){try{var r=await callAction('cancel',id,{reason:'Customer cancellation'});alert('Booking cancelled. Refund eligibility: '+r.refund_percent+'%.');renderCustomerBookings();}catch(e){alert(e.message||String(e));}};window.BAP_accept=async function(id){try{await callAction('accept',id,{});alert('Booking accepted and confirmed.');renderPartnerLive();}catch(e){alert(e.message||String(e));}};window.BAP_reject=async function(id){try{var r=await callAction('reject',id,{});alert('Booking rejected. Full refund queued: ₹'+r.refund_amount);renderPartnerLive();}catch(e){alert(e.message||String(e));}};window.BAP_arrive=async function(id){try{await callAction('mark_arrived',id,{});alert('Arrival marked.');renderPartnerLive();renderCustomerBookings();}catch(e){alert(e.message||String(e));}};window.BAP_late=async function(id){var d=prompt('Reason for late arrival:');if(d===null)return;try{await reportLate(id,d);alert('Late arrival reported. Safety/admin review has been opened.');renderCustomerBookings();renderPartnerLive();}catch(e){alert(e.message||String(e));}};window.BAP_noshow=async function(id){var d=prompt('Reason for no-show:');if(d===null)return;try{var r=await reportNoShow(id,d);alert('No-show reported. Complaint ID: '+(r.complaint_id||'created'));renderCustomerBookings();renderPartnerLive();}catch(e){alert(e.message||String(e));}};window.BAP_change=async function(id){var date=prompt('New date (YYYY-MM-DD):');if(date===null)return;var time=prompt('New start time (HH:MM):');if(time===null)return;var loc=prompt('New meeting location:');if(loc===null)return;try{await requestChange(id,{requested_date:date,requested_time:time,requested_location:loc});alert('Change request sent for approval.');renderCustomerBookings();renderPartnerLive();}catch(e){alert(e.message||String(e));}};window.BAP_extend=async function(id){var hrs=prompt('Extra hours:','1');if(hrs===null)return;var amount=prompt('Additional amount (payment required before activation):','0');if(amount===null)return;try{await requestExtension(id,hrs,amount);alert('Extension request sent. Payment is required before activation.');renderCustomerBookings();renderPartnerLive();}catch(e){alert(e.message||String(e));}};window.BAP_respondChange=async function(id,rid,d){try{await respondChange(id,rid,d);alert('Change request '+(d==='accept'?'accepted.':'rejected.'));renderCustomerBookings();renderPartnerLive();}catch(e){alert(e.message||String(e));}};window.BAP_respondExtension=async function(id,eid,d){try{var r=await respondExtension(id,eid,d);alert(d==='accept'?'Extension accepted. Payment is still required before activation.':'Extension rejected.');renderCustomerBookings();renderPartnerLive();}catch(e){alert(e.message||String(e));}};window.BAP_block=async function(id){var reason=prompt('Reason to block this user:');if(reason===null)return;try{await blockUser(id,reason);alert('User blocked for future interaction.');renderCustomerBookings();renderPartnerLive();}catch(e){alert(e.message||String(e));}};window.BAP_meetingOK=async function(id){try{await callAction('customer_meeting_ok',id,{});alert('Meeting OK recorded.');renderCustomerBookings();}catch(e){alert(e.message||String(e));}};window.BAP_issue=async function(id){var d=prompt('Describe the issue:');if(d===null)return;try{var r=await callAction('report_issue',id,{category:'Booking Issue',description:d});alert('Issue reported. Complaint ID: '+(r.complaint_id||'created'));renderCustomerBookings();}catch(e){alert(e.message||String(e));}};window.BAP_openChat=function(id){renderChat(id).catch(function(e){alert(e.message||String(e));});};window.sendMessage=sendChat;window.findPartners=searchPartners;window.createBookingLive=createBookingLive;window.confirmDemoPayment=createBookingLive;window.goToPayment=function(){if(!liveSelected){alert('Select a partner first.');return;}ensureDuration();var p=liveSelected.partner,d=Number(document.getElementById('bapDuration')?.value||1),pr=price(p.hourly_rate,d);liveSelected.duration=d;liveSelected.price=pr;var x=document.getElementById('paymentSummary');if(x)x.innerHTML='<b>'+esc(p.full_name)+'</b><span class="pill verified">✓ VERIFIED</span><p>'+esc(liveSelected.service)+'</p><p>📅 '+esc(liveSelected.date)+' • 🕐 '+esc(liveSelected.time)+'</p><p>📍 '+esc(liveSelected.location)+'</p><p>Duration: '+d+' hour(s)</p><p><strong>₹'+pr.total+'</strong></p><p class="muted">Payment is required to submit this booking request. You will complete secure Razorpay Checkout after confirming.</p>';if(typeof window.go==='function')window.go('payment');};var oldGo=window.go;if(oldGo&&!oldGo.__bapLive){var wrapped=function(id){oldGo(id);if(id==='book')ensureDuration();if(id==='bookings')renderCustomerBookings();if(id==='partnerDashboard')renderPartnerLive();if(id==='chat'){var bid=localStorage.getItem('bap_last_live_booking_id');if(bid)renderChat(bid).catch(function(){});}};wrapped.__bapLive=true;window.go=wrapped;}document.querySelectorAll('button').forEach(function(b){if((b.textContent||'').trim()==='Find Available Partners')b.onclick=searchPartners;if((b.textContent||'').trim()==='Confirm & Pay')b.onclick=createBookingLive;});session().then(function(s){if(s){client().then(function(){subscribeLive();renderCustomerBookings();renderPartnerLive();renderNotifications();renderComplaints();});}}).catch(function(){});}
  /* Expose the live API before bootstrapping UI hooks. This prevents a
     synchronous install error from making the whole adapter look missing. */
  async function getUserProfile(){
    const s=await session();
    if(!s) throw new Error('Please login first.');
    const c=await client();
    const r=await c.from('user_profiles').select('id,full_name,phone,city,role').eq('id',s.user.id).maybeSingle();
    if(r.error) throw r.error;
    return r.data||null;
  }
  async function updateUserProfile(fields){
    const s=await session();
    if(!s) throw new Error('Please login first.');
    const name=String(fields?.full_name||'').trim();
    const phone=String(fields?.phone||'').trim();
    if(!name) throw new Error('Full name is required.');
    if(!/^[6-9]\d{9}$/.test(phone)) throw new Error('Enter a valid 10-digit mobile number.');
    const c=await client();
    const r=await c.from('user_profiles').update({full_name:name,phone}).eq('id',s.user.id);
    if(r.error) throw r.error;
    const p=await c.from('user_profiles').select('id,full_name,phone,email,city,role').eq('id',s.user.id).maybeSingle();
    if(p.error) throw p.error;
    const current=JSON.parse(localStorage.getItem('bap_current_user')||'null')||{};
    current.id=s.user.id;
    current.email=s.user.email||current.email||'';
    current.name=p.data?.full_name||name;
    current.phone=p.data?.phone||phone;
    current.role=p.data?.role||current.role;
    current.loggedIn=true;
    localStorage.setItem('bap_current_user',JSON.stringify(current));
    if(typeof window.updateLoginNav==='function') window.updateLoginNav();
    return p.data||null;
  }
  window.BAP_live={client,session,searchPartners,selectPartnerLive,renderCustomerBookings,renderPartnerLive,callAction,requestChange,respondChange,requestExtension,respondExtension,reportLate,reportNoShow,blockUser,requestDeletion,getUserProfile,updateUserProfile};
  window.BAP_liveInitError=null;
  function bootLiveAdapter(){
    try{
      install();
    }catch(e){
      window.BAP_liveInitError=String(e&&e.stack||e);
      console.error('BAP live adapter initialization failed:',e);
    }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bootLiveAdapter,{once:true});else bootLiveAdapter();
})();
