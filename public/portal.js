/* Admin Portal: one sign-in for the owner, church admins and group leaders, plus the Team page and invitation links. */
let portalUser=(()=>{try{return JSON.parse(sessionStorage.getItem('selah-user')||'null')}catch{return null}})();
const portalRoles={owner:'Owner',admin:'Church admin',leader:'Group leader'};
const portalLeader=()=>portalUser?.role==='leader';
const portalAdmin=()=>['owner','admin'].includes(portalUser?.role);
const portalTeam={people:null,groups:[]};

function portalRemember(result){
 studioToken=result.token;portalUser=result.user;
 sessionStorage.setItem('selah-studio',studioToken);sessionStorage.setItem('selah-user',JSON.stringify(portalUser));
}
function portalForget(){
 studioToken='';portalUser=null;
 sessionStorage.removeItem('selah-studio');sessionStorage.removeItem('selah-user');
}
/* A session from before team accounts carries a token but no user: ask the server who it is. */
async function portalWho(){
 if(portalUser||!studioToken)return portalUser;
 try{portalUser=await studioRequest('me');sessionStorage.setItem('selah-user',JSON.stringify(portalUser))}catch{portalForget()}
 return portalUser;
}

function portalSignIn(){
 main.innerHTML=`<div class="studio-login"><div class="studio-login-copy"><span class="eyebrow">${icon('users')} ADMIN PORTAL</span><h1>Admin Portal</h1><p>Run the church office, the website and your team from one place. Group leaders see only their own groups.</p></div>
 <form class="box grid-form" id="portal-login"><h2>Sign in</h2>
  ${field('Email','<input name="email" type="email" autocomplete="username" maxlength="160" placeholder="you@example.org">')}
  ${field('Password','<input name="password" type="password" autocomplete="current-password" maxlength="128" required>')}
  <p class="muted">Church owner? Leave the email empty and use the owner password.</p>
  <div><button class="btn primary">Sign in</button></div><p class="meta" role="status" id="portal-login-status"></p>
  <p class="muted">Forgot your password? Ask your church admin for a new sign-in link.</p></form></div>`;
 const form=$('#portal-login');
 form.elements[form.elements.email.value?'password':'email'].focus();
 form.onsubmit=async event=>{
  event.preventDefault();const button=form.querySelector('button');button.disabled=true;
  try{
   portalRemember(await studioRequest('session',{mode:'login',email:form.elements.email.value.trim(),password:form.elements.password.value}));
   render();
  }catch(error){if(form.isConnected)$('#portal-login-status').textContent=error.message}
  finally{button.disabled=false}
 };
}

/* The strip at the top of every portal page: who is signed in, and where they can go. */
function portalBar(active){
 const places=[['office','Church Office','users'],...(portalAdmin()?[['admin','Website & Library','sparkle'],['team','Team','heart']]:[])];
 const who=portalUser?`<span class="portal-who"><span class="avatar">${esc((portalUser.name||'?').slice(0,1).toUpperCase())}</span><span><b>${esc(portalUser.name)}</b><small>${esc(portalRoles[portalUser.role]||'')}</small></span></span>`:'';
 return `<div class="portal-bar no-print"><nav class="portal-places" aria-label="Admin Portal">${places.map(([key,label,glyph])=>`<a href="#${key}" ${key===active?'aria-current="page"':''}>${icon(glyph)}${label}</a>`).join('')}</nav><div class="row wrap">${who}${action('Sign out','portal-logout','secondary')}</div></div>`;
}

