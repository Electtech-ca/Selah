const paths={
 chat:'M21 11c0 5-4 8-9 8H8l-5 2 2-5a8 8 0 0 1-2-5c0-5 4-8 9-8s9 3 9 8z M8 11h.1m4 0h.1m4 0h.1',
 smile:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z M8 10h.1m8 0h.1 M8 14c2 4 6 4 8 0',
 attachment:'M20 11l-8 8a5 5 0 0 1-7-7l9-9a3 3 0 0 1 4 4L9 16a1 1 0 0 1-2-2l7-7',
 sticker:'M21 14V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h9z M14 21v-5a2 2 0 0 1 2-2h5 M8 8h.1m7 0h.1 M8 12c1 2 4 2 5 1',
 music:'M9 18V5l11-2v13 M9 8l11-2 M9 18a3 2 0 1 1-6 0 3 2 0 0 1 6 0z M20 16a3 2 0 1 1-6 0 3 2 0 0 1 6 0z',
 send:'M22 2 9 15 M22 2l-6 20-7-7-7-7z',
 reply:'m10 4-7 7 7 7 M3 11h10a7 7 0 0 1 7 7v2',
 download:'M12 3v12m-5-5 5 5 5-5 M4 16v5h16v-5',

 logo:'M2 5c4-1 7 0 10 3 3-3 6-4 10-3v12c-4-1-7 0-10 3-3-3-6-4-10-3z M12 8v12 M12 1v4 M7 3l2 2 M17 3l-2 2',
 home:'m3 10 9-7 9 7v10H3z M9 20v-7h6v7',
 compass:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z M15.5 8.5l-2 5-5 2 2-5z',
 book:'M2 5c4-1 7 0 10 3 3-3 6-4 10-3v14c-4-1-7 0-10 3-3-3-6-4-10-3z M12 8v14',
 heart:'M20.8 5.5a5.4 5.4 0 0 0-8.8 1 5.4 5.4 0 0 0-8.8-1c-5 5 1.7 10.8 8.8 15.5 7.1-4.7 13.8-10.5 8.8-15.5z',
 leaf:'M20 4c-10 0-16 4-16 10 0 4 3 6 6 6 6 0 10-6 10-16z M3 21 15 9',
 users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M22 21v-2a4 4 0 0 0-3-4 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M17 3a4 4 0 0 1 0 8',
 calendar:'M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18',
 bookmark:'M6 3h12v18l-6-4-6 4z',
 upload:'M12 16V3m-5 5 5-5 5 5 M4 15v6h16v-6',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0z m-2 5 6 6',
 bell:'M18 8a6 6 0 0 0-12 0c0 8-3 8-3 10h18c0-2-3-2-3-10z M10 22h4',
 right:'M4 12h15m-6-6 6 6-6 6', chev:'m9 5 7 7-7 7', down:'m6 9 6 6 6-6',
 sparkle:'M12 2c0 6 4 10 10 10-6 0-10 4-10 10 0-6-4-10-10-10 6 0 10-4 10-10z',
 audio:'M3 13v-2a9 9 0 0 1 18 0v2 M3 13h5v7H6a3 3 0 0 1-3-3z M21 13h-5v7h2a3 3 0 0 0 3-3z',
 video:'M3 5h18v14H3z m7 4 5 3-5 3z',
 check:'M20 6 9 17l-5-5',
 chart:'M3 3v18h18 M8 16v-5 M13 16V8 M18 16v-9',
 menu:'M3 6h18 M3 12h18 M3 18h18', close:'m5 5 14 14 M19 5 5 19'
};
const icon=(name,cls='')=>`<svg class="icon ${cls}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]||paths.book}"/></svg>`;
const esc=(s='')=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const local=(name,fallback)=>{try{return JSON.parse(localStorage.getItem('selah-'+name))??fallback}catch{return fallback}};
const put=(name,value)=>localStorage.setItem('selah-'+name,JSON.stringify(value));
const $=s=>document.querySelector(s);
const main=$('#main'), dialog=$('#dialog');
const themes=['Faith','Prayer','Spiritual Growth','Hope','Worship','Family','Bible Study','Testimony'];
const nav=[['EXPLORE',[['home','Discover','home'],['library','Library','compass'],['authors','Authors','users'],['bible','Bible','book']]],['GROW',[['prayer','Prayer Room','heart'],['meditation','Meditation','leaf'],['groups','Study Groups','users'],['chat','Group Chat','chat'],['schedule','Schedule','calendar']]],['PERSONAL',[['goals','Daily Goals','sparkle'],['plan','My Reading Plan','book'],['saved','Saved Resources','bookmark'],['submit','My Submissions','upload']]]];
const churchNav=()=>['CHURCH',[['announcements','Announcements','bell'],...(local('member-key','')?[['me','My Church','calendar']]:[['register','Join our church','heart'],['signin','Member sign in','users']]),['office','Admin Portal','compass']]];
const quick=[['bible','Read the Bible','Scripture at your pace','book',''],['prayer','Prayer Room','Pray with others','heart','rose'],['meditation','Meditate','Take a quiet moment','leaf','green'],['groups','Study Groups','Connect & grow','users','gold']];
const formats={Article:'book',Audio:'audio',Video:'video'};
let library=[], saved=new Set(local('saved',[])), profile=local('name',''), selected='All', query='', age='', currentRoute='', biblePromise, interval, counter, speech, activeExercise=false;
const narrationVoices = {'Warm & expressive':'warm','Soft & gentle':'gentle','Deep & steady':'deep'};
let prefs={size:20,font:'Serif',view:'Night',bookView:'Paper',width:'Comfortable',rate:1,voice:'Warm & expressive',...local('reading',{})};
let meetingRooms=[];
const featuredRooms=[];
const btn=(label,link,style='secondary',glyph='')=>`<a class="btn ${style}" href="#${link}">${glyph?icon(glyph):''}${label}</a>`;
const action=(label,value,style='secondary',glyph='')=>`<button type="button" class="btn ${style}" data-act="${value}">${glyph?icon(glyph):''}${label}</button>`;
const link=(label,to)=>`<a class="text-link" href="#${to}">${label}${icon('right')}</a>`;
const empty=text=>`<p class="empty">${text}</p>`;
const title=(heading,desc)=>`<div class="page-title"><h1>${heading}</h1><p>${desc}</p></div>`;
const time=date=>new Date(date).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
const field=(label,control)=>`<label class="field">${label}${control}</label>`;
const input=(name,placeholder='',max=120)=>`<input name="${name}" placeholder="${placeholder}" maxlength="${max}" required>`;
const select=(name,options,value='')=>`<select name="${name}">${options.map(opt=>`<option${opt===value?' selected':''}>${esc(opt)}</option>`).join('')}</select>`;
function toast(message){$('#toast').textContent=message;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').textContent='',4400)}
async function request(url,{data,key}={}){
 const headers={};
 if(data)headers['Content-Type']='application/json';
 if(key)headers.Authorization='Bearer '+key;
 const res=await fetch('/api/'+url,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined});
 const result=await res.json();
 if(!res.ok)throw Error(result.error||'Something went wrong.');
 return result;
}
function side(){
 $('#side').innerHTML=`<a class="logo" href="#home">${icon('logo','brand-icon')}<span><strong>Selah</strong><small>FAITH & COMMUNITY</small></span></a>${[nav[0],churchNav(),...nav.slice(1)].map(([label,links])=>`<nav class="nav-group" aria-label="${label}"><label>${label}</label>${links.map(([id,name,glyph])=>`<a ${(currentRoute===id||id==='office'&&['admin','team'].includes(currentRoute))?'class="selected" aria-current="page"':''} href="#${id}">${icon(glyph)}${name}</a>`).join('')}</nav>`).join('')}<div class="side-foot"><button class="profile" data-act="profile"><span class="avatar">${esc(profile.slice(0,1).toUpperCase()||'G')}</span><span><b>${esc(profile||'Guest Explorer')}</b><small>My preferences</small></span>${icon('down')}</button></div>`;
}
function renderHeader(){
 $('#top').innerHTML=`<button class="icon-btn mobile-menu" data-act="menu" aria-label="Toggle navigation">${icon('menu')}</button><form class="search" role="search">${icon('search')}<input aria-label="Search library" placeholder="Search teachings, scripture, and more…" value="${esc(query)}"><kbd>/</kbd></form><div class="top-actions"><button class="icon-btn" data-act="notifications" aria-label="Updates">${icon('bell')}</button>${btn('Contribute','submit','primary','upload')}</div>`;
 $('.search').onsubmit=e=>{e.preventDefault();query=e.currentTarget.querySelector('input').value.trim();selected='All';if(location.hash==='#library')render();else location.hash='library'};
}
function card(item,showAuthor=false){
 return `<article class="card"><div class="cover" style="background-image:url('/${item.image||'bible.jpg'}')"><a aria-label="Open ${esc(item.title)}" href="#read/${item.id}" style="position:absolute;inset:0;z-index:1"></a><span class="tag">${icon(formats[item.kind])}${item.kind.toUpperCase()}</span><button class="save ${saved.has(item.id)?'on':''}" data-act="save/${item.id}" aria-label="${saved.has(item.id)?'Remove bookmark':'Bookmark'} ${esc(item.title)}" aria-pressed="${saved.has(item.id)}">${icon('bookmark')}</button></div><a class="card-body" href="#read/${item.id}"><span class="category">${esc(item.theme)}</span><h3>${esc(item.title)}</h3><p class="meta">${showAuthor?'':esc(item.author)+' · '}${esc(item.time||item.scripture)}</p></a>${showAuthor?`<div class="card-author">${authorLabel(item.author)}${planButton(item.id)}</div>`:''}</article>`;
}
function filters(){return `<div class="filters" aria-label="Filter by format">${['All','Article','Audio','Video'].map(x=>`<button class="pill ${selected===x?'active':''}" aria-pressed="${selected===x}" data-act="filter/${x}">${x==='All'?'All Resources':x==='Article'?'Articles':x}</button>`).join('')}</div>`}
function event(r){const d=new Date(r.start);return `<a class="event" href="#room/${r.id}"><span class="date">${d.toLocaleString(undefined,{month:'short'}).toUpperCase()}<strong>${d.getDate()}</strong></span><span><b>${esc(r.title)}</b><small>${d.toLocaleString(undefined,{weekday:'short',hour:'numeric',minute:'2-digit'})} · ${esc(r.kind)}</small></span>${icon('chev')}</a>`}
function home(){
 const featured=library.filter(x=>selected==='All'||x.kind===selected).slice(0,3);
 main.innerHTML=`<section class="hero"><div class="hero-inner"><span class="eyebrow">${icon('sparkle')} ROOTED IN THE WORD</span><h1>A place for<br>faith to <em>grow.</em></h1><p>Discover Scripture-centered teachings, find stillness in prayer, and grow alongside a global community of believers.</p><div class="button-row">${btn('Explore the Library','library','primary','compass')}${btn('Open the Bible','bible','secondary','book')}</div></div></section>
 <nav class="quick-grid" aria-label="Quick links">${quick.map(([id,name,desc,glyph,tone])=>`<a class="quick" href="#${id}"><span class="tile ${tone}">${icon(glyph)}</span><span><b>${name}</b><small>${desc}</small></span>${icon('chev')}</a>`).join('')}</nav>
 <div class="home-grid"><section aria-label="From the Library"><div class="section-head"><h2>From the Library</h2>${link('View library','library')}</div>${filters()}<div class="cards">${featured.map(item=>card(item)).join('')||empty('No resources in this format yet.')}</div></section><div class="rail"><section class="verse"><span class="eyebrow">${icon('sparkle')} VERSE OF THE DAY</span><blockquote>“Be still, and know that I am God.”</blockquote><div class="meta">Psalm 46:10 · KJV</div>${link('Read in the Bible','bible/ps/46')}</section><section class="box events"><div class="section-head"><h3>Coming Up</h3>${link('Schedule','schedule')}</div>${[...meetingRooms,...featuredRooms].filter(x=>new Date(x.start)>Date.now()).sort((a,b)=>new Date(a.start)-new Date(b.start)).slice(0,2).map(event).join('')}</section><section class="box events goal-home"><h3>Daily Goals</h3>${link('Build a reading streak','goals')}</section></div></div>`;
}
function listing(isSaved){
 const results=library.filter(x=>isSaved?saved.has(x.id):(selected==='All'||x.kind===selected)&&(!age||x.theme===age)&&(!query||`${x.title} ${x.body} ${x.author} ${x.theme} ${x.scripture}`.toLowerCase().includes(query.toLowerCase())));
 main.innerHTML=title(isSaved?'Saved Resources':'The Library',isSaved?'Return to teachings you’ve bookmarked on this device.':'Explore Scripture-centered articles, audio, and video by biblical theme.')+`${isSaved?'':`<div class="row wrap space reading-controls">${filters()}${link('Browse authors','authors')}<label class="row">Theme ${select('theme',['All themes',...themes],age||'All themes')}</label></div>${query?`<p class="row reading-controls">Search results for “${esc(query)}” ${action('Clear search','clear')}</p>`:''}`}<div class="cards library-cards">${results.map(item=>card(item,true)).join('')||empty(isSaved?'Your bookmarks will appear here.':'No resources match your search.')}</div>`;
 if(!isSaved)$('[name=theme]').onchange=e=>{age=e.target.value==='All themes'?'':e.target.value;listing(false)};
}
const options=(inBook=false)=>`<div class="box row wrap reading-controls" aria-label="Reading settings">${field('Text size',`<input type="range" min="14" max="40" name="size" value="${prefs.size}">`)}${field('Font',select('font',['Serif','Sans serif','Monospace'],prefs.font))}${field('View',select(inBook?'bookView':'view',['Night','Paper','Focus'],inBook?prefs.bookView:prefs.view))}${field('Line width',select('width',['Comfortable','Wide','Narrow'],prefs.width))}${field('Narration voice',select('voice',Object.keys(narrationVoices),prefs.voice))}${field('Narration rate',select('rate',['0.75','1','1.25','1.5'],String(prefs.rate)))}${inBook?'':action('Read aloud','speak','primary','audio')}${action('Preview voice','voice-preview')}</div>`;
function applyReading(){
 const reader=$('.reader'), copy=$('.reader-copy');
 if(!reader||!copy)return;
 const inBook=reader.hasAttribute('data-book-page');
 reader.className='reader '+(inBook?prefs.bookView:prefs.view).toLowerCase();
 copy.style.fontSize=prefs.size+'px';
 copy.style.fontFamily={'Serif':'Georgia, serif','Sans serif':'var(--sans)','Monospace':'monospace'}[prefs.font];
 copy.style.maxWidth={'Comfortable':'69ch','Wide':'100%','Narrow':'45ch'}[prefs.width];
}
function controls(){
 applyReading();
 document.querySelectorAll('.reading-controls [name]').forEach(el=>{
  if(!(el.name in prefs))return;
  el.oninput=()=>{prefs[el.name]=el.name==='size'||el.name==='rate'?Number(el.value):el.value;put('reading',prefs);applyReading();if(el.name==='voice')stopNarration();if(el.name==='rate'&&speech)speech.audio.playbackRate=prefs.rate};
 });
}
function stopNarration(){
 if(!speech)return;
 const state=speech;
 speech=null;
 state.controller.abort();
 if(state.spoken&&window.speechSynthesis)speechSynthesis.cancel();
 state.audio.pause();
 state.audio.removeAttribute('src');
 if(state.url)URL.revokeObjectURL(state.url);
 state.button.innerHTML=state.label;
}
function narrationParts(text){
 const sentences=new Intl.Segmenter('en',{granularity:'sentence'}).segment(text);
 const parts=[];
 let part='';
 for(const {segment} of sentences){
  const pieces=segment.trim().match(/.{1,370}(?:\s+|$)|.{1,370}/gu)||[];
  for(const piece of pieces){
   if(part.length+piece.length>400&&part){parts.push(part);part=''}
   part+=(part?' ':'')+piece.trim();
  }
 }
 if(part)parts.push(part);
 return parts;
}
let narrationOffline=false;
async function speak(text,button){
 if(speech?.button===button){
  if(speech.waiting){
   const state=speech;
   state.audio.play().then(()=>{
    if(speech!==state)return;
    state.waiting=false;button.textContent='Stop narration';
   }).catch(()=>toast('Tap again to start audio playback.'));
   return;
  }
  stopNarration();return;
 }
 stopNarration();
 const parts=narrationParts(text);
 if(!parts.length)return;
 const state={button,label:button.innerHTML,audio:new Audio(),controller:new AbortController()};
 speech=state;
 const voice=narrationVoices[prefs.voice]||'warm';
 const fetchPart=async part=>{
  const reply=await fetch('/api/narrate',{
   method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({voice,text:part}),signal:state.controller.signal
  });
  if(!reply.ok)throw Error('Narration is temporarily unavailable. Please try again.');
  return reply.blob();
 };
 /* When the natural voice is not installed on the server, read aloud with the device's own voice instead. */
 const deviceVoice=(from=0)=>{
  if(!window.speechSynthesis||speech!==state)return false;
  narrationOffline=true;state.spoken=true;speechSynthesis.cancel();
  const rest=parts.slice(from);let index=0;
  const next=()=>{
   if(speech!==state)return;
   if(index>=rest.length){stopNarration();return}
   const say=new SpeechSynthesisUtterance(rest[index++]);say.rate=prefs.rate||1;say.lang='en';
   say.onend=next;say.onerror=event=>{if(speech===state&&event.error!=='interrupted'&&event.error!=='canceled'){stopNarration();toast('Narration could not play on this device.')}};
   speechSynthesis.speak(say);
  };
  button.textContent='Stop narration';next();return true;
 };
 const fail=(index=0)=>{if(speech===state&&!deviceVoice(index)){stopNarration();toast('Narration could not play. Please try again.')}};
 if(narrationOffline&&deviceVoice(0))return;
 const playPart=async (index,task)=>{
  try{
   const blob=await task;
   if(speech!==state)return;
   if(state.url)URL.revokeObjectURL(state.url);
   state.url=URL.createObjectURL(blob);
   state.audio.src=state.url;
   state.audio.playbackRate=prefs.rate;
   let next;
   state.audio.onerror=()=>fail(index);
   state.audio.onended=()=>{
    if(speech!==state)return;
    if(next)playPart(index+1,next);
    else stopNarration();
   };
   try{await state.audio.play()}
   catch(error){
    if(speech!==state)return;
    if(error.name!=='NotAllowedError')throw error;
    state.waiting=true;
    button.textContent='Play narration';
   }
   if(speech!==state)return;
   if(!state.waiting)button.textContent='Stop narration';
   if(parts[index+1]){
    next=fetchPart(parts[index+1]);
    next.catch(()=>{});
   }
  }catch{fail(index)}
 };
 button.textContent='Preparing narration…';
 await playPart(0,fetchPart(parts[0]));
}
function read(id,inBook=false){
 const item=library.find(x=>x.id===id);
 if(!item){main.innerHTML=title('Resource unavailable','Published resources appear in the library.')+btn('Browse library','library');return}
 const player=item.kind==='Audio'?'<audio class="media" controls preload="metadata"></audio>':'<video class="media" controls playsinline preload="metadata" poster="/'+(item.image||'bible.jpg')+'">'+(item.id==='seasons'&&item.sample?'<track kind="captions" src="/seasons.vtt" srclang="en" label="English">':'')+'</video>';
 main.innerHTML=`<div class="stack ${inBook?'book-reader':''}">${inBook?bookIntro(item):`<div>${link('Back to library','library')}</div><div class="page-title"><h1>${esc(item.title)}</h1><p>${authorLabel(item.author)} · ${esc(item.theme)} · ${esc(item.scripture)}</p></div>`}
 ${item.youtube_id?youtubeCard(item.youtube_id,item.title):item.kind==='Article'?'':player+`<div class="row wrap">${field('Playback speed',select('speed',['0.75','1','1.25','1.5','2'],'1'))}</div>`}${item.kind==='Article'?'':`<h2>${item.sample&&item.id!=='amazing-grace'?'Transcript':'Notes'}</h2>`}${inBook?`<div class="row wrap">${action('Read aloud','speak','primary','audio')}</div><details class="book-settings"><summary>Reading and narration settings</summary>${options(true)}</details>`:options()}<article class="reader" ${inBook?'data-book-page':''}><div class="reader-copy">${item.body.split(/\n+/).map(p=>`<p>${esc(p)}</p>`).join('')}</div></article>
 ${inBook?bookFooter(id):''}<div class="row wrap">${inBook?'':planButton(id)}${action(saved.has(id)?'Remove bookmark':'Save resource','save/'+id,'secondary','bookmark')}${action('Share resource',inBook?'share-resource/'+id:'share')}${action(local('reactions',[]).includes(id)?'Encouragement recorded':'This encouraged me','encourage/'+id)}</div>
 <section class="box comments"><h2>Discussion</h2><p class="muted">What stood out to you? Share an observation or a thoughtful question.</p>${messagePanel(id)}</section></div>`;
 controls();
 if(item.kind!=='Article'&&!item.youtube_id){
  const media=$('.media');
  $('[name=speed]').onchange=e=>media.playbackRate=Number(e.target.value);
  media.src='/media/'+item.id;
 }
 messages(id);
}
async function bible(abbrev,n){
 const route=location.hash;
 main.innerHTML=title('The Bible','King James Version')+'<p class="muted">Loading Scripture…</p>';
 try{
  const books=await loadBibleBooks();
  if(route!==location.hash)return;
  const index=Math.max(0,books.findIndex(x=>x.abbrev===(abbrev==='ps'?'sl':abbrev||'jo')));
  const book=books[index], chapter=Math.max(1,Math.min(book.chapters.length,Number(n)||1));
  const before=chapter>1?`${book.abbrev}/${chapter-1}`:index?`${books[index-1].abbrev}/${books[index-1].chapters.length}`:'';
  const after=chapter<book.chapters.length?`${book.abbrev}/${chapter+1}`:books[index+1]?`${books[index+1].abbrev}/1`:'';
  const goal=bibleGoal(book.abbrev,chapter);
  main.innerHTML=title('The Bible','King James Version · English')+goal.header+`<div class="box row space wrap reading-controls"><div class="row wrap">${field('Book',select('book',books.map(x=>x.name),book.name))}${field('Chapter',select('chapter',book.chapters.map((_,i)=>String(i+1)),String(chapter)))}</div><div class="row wrap">${before?btn('Previous','bible/'+before):''}${after?btn('Next chapter','bible/'+after):''}</div></div>${options()}<article class="reader"><div class="reader-copy"><h2>${esc(book.name)} ${chapter}</h2>${book.chapters[chapter-1].map((v,i)=>`<p><sup>${i+1}</sup>${esc(v)}</p>`).join('')}</div></article>${goal.footer}<div class="row wrap">${btn('Meditate on this chapter',`meditation/${book.abbrev}/${chapter}`,'secondary','leaf')}</div>`;
  $('[name=book]').onchange=e=>location.hash='bible/'+books[e.target.selectedIndex].abbrev+'/1';
  $('[name=chapter]').onchange=e=>location.hash='bible/'+book.abbrev+'/'+e.target.value;
  controls();
 }catch{biblePromise=null;if(route===location.hash)main.innerHTML=title('The Bible','Scripture could not be loaded.')+action('Retry','reload')}
}
function messagePanel(id){return `<div class="stack"><div class="message-list stack" id="messages" aria-label="Discussion messages">${empty('Loading discussion…')}</div><form class="grid-form" id="message-form" data-target="${id}">${field('Display name',`<input name="author" maxlength="55" value="${esc(profile)}" required>`)}${field('Message','<textarea name="body" maxlength="1500" required placeholder="Share with the group"></textarea>')}<div><button class="btn primary">Post message</button></div></form></div>`}
function messages(id){
 const box=$('#messages'), form=$('#message-form');
 if(!box||!form)return;
 let previous='';
 const update=async()=>{
  try{
   const list=await request('messages/'+id);
   const snapshot=JSON.stringify(list);
   if(!box.isConnected||previous===snapshot)return;
   previous=snapshot;
   box.innerHTML=list.length?list.map(row=>`<div class="box"><div class="row space wrap"><b>${esc(row.author)}</b><span class="meta">${esc(time(row.created))}</span></div><p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(row.body)}</p></div>`).join(''):empty('Start the conversation.');
   box.scrollTop=box.scrollHeight;
  }catch{if(box.isConnected&&!previous)box.innerHTML=empty('Discussion is temporarily unavailable.')}
 };
 form.onsubmit=async e=>{
  e.preventDefault();const button=form.querySelector('button');button.disabled=true;
  try{await request('messages/'+id,{data:Object.fromEntries(new FormData(form))});form.elements.body.value='';await update()}
  catch(err){toast(err.message)}finally{button.disabled=false}
 };
 update();interval=setInterval(update,4000);
}
function resetTimer(){
 clearInterval(counter);activeExercise=false;
 const select=$('[name=minutes]'), clock=$('#timer');
 if(clock&&select)clock.textContent=select.value.padStart(2,'0')+':00';
 const button=$('[data-act=timer]');if(button)button.textContent='Start timer';
}
function startTimer(button){
 if(activeExercise){resetTimer();return}
 activeExercise=true;button.textContent='Stop timer';
 const deadline=Date.now()+Number($('[name=minutes]').value)*60000;
 const tick=()=>{
  const seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));
  const clock=$('#timer');if(!clock){clearInterval(counter);return}
  clock.textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
  if(!seconds){clearInterval(counter);activeExercise=false;button.textContent='Start timer';stopPrayerMix();completeQuietGoal()}
 };tick();counter=setInterval(tick,250);
}
function eventsPage(route){
 const kind=route==='prayer'?'Prayer':route==='groups'?'Bible Study':'';
 const rooms=[...meetingRooms,...featuredRooms].filter(r=>(!kind||r.kind===kind)&&new Date(r.start)>Date.now()-86400000).sort((a,b)=>new Date(a.start)-new Date(b.start));
 const labels={prayer:['Prayer Room','Pray with others across time zones, share requests, and take time for personal prayer.'],groups:['Study Groups','Gather around Scripture and discuss what you’re learning, wherever you are.'],schedule:['Schedule','Find and host gatherings. Times are displayed in your local time zone.']};
 main.innerHTML=title(...labels[route])+`<div class="split"><section class="box stack"><div class="row space wrap"><h2>Upcoming gatherings</h2>${action('Schedule a gathering','create-room','primary','calendar')}</div><div>${rooms.map(event).join('')||empty('No gatherings are scheduled.')}</div></section><section class="box stack"><h2>${route==='prayer'?'Prayer wall':route==='groups'?'Study together':'Your calendar'}</h2>${route==='prayer'?'<p class="muted">Share a prayer request with the community. Keep personal identifying details private.</p>'+btn('Open prayer wall','wall','secondary','heart')+btn('Prayer group chat','chat/prayer-circle','secondary','chat')+btn('Private prayer journal','meditation'):route==='groups'?'<p class="muted">Start a new group with a passage, a time, and a guiding question. Each gathering includes a shared discussion space.</p>'+btn('Open the Bible','bible','secondary','book')+btn('Study group chat','chat/scripture-together','secondary','chat'):'<p class="muted">Open a gathering to download a calendar invitation or share its link.</p>'}</section></div>`;
 if(route==='prayer'){
  main.insertAdjacentHTML('beforeend',prayerMixerMarkup());
  mountPrayerMixer();
 }
}
function room(id){
 const r=[...meetingRooms,...featuredRooms].find(x=>x.id===id);
 if(!r){main.innerHTML=title('Gathering unavailable','Check the link or choose a gathering from the schedule.')+btn('Open schedule','schedule');return}
 main.innerHTML=title(esc(r.title),`${esc(r.kind)} · Hosted by ${esc(r.host)} · ${esc(time(r.start))}`)+
 `<div class="stack"><section class="box stack"><p>${esc(r.description)}</p><div class="row wrap"><a class="btn primary" target="_blank" rel="noopener" href="https://meet.jit.si/SelahGathering-${id}">${icon('video')} Open video room</a>${action('Add to calendar','calendar/'+id)}${action('Copy invitation link','share')}</div><p class="meta">Video opens in Jitsi Meet. The host may need to sign in there to start the call.</p></section><section class="box stack"><h2>Live discussion</h2>${messagePanel(id)}</section></div>`;
 messages(id);
}
function wall(){main.innerHTML=title('Prayer Wall','Share a request, pray for someone, or post an update.')+`<section class="box">${messagePanel('prayer-wall')}</section>`;messages('prayer-wall')}
function contribution(){
 const rows=local('submissions',[]);
 main.innerHTML=title('Contribute to the Library','Share a Scripture-centered article, song, teaching, testimony, or video.')+
 `<div class="split"><section class="box stack"><h2>Submit a resource</h2><form class="grid-form" id="contribute">${field('Title',input('title','Resource title'))}
 <div class="split">${field('Display name',`<input name="author" maxlength="55" value="${esc(profile)}" required>`)}${field('Format',select('kind',['Article','Audio','Video']))}</div>
 <div class="split">${field('Biblical theme',select('theme',themes))}${field('Scripture reference',input('scripture','e.g. Psalm 46:10',160))}</div>
 <div id="media-field" hidden>${field('Media file · up to 20 MB','<input name="media" type="file">')}${videoFields()}</div>
 <label class="field"><span id="body-label">Article text</span><textarea name="body" minlength="40" maxlength="24000" required></textarea></label>
 <label class="row"><input name="attest" type="checkbox" required><span>I confirm that this submission meets the standard and that I have the rights to share it.</span></label><div><button class="btn primary">${icon('upload')} Send for review</button></div>
 </form></section><div class="stack" style="align-content:start"><section class="box stack"><h2>Doctrinal standard</h2><p class="muted">This preview uses a draft baseline drawn from historic Christian doctrine. Reviewers check each submission before it can appear in the library.</p><ul class="muted"><li>Affirm one God in three persons: Father, Son, and Holy Spirit.</li><li>Affirm Jesus Christ’s full divinity and humanity, his death, and bodily resurrection.</li><li>Teach salvation by grace through faith in Christ.</li><li>Use Scripture in context and distinguish personal testimony from doctrine.</li><li>Use respectful, age-appropriate language and share material you have permission to publish.</li></ul>${link('Reviewer workspace','review')}</section><section class="box stack"><h2>My submissions</h2><div id="status-list">${rows.length?empty('Checking status…'):empty('Submissions from this browser will appear here.')}</div></section></div></div>`;
 const form=$('#contribute');
 const adaptMedia=()=>{
  const kind=form.elements.kind.value;
  configureVideoField(form);
  $('#media-field').hidden=kind==='Article';
  form.elements.media.required=kind==='Audio'||(kind==='Video'&&!form.elements.youtube.value.trim());
  form.elements.media.accept=kind==='Audio'?'.mp3,.wav,.ogg,.m4a':'.mp4,.webm';
  $('#body-label').textContent=kind==='Article'?'Article text':'Transcript, lyrics, or detailed notes';
 };
 form.elements.kind.onchange=adaptMedia;form.elements.youtube.oninput=adaptMedia;adaptMedia();
 form.onsubmit=async e=>{
  e.preventDefault();const button=form.querySelector('button');button.disabled=true;button.textContent='Submitting…';
  const data=Object.fromEntries(new FormData(form));delete data.media;delete data.youtube;data.attest=form.elements.attest.checked;
  try{
   data.youtube_id=mediaYoutubeId(form);
   if(data.kind!=='Article'&&!data.youtube_id){
    const media=form.elements.media.files[0];
    if(!media||media.size>20*1024*1024)throw Error('Choose a media file of up to 20 MB.');
    const extensions={mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',m4a:'audio/mp4',mp4:'video/mp4',webm:'video/webm'};
    data.mime=extensions[media.name.split('.').pop().toLowerCase()]||media.type;
    data.file=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(media)});
   }
   const result=await request('submit',{data});put('submissions',[{id:result.id,title:data.title},...rows]);toast('Submitted. Your resource is private while it is being reviewed.');contribution();
  }catch(err){toast(err.message||'The file could not be read.')}finally{button.disabled=false;button.innerHTML=icon('upload')+' Send for review'}
 };
 if(rows.length){
  const list=$('#status-list');
  Promise.all(rows.map(async row=>{try{return {...row,...await request('status/'+row.id)}}catch{return {...row,status:'Unavailable'}}})).then(all=>{
   if(list.isConnected)list.innerHTML=all.map(row=>`<div class="event"><span><b>${esc(row.title)}</b><small>${esc(row.status.replace(/^./,c=>c.toUpperCase()))}${row.note?' · '+esc(row.note):''}</small></span></div>`).join('');
  });
 }
}
function review(){
 main.innerHTML=title('Reviewer Workspace','Assess submissions against the published doctrinal standard.')+
 `<form id="review-login" class="box grid-form" style="max-width:520px">${field('Reviewer key','<input type="password" name="key" required autocomplete="off">')}<div><button class="btn primary">Open review queue</button></div></form><div id="queue" class="stack" style="margin-top:16px"></div>`;
 const form=$('#review-login');
 form.onsubmit=async e=>{
  e.preventDefault();const key=form.elements.key.value, queue=$('#queue');
  const load=async()=>{
   const all=await request('review',{key});
   if(!queue.isConnected)return;
   queue.innerHTML=all.length?all.map(r=>`<section class="box stack"><h2>${esc(r.title)}</h2><p class="meta">${esc(r.author)} · ${esc(r.kind)} · ${esc(r.theme)} · ${esc(r.scripture)} · ${esc(r.status)}</p><details><summary>Read submission</summary><p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(r.body)}</p></details>${r.youtube_id?youtubeCard(r.youtube_id,r.title):r.mime?`<div><button type="button" class="btn secondary" data-preview="${r.id}" data-kind="${r.kind}">Load private media preview</button></div>`:''}${r.status==='pending'?`<form data-review="${r.id}" class="grid-form">${field('Review decision',select('status',['approved','rejected']))}${field('Reviewer note','<textarea name="note" maxlength="800" placeholder="Explain rejected submissions so the author can revise."></textarea>')}<div><button class="btn primary">Record decision</button></div></form>`:r.note?`<p class="muted">${esc(r.note)}</p>`:''}</section>`).join(''):empty('There are no submissions yet.');
   queue.querySelectorAll('[data-preview]').forEach(button=>button.onclick=async()=>{
    button.disabled=true;
    try{
     const response=await fetch('/api/review-media/'+button.dataset.preview,{headers:{Authorization:'Bearer '+key}});
     if(!response.ok)throw Error('Private media could not be loaded.');
     const media=document.createElement(button.dataset.kind==='Audio'?'audio':'video');
     const url=URL.createObjectURL(await response.blob());privateUrls.push(url);
     media.controls=true;media.className='media';media.src=url;button.replaceWith(media);
    }catch(err){toast(err.message);button.disabled=false}
   });
   queue.querySelectorAll('[data-review]').forEach(reviewForm=>reviewForm.onsubmit=async evt=>{
    evt.preventDefault();const button=reviewForm.querySelector('button');button.disabled=true;
    try{await request('review',{key,data:{...Object.fromEntries(new FormData(reviewForm)),id:reviewForm.dataset.review}});toast('Review decision recorded.');await refreshLibrary();await load()}
    catch(err){toast(err.message)}finally{button.disabled=false}
   });
  };
  try{await load()}catch(err){queue.innerHTML='';toast(err.message)}
 };
}
const privateUrls=[];
function modal(heading,body,submit){
 if(dialog.open)dialog.close();
 dialog.innerHTML=`<div class="section-head"><h2 id="dialog-heading">${heading}</h2><button class="icon-btn" data-act="close" aria-label="Close dialog">${icon('close')}</button></div>${body}`;
 dialog.setAttribute('aria-labelledby','dialog-heading');dialog.showModal();const form=dialog.querySelector('form');if(form&&submit)form.onsubmit=submit;
}
function createRoom(){
 modal('Schedule a gathering',`<form class="grid-form">${field('Gathering title',input('title','e.g. Evening prayer',100))}${field('Format',select('kind',['Prayer','Bible Study'],currentRoute==='groups'?'Bible Study':'Prayer'))}${field('Local date and time','<input name="start" type="datetime-local" required>')}${field('Host name',`<input name="host" maxlength="55" value="${esc(profile)}" required>`)}${field('Description','<textarea name="description" maxlength="700" required></textarea>')}<div><button class="btn primary">Create gathering</button></div></form>`,async e=>{
  e.preventDefault();const form=e.currentTarget, button=form.querySelector('button');button.disabled=true;
  try{
   const data=Object.fromEntries(new FormData(form));data.start=new Date(data.start).toISOString();
   const result=await request('rooms',{data});await refreshRooms();dialog.close();location.hash='room/'+result.id;
  }catch(err){toast(err.message)}finally{button.disabled=false}
 });
}
function calendar(id){
 const r=[...meetingRooms,...featuredRooms].find(x=>x.id===id);if(!r)return;
 const stamp=d=>new Date(d).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
 const safe=s=>String(s).replace(/\\/g,'\\\\').replace(/[;,]/g,c=>'\\'+c).replace(/\r?\n/g,'\\n');
 const data=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Selah//Gatherings//EN','BEGIN:VEVENT','UID:'+r.id+'@selah','DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(r.start),'DTEND:'+stamp(+new Date(r.start)+3600000),'SUMMARY:'+safe(r.title),'DESCRIPTION:'+safe(r.description+' '+location.href),'END:VEVENT','END:VCALENDAR',''].join('\r\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'text/calendar'}));a.download='selah-gathering.ics';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast('Calendar invitation downloaded.');
}
async function refreshLibrary(){try{library=await request('library')}catch{}}
async function refreshRooms(){try{meetingRooms=await request('rooms')}catch{}}
function render(){
 clearInterval(interval);closeChat();closePrayerMixer();resetTimer();stopNarration();while(privateUrls.length)URL.revokeObjectURL(privateUrls.pop());
 document.body.classList.remove('menu');
 const [route='home',a,b]=(location.hash.slice(1)||'home').split('/');
 if(currentRoute!=='author'||route!=='author')authorFormat='All';
 currentRoute=route;side();renderHeader();window.scrollTo(0,0);
 if(route==='home')home();
 else if(route==='library'||route==='saved')listing(route==='saved');
 else if(route==='read')read(a);
 else if(route==='authors')authorDirectory();
 else if(route==='author')authorShelf(a);
 else if(route==='plan')renderReadingPlan();
 else if(route==='book')openPlanEntry(a);
 else if(route==='bible')bible(a,b);
 else if(route==='meditation')meditate(a,b);
 else if(route==='goals')renderGoals();
 else if(['prayer','groups','schedule'].includes(route))eventsPage(route);
 else if(route==='room')room(a);
 else if(route==='chat')renderChat(a);
 else if(route==='wall')wall();
 else if(route==='submit')contribution();
 else if(route==='review')review();
 else if(route==='office')renderOffice(a,b);
 else if(route==='announcements')publicAnnouncements();
 else if(route==='me')memberPage(a);
 else if(route==='team')renderTeam();
 else if(route==='register')registerPage();
 else if(route==='signin')memberSignIn();
 else if(route==='join')renderJoin(a);
 else if(route==='admin'){if(a==='setup')studioSetup(b);else renderStudio(a)}
 else main.innerHTML=title('Page unavailable','You can return to Discover to continue exploring.')+btn('Discover','home');
}
document.addEventListener('click',async e=>{
 const button=e.target.closest('[data-act]');
 if(!button){if(e.target.closest('main')&&document.body.classList.contains('menu'))document.body.classList.remove('menu');return}
 const [command,id,detail,tag]=button.dataset.act.split('/');
 if(command.startsWith('studio-')){studioAction(command,id,detail,tag,button);return}
 if(command.startsWith('church-')){churchAction(command,id,detail,tag,button);return}
 if(command.startsWith('portal-')){portalAction(command,id,detail,tag,button);return}
 if(command.startsWith('member-')){memberAction(command,id,detail,tag,button);return}
 if(command==='author-format'){
  authorFormat=id;authorShelf(location.hash.slice(1).split('/')[1]);
  main.querySelector(`[data-act="author-format/${id}"]`)?.focus();
 }
 if(command==='plan-add')togglePlanItem(id,button);
 if(command==='plan-remove'){
  const plan=readingPlan();
  put('reading-plan',{...plan,entries:plan.entries.filter(entry=>entry!==id),completed:plan.completed.filter(entry=>entry!==id),last:plan.last===id?'':plan.last});
  renderReadingPlan();toast('Removed from your reading plan.');
 }
 if(command==='plan-move')movePlanItem(id,Number(detail));
 if(command==='plan-rename')renameReadingPlan();
 if(command==='plan-complete')completePlanEntry(id);
 if(command==='filter'){selected=id;currentRoute==='home'?home():listing(false);document.querySelector(`[data-act="filter/${id}"]`)?.focus()}
 if(command==='save'){
  if(saved.has(id))saved.delete(id);else saved.add(id);put('saved',[...saved]);toast(saved.has(id)?'Saved to your resources.':'Bookmark removed.');
  if(['read','book'].includes(currentRoute))button.innerHTML=icon('bookmark')+(saved.has(id)?' Remove bookmark':' Save resource');
  else if(currentRoute==='saved')listing(true);
  else{button.classList.toggle('on',saved.has(id));button.setAttribute('aria-pressed',String(saved.has(id)));button.setAttribute('aria-label',(saved.has(id)?'Remove bookmark':'Bookmark')+' '+library.find(x=>x.id===id).title)}
 }
 if(command==='clear'){query='';renderHeader();listing(false)}
 if(command==='close')dialog.close();
 if(command==='menu')document.body.classList.toggle('menu');
 if(command==='reload')render();
 if(command==='profile')modal('My preferences',`<form class="grid-form">${field('Your display name',`<input name="name" value="${esc(profile)}" maxlength="55" placeholder="Guest Explorer">`)}<p class="muted">Your name and reading preferences stay on this device.</p><div><button class="btn primary">Save preferences</button></div></form>`,evt=>{evt.preventDefault();profile=evt.currentTarget.elements.name.value.trim();put('name',profile);side();dialog.close();toast('Preferences saved.')});
 if(command==='notifications')churchUpdates();
 if(command==='speak'){
  const copy=$('.reader-copy').cloneNode(true);
  copy.querySelectorAll('sup').forEach(node=>node.remove());
  const text=[...copy.querySelectorAll('h2,p')].map(node=>node.textContent).join('\n\n');
  if(currentRoute==='meditation'){
   if(prayerMixer?.running)clearPrayerPlayback(prayerMixer,'Paused while Scripture plays.');
   document.querySelectorAll('#meditation-media audio,#meditation-media video').forEach(player=>player.pause());
  }
  speak(text,button);
 }
 if(command==='voice-preview')speak('Be still, and know that I am God. Take a moment to rest in his presence.',button);
 if(command==='new-chat')newChatGroup();
 if(['share','chat-invite','share-resource'].includes(command)){
  const base=location.href.split('#')[0];
  const url=command==='share-resource'?base+'#read/'+id:command==='chat-invite'&&chatState?base+'#chat/'+chatState.roomId:location.href;
  try{await navigator.clipboard.writeText(url);toast('Link copied.')}catch{
   modal('Share this link',`<input style="width:100%" readonly value="${esc(url)}">`);
   dialog.querySelector('input').select();
  }
 }
 if(command==='encourage'){const reactions=new Set(local('reactions',[]));if(reactions.has(id)){reactions.delete(id);button.textContent='This encouraged me'}else{reactions.add(id);button.textContent='Encouragement recorded';toast('Saved to your reactions on this device.')}put('reactions',[...reactions])}
 if(command==='start-goals')startGoalPlan();
 if(command==='complete-reading')completeReading(Number(id));
 if(command==='goal-fanfare')goalFanfare(button);
 if(command==='timer')startTimer(button);
 if(command==='reset')resetTimer();
 if(command==='create-room')createRoom();
 if(command==='calendar')calendar(id);
});
document.addEventListener('keydown',e=>{if(e.key==='/'&&!dialog.open&&!e.ctrlKey&&!e.metaKey&&!e.target.matches('input,textarea,select,[contenteditable]')){e.preventDefault();$('.search input').focus()}if(e.key==='Escape')document.body.classList.remove('menu')});
function recordPageOpen(){
 if(['admin','review','office','me','team','join'].includes(currentRoute))return;
 fetch('/api/view',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({route:currentRoute}),keepalive:true}).catch(()=>{});
}
window.addEventListener('hashchange',()=>{if(dialog.open)dialog.close();render();recordPageOpen();main.focus({preventScroll:true})});
render();recordPageOpen();
Promise.all([refreshLibrary(),refreshRooms()]).then(()=>{refreshPrayerMixer();if(['home','library','saved','schedule','prayer','groups','room','read','authors','author','plan','book'].includes(currentRoute))render();else if(currentRoute==='meditation'&&$('#meditation-media-tabs [aria-pressed=true]')?.dataset.meditationMedia==='audio'&&!$('#meditation-media audio'))showMeditationMedia('audio')});
