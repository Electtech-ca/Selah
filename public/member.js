/* The member app: join the church online, sign in, and look after your own details, groups and attendance. */
const memberStatusLabels={'Member':'I’m a member of this church','Visitor':'I’m visiting or new here','New convert':'I recently gave my life to Christ'};

async function openGroupsList(){try{const r=await fetch('/api/church/groups');return r.ok?await r.json():[]}catch{return []}}
function memberWelcomeChoices(){
 return `<div class="member-choices"><a class="church-tile" href="#register"><span class="tile green">${icon('heart')}</span><b>Join our church</b><small class="muted">New here? Add yourself in one minute.</small></a>
 <a class="church-tile" href="#signin"><span class="tile">${icon('users')}</span><b>Member sign in</b><small class="muted">Already registered? Sign in with your email.</small></a></div>
 <p class="muted">Got a personal link from the church office? Just open it. It signs you in on this device.</p>`;
}

async function registerPage(){
 if(local('member-key','')){location.replace('#me');return}
 main.innerHTML=`<div class="stack member-join"><div class="page-title"><span class="eyebrow">${icon('heart')} WELCOME</span><h1>Join our church</h1><p>Add yourself to the church family. You’ll get meeting invitations, announcements and your own member page.</p></div><section class="box"><p class="muted">Loading…</p></section></div>`;
 const groups=await openGroupsList();
 if(currentRoute!=='register')return;
 $('.member-join .box').outerHTML=`<form class="box grid-form member-form" id="member-register">
  ${field('Your full name','<input name="name" autocomplete="name" maxlength="100" required>')}
  <div class="church-two">${field('Phone (WhatsApp is fine)','<input name="phone" type="tel" autocomplete="tel" maxlength="40">')}${field('Email','<input name="email" type="email" autocomplete="email" maxlength="160">')}</div>
  <p class="muted member-hint">Add a phone number or an email (or both) so the church can reach you.</p>
  <fieldset class="church-fieldset"><legend>Which describes you?</legend><div class="stack">${Object.entries(memberStatusLabels).map(([value,label],i)=>`<label class="church-check member-pick"><input type="radio" name="status" value="${value}" ${i===1?'checked':''}><span>${label}</span></label>`).join('')}</div></fieldset>
  ${groups.length?`<fieldset class="church-fieldset"><legend>Groups you’d like to join (optional)</legend><div class="church-checks">${groups.map(g=>`<label class="church-check member-pick"><input type="checkbox" name="groups" value="${esc(g.id)}"><span>${esc(g.name)}<small>${esc(g.description)}</small></span></label>`).join('')}</div></fieldset>`:''}
  ${field('Birthday (optional, so we can celebrate you)','<input name="birthday" type="date">')}
  ${field('Password (optional)','<input name="password" type="password" minlength="8" maxlength="128" autocomplete="new-password" placeholder="At least 8 characters">')}
  <p class="muted member-hint">A password lets you sign in on another phone or computer with your email. You can add one later.</p>
  <div><button class="btn primary">${icon('heart')}Join the church</button></div>
  <p class="muted">Already registered? <a class="text-link" href="#signin">Sign in</a></p></form>`;
 const form=$('#member-register');
 form.elements.name.focus();
 form.onsubmit=e=>churchSubmit(e,async(data,f)=>{
  const payload={...data,groups:[...f.querySelectorAll('[name=groups]:checked')].map(x=>x.value)};
  if(!payload.phone.trim()&&!payload.email.trim())throw Error('Add a phone number or an email so the church can reach you.');
  if(payload.password&&!payload.email.trim())throw Error('Add your email to use a password, or leave the password empty.');
  const result=await memberPublic('register',payload);
  put('member-key',result.key);side();toast('Welcome to the family! This is your member page.');location.hash='me';
 });
}