/* ---------- team ---------- */
async function renderTeam(){
 if(!studioToken){portalSignIn();return}
 await portalWho();
 if(!portalUser){portalSignIn();return}
 if(!portalAdmin()){location.replace('#office');return}
 main.innerHTML=`<section class="studio church">${portalBar('team')}<header class="studio-header"><div><span class="eyebrow">${icon('heart')} ADMIN PORTAL</span><h1>Team</h1><p class="muted">Invite the people who help run the church, and choose what each person can see.</p></div><div class="row wrap">${action('Invite someone','portal-invite','primary','send')}</div></header>
 <div class="portal-roles"><div class="box"><b>Church admin</b><p class="muted">Everything: all groups, members, services and giving, reports, and the website and library.</p></div><div class="box"><b>Group leader</b><p class="muted">Only their own groups: members, meetings, attendance and group announcements. No giving.</p></div></div>
 <div id="team-body" class="stack" aria-live="polite"><p class="muted">Loading…</p></div></section>`;
 await teamLoad();
}
async function teamLoad(){
 try{
  const [people,state]=await Promise.all([studioRequest('team'),churchApi('state')]);
  portalTeam.people=people;portalTeam.groups=state.groups;
 }catch(error){const body=$('#team-body');if(body)body.innerHTML=empty(esc(error.message));return}
 teamDraw();
}
function teamDraw(){
 const body=$('#team-body');if(!body)return;
 const people=portalTeam.people||[], names=id=>portalTeam.groups.find(g=>g.id===id)?.name||'(removed group)';
 const status=p=>!p.active?chip('No access','warn'):p.joined?chip('Active','good'):p.invite_open?chip('Invitation sent'):chip('Link expired','warn');
 body.innerHTML=people.length?`<section class="box portal-people">${people.map(p=>`<article class="portal-person">
  <div><b>${esc(p.name)}</b><small class="meta">${esc(p.email)}</small></div>
  <div><b>${esc(portalRoles[p.role])}</b><small class="meta">${p.role==='leader'?esc(p.groups.map(names).join(', ')):'Everything'}</small></div>
  <div>${status(p)}${p.last_login?`<small class="meta">Last signed in ${esc(churchDay(p.last_login))}</small>`:''}</div>
  <div class="row wrap">${action('Edit','portal-edit/'+p.id)}${p.active?action(p.joined?'New sign-in link':'Invitation link','portal-link/'+p.id):''}${p.active?action('Remove access','portal-active/'+p.id+'/off'):action('Give access back','portal-active/'+p.id+'/on')}</div>
 </article>`).join('')}</section>`
  :`<section class="box stack church-empty"><h2>Nobody else yet</h2><p class="muted">Invite a church admin to help with the office, or a group leader to run their own group's meetings and attendance.</p><div>${action('Invite someone','portal-invite','primary','send')}</div></section>`;
}
function teamForm(p={role:'leader',groups:[]}){
 const groups=portalTeam.groups;
 modal(p.id?'Edit '+esc(p.name):'Invite someone',`<form class="grid-form">
  ${field('Name',`<input name="name" maxlength="100" required value="${esc(p.name||'')}">`)}
  ${field('Email',`<input name="email" type="email" maxlength="160" required value="${esc(p.email||'')}">`)}
  <fieldset class="church-fieldset portal-pick"><legend>What should they look after?</legend><div class="stack">
   <label class="church-check"><input type="radio" name="role" value="leader" ${p.role==='leader'?'checked':''}> <span><b>Group leader</b><small class="meta">Only the groups ticked below</small></span></label>
   <label class="church-check"><input type="radio" name="role" value="admin" ${p.role==='admin'?'checked':''}> <span><b>Church admin</b><small class="meta">Everything, including giving and the website</small></span></label>
  </div></fieldset>
  <fieldset class="church-fieldset portal-pick" id="team-groups"><legend>Their groups</legend>${groups.length?`<div class="church-checks">${groups.map(g=>`<label class="church-check"><input type="checkbox" name="groups" value="${esc(g.id)}" ${p.groups.includes(g.id)?'checked':''}><span>${esc(g.name)}</span></label>`).join('')}</div>`:'<p class="muted">Add a group in the Church Office first.</p>'}</fieldset>
  <div><button class="btn primary">${p.id?'Save changes':'Create invitation'}</button></div></form>`,e=>churchSubmit(e,async(data,form)=>{
   const role=form.elements.role.value;
   const payload={id:p.id||'',name:data.name,email:data.email,role,groups:role==='leader'?[...form.querySelectorAll('[name=groups]:checked')].map(x=>x.value):[]};
   const result=await studioRequest('team',payload);
   await teamLoad();
   if(result.code)teamLinkModal({...payload,id:result.id},result.code);else{dialog.close();toast('Changes saved. They will be asked to sign in again.')}
  }));
 const form=dialog.querySelector('form'), toggle=()=>{$('#team-groups').hidden=form.elements.role.value!=='leader'};
 form.querySelectorAll('[name=role]').forEach(x=>x.onchange=toggle);toggle();
}
function teamLinkModal(p,code){
 const url=churchBase()+'#join/'+code;
 const text=`Hello ${p.name}, you've been invited to help run our church on Selah as a ${portalRoles[p.role].toLowerCase()}. Open this link to choose your password (it works for 7 days): ${url}`;
 const enc=encodeURIComponent(text);
 modal('Send '+esc(p.name)+' their link',`<div class="stack"><p class="muted">Send this private link to ${esc(p.name)}. They open it, choose a password, and they're in. The link works once, for 7 days.</p>
  <textarea readonly class="church-message" aria-label="Invitation message">${esc(text)}</textarea>
  <div class="church-share"><button type="button" class="btn primary" data-act="portal-copy">${icon('download')}Copy message</button>
  <a class="btn secondary" target="_blank" rel="noopener" href="https://wa.me/?text=${enc}">${icon('chat')}WhatsApp</a>
  <a class="btn secondary" href="mailto:${esc(p.email||'')}?subject=${encodeURIComponent('Your invitation to the church Admin Portal')}&body=${enc}">${icon('bell')}Email</a></div></div>`);
}

