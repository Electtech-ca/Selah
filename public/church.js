/* Church Office (admin), member page, and public announcements. */
const churchTabs=[['today','Today','home'],['groups','Groups','users'],['meetings','Meetings','calendar'],['members','Members','heart'],['news','Announcements','bell'],['services','Services','book'],['reports','Reports','chart']];
const office={data:null,view:null,meetingFilter:'upcoming',memberQuery:'',memberGroup:'',period:'this-month',from:'',to:''};
const churchDay=value=>new Intl.DateTimeFormat(undefined,{weekday:'short',month:'short',day:'numeric'}).format(new Date(value));
const churchWhen=value=>new Intl.DateTimeFormat(undefined,{weekday:'long',month:'long',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(value));
const churchDate=value=>value?new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z')):'';
const churchMoney=value=>Number(value||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
const churchLocalInput=date=>{const d=new Date(date);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16)};
const churchToday=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const chip=(text,kind='')=>`<span class="chip ${kind}">${esc(text)}</span>`;
const churchBase=()=>location.href.split('#')[0];

async function churchApi(path,data){
 const headers={};
 if(data)headers['Content-Type']='application/json';
 if(studioToken)headers.Authorization='Bearer '+studioToken;
 const response=await fetch('/api/church/admin/'+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined});
 const result=await response.json();
 if(response.status===401){portalForget();if(['office','team'].includes(currentRoute)){if(dialog.open)dialog.close();portalSignIn()}}
 if(!response.ok)throw Error(result.error||'Something went wrong. Please try again.');
 return result;
}
async function memberApi(path,data){
 const headers={'X-Member-Key':local('member-key','')};
 if(data)headers['Content-Type']='application/json';
 const response=await fetch('/api/church/'+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined});
 const result=await response.json();
 if(!response.ok)throw Error(result.error||'Something went wrong. Please try again.');
 return result;
}
async function churchSubmit(event,work){
 event.preventDefault();
 const form=event.currentTarget, button=form.querySelector('button[type=submit],button:not([type])');
 if(button)button.disabled=true;
 try{await work(Object.fromEntries(new FormData(form)),form)}catch(error){toast(error.message)}finally{if(button)button.disabled=false}
}

/* ---------- sign in ---------- */
function officeLogin(){portalSignIn()}

/* ---------- office shell ---------- */
async function renderOffice(tab='today',id=''){
 if(!studioToken){portalSignIn();return}
 await portalWho();
 if(!portalUser){portalSignIn();return}
 const tabs=churchTabs.filter(t=>!(portalLeader()&&t[0]==='services'));
 if(currentRoute!=='office')return;
 const detail=['meeting','group'].includes(tab);
 const active=detail?(tab==='meeting'?'meetings':'groups'):tabs.some(t=>t[0]===tab)?tab:'today';
 const view={tab:detail?tab:active,id};office.view=view;
 main.innerHTML=`<section class="studio church">${portalBar('office')}<header class="studio-header"><div><span class="eyebrow">${icon('users')} ADMIN PORTAL</span><h1>Church Office</h1><p class="muted">${portalLeader()?'Your groups: meetings, members and attendance':'Groups, meetings, members and reports'}</p></div><div class="row wrap">${btn('Public announcements','announcements')}</div></header>
 <nav class="studio-tabs church-tabs" aria-label="Church office sections">${tabs.map(([key,label,glyph])=>`<a href="#office/${key}" ${key===active?'aria-current="page"':''}>${icon(glyph)}${label}</a>`).join('')}</nav><div id="church-body" class="stack" aria-live="polite"><p class="muted">Loading…</p></div></section>`;
 await officeLoad(view);
}
async function officeLoad(view=office.view){
 try{office.data=await churchApi('state')}catch(error){const body=$('#church-body');if(body)body.innerHTML=empty(esc(error.message));return}
 if(office.view!==view||!$('#church-body'))return;
 officeDraw();
}
function officeDraw(){
 const view=office.view, body=$('#church-body');if(!body)return;
 const pages={today:officeToday,groups:officeGroups,group:officeGroup,meetings:officeMeetings,meeting:officeMeeting,members:officeMembers,news:officeNews,services:officeServices,reports:officeReports};
 pages[view.tab](body,view.id);
}
const groupName=id=>office.data?.groups.find(g=>g.id===id)?.name||'Everyone';
/* Names of a member's groups that this person can see (a group leader only sees their own groups). */
const memberGroups=m=>m.groups.map(g=>office.data.groups.find(x=>x.id===g.id)?.name).filter(Boolean).join(', ');
const memberName=id=>office.data?.members.find(m=>m.id===id)?.name||'';

/* ---------- today ---------- */
function officeToday(body){
 const d=office.data, now=Date.now();
 const soon=d.meetings.filter(m=>!m.cancelled&&+new Date(m.start)>now-3600000&&+new Date(m.start)<now+8*86400000);
 const due=d.meetings.filter(m=>!m.cancelled&&!m.taken&&+new Date(m.start)<now&&+new Date(m.start)>now-30*86400000).reverse();
 const month=new Date().getMonth()+1;
 const birthdays=d.members.filter(m=>!m.archived&&m.birthday&&Number(m.birthday.slice(5,7))===month).sort((a,b)=>a.birthday.slice(8).localeCompare(b.birthday.slice(8)));
 const away=d.members.filter(m=>!m.archived&&m.away);
 const fresh=d.members.filter(m=>!m.archived&&m.self_registered&&!m.reviewed);
 const tiles=[['Schedule a meeting','church-meeting-new','calendar',''],['Take attendance','church-attendance-next','check','green'],['Post an announcement','church-news-new','bell','gold'],...(portalLeader()?[]:[['Record a service','church-service-new','book','rose']]),['Add a member','church-member-new','heart',''],['See this month’s report','church-go/reports','chart','green']];
 body.innerHTML=`${fresh.length?`<section class="box stack church-new"><h2>${icon('heart')} New people joined online (${fresh.length})</h2><p class="muted">Say hello, check their groups, then mark them as welcomed.</p><ul class="church-plain">${fresh.map(m=>`<li><span><b>${esc(m.name)}</b><small class="meta"> ${esc(m.status)}${m.phone?' · '+esc(m.phone):''}${m.email?' · '+esc(m.email):''}${memberGroups(m)?' · '+esc(memberGroups(m)):''}</small></span><span class="row wrap">${action('Open','church-member-edit/'+m.id)}${action('Welcomed','church-welcome/'+m.id,'primary','check')}</span></li>`).join('')}</ul></section>`:''}
 <h2 class="church-greet">What would you like to do?</h2>
 <div class="church-tiles">${tiles.map(([label,act,glyph,tone])=>`<button type="button" class="church-tile" data-act="${act}"><span class="tile ${tone}">${icon(glyph)}</span><b>${label}</b></button>`).join('')}</div>
 <div class="split">
  <section class="box stack"><h2>Coming up this week</h2>${soon.length?`<div class="church-list">${soon.map(meetingRow).join('')}</div>`:'<p class="muted">No meetings this week. Use “Schedule a meeting” to add one.</p>'}</section>
  <section class="box stack"><h2>Waiting for attendance</h2>${due.length?`<div class="church-list">${due.slice(0,8).map(meetingRow).join('')}</div>`:'<p class="muted">All caught up. Attendance has been taken for every recent meeting.</p>'}</section>
  <section class="box stack"><h2>Birthdays this month</h2>${birthdays.length?`<ul class="church-plain">${birthdays.map(m=>`<li><b>${esc(m.name)}</b><span>${esc(new Intl.DateTimeFormat(undefined,{month:'long',day:'numeric',timeZone:'UTC'}).format(new Date('2000'+m.birthday.slice(4)+'T12:00:00Z')))}</span></li>`).join('')}</ul>`:'<p class="muted">No birthdays recorded for this month.</p>'}</section>
  <section class="box stack"><h2>Taking a break</h2><p class="muted">These members asked not to be invited for a while. They are left out of invitations until their break ends.</p>${away.length?`<ul class="church-plain">${away.map(m=>`<li><b>${esc(m.name)}</b><span>until ${esc(churchDay(m.paused_until))}${m.pause_note?' · '+esc(m.pause_note):''}</span></li>`).join('')}</ul>`:'<p class="muted">Nobody is on a break.</p>'}</section>
 </div>`;
}
function meetingRow(m){
 const d=new Date(m.start), past=+d<Date.now();
 const status=m.cancelled?chip('Cancelled','bad'):m.taken?chip(`${m.present+m.guests} attended`,'good'):past?chip('Needs attendance','warn'):'';
 return `<a class="event church-row" href="#office/meeting/${m.id}"><span class="date">${d.toLocaleString(undefined,{month:'short'}).toUpperCase()}<strong>${d.getDate()}</strong></span><span><b>${esc(m.title)}</b><small>${esc(groupName(m.group_id))} · ${d.toLocaleString(undefined,{weekday:'short',hour:'numeric',minute:'2-digit'})}${m.place?' · '+esc(m.place):''}</small></span>${status}${icon('chev')}</a>`;
}