async function memberSignIn(){
 if(local('member-key','')){location.replace('#me');return}
 main.innerHTML=`<div class="studio-login"><div class="studio-login-copy"><span class="eyebrow">${icon('users')} MY CHURCH</span><h1>Member sign in</h1><p>See your invitations, reply to meetings, update your details and join groups.</p></div>
 <form class="box grid-form" id="member-signin"><h2>Sign in</h2>${field('Email','<input name="email" type="email" autocomplete="username" maxlength="160" required>')}${field('Password','<input name="password" type="password" autocomplete="current-password" maxlength="128" required>')}
 <div><button class="btn primary">Sign in</button></div><p class="meta" role="status" id="member-signin-status"></p>
 <p class="muted">No password yet? Open the personal link the church sent you, then add a password on your page. New here? <a class="text-link" href="#register">Join our church</a></p></form></div>`;
 const form=$('#member-signin');form.elements.email.focus();
 form.onsubmit=async e=>{
  e.preventDefault();const button=form.querySelector('button');button.disabled=true;
  try{const result=await memberPublic('member-login',{email:form.elements.email.value,password:form.elements.password.value});put('member-key',result.key);side();location.hash='me'}
  catch(error){if(form.isConnected)$('#member-signin-status').textContent=error.message}
  finally{button.disabled=false}
 };
}
async function memberPublic(path,data){
 const response=await fetch('/api/church/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 const result=await response.json();
 if(!response.ok)throw Error(result.error||'Something went wrong. Please try again.');
 return result;
}

/* Extra sections on the member page: details, groups, attendance and password. */
function memberExtras(d){
 const me=d.member, mine=new Set(d.groups.map(g=>g.id)), leads=new Set(d.groups.filter(g=>g.leader).map(g=>g.id));
 const open=d.open_groups||[], attended=d.history.filter(h=>h.present).length;
 return `<div class="split">
 <section class="box stack"><h2>My groups</h2>${open.length||d.groups.length?`<ul class="church-plain member-groups">${[...d.groups.filter(g=>!open.some(o=>o.id===g.id)).map(g=>({...g,description:'',fixed:true})),...open].map(g=>`<li><span><b>${esc(g.name)}</b>${leads.has(g.id)?chip('Leader','good'):''}${g.description?`<small class="meta">${esc(g.description)}</small>`:''}</span>${g.fixed||leads.has(g.id)?(mine.has(g.id)?chip('Member','good'):''):mine.has(g.id)?action('Leave','member-group/'+g.id+'/leave','secondary'):action('Join','member-group/'+g.id+'/join','primary')}</li>`).join('')}</ul>`:'<p class="muted">No groups are open to join right now.</p>'}</section>
 <section class="box stack"><h2>My attendance</h2>${d.history.length?`<p class="muted">You came to <b>${attended}</b> of the last <b>${d.history.length}</b> meetings of your groups.</p><ul class="church-plain">${d.history.map(h=>`<li><span><b>${esc(h.title)}</b><small class="meta"> ${esc(h.group_name)} · ${esc(churchDay(h.start))}</small></span>${h.present?chip('Present','good'):chip('Missed','warn')}</li>`).join('')}</ul>`:'<p class="muted">Your attendance will show here after your group’s next meeting.</p>'}</section>
 </div>
 <section class="box stack"><h2>My details</h2><form id="member-details" class="grid-form">
  ${field('Full name',`<input name="name" maxlength="100" required value="${esc(me.name)}">`)}
  <div class="church-two">${field('Phone',`<input name="phone" type="tel" maxlength="40" value="${esc(me.phone)}">`)}${field('Email',`<input name="email" type="email" maxlength="160" value="${esc(me.email)}">`)}</div>
  ${field('Birthday',`<input name="birthday" type="date" value="${esc(me.birthday)}">`)}
  <p class="meta">Membership: ${esc(me.status)} · joined ${esc(churchDate(me.joined))}</p>
  <div><button class="btn primary">Save my details</button></div></form></section>
 <section class="box stack"><h2>${me.has_password?'Change my password':'Sign in on other devices'}</h2><p class="muted">${me.has_password?'You sign in with your email and this password.':'Add a password, then use Member sign in with your email on any phone or computer.'}</p>
  <form id="member-password" class="church-inline">${field('New password','<input name="password" type="password" minlength="8" maxlength="128" autocomplete="new-password" required>')}<button class="btn secondary">${me.has_password?'Change password':'Save password'}</button></form></section>`;
}
function memberExtrasWire(){
 const details=$('#member-details');
 if(details)details.onsubmit=e=>churchSubmit(e,async data=>{await memberApi('me/profile',data);toast('Your details are saved.');memberPage()});
 const pw=$('#member-password');
 if(pw)pw.onsubmit=e=>churchSubmit(e,async data=>{await memberApi('me/password',data);toast('Password saved. You can now sign in with your email.');memberPage()});
}
async function memberAction(command,id,detail,tag,button){
 try{
  if(command==='member-group'){button.disabled=true;await memberApi('me/groups',{group:id,join:detail==='join'});toast(detail==='join'?'You joined the group. You’ll get its invitations.':'You left the group.');memberPage();return}
 }catch(error){toast(error.message);if(button)button.disabled=false}
}