/* ---------- joining from an invitation link ---------- */
async function renderJoin(code=''){
 main.innerHTML=`<div class="studio-login"><div class="studio-login-copy"><span class="eyebrow">${icon('heart')} ADMIN PORTAL</span><h1>Welcome</h1><p>You've been invited to help run the church. Choose a password to finish.</p></div><div class="box" id="join-box"><p class="muted">Checking your link…</p></div></div>`;
 let who;
 try{who=await studioRequest('join/'+encodeURIComponent(code))}catch(error){const box=$('#join-box');if(box)box.innerHTML=`<h2>This link can't be used</h2><p class="muted">${esc(error.message)}</p>${btn('Go to sign in','office','secondary')}`;return}
 const box=$('#join-box');if(!box)return;
 box.innerHTML=`<form class="grid-form" id="join-form"><h2>Hello, ${esc(who.name)}</h2><p class="muted">You'll sign in as <b>${esc(who.email)}</b> (${esc(portalRoles[who.role])}).</p>
  <input type="email" name="username" value="${esc(who.email)}" autocomplete="username" hidden>
  ${field('Choose a password','<input name="password" type="password" minlength="10" maxlength="128" autocomplete="new-password" required>')}
  ${field('Type it again','<input name="again" type="password" minlength="10" maxlength="128" autocomplete="new-password" required>')}
  <p class="muted">At least 10 characters. A short sentence is easy to remember.</p>
  <div><button class="btn primary">Save password and open the portal</button></div><p class="meta" role="status" id="join-status"></p></form>`;
 const form=$('#join-form');form.elements.password.focus();
 form.onsubmit=async event=>{
  event.preventDefault();const status=$('#join-status');
  if(form.elements.password.value!==form.elements.again.value){status.textContent='The two passwords are different. Type them again.';return}
  const button=form.querySelector('button');button.disabled=true;
  try{portalRemember(await studioRequest('join',{code,password:form.elements.password.value}));toast('Welcome! You are signed in.');location.replace('#office')}
  catch(error){if(form.isConnected)status.textContent=error.message}
  finally{button.disabled=false}
 };
}

async function portalAction(command,id,detail,tag,button){
 try{
  if(command==='portal-logout'){try{await studioRequest('logout',{})}catch{}portalForget();location.hash='office';render();return}
  if(command==='portal-invite'){teamForm();return}
  if(command==='portal-edit'){const p=portalTeam.people?.find(x=>x.id===id);if(p)teamForm(p);return}
  if(command==='portal-link'){const p=portalTeam.people?.find(x=>x.id===id);if(!p)return;const result=await studioRequest('team-invite',{id});await teamLoad();teamLinkModal(p,result.code);return}
  if(command==='portal-active'){
   const on=detail==='on';
   if(!on&&!confirmInline(button,'Click again to remove access'))return;
   await studioRequest('team-active',{id,active:on});toast(on?'Access given back. Send them a new sign-in link.':'Access removed. They have been signed out.');await teamLoad();return
  }
  if(command==='portal-copy'){churchCopy(dialog.querySelector('textarea').value);return}
 }catch(error){toast(error.message)}
}