/* ---------- groups ---------- */
function officeGroups(body){
 const d=office.data;
 body.innerHTML=`<div class="row space wrap"><p class="muted">Each group has its own members, meetings and announcements.</p>${portalLeader()?'':action('New group','church-group-new','primary','users')}</div>
 <div class="church-groups">${d.groups.map(g=>`<article class="box church-group"><a href="#office/group/${g.id}" class="church-group-link"><h3>${esc(g.name)}</h3><p class="muted">${esc(g.description)}</p></a><p class="meta">${g.size} member${g.size===1?'':'s'}${g.leaders?' · Led by '+esc(g.leaders):''}</p><p class="meta">${g.next?'Next: '+esc(churchDay(g.next)):'No meeting scheduled'}</p><div class="row wrap">${btn('Open','office/group/'+g.id,'secondary')}${action('Schedule','church-meeting-new/'+g.id,'secondary','calendar')}</div></article>`).join('')}</div>`;
}
function officeGroup(body,id){
 const d=office.data, g=d.groups.find(x=>x.id===id);
 if(!g){body.innerHTML=empty('This group is no longer available.')+btn('All groups','office/groups');return}
 const people=d.members.filter(m=>!m.archived&&m.groups.some(x=>x.id===id));
 const meetings=d.meetings.filter(m=>m.group_id===id);
 const upcoming=meetings.filter(m=>+new Date(m.start)>Date.now()-3600000), past=meetings.filter(m=>+new Date(m.start)<=Date.now()-3600000).reverse();
 const news=d.announcements.filter(a=>a.group_id===id&&!a.expired);
 body.innerHTML=`<div class="row space wrap"><div>${link('All groups','office/groups')}<h2 class="church-h">${esc(g.name)}</h2><p class="muted">${esc(g.description)}</p></div><div class="row wrap">${action('Schedule a meeting','church-meeting-new/'+id,'primary','calendar')}${action('Post to this group','church-news-new/'+id,'secondary','bell')}${portalLeader()?'':action('Edit group','church-group-edit/'+id)}</div></div>
 <div class="split">
  <section class="box stack"><div class="row space wrap"><h2>Members (${people.length})</h2>${action('Add people','church-group-add/'+id,'secondary','heart')}</div>${people.length?`<ul class="church-plain">${people.map(m=>{const leader=m.groups.find(x=>x.id===id).leader;return `<li><span><b>${esc(m.name)}</b>${leader?chip('Leader','good'):''}${m.away?chip('On a break','warn'):''}</span><span class="row">${action(leader?'Remove leader':'Make leader',`church-leader/${id}/${m.id}/${leader?0:1}`,'secondary small')}${action('Remove',`church-group-remove/${id}/${m.id}`,'secondary small')}</span></li>`}).join('')}</ul>`:'<p class="muted">No members yet. Use “Add people”.</p>'}</section>
  <section class="box stack"><h2>Upcoming meetings</h2>${upcoming.length?`<div class="church-list">${upcoming.slice(0,10).map(meetingRow).join('')}</div>`:'<p class="muted">Nothing scheduled.</p>'}<h2>Recent meetings</h2>${past.length?`<div class="church-list">${past.slice(0,8).map(meetingRow).join('')}</div>`:'<p class="muted">No past meetings yet.</p>'}</section>
 </div>
 <section class="box stack"><h2>Announcements for this group</h2>${news.length?news.map(newsCard).join(''):'<p class="muted">No current announcements for this group.</p>'}</section>
 ${portalLeader()?'':`<div>${action('Remove this group','church-group-archive/'+id,'secondary')}</div>`}`;
}
function groupForm(g={}){
 modal(g.id?'Edit group':'New group',`<form class="grid-form">${field('Group name',`<input name="name" maxlength="60" required value="${esc(g.name||'')}" placeholder="e.g. Men’s Fellowship">`)}${field('What is this group for? (optional)',`<textarea name="description" maxlength="240">${esc(g.description||'')}</textarea>`)}<label class="church-check member-pick"><input type="checkbox" name="open" ${g.id?(g.open?'checked':''):'checked'}><span>Members can join this group themselves<small>From their own member page. Untick for groups the church appoints, like Elders.</small></span></label><div><button class="btn primary">Save group</button></div></form>`,e=>churchSubmit(e,async(data,form)=>{
  const result=await churchApi('group',{...data,open:form.elements.open.checked,id:g.id||''});dialog.close();toast('Group saved.');
  if(g.id)officeLoad();else location.hash='office/group/'+result.id;
 }));
}
function groupAddPeople(id){
 const choices=office.data.members.filter(m=>!m.archived&&!m.groups.some(x=>x.id===id));
 if(!choices.length){modal('Add people',`<p class="muted">Everyone is already in this group, or no members have been added yet.</p><div class="button-row">${action('Add a new member','church-member-new','primary','heart')}</div>`);return}
 modal('Add people to '+esc(groupName(id)),`<form class="grid-form"><input class="church-filter" placeholder="Type to find a name…" aria-label="Find a name"><div class="church-checks">${choices.map(m=>`<label class="church-check"><input type="checkbox" name="add" value="${m.id}"><span>${esc(m.name)}<small>${esc(m.status)}</small></span></label>`).join('')}</div><div><button class="btn primary">Add selected</button></div></form>`,e=>churchSubmit(e,async(_,form)=>{
  const add=[...form.querySelectorAll('[name=add]:checked')].map(x=>x.value);
  if(!add.length){toast('Tick at least one name.');return}
  await churchApi('group-members',{group:id,add});dialog.close();toast(`Added ${add.length} ${add.length===1?'person':'people'}.`);officeLoad();
 }));
 churchFilterList(dialog);
}
function churchFilterList(scope){
 const box=scope.querySelector('.church-filter');
 if(box)box.oninput=()=>{const q=box.value.toLowerCase();scope.querySelectorAll('.church-check').forEach(row=>row.hidden=!row.textContent.toLowerCase().includes(q))};
}

