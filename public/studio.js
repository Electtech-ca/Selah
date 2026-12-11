const studioTabs=[['overview','Overview','compass'],['content','Content','book'],['contacts','CRM','users'],['community','Community','chat']];
const contactStages=['New','In conversation','Active','Follow-up'];
const contentStates={draft:'Draft',pending:'In review',approved:'Published',rejected:'Rejected',archived:'Archived'};
let studioToken=sessionStorage.getItem('selah-studio')||'';
let studioView;
const studioCount=value=>Number(value||0).toLocaleString();
const studioDate=value=>new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(value));
const studioSum=values=>Object.values(values).reduce((sum,value)=>sum+value,0);

async function studioRequest(path,data){
 const headers={'Content-Type':'application/json'};
 if(studioToken)headers.Authorization='Bearer '+studioToken;
 const response=await fetch('/api/studio/'+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined});
 const result=await response.json();
 if(!response.ok){
  if(response.status===401&&path!=='session'){
   portalForget();
   if(['admin','team','office'].includes(currentRoute)){if(dialog.open)dialog.close();portalSignIn()}
  }
  throw Error(result.error||'Admin Studio could not complete that request.');
 }
 return result;
}
function studioLogin(code=''){
 if(!code){portalSignIn();return}
 main.innerHTML=`<div class="studio-login"><div class="studio-login-copy"><span class="eyebrow">SELAH ADMINISTRATION</span><h1>Admin Studio</h1><p>Manage the library, community, and contributor relationships from one place.</p></div><form class="box grid-form" id="studio-login"><h2>${code?'Set your owner password':'Owner sign-in'}</h2>${field('Owner password',`<input name="password" type="password" ${code?'minlength="14" autocomplete="new-password"':'autocomplete="current-password"'} maxlength="128" required>`)}${code?'<p class="muted">Use at least 14 characters. The setup link can be used once.</p>':''}<div><button class="btn primary">${code?'Set password and sign in':'Open Admin Studio'}</button></div><p class="meta" role="status" id="studio-login-status"></p></form></div>`;
 const form=$('#studio-login');
 form.onsubmit=async event=>{
  event.preventDefault();
  const button=form.querySelector('button');button.disabled=true;
  try{
   const result=await studioRequest('session',{mode:code?'setup':'login',code,password:form.elements.password.value});
   portalRemember(result);
   if(code){location.replace('#admin');return}
   renderStudio();
  }catch(error){if(form.isConnected)$('#studio-login-status').textContent=error.message}
  finally{button.disabled=false}
 };
}
function studioSetup(code){
 if(studioToken){location.replace('#admin');return}
 studioLogin(code);
}
async function renderStudio(section='overview'){
 if(!studioToken){portalSignIn();return}
 await portalWho();
 if(!portalUser){portalSignIn();return}
 if(!portalAdmin()){location.replace('#office');return}
 if(!studioTabs.some(tab=>tab[0]===section))section='overview';
 const view={section,query:'',filter:'All',data:null};
 studioView=view;
 main.innerHTML=`<section class="studio">${portalBar('admin')}<header class="studio-header"><div><span class="eyebrow">${icon('sparkle')} ADMIN PORTAL</span><h1>Website & Library</h1><p class="muted">Library, community, and relationships</p></div><div class="row wrap">${btn('View library','library')}</div></header>
 <nav class="studio-tabs" aria-label="Admin sections">${studioTabs.map(([id,label,glyph])=>`<a href="#admin/${id}" ${id===section?'aria-current="page"':''}>${icon(glyph)}${label}</a>`).join('')}</nav><div id="studio-body" class="stack" aria-live="polite"><p class="muted">Loading…</p></div></section>`;
 await loadStudio(view);
}
async function loadStudio(view=studioView){
 const region=$('#studio-body');
 if(!region||studioView!==view)return;
 try{
  const endpoint=view.section==='overview'?'dashboard':view.section;
  const data=await studioRequest(endpoint);
  if(!region.isConnected||studioView!==view)return;
  view.data=data;
  showStudioData(view);
 }catch(error){if(region.isConnected)region.innerHTML=empty(esc(error.message))}
}
function showStudioData(view){
 const region=$('#studio-body');
 if(!region||!view.data)return;
 if(view.section==='overview')studioDashboard(region,view.data);
 if(view.section==='content')studioContent(region,view);
 if(view.section==='contacts')studioContacts(region,view);
 if(view.section==='community')studioCommunity(region,view.data);
}
function miniBars(entries,labels={}){
 if(!entries.length)return '<p class="muted">No activity recorded yet.</p>';
 const maximum=Math.max(1,...entries.map(([,value])=>value));
 return `<ul class="studio-bars">${entries.map(([label,value])=>`<li><div><span>${esc(labels[label]||label)}</span><strong>${studioCount(value)}</strong></div><span class="studio-bar-track" aria-hidden="true"><i style="width:${value/maximum*100}%"></i></span></li>`).join('')}</ul>`;
}
function studioDashboard(region,data){
 const errors=data.performance.reduce((sum,row)=>sum+row.errors,0);
 const totalViews=data.daily.reduce((sum,row)=>sum+row.total,0);
 const peak=Math.max(1,...data.daily.map(row=>row.total));
 const cards=[
  ['Published resources',data.status.approved,'book','content'],
  ['In doctrinal review',data.status.pending,'sparkle','content'],
  ['Active CRM records',studioSum(data.stages),'users','contacts'],
  ['Page opens · 14 days',totalViews,'compass','overview']
 ];
 const dates=data.daily.map(row=>`<li title="${studioDate(row.day)} · ${studioCount(row.total)} opens"><span class="sr-only">${studioDate(row.day)}: ${studioCount(row.total)} opens</span><i aria-hidden="true" style="height:${row.total/peak*100}%"></i></li>`).join('');
 region.innerHTML=`<div class="studio-kpis">${cards.map(([label,value,glyph,tab])=>`<a href="#admin/${tab}" class="box studio-kpi"><span class="tile">${icon(glyph)}</span><span>${label}</span><strong>${studioCount(value)}</strong></a>`).join('')}</div>
 <div class="studio-insights"><section class="box stack"><div class="row space wrap"><div><h2>Page activity</h2><p class="meta">Page opens by day · UTC</p></div>${action('Refresh','studio-refresh')}</div><ol class="studio-spark-bars" aria-label="Page opens over 14 days">${dates}</ol><div class="row space meta"><span>${studioDate(data.daily[0].day)}</span><span>${studioDate(data.daily.at(-1).day)}</span></div><details><summary>Top pages</summary>${miniBars(data.pages.map(row=>[row.route,row.total]),{home:'Discover',read:'Resource reader',book:'Book reader',bible:'Bible',plan:'Reading plan',chat:'Group chat'})}</details></section>
 <section class="box stack"><h2>Publishing pipeline</h2>${miniBars(Object.keys(contentStates).map(key=>[key,data.status[key]||0]),contentStates)}</section></div>
 <div class="studio-insights"><section class="box stack"><h2>Published by format</h2>${miniBars(['Article','Audio','Video'].map(key=>[key,data.formats[key]||0]))}</section><section class="box stack"><h2>CRM pipeline</h2>${miniBars(contactStages.map(stage=>[stage,data.stages[stage]||0]))}</section></div>
 <section class="box stack"><div class="row space wrap"><div><h2>Service performance</h2><p class="meta">API response time to headers and errors since server start</p></div><span class="studio-state ${errors?'rejected':'approved'}">${studioCount(errors)} server errors</span></div>
 ${data.performance.length?studioTable(['API area','Requests','Avg. response','4xx','5xx'],data.performance.map(row=>[esc(row.name),studioCount(row.requests),studioCount(row.ms)+' ms',studioCount(row.client),studioCount(row.errors)])):'<p class="muted">Response metrics will appear after the app handles requests.</p>'}</section>
 <section class="box stack"><h2>Recent admin activity</h2>${data.audit.length?studioTable(['Action','Item','Time'],data.audit.map(row=>[esc(row.action),esc(row.subject),esc(time(row.at))])):'<p class="muted">Your publishing and moderation changes will appear here.</p>'}</section>`;
}
function studioTable(headers,rows){
 return `<div class="studio-table-wrap"><table class="studio-table"><thead><tr>${headers.map(label=>`<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(cell=>`<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function studioStatus(status){
 return `<span class="studio-state ${status}">${contentStates[status]||status}</span>`;
}
function studioContent(region,view){
 region.innerHTML=`<section class="box stack"><div class="row space wrap"><div><h2>Content workspace</h2><p class="muted">Write an article, upload media, or review a submission.</p></div>${action('New resource','studio-edit','primary','upload')}</div>
 <div class="studio-filters">${field('Search resources',`<input type="search" name="studio-search" placeholder="Title, author, or theme" value="${esc(view.query)}">`)}${field('Publishing status',select('status-filter',['All',...Object.values(contentStates)],view.filter))}</div><div id="studio-content-results"></div></section>`;
 const list=$('#studio-content-results');
 const rows=()=>{
  const query=view.query.toLowerCase().trim();
  const items=view.data.filter(item=>(view.filter==='All'||contentStates[item.status]===view.filter)&&`${item.title} ${item.author} ${item.theme}`.toLowerCase().includes(query));
  list.innerHTML=items.length?studioTable(['Resource','Format','Status','Actions'],items.map(item=>[
   `<strong>${esc(item.title)}</strong><span class="meta studio-subtitle">${esc(item.author)} · ${esc(item.theme)}</span>`,esc(item.kind),studioStatus(item.status),
   `<div class="row wrap">${item.status==='archived'?action('Restore','studio-restore/'+item.id):action(item.status==='pending'?'Review':'Edit','studio-edit/'+item.id)+action('Archive','studio-archive/'+item.id)}${item.status==='approved'?link('Open','read/'+item.id):''}</div>`
  ])):empty('No resources match these filters.');
 };
 $('[name=studio-search]').oninput=event=>{view.query=event.target.value;rows()};
 $('[name=status-filter]').onchange=event=>{view.filter=event.target.value;rows()};
 rows();
}
function studioConfirm(heading,description,label,run){
 modal(heading,`<form class="grid-form"><p class="muted">${esc(description)}</p><div class="row wrap"><button class="btn primary" type="submit">${label}</button>${action('Cancel','close')}</div></form>`,async event=>{
  event.preventDefault();const button=event.currentTarget.querySelector('[type=submit]');button.disabled=true;
  try{await run();dialog.close()}catch(error){toast(error.message)}finally{button.disabled=false}
 });
}
function studioEditor(id){
 const view=studioView;
 const item=view.data.find(row=>row.id===id)||{kind:'Article',theme:'Faith',status:'draft'};
 const value=(name,max)=>`<input name="${name}" maxlength="${max}" value="${esc(item[name]||'')}" required>`;
 modal(id?'Edit resource':'New resource',`<form class="grid-form studio-editor">${field('Title',value('title',120))}<div class="split">${field('Author',value('author',55))}${field('Format',select('kind',['Article','Audio','Video'],item.kind))}</div><div class="split">${field('Biblical theme',select('theme',themes,item.theme))}${field('Scripture reference',value('scripture',160))}</div>
 ${field('Article, transcript, or notes',`<textarea name="body" minlength="40" maxlength="24000" required>${esc(item.body||'')}</textarea>`)}
 <div class="studio-upload" hidden>${field('Media file · up to 20 MB','<input name="media" type="file">')}${videoFields(item.youtube_id)}${item.youtube_id?youtubeCard(item.youtube_id,item.title):item.mime?action('Preview current media','studio-preview/'+item.id):''}<div id="studio-preview"></div></div>
 ${field('Publishing status',select('status',['Draft','In review','Published','Rejected'],contentStates[item.status]))}${field('Reviewer note',`<textarea name="note" maxlength="800" placeholder="Required for rejection">${esc(item.note||'')}</textarea>`)}
 <label class="row studio-attest" hidden><input type="checkbox" name="attest"> I confirm doctrinal approval and permission to publish this resource.</label><div class="row wrap"><button class="btn primary" type="submit">Save resource</button>${action('Cancel','close')}</div></form>`,async event=>{
  event.preventDefault();
  const form=event.currentTarget,button=form.querySelector('[type=submit]');
  const data=Object.fromEntries(new FormData(form));
  delete data.media;delete data.youtube;
  data.id=id||'';data.revision=item.revision;data.status=Object.keys(contentStates).find(key=>contentStates[key]===data.status);
  data.attest=form.elements.attest.checked;
  button.disabled=true;button.textContent='Saving…';
  try{
   data.youtube_id=mediaYoutubeId(form);
   const file=form.elements.media.files[0];
   if(file&&data.kind!=='Article'){
    if(file.size>20*1024*1024)throw Error('Choose a media file up to 20 MB.');
    const types={mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',m4a:'audio/mp4',mp4:'video/mp4',webm:'video/webm'};
    data.mime=types[file.name.split('.').pop().toLowerCase()]||file.type;
    data.file=await new Promise((resolve,reject)=>{
     const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(Error('Could not read the file.'));reader.readAsDataURL(file);
    });
   }
   await studioRequest('content',data);
   dialog.close();toast('Resource saved.');await Promise.all([loadStudio(view),refreshLibrary()]);
  }catch(error){toast(error.message)}
  finally{button.disabled=false;button.textContent='Save resource'}
 });
 const form=dialog.querySelector('form');
 const adapt=()=>{
  const kind=form.elements.kind.value;
  form.querySelector('.studio-upload').hidden=kind==='Article';
  configureVideoField(form);
  form.elements.media.accept=kind==='Audio'?'.mp3,.wav,.ogg,.m4a':'.mp4,.webm';
  if(kind==='Article')form.elements.media.value='';
  const publish=form.elements.status.value==='Published';
  form.querySelector('.studio-attest').hidden=!publish;form.elements.attest.required=publish;
  form.elements.note.required=form.elements.status.value==='Rejected';
 };
 form.elements.kind.onchange=adapt;form.elements.status.onchange=adapt;adapt();
}
async function studioPreview(id,button){
 button.disabled=true;
 try{
  const response=await fetch('/api/studio/media/'+id,{headers:{Authorization:'Bearer '+studioToken}});
  if(!response.ok)throw Error('Media could not be loaded.');
  const blob=await response.blob();
  if(!button.isConnected||!dialog.open)return;
  const media=document.createElement(blob.type.startsWith('audio/')?'audio':'video');
  const url=URL.createObjectURL(blob);privateUrls.push(url);
  media.src=url;media.controls=true;media.className='media';
  $('#studio-preview').replaceChildren(media);
 }catch(error){toast(error.message)}finally{button.disabled=false}
}
function studioContacts(region,view){
 const contacts=view.data;
 region.innerHTML=`<section class="box stack"><div class="row space wrap"><div><h2>Relationship CRM</h2><p class="muted">Keep track of contributors, ministry partners, and follow-ups.</p></div>${action('New contact','studio-contact','primary','users')}</div>
 <div class="studio-filters">${field('Search contacts',`<input type="search" name="studio-search" placeholder="Name, email, or role" value="${esc(view.query)}">`)}${field('Contact stage',select('status-filter',['All',...contactStages,'Archived'],view.filter))}</div><div id="studio-contact-results"></div></section>`;
 const rows=()=>{
  const search=view.query.toLowerCase().trim();
  const list=contacts.filter(item=>(view.filter==='Archived'?item.archived:!item.archived&&(view.filter==='All'||view.filter===item.stage))&&`${item.name} ${item.email} ${item.role}`.toLowerCase().includes(search));
  $('#studio-contact-results').innerHTML=list.length?studioTable(['Contact','Role','Stage','Actions'],list.map(item=>[
   `<strong>${esc(item.name)}</strong><span class="meta studio-subtitle">${esc(item.email||'')}</span>`,esc(item.role||'—'),esc(item.archived?'Archived':item.stage),
   `<div class="row wrap">${item.archived?action('Restore','studio-contact-restore/'+item.id):action('Edit','studio-contact/'+item.id)+action('Archive','studio-contact-archive/'+item.id)}</div>`
  ])):empty('No contacts match these filters.');
 };
 $('[name=studio-search]').oninput=event=>{view.query=event.target.value;rows()};
 $('[name=status-filter]').onchange=event=>{view.filter=event.target.value;rows()};
 rows();
}
function studioContact(id){
 const view=studioView,item=view.data.find(row=>row.id===id)||{};
 modal(id?'Edit contact':'New contact',`<form class="grid-form">${field('Name',`<input name="name" value="${esc(item.name||'')}" maxlength="100" required>`)}${field('Email',`<input name="email" type="email" value="${esc(item.email||'')}" maxlength="160">`)}
 <div class="split">${field('Role or organization',`<input name="role" value="${esc(item.role||'')}" maxlength="60">`)}${field('Stage',select('stage',contactStages,item.stage))}</div>
 ${field('Private notes',`<textarea name="notes" maxlength="5000">${esc(item.notes||'')}</textarea>`)}<div><button class="btn primary">Save contact</button></div></form>`,async event=>{
  event.preventDefault();const form=event.currentTarget,button=form.querySelector('button');button.disabled=true;
  try{await studioRequest('contacts',{...Object.fromEntries(new FormData(form)),id:id||''});dialog.close();toast('Contact saved.');await loadStudio(view)}
  catch(error){toast(error.message)}finally{button.disabled=false}
 });
}
function studioModerationButton(kind,item){
 return action(item.hidden?'Restore':'Hide','studio-moderate/'+kind+'/'+item.id+'/'+(item.hidden?'restore':'hide'));
}
function studioCommunity(region,data){
 region.innerHTML=`<section class="box stack"><div class="row space wrap"><h2>Gatherings</h2>${action('New gathering','studio-gathering','primary','calendar')}</div>
 ${data.gatherings.length?studioTable(['Gathering','Local time','Visibility','Actions'],data.gatherings.map(item=>[esc(item.title),esc(time(item.start)),item.hidden?'Hidden':'Visible',`<div class="row wrap">${action('Edit','studio-gathering/'+item.id)}${studioModerationButton('gathering',item)}</div>`])):empty('No scheduled gatherings.')}</section>
 <section class="box stack"><div class="row space wrap"><h2>Chat groups</h2>${action('New group','studio-group','primary','users')}</div>
 ${data.groups.length?studioTable(['Group','Category','Visibility','Actions'],data.groups.map(item=>[esc(item.name),esc(item.category),item.hidden?'Hidden':'Visible',`<div class="row wrap">${action('Edit','studio-group/'+item.id)}${studioModerationButton('group',item)}</div>`])):empty('No chat groups.')}</section>
 <section class="box stack"><h2>Recent chat messages</h2>${data.messages.length?studioTable(['Author','Group','Message','Visibility','Actions'],data.messages.map(item=>[esc(item.author),esc(item.name),esc((item.body||item.filename||'Media, sticker, or comic').slice(0,350)),item.hidden?'Hidden':'Visible',studioModerationButton('message',item)])):empty('No chat messages.')}</section>
 <section class="box stack"><h2>Recent discussions and prayer requests</h2>${data.discussion.length?studioTable(['Author','Discussion','Message','Visibility','Actions'],data.discussion.map(item=>[esc(item.author),esc(item.target),esc(item.body.slice(0,350)),item.hidden?'Hidden':'Visible',studioModerationButton('discussion',item)])):empty('No discussion messages.')}</section>`;
}
function studioGroup(id){
 const view=studioView,item=view.data.groups.find(row=>row.id===id)||{};
 modal(id?'Edit group':'New group',`<form class="grid-form">${field('Group name',`<input name="name" maxlength="55" value="${esc(item.name||'')}" required>`)}${field('Category',select('category',Object.keys(chatMarks),item.category))}${field('Description',`<textarea name="description" maxlength="240">${esc(item.description||'')}</textarea>`)}<div><button class="btn primary">Save group</button></div></form>`,event=>saveStudioForm(event,view,'groups',id));
}
function studioGathering(id){
 const view=studioView,item=view.data.gatherings.find(row=>row.id===id)||{};
 const timeValue=item.start?new Date(+new Date(item.start)-new Date(item.start).getTimezoneOffset()*60000).toISOString().slice(0,16):'';
 modal(id?'Edit gathering':'New gathering',`<form class="grid-form">${field('Title',`<input name="title" maxlength="100" value="${esc(item.title||'')}" required>`)}${field('Format',select('kind',['Prayer','Bible Study'],item.kind))}
 ${field('Local date and time',`<input name="start" type="datetime-local" value="${timeValue}" required>`)}${field('Host',`<input name="host" maxlength="55" value="${esc(item.host||profile||'')}" required>`)}${field('Description',`<textarea name="description" maxlength="700" required>${esc(item.description||'')}</textarea>`)}<div><button class="btn primary">Save gathering</button></div></form>`,event=>saveStudioForm(event,view,'gatherings',id));
}
async function saveStudioForm(event,view,endpoint,id){
 event.preventDefault();const form=event.currentTarget,button=form.querySelector('button');button.disabled=true;
 try{
  const data={...Object.fromEntries(new FormData(form)),id:id||''};
  if(data.start)data.start=new Date(data.start).toISOString();
  await studioRequest(endpoint,data);dialog.close();toast('Changes saved.');await Promise.all([loadStudio(view),refreshRooms()]);
 }catch(error){toast(error.message)}finally{button.disabled=false}
}
function studioAction(command,id,detail,tag,button){
 const view=studioView;
 if(command==='studio-logout'){
  studioRequest('logout',{}).catch(()=>{}).finally(()=>{
   portalForget();location.hash='admin';portalSignIn();
  });
  return;
 }
 if(command==='studio-refresh'){loadStudio(view);return}
 if(command==='studio-edit'){studioEditor(id);return}
 if(command==='studio-contact'){studioContact(id);return}
 if(command==='studio-preview'){studioPreview(id,button);return}
 if(command==='studio-gathering'){studioGathering(id);return}
 if(command==='studio-group'){studioGroup(id);return}
 if(command==='studio-moderate'){
  const hide=tag==='hide';
  studioConfirm(hide?'Hide community item?':'Restore community item?',hide?'Visitors will no longer see this item. You can restore it here.':'This item will be visible to visitors again.',hide?'Hide':'Restore',async()=>{
   await studioRequest('moderation',{kind:id,id:detail,hidden:hide});await Promise.all([loadStudio(view),refreshRooms()]);toast(hide?'Item hidden.':'Item restored.');
  });
  return;
 }
 if(['studio-contact-archive','studio-contact-restore'].includes(command)){
  const hide=command==='studio-contact-archive';
  studioConfirm(hide?'Archive contact?':'Restore contact?',hide?'The contact will move out of your active CRM pipeline.':'The contact will return to your active CRM pipeline.',hide?'Archive':'Restore',async()=>{
   await studioRequest('contact-archive',{id,hidden:hide});await loadStudio(view);toast(hide?'Contact archived.':'Contact restored.');
  });
  return;
 }
 if(['studio-archive','studio-restore'].includes(command)){
  const item=view.data.find(row=>row.id===id),hide=command==='studio-archive';
  if(!item)return;
  studioConfirm(hide?'Archive resource?':'Restore resource?',hide?'The resource will be removed from the library and can be restored here.':'The resource will return to its previous publishing status.',hide?'Archive':'Restore',async()=>{
   await studioRequest('archive',{id,revision:item.revision,hidden:hide});await Promise.all([loadStudio(view),refreshLibrary()]);toast(hide?'Resource archived.':'Resource restored.');
  });
 }
}