/* ---------- meetings ---------- */
function officeMeetings(body){
 const d=office.data, now=Date.now()-3600000, f=office.meetingFilter;
 let list=d.meetings.filter(m=>f==='upcoming'?+new Date(m.start)>=now:f==='past'?+new Date(m.start)<now:true);
 if(f==='past')list=list.reverse();
 if(office.memberGroup)list=list.filter(m=>m.group_id===office.memberGroup);
 body.innerHTML=`<div class="row space wrap"><div class="filters">${[['upcoming','Upcoming'],['past','Past'],['all','All']].map(([k,l])=>`<button class="pill ${f===k?'active':''}" aria-pressed="${f===k}" data-act="church-mfilter/${k}">${l}</button>`).join('')}<select aria-label="Group" id="church-mgroup"><option value="">All groups</option>${d.groups.map(g=>`<option value="${g.id}" ${office.memberGroup===g.id?'selected':''}>${esc(g.name)}</option>`).join('')}</select></div>${action('Schedule a meeting','church-meeting-new','primary','calendar')}</div>
 <section class="box">${list.length?`<div class="church-list">${list.map(meetingRow).join('')}</div>`:'<p class="muted">No meetings to show.</p>'}</section>`;
 $('#church-mgroup').onchange=e=>{office.memberGroup=e.target.value;officeDraw()};
}
function meetingForm(m={},group=''){
 const d=office.data;
 const start=m.start?churchLocalInput(m.start):(()=>{const t=new Date();t.setDate(t.getDate()+1);t.setHours(18,0,0,0);return churchLocalInput(t)})();
 const groupId=m.group_id||group||d.groups[0]?.id;
 const suggested=m.title||(groupId?groupName(groupId)+' meeting':'');
 modal(m.id?'Edit meeting':'Schedule a meeting',`<form class="grid-form">
  ${field('Which group?',`<select name="group" required>${d.groups.map(g=>`<option value="${g.id}" ${g.id===groupId?'selected':''}>${esc(g.name)}</option>`).join('')}</select>`)}
  ${field('Meeting name',`<input name="title" maxlength="100" required value="${esc(suggested)}">`)}
  <div class="church-two">${field('Date and time',`<input name="start" type="datetime-local" required value="${start}">`)}${field('How long?',`<select name="minutes">${[[30,'30 minutes'],[60,'1 hour'],[90,'1½ hours'],[120,'2 hours'],[180,'3 hours']].map(([v,l])=>`<option value="${v}" ${(m.minutes||60)==v?'selected':''}>${l}</option>`).join('')}</select>`)}</div>
  ${field('Where? (room, address or online link)',`<input name="place" maxlength="300" value="${esc(m.place||'')}" placeholder="e.g. Church hall">`)}
  ${m.id?'':`<div class="church-two">${field('Repeat',`<select name="repeat"><option value="none">Just once</option><option value="weekly">Every week</option><option value="fortnightly">Every 2 weeks</option><option value="monthly">Every month</option></select>`)}${field('How many times?','<input name="count" type="number" min="1" max="52" value="4">')}</div>`}
  ${field('Plan / agenda (optional)',`<textarea name="agenda" maxlength="6000" placeholder="Opening prayer&#10;Bible reading&#10;Discussion&#10;Closing prayer">${esc(m.agenda||'')}</textarea>`)}
  <p class="muted">Everyone in the group is invited automatically, except members taking a break.</p>
  <div><button class="btn primary">${m.id?'Save changes':'Schedule meeting'}</button></div></form>`,e=>churchSubmit(e,async data=>{
  data.start=new Date(data.start).toISOString();data.minutes=Number(data.minutes);data.count=Number(data.count||1);
  const result=await churchApi('meeting',{...data,id:m.id||''});dialog.close();
  toast(result.created>1?`${result.created} meetings scheduled.`:'Meeting saved.');
  if(m.id)officeMeetingReload();else location.hash='office/meeting/'+result.id;
 }));
 const select=dialog.querySelector('[name=group]'), name=dialog.querySelector('[name=title]');
 if(!m.id)select.onchange=()=>{if(!name.dataset.touched)name.value=groupName(select.value)+' meeting'};
 name.oninput=()=>name.dataset.touched='1';
}
async function officeMeeting(body,id){
 let m;
 try{m=await churchApi('meeting/'+id)}catch(error){body.innerHTML=empty(esc(error.message))+btn('All meetings','office/meetings');return}
 if(office.view.id!==id)return;
 office.meeting=m;
 const past=+new Date(m.start)<Date.now();
 const invited=m.people.filter(p=>p.invited), away=m.people.filter(p=>p.away);
 const count=k=>invited.filter(p=>p.rsvp===k).length;
 const present=new Set(m.people.filter(p=>p.present).map(p=>p.id));
 body.innerHTML=`<div class="row space wrap church-meeting-head"><div>${link('All meetings','office/meetings')}<h2 class="church-h">${esc(m.title)}</h2><p class="church-when">${icon('calendar')} ${esc(churchWhen(m.start))} · ${m.minutes} min</p><p class="muted">${esc(m.group_name)}${m.place?' · '+esc(m.place):''}${m.cancelled?' · '+chip('Cancelled','bad'):''}</p></div>
  <div class="row wrap">${action('Edit','church-meeting-edit','secondary')}${action('Add to calendar','church-ics','secondary','calendar')}${action('Copy group message','church-group-message','secondary','chat')}${action(m.cancelled?'Restore meeting':'Cancel meeting','church-meeting-cancel','secondary')}${action('Delete','church-meeting-delete','secondary')}</div></div>
 <div class="split">
  <section class="box stack"><h2>Plan</h2>${m.agenda?`<ol class="church-agenda">${m.agenda.split(/\n+/).filter(Boolean).map(line=>`<li>${esc(line)}</li>`).join('')}</ol>`:'<p class="muted">No agenda yet. Use “Edit” to add one.</p>'}
   <h3>To-do list</h3><ul class="church-tasks">${m.tasks.map(t=>`<li><label><input type="checkbox" data-task="${t.id}" ${t.done?'checked':''}><span class="${t.done?'done':''}">${esc(t.text)}${t.owner?` <small>· ${esc(t.owner)}</small>`:''}</span></label><button class="icon-btn" data-act="church-task-delete/${t.id}" aria-label="Remove task">${icon('close')}</button></li>`).join('')||'<li class="muted">Nothing to do yet.</li>'}</ul>
   <form id="church-task" class="church-inline"><input name="text" maxlength="200" placeholder="Add a task, e.g. Bring hymn books" required aria-label="Task"><input name="owner" maxlength="80" placeholder="Who? (optional)" aria-label="Who"><button class="btn secondary">Add</button></form>
  </section>
  <section class="box stack"><h2>Invitations</h2><div class="church-counts">${chip(count('yes')+' coming','good')}${chip(count('maybe')+' maybe')}${chip(count('no')+' not coming','bad')}${chip(count('')+' no reply')}${away.length?chip(away.length+' on a break','warn'):''}</div>
   ${m.people.length?`<ul class="church-plain">${m.people.map(p=>`<li><span><b>${esc(p.name)}</b>${p.away?chip('On a break until '+churchDay(p.paused_until),'warn'):chip({yes:'Coming',no:'Not coming',maybe:'Maybe','':'No reply'}[p.rsvp],{yes:'good',no:'bad'}[p.rsvp]||'')}</span>${p.away?`<small class="muted">${esc(p.pause_note||'Not invited')}</small>`:action('Send invite','church-invite/'+p.id,'secondary small','send')}</li>`).join('')}</ul>`:`<p class="muted">This group has no members yet.</p>${btn('Add people to the group','office/group/'+m.group_id)}`}
  </section>
 </div>
 <section class="box stack"><div class="row space wrap"><h2>Attendance ${m.taken?chip('Saved','good'):''}</h2><div class="row wrap">${action('Everyone present','church-all-present','secondary','check')}${action('Clear','church-none-present','secondary')}</div></div>
  ${past||m.taken?'':'<p class="muted">You can take attendance once the meeting starts.</p>'}
  <form id="church-attendance" class="stack"><div class="church-checks big">${m.people.map(p=>`<label class="church-check"><input type="checkbox" name="present" value="${p.id}" ${present.has(p.id)?'checked':''}><span>${esc(p.name)}${p.away?'<small>On a break</small>':''}</span></label>`).join('')||'<p class="muted">No group members to mark.</p>'}</div>
  <div class="church-two">${field('Visitors / guests (number)',`<input name="guests" type="number" min="0" max="100000" value="${m.guests||0}">`)}<div class="church-total" id="church-total"></div></div>
  ${field('Meeting notes / minutes (optional)',`<textarea name="notes" maxlength="8000" placeholder="Decisions, prayer points, follow-up…">${esc(m.notes||'')}</textarea>`)}
  <div><button class="btn primary">${icon('check')}Save attendance</button></div></form>
 </section>`;
 const form=$('#church-attendance');
 const total=()=>{$('#church-total').innerHTML=`<b>${form.querySelectorAll('[name=present]:checked').length+Number(form.elements.guests.value||0)}</b> people in total`};
 form.oninput=total;total();
 form.onsubmit=e=>churchSubmit(e,async(_,f)=>{
  const result=await churchApi('attendance',{meeting:id,present:[...f.querySelectorAll('[name=present]:checked')].map(x=>x.value),guests:Number(f.elements.guests.value||0),notes:f.elements.notes.value});
  toast(`Attendance saved: ${result.present} of ${result.expected} members present.`);officeMeetingReload();
 });
 $('#church-task').onsubmit=e=>churchSubmit(e,async data=>{await churchApi('task',{meeting:id,...data});officeMeetingReload()});
 body.querySelectorAll('[data-task]').forEach(box=>box.onchange=async()=>{try{await churchApi('task',{meeting:id,id:Number(box.dataset.task),done:box.checked});box.nextElementSibling.classList.toggle('done',box.checked)}catch(error){toast(error.message)}});
}
async function officeMeetingReload(){
 const view=office.view;
 try{office.data=await churchApi('state')}catch{}
 if(office.view===view)officeDraw();
}
function meetingText(m,person){
 const lines=[`${person?'Hello '+person.name.split(' ')[0]+', you':'You'}’re invited to ${m.title} (${m.group_name}).`,`When: ${churchWhen(m.start)}`];
 if(m.place)lines.push('Where: '+m.place);
 if(m.agenda)lines.push('','Plan:',...m.agenda.split(/\n+/).filter(Boolean).map(x=>'• '+x));
 if(person)lines.push('','Please reply here so we know if you can come: '+churchBase()+'#me/'+person.key);
 return lines.join('\n');
}
function inviteModal(memberId){
 const m=office.meeting, person=office.data.members.find(x=>x.id===memberId);
 if(!person)return;
 const text=meetingText(m,person), phone=(person.phone||'').replace(/[^\d+]/g,'');
 const enc=encodeURIComponent(text);
 modal('Invite '+esc(person.name),`<div class="stack"><textarea readonly class="church-message" aria-label="Invitation message">${esc(text)}</textarea>
  <div class="church-share">${action('Copy message','church-copy','primary','download')}
  <a class="btn secondary" target="_blank" rel="noopener" href="https://wa.me/${phone.replace('+','')}?text=${enc}">${icon('chat')}WhatsApp</a>
  ${phone?`<a class="btn secondary" href="sms:${esc(phone)}?&body=${enc}">${icon('send')}Text message</a>`:''}
  ${person.email?`<a class="btn secondary" href="mailto:${esc(person.email)}?subject=${encodeURIComponent('Invitation: '+m.title)}&body=${enc}">${icon('bell')}Email</a>`:''}</div>
  <p class="muted">The link is personal to ${esc(person.name)}. It lets them reply, see their group’s announcements, and take a break from invitations.</p></div>`);
}
function churchIcs(m){
 const stamp=d=>new Date(d).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
 const safe=s=>String(s||'').replace(/\\/g,'\\\\').replace(/[;,]/g,c=>'\\'+c).replace(/\r?\n/g,'\\n');
 const data=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Selah//Church//EN','BEGIN:VEVENT','UID:'+m.id+'@selah-church','DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(m.start),'DTEND:'+stamp(+new Date(m.start)+m.minutes*60000),'SUMMARY:'+safe(m.title),'LOCATION:'+safe(m.place),'DESCRIPTION:'+safe(m.agenda),'END:VEVENT','END:VCALENDAR',''].join('\r\n');
 churchDownload(data,'text/calendar',m.title.replace(/[^\w]+/g,'-').toLowerCase()+'.ics');
}
function churchDownload(data,type,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
async function churchCopy(text){
 try{await navigator.clipboard.writeText(text);toast('Copied. Paste it into WhatsApp, a text or an email.')}
 catch{modal('Copy this message',`<textarea readonly class="church-message">${esc(text)}</textarea>`);dialog.querySelector('textarea').select()}
}

/* ---------- members ---------- */
function officeMembers(body){
 const d=office.data, q=office.memberQuery.toLowerCase();
 const list=d.members.filter(m=>(!q||(m.name+' '+m.phone+' '+m.email).toLowerCase().includes(q))&&(!office.memberGroup||m.groups.some(g=>g.id===office.memberGroup)));
 const active=list.filter(m=>!m.archived), archived=list.filter(m=>m.archived);
 const row=m=>[`<b>${esc(m.name)}</b>${m.away?' '+chip('On a break','warn'):''}`,esc(m.status),esc(memberGroups(m)||'—'),esc(m.phone||'—'),`<div class="row">${action('Edit','church-member-edit/'+m.id,'secondary small')}${m.archived?action('Restore','church-member-restore/'+m.id,'secondary small'):action('Personal link','church-member-link/'+m.id,'secondary small')}</div>`];
 body.innerHTML=`<div class="row space wrap"><div class="row wrap"><input id="church-msearch" type="search" placeholder="Find a member…" value="${esc(office.memberQuery)}" aria-label="Find a member"><select id="church-mgroup" aria-label="Group"><option value="">All groups</option>${d.groups.map(g=>`<option value="${g.id}" ${office.memberGroup===g.id?'selected':''}>${esc(g.name)}</option>`).join('')}</select></div><div class="row wrap">${action('Download list','church-members-csv','secondary','download')}${action('Add a member','church-member-new','primary','heart')}</div></div>
 <section class="box">${active.length?studioTable(['Name','Status','Groups','Phone',''],active.map(row)):'<p class="muted">No members yet. Start with “Add a member”.</p>'}</section>
 ${archived.length?`<details class="box"><summary>Archived members (${archived.length})</summary>${studioTable(['Name','Status','Groups','Phone',''],archived.map(row))}</details>`:''}`;
 const search=$('#church-msearch');
 search.oninput=()=>{office.memberQuery=search.value;officeDraw();const box=$('#church-msearch');box.focus();box.setSelectionRange(box.value.length,box.value.length)};
 $('#church-mgroup').onchange=e=>{office.memberGroup=e.target.value;officeDraw()};
}
function memberForm(m={groups:[]},group=''){
 const d=office.data, mine=new Map(m.groups.map(g=>[g.id,g.leader]));
 if(group)mine.set(group,false);
 const pauseDay=m.away?m.paused_until.slice(0,10):'';
 modal(m.id?'Edit '+esc(m.name):'Add a member',`<form class="grid-form">
  ${field('Full name',`<input name="name" maxlength="100" required value="${esc(m.name||'')}">`)}
  <div class="church-two">${field('Phone (optional)',`<input name="phone" type="tel" maxlength="40" value="${esc(m.phone||'')}">`)}${field('Email (optional)',`<input name="email" type="email" maxlength="160" value="${esc(m.email||'')}">`)}</div>
  <div class="church-two">${field('Status',`<select name="status">${d.statuses.map(s=>`<option ${s===(m.status||'Member')?'selected':''}>${s}</option>`).join('')}</select>`)}${field('Birthday (optional)',`<input name="birthday" type="date" value="${esc(m.birthday||'')}">`)}</div>
  <fieldset class="church-fieldset"><legend>Groups</legend><div class="church-checks">${d.groups.map(g=>`<div class="church-check"><label><input type="checkbox" name="groups" value="${g.id}" ${mine.has(g.id)?'checked':''}><span>${esc(g.name)}</span></label><label class="church-leader"><input type="checkbox" name="leads" value="${g.id}" ${mine.get(g.id)?'checked':''}>Leader</label></div>`).join('')}</div></fieldset>
  <details><summary>More details</summary><div class="grid-form church-more">
   ${field('Date joined',`<input name="joined" type="date" value="${esc(m.joined||churchToday())}">`)}
   ${field('Private notes',`<textarea name="notes" maxlength="2000">${esc(m.notes||'')}</textarea>`)}
   ${m.id?field('On a break from invitations until',`<input name="pause" type="date" value="${pauseDay}" min="${churchToday()}">`)+'<p class="muted">Members usually set this themselves from their personal link. Leave it empty for no break.</p>':''}
  </div></details>
  <div class="row wrap"><button class="btn primary">Save member</button>${m.id&&!m.archived&&!portalLeader()?action('Archive member','church-member-archive/'+m.id,'secondary'):''}</div></form>`,e=>churchSubmit(e,async(data,form)=>{
  data.groups=[...form.querySelectorAll('[name=groups]:checked')].map(x=>x.value);
  data.leads=[...form.querySelectorAll('[name=leads]:checked')].map(x=>x.value).filter(x=>data.groups.includes(x));
  const result=await churchApi('member',{...data,id:m.id||''});
  if(m.id&&data.pause!==pauseDay)await churchApi('member-pause',{member:m.id,until:data.pause?new Date(data.pause+'T23:59:00').toISOString():''});
  dialog.close();toast('Member saved.');await officeLoad();
  if(!m.id)personalLink(result.id,true);
 }));
}
function personalLink(id,fresh=false){
 const m=office.data.members.find(x=>x.id===id);if(!m)return;
 const url=churchBase()+'#me/'+m.key;
 modal('Personal link for '+esc(m.name),`<div class="stack">${fresh?'<p class="notice">Member added. Send them this link so they can see invitations and reply.</p>':''}<input readonly value="${esc(url)}" class="church-url" aria-label="Personal link"><div class="church-share">${action('Copy link','church-copy-link/'+id,'primary','download')}<a class="btn secondary" target="_blank" rel="noopener" href="https://wa.me/${(m.phone||'').replace(/\D/g,'')}?text=${encodeURIComponent('Hello '+m.name.split(' ')[0]+', here is your personal church page for meeting invitations and announcements: '+url)}">${icon('chat')}Send by WhatsApp</a></div><p class="muted">Anyone with this link can see ${esc(m.name)}’s invitations. If it is shared by mistake, make a new one.</p><div>${action('Make a new link','church-member-newlink/'+id,'secondary')}</div></div>`);
}
function membersCsv(){
 const d=office.data;
 churchCsv('church-members.csv',[['Name','Status','Phone','Email','Birthday','Joined','Groups','On a break until'],...d.members.filter(m=>!m.archived).map(m=>[m.name,m.status,m.phone,m.email,m.birthday,m.joined,memberGroups(m).replace(/, /g,'; '),m.away?m.paused_until.slice(0,10):''])]);
}
function churchCsv(name,rows){
 const cell=v=>{let s=String(v??'');if(/^[=+\-@]/.test(s))s="'"+s;return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
 churchDownload('﻿'+rows.map(r=>r.map(cell).join(',')).join('\r\n'),'text/csv',name);
}

/* ---------- announcements ---------- */
function newsCard(a,admin=false){
 return `<article class="church-news ${a.pinned?'pinned':''} ${a.expired?'expired':''}"><div class="row space wrap"><h3>${a.pinned?icon('sparkle'):''}${esc(a.title)}</h3><span class="meta">${a.group_name?esc(a.group_name):'Everyone'} · ${esc(churchDay(a.created))}${a.expires?' · until '+esc(churchDate(a.expires)):''}${a.expired?' · '+chip('Ended'):''}</span></div><p>${esc(a.body).replace(/\n/g,'<br>')}</p>${admin?`<div class="row">${action('Edit','church-news-edit/'+a.id,'secondary small')}${action('Delete','church-news-delete/'+a.id,'secondary small')}</div>`:''}</article>`;
}
function officeNews(body){
 const list=office.data.announcements;
 body.innerHTML=`<div class="row space wrap"><p class="muted">Announcements for everyone also appear on the public Announcements page. Group announcements are shown only to that group’s members.</p>${action('Post an announcement','church-news-new','primary','bell')}</div>
 <section class="stack">${list.length?list.map(a=>newsCard(a,true)).join(''):'<p class="empty">No announcements yet.</p>'}</section>`;
}
function newsForm(a={},group=''){
 const d=office.data;
 modal(a.id?'Edit announcement':'Post an announcement',`<form class="grid-form">
  ${field('Headline',`<input name="title" maxlength="120" required value="${esc(a.title||'')}" placeholder="e.g. Christmas Carol Service">`)}
  ${field('Message',`<textarea name="body" maxlength="4000" required>${esc(a.body||'')}</textarea>`)}
  ${field('Who should see it?',`<select name="group">${portalLeader()?'':'<option value="">Everyone (public)</option>'}${d.groups.map(g=>`<option value="${g.id}" ${g.id===(a.group_id||group)?'selected':''}>${esc(g.name)} only</option>`).join('')}</select>`)}
  <div class="church-two">${field('Show until (optional)',`<input name="expires" type="date" value="${esc(a.expires||'')}">`)}<label class="church-check pin"><input type="checkbox" name="pinned" ${a.pinned?'checked':''}><span>Pin to the top</span></label></div>
  <div><button class="btn primary">${a.id?'Save':'Post announcement'}</button></div></form>`,e=>churchSubmit(e,async data=>{
  data.pinned=data.pinned==='on';
  await churchApi('announcement',{...data,id:a.id||''});dialog.close();toast('Announcement posted.');officeLoad();
 }));
}
async function publicAnnouncements(){
 main.innerHTML=`<div class="stack church-public">${title('Announcements','News and notices from the church.')}<div id="church-public-list" class="stack"><p class="muted">Loading…</p></div></div>`;
 try{
  const list=await (await fetch('/api/church/announcements')).json();
  const region=$('#church-public-list');if(!region)return;
  region.innerHTML=(list.length?list.map(a=>newsCard(a)).join(''):'<p class="empty">There are no announcements right now.</p>')+(local('member-key','')?`<div>${btn('My invitations','me','secondary','calendar')}</div>`:'');
 }catch{toast('Announcements could not load.')}
}
async function churchUpdates(){
 let list=[];
 try{list=await (await fetch('/api/church/announcements')).json()}catch{}
 modal('Updates',`<div class="stack">${list.slice(0,3).map(a=>newsCard(a)).join('')||'<p class="muted">No church announcements right now.</p>'}<div class="button-row wrap">${btn('All announcements','announcements','primary','bell')}${local('member-key','')?btn('My invitations','me'):''}${btn('My submissions','submit')}${btn('Open schedule','schedule')}</div></div>`);
}

/* ---------- services ---------- */
function officeServices(body){
 const list=office.data.services;
 body.innerHTML=`<div class="row space wrap"><p class="muted">Keep a simple record of each service: attendance, first-timers, souls saved and giving.</p>${action('Record a service','church-service-new','primary','book')}</div>
 <section class="box">${list.length?studioTable(['Date','Service','Attendance','First-timers','Saved','Offering','Tithe',''],list.map(s=>[esc(churchDate(s.day)),esc(s.kind)+(s.preacher?`<small class="meta"><br>${esc(s.preacher)}${s.topic?' · '+esc(s.topic):''}</small>`:''),`<b>${s.total}</b>`,s.first_timers,s.converts,churchMoney(s.offering),churchMoney(s.tithe),`<div class="row">${action('Edit','church-service-edit/'+s.id,'secondary small')}${action('Delete','church-service-delete/'+s.id,'secondary small')}</div>`])):'<p class="muted">No services recorded yet.</p>'}</section>`;
}
function serviceForm(s={}){
 const d=office.data, n=(name,label)=>field(label,`<input name="${name}" type="number" min="0" inputmode="numeric" value="${s[name]||''}" placeholder="0">`);
 const money=(name,label)=>field(label,`<input name="${name}" type="number" min="0" step="0.01" inputmode="decimal" value="${s[name]||''}" placeholder="0.00">`);
 modal(s.id?'Edit service record':'Record a service',`<form class="grid-form">
  <div class="church-two">${field('Date',`<input name="day" type="date" required value="${esc(s.day||churchToday())}">`)}${field('Service',`<select name="kind">${d.serviceKinds.map(k=>`<option ${k===s.kind?'selected':''}>${k}</option>`).join('')}</select>`)}</div>
  <div class="church-two">${field('Preacher (optional)',`<input name="preacher" maxlength="100" value="${esc(s.preacher||'')}">`)}${field('Sermon topic (optional)',`<input name="topic" maxlength="200" value="${esc(s.topic||'')}">`)}</div>
  <fieldset class="church-fieldset"><legend>Attendance</legend><div class="church-three">${n('men','Men')}${n('women','Women')}${n('children','Children')}</div><div class="church-two">${n('first_timers','First-timers')}${n('converts','Souls saved')}</div><p class="church-total" id="church-service-total"></p></fieldset>
  <fieldset class="church-fieldset"><legend>Giving</legend><div class="church-three">${money('offering','Offering')}${money('tithe','Tithes')}${money('other_giving','Other giving')}</div></fieldset>
  ${field('Notes (optional)',`<textarea name="notes" maxlength="3000">${esc(s.notes||'')}</textarea>`)}
  <div><button class="btn primary">Save record</button></div></form>`,e=>churchSubmit(e,async data=>{
  await churchApi('service',{...data,id:s.id||''});dialog.close();toast('Service record saved.');officeLoad();
 }));
 const form=dialog.querySelector('form'), total=()=>{$('#church-service-total').innerHTML=`Total attendance: <b>${['men','women','children'].reduce((t,k)=>t+Number(form.elements[k].value||0),0)}</b>`};
 form.addEventListener('input',total);total();
}

/* ---------- reports ---------- */
function reportRange(period){
 const d=new Date(), y=d.getFullYear(), m=d.getMonth(), iso=x=>[x.getFullYear(),String(x.getMonth()+1).padStart(2,'0'),String(x.getDate()).padStart(2,'0')].join('-');
 if(period==='last-month')return [iso(new Date(y,m-1,1)),iso(new Date(y,m,0))];
 if(period==='this-quarter'){const q=Math.floor(m/3)*3;return [iso(new Date(y,q,1)),iso(new Date(y,q+3,0))]}
 if(period==='this-year')return [iso(new Date(y,0,1)),iso(new Date(y,11,31))];
 if(period==='custom')return [office.from||iso(new Date(y,m,1)),office.to||iso(d)];
 return [iso(new Date(y,m,1)),iso(new Date(y,m+1,0))];
}
async function officeReports(body){
 const [from,to]=reportRange(office.period);
 const periods=[['this-month','This month'],['last-month','Last month'],['this-quarter','This quarter'],['this-year','This year'],['custom','Choose dates']];
 body.innerHTML=`<div class="row space wrap no-print"><div class="filters">${periods.map(([k,l])=>`<button class="pill ${office.period===k?'active':''}" aria-pressed="${office.period===k}" data-act="church-period/${k}">${l}</button>`).join('')}</div><div class="row wrap">${action('Print report','church-print','secondary','download')}${action('Download spreadsheet','church-report-csv','primary','download')}</div></div>
 ${office.period==='custom'?`<form id="church-range" class="church-inline no-print">${field('From',`<input type="date" name="from" value="${from}" required>`)}${field('To',`<input type="date" name="to" value="${to}" required>`)}<button class="btn secondary">Show</button></form>`:''}
 <div id="church-report" class="stack"><p class="muted">Preparing report…</p></div>`;
 const range=$('#church-range');
 if(range)range.onsubmit=e=>{e.preventDefault();office.from=range.elements.from.value;office.to=range.elements.to.value;officeDraw()};
 let r;
 try{r=await churchApi(`report?from=${from}&to=${to}`)}catch(error){$('#church-report').innerHTML=empty(esc(error.message));return}
 const region=$('#church-report');if(!region)return;
 office.report=r;
 const held=r.groups.reduce((t,g)=>t+g.recorded,0), groupAttendance=r.groups.reduce((t,g)=>t+g.attendance,0), st=r.service_totals;
 const kpis=[['Group meetings',held,'calendar'],['Group attendance',groupAttendance,'users'],['Average service attendance',st.average,'home'],['First-timers',st.first_timers,'heart'],['Souls saved',st.converts,'sparkle'],['Total giving',churchMoney(st.offering+st.tithe+st.other_giving),'chart']];
 if(portalLeader())kpis.splice(2);
 region.innerHTML=`<header class="church-report-head"><h2>Church report</h2><p class="muted">${esc(churchDate(r.from))} to ${esc(churchDate(r.to))}</p></header>
 <div class="studio-kpis church-kpis">${kpis.map(([l,v,g])=>`<div class="box studio-kpi"><span class="tile">${icon(g)}</span><span>${l}</span><strong>${typeof v==='number'?v.toLocaleString():v}</strong></div>`).join('')}</div>
 <section class="box stack"><h2>Group meetings and attendance</h2>${studioTable(['Group','Members','Meetings','Total attendance','Average','Members present','Visitors','Cancelled'],r.groups.map(g=>[`<b>${esc(g.name)}</b>`,g.members,g.recorded+(g.held>g.recorded?` <small class="meta">(${g.held-g.recorded} not recorded)</small>`:''),g.attendance,g.average,g.rate===null?'—':g.rate+'%',g.guests,g.cancelled]))}</section>
 <div class="split">
  <section class="box stack"><h2>Membership</h2><ul class="church-plain"><li><span>Active members</span><b>${r.membership.active}</b></li>${Object.entries(r.membership.status).map(([k,v])=>`<li><span>${esc(k)}</span><b>${v}</b></li>`).join('')}<li><span>Joined in this period</span><b>${r.membership.joined}</b></li><li><span>New converts added</span><b>${r.membership.new_converts}</b></li><li><span>Visitors added</span><b>${r.membership.visitors}</b></li><li><span>On a break today</span><b>${r.membership.on_break}</b></li><li><span>Announcements posted</span><b>${r.announcements}</b></li></ul></section>
  <section class="box stack"><h2>Needs a caring call</h2><p class="muted">Missed the last three meetings of their group.</p>${r.follow_up.length?`<ul class="church-plain">${r.follow_up.map(p=>`<li><span><b>${esc(p.name)}</b><small class="meta"> ${esc(p.groups.join(', '))}</small></span><span>${p.phone?`<a class="text-link" href="tel:${esc(p.phone)}">${esc(p.phone)}</a>`:''}</span></li>`).join('')}</ul>`:'<p class="muted">Nobody to follow up right now.</p>'}</section>
 </div>
 ${portalLeader()?'':'<section class="box stack"><h2>Services</h2>'}${portalLeader()?'':r.services.length?studioTable(['Date','Service','Men','Women','Children','Total','First-timers','Saved','Offering','Tithe','Other'],[...r.services.map(s=>[esc(churchDate(s.day)),esc(s.kind),s.men,s.women,s.children,`<b>${s.total}</b>`,s.first_timers,s.converts,churchMoney(s.offering),churchMoney(s.tithe),churchMoney(s.other_giving)]),['<b>Total</b>','',st.men,st.women,st.children,`<b>${st.total}</b>`,st.first_timers,st.converts,`<b>${churchMoney(st.offering)}</b>`,`<b>${churchMoney(st.tithe)}</b>`,`<b>${churchMoney(st.other_giving)}</b>`]]):'<p class="muted">No services recorded in this period.</p>'}</section>
 <section class="box stack"><h2>Birthdays in this period</h2>${r.birthdays.length?`<ul class="church-plain">${r.birthdays.map(b=>`<li><b>${esc(b.name)}</b><span>${esc(churchDate(b.day))}</span></li>`).join('')}</ul>`:'<p class="muted">None recorded.</p>'}</section>`;
}
function reportCsv(){
 const r=office.report;if(!r)return;
 const st=r.service_totals, rows=[['Church report',r.from,r.to],[],['Group','Members','Meetings recorded','Total attendance','Average attendance','Members present %','Visitors','Cancelled'],...r.groups.map(g=>[g.name,g.members,g.recorded,g.attendance,g.average,g.rate??'',g.guests,g.cancelled]),[],['Membership'],['Active members',r.membership.active],...Object.entries(r.membership.status),['Joined in period',r.membership.joined],['New converts added',r.membership.new_converts],['Visitors added',r.membership.visitors],[],['Date','Service','Preacher','Topic','Men','Women','Children','Total','First-timers','Souls saved','Offering','Tithe','Other giving'],...r.services.map(s=>[s.day,s.kind,s.preacher,s.topic,s.men,s.women,s.children,s.total,s.first_timers,s.converts,s.offering,s.tithe,s.other_giving]),['Total','','','',st.men,st.women,st.children,st.total,st.first_timers,st.converts,st.offering,st.tithe,st.other_giving],[],['Needs follow-up','Groups','Phone'],...r.follow_up.map(p=>[p.name,p.groups.join('; '),p.phone])];
 churchCsv(`church-report-${r.from}-to-${r.to}.csv`,rows);
}

/* ---------- member page ---------- */
async function memberPage(key){
 if(key){put('member-key',key);history.replaceState(null,'','#me');}
 if(!local('member-key','')){main.innerHTML=`<div class="stack"><div class="page-title"><span class="eyebrow">${icon('users')} MY CHURCH</span><h1>My Church</h1><p>Your invitations, groups, attendance and details in one place.</p></div>${memberWelcomeChoices()}</div>`;return}
 main.innerHTML='<p class="muted">Loading…</p>';
 let d;
 try{d=await memberApi('me')}catch(error){main.innerHTML=title('My Church',esc(error.message))+`<div class="row">${btn('Member sign in','signin','primary')}${action('Sign out on this device','church-forget')}</div>`;return}
 if(currentRoute!=='me')return;
 const me=d.member, first=me.name.split(' ')[0];
 const breakBox=me.away?`<section class="church-break on"><div><h2>You’re taking a break</h2><p>Until <b>${esc(churchWhen(me.paused_until))}</b>. You won’t be invited to meetings, and leaders can’t see your phone or email during this time.${me.pause_note?' Your note: “'+esc(me.pause_note)+'”':''}</p></div>${action('End my break now','church-break-end','primary')}</section>`
  :`<section class="box stack church-break"><h2>Need some time away?</h2><p class="muted">Take a break from meeting invitations. Leaders won’t invite you or see your phone and email until it ends. It ends by itself.</p><form id="church-break" class="stack"><div class="church-break-options">${[[7,'1 week'],[14,'2 weeks'],[30,'1 month'],[90,'3 months']].map(([days,label],i)=>`<label class="pill-option"><input type="radio" name="days" value="${days}" ${i?'':'checked'}><span>${label}</span></label>`).join('')}<label class="pill-option"><input type="radio" name="days" value="date"><span>Until a date…</span></label></div><input type="date" name="date" hidden min="${churchToday()}" aria-label="Break ends on">${field('Message for your leaders (optional)','<input name="note" maxlength="120" placeholder="e.g. Travelling, exams, resting">')}<div><button class="btn secondary">Start my break</button></div></form></section>`;
 main.innerHTML=`<div class="stack church-me"><div class="page-title"><span class="eyebrow">${icon('users')} MY CHURCH</span><h1>Hello, ${esc(first)}</h1><p>${d.groups.length?'Your groups: '+d.groups.map(g=>esc(g.name)).join(', '):'You are not in a group yet.'}</p></div>
 ${me.away?breakBox:''}
 <section class="stack"><h2>Your invitations</h2>${d.invites.length?d.invites.map(m=>`<article class="box church-invite ${m.cancelled?'cancelled':''}"><div class="row space wrap"><div><span class="category">${esc(m.group_name)}</span><h3>${esc(m.title)}</h3><p class="church-when">${icon('calendar')} ${esc(churchWhen(m.start))}</p>${m.place?`<p class="muted">${esc(m.place)}</p>`:''}</div>${m.cancelled?chip('Cancelled','bad'):''}</div>${m.agenda?`<details><summary>See the plan</summary><ol class="church-agenda">${m.agenda.split(/\n+/).filter(Boolean).map(x=>`<li>${esc(x)}</li>`).join('')}</ol></details>`:''}
  ${m.cancelled?'':m.away?'<p class="muted">You’re on a break for this meeting.</p>':`<div class="church-rsvp" role="group" aria-label="Can you come?"><span>Can you come?</span>${[['yes','Yes, I’ll be there'],['maybe','Maybe'],['no','Can’t make it']].map(([k,l])=>`<button type="button" class="btn ${m.rsvp===k?'primary':'secondary'}" aria-pressed="${m.rsvp===k}" data-act="church-rsvp/${m.id}/${k}">${l}</button>`).join('')}${action('Add to calendar','church-my-ics/'+m.id,'secondary small','calendar')}</div>`}</article>`).join(''):'<p class="empty">No upcoming meetings right now.</p>'}</section>
 ${me.away?'':breakBox}
 <section class="stack"><h2>Announcements</h2>${d.announcements.length?d.announcements.map(a=>newsCard(a)).join(''):'<p class="empty">No announcements right now.</p>'}</section>
 ${memberExtras(d)}
 <p class="meta">This page is personal to you. ${action('Sign out on this device','church-forget','secondary small')}</p></div>`;
 memberExtrasWire();
 office.member=d;
 const form=$('#church-break');
 if(form){
  form.onchange=()=>{form.elements.date.hidden=form.elements.days.value!=='date';form.elements.date.required=form.elements.days.value==='date'};
  form.onsubmit=e=>churchSubmit(e,async data=>{
   const until=data.days==='date'?new Date(data.date+'T23:59:00'):new Date(Date.now()+Number(data.days)*86400000);
   await memberApi('me/pause',{until:until.toISOString(),note:data.note});toast('Your break has started. Rest well.');memberPage();
  });
 }
}

/* ---------- actions ---------- */
async function churchAction(command,id,detail,tag,button){
 const d=office.data;
 try{
  if(command==='church-logout'){try{await studioRequest('logout',{})}catch{}portalForget();portalSignIn();return}
  if(command==='church-go'){location.hash='office/'+id;return}
  if(command==='church-meeting-new'){meetingForm({},id);return}
  if(command==='church-meeting-edit'){meetingForm(office.meeting);return}
  if(command==='church-attendance-next'){
   const due=d.meetings.filter(m=>!m.cancelled&&!m.taken&&+new Date(m.start)<Date.now()+3600000);
   if(due.length){location.hash='office/meeting/'+due[due.length-1].id}else{office.meetingFilter='past';location.hash='office/meetings';toast('No meetings are waiting for attendance. Pick a meeting to update.')}
   return;
  }
  if(command==='church-news-new'){newsForm({},id);return}
  if(command==='church-news-edit'){newsForm(d.announcements.find(a=>a.id===id));return}
  if(command==='church-news-delete'){if(confirmInline(button,'Delete?')){await churchApi('announcement-delete',{id});toast('Announcement deleted.');officeLoad()}return}
  if(command==='church-service-new'){serviceForm();return}
  if(command==='church-service-edit'){serviceForm(d.services.find(s=>s.id===id));return}
  if(command==='church-service-delete'){if(confirmInline(button,'Delete?')){await churchApi('service-delete',{id});toast('Service record deleted.');officeLoad()}return}
  if(command==='church-member-new'){memberForm({groups:[]},office.view?.tab==='group'?office.view.id:'');return}
  if(command==='church-member-edit'){memberForm(d.members.find(m=>m.id===id));return}
  if(command==='church-member-link'){personalLink(id);return}
  if(command==='church-copy-link'){const m=d.members.find(x=>x.id===id);churchCopy(churchBase()+'#me/'+m.key);return}
  if(command==='church-member-newlink'){if(confirmInline(button,'The old link will stop working. Click again to confirm.')){await churchApi('member-link',{id});await officeLoad();personalLink(id);toast('New link created. The old link no longer works.')}return}
  if(command==='church-member-archive'){if(confirmInline(button,'Click again to archive')){await churchApi('member-archive',{id,archived:true});dialog.close();toast('Member archived.');officeLoad()}return}
  if(command==='church-member-restore'){await churchApi('member-archive',{id,archived:false});toast('Member restored.');officeLoad();return}
  if(command==='church-members-csv'){membersCsv();return}
  if(command==='church-group-new'){groupForm();return}
  if(command==='church-group-edit'){groupForm(d.groups.find(g=>g.id===id));return}
  if(command==='church-group-add'){groupAddPeople(id);return}
  if(command==='church-group-remove'){await churchApi('group-members',{group:id,remove:[detail]});toast('Removed from the group.');officeLoad();return}
  if(command==='church-leader'){await churchApi('group-members',{group:id,member:detail,leader:tag==='1'});officeLoad();return}
  if(command==='church-group-archive'){if(confirmInline(button,'Click again to remove this group')){await churchApi('group-archive',{id});toast('Group removed.');location.hash='office/groups'}return}
  if(command==='church-mfilter'){office.meetingFilter=id;officeDraw();return}
  if(command==='church-meeting-cancel'){await churchApi('meeting-cancel',{id:office.meeting.id,cancelled:!office.meeting.cancelled});toast(office.meeting.cancelled?'Meeting restored.':'Meeting cancelled. Members will see it as cancelled.');officeMeetingReload();return}
  if(command==='church-meeting-delete'){if(confirmInline(button,'Click again to delete')){await churchApi('meeting-delete',{id:office.meeting.id});toast('Meeting deleted.');location.hash='office/meetings'}return}
  if(command==='church-ics'){churchIcs(office.meeting);return}
  if(command==='church-group-message'){churchCopy(meetingText(office.meeting));return}
  if(command==='church-invite'){inviteModal(id);return}
  if(command==='church-copy'){churchCopy(dialog.querySelector('.church-message').value);return}
  if(command==='church-all-present'||command==='church-none-present'){$('#church-attendance').querySelectorAll('[name=present]').forEach(x=>x.checked=command==='church-all-present');$('#church-attendance').dispatchEvent(new Event('input'));return}
  if(command==='church-task-delete'){await churchApi('task',{meeting:office.meeting.id,id:Number(id),delete:true});officeMeetingReload();return}
  if(command==='church-period'){office.period=id;officeDraw();return}
  if(command==='church-print'){window.print();return}
  if(command==='church-report-csv'){reportCsv();return}
  if(command==='church-rsvp'){button.disabled=true;await memberApi('me/rsvp',{meeting:id,answer:detail});toast(detail==='yes'?'Thank you! See you there.':detail==='no'?'Thanks for letting us know.':'Thanks. Let us know when you’re sure.');memberPage();return}
  if(command==='church-my-ics'){const m=office.member?.invites.find(x=>x.id===id);if(m)churchIcs(m);return}
  if(command==='church-break-end'){await memberApi('me/pause',{until:''});toast('Welcome back! Your break has ended.');memberPage();return}
  if(command==='church-welcome'){button.disabled=true;await churchApi('member-welcome',{id});toast('Marked as welcomed.');officeLoad();return}
  if(command==='church-forget'){localStorage.removeItem('selah-member-key');toast('You are signed out on this device.');location.hash='me';side();return}
 }catch(error){toast(error.message);if(button)button.disabled=false}
}
function confirmInline(button,label){
 if(button.dataset.confirm)return true;
 button.dataset.confirm='1';const text=button.innerHTML;button.textContent=label;button.classList.add('danger');
 setTimeout(()=>{if(button.isConnected){delete button.dataset.confirm;button.innerHTML=text;button.classList.remove('danger')}},4000);
 return false;
}
