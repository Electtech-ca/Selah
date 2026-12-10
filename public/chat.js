const chatReactions=['❤️','🙏','🙌','😂','✨','👍','🎶','🔥'];
const chatMarks={Community:'✦','Bible study':'✧',Prayer:'♡',Music:'♫'};
const chatArt={
 amen:{art:'🙌',label:'Amen!',tone:'amber'},
 peace:{art:'🕊️',label:'Peace be with you',tone:'mint'},
 joy:{art:'🌻',label:'Choose joy',tone:'amber'},
 grace:{art:'💜',label:'Grace upon grace',tone:'lilac'},
 worship:{art:'🎶',label:'Let’s worship',tone:'rose'},
 praying:{art:'🙏',label:'Praying for you',tone:'mint'},
 'coffee-study':{art:'☕ 📖',label:'Just one more chapter',line:'The coffee said it was a good idea.',tone:'amber'},
 'psalm-playlist':{art:'🎧 🎵',label:'When a Psalm comes on',line:'Me: This is my song.',tone:'lilac'},
 'group-chat-amen':{art:'💬 🙌',label:'The prayer chat',line:'One “amen” starts a whole chorus.',tone:'rose'}
};
const chatFileAccept='.jpg,.jpeg,.png,.gif,.webp,.mp3,.wav,.ogg,.m4a,.mp4,.webm,.pdf,.docx,.xlsx,.pptx,.csv,.txt';
let chatState;
let chatClient;

function chatIdentity(){
 if(chatClient)return chatClient;
 chatClient=local('chat-client','');
 if(!/^[a-f0-9]{48}$/.test(chatClient)){
  chatClient=Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,'0')).join('');
  put('chat-client',chatClient);
 }
 return chatClient;
}
async function chatRequest(path,data,signal){
 const headers={'X-Chat-Client':chatIdentity()};
 if(data)headers['Content-Type']='application/json';
 const response=await fetch('/api/chat/'+path,{headers,signal,method:data?'POST':'GET',body:data?JSON.stringify(data):undefined});
 const result=await response.json();
 if(!response.ok)throw Error(result.error||'The chat could not connect.');
 return result;
}
function closeChat(){
 if(!chatState)return;
 chatState.controller.abort();
 clearInterval(chatState.clock);
 chatState=null;
}
function renderChat(roomId='commons'){
 const state={roomId,controller:new AbortController(),rooms:[],posts:new Map(),draft:{},older:false};
 chatState=state;
 main.innerHTML=`<section class="chat-page">
  <div class="chat-title"><div><span class="eyebrow">${icon('sparkle')} SELAH COMMUNITY</span><h1>Group Chat</h1><p class="muted">Good conversations, shared faith, and a little joy.</p></div>${action('New group','new-chat','primary','users')}</div>
  <div class="chat-shell">
   <aside class="chat-groups" aria-label="Chat groups"><div class="chat-side-heading"><h2>Groups</h2><span id="chat-group-count" class="meta"></span></div><div id="chat-groups-list">${empty('Loading groups…')}</div></aside>
   <section class="chat-center" aria-label="Group conversation">
    <header class="chat-room-header"><span class="chat-room-icon" id="chat-room-icon" aria-hidden="true">✦</span><div><h2 id="chat-room-name">Group conversation</h2><p class="meta" id="chat-room-category" role="status">Connecting…</p></div><button type="button" class="icon-btn chat-mobile-info" id="chat-mobile-info" aria-label="Group details">${icon('users')}</button>${action('Invite','chat-invite','secondary','right')}</header>
    <div class="chat-history" id="chat-history" tabindex="0" aria-label="Message history"><button type="button" class="pill" id="chat-older" hidden>Load earlier messages</button><div id="chat-posts" role="log" aria-live="polite" aria-relevant="additions"></div><div id="chat-empty" class="chat-empty"><span aria-hidden="true">✦</span><h3>Start a conversation</h3><p class="muted">Say hello, share a song, or send a little encouragement.</p></div></div>
    <form id="chat-compose" class="chat-compose">
     <div id="chat-draft-assets" class="chat-draft-assets" hidden></div>
     <label class="chat-author">Posting as <input name="author" aria-label="Display name" required maxlength="55" value="${esc(profile||local('chat-name','Guest Explorer'))}"></label>
     <div class="chat-input"><textarea name="body" maxlength="3000" rows="2" aria-label="Message" placeholder="Write a message…"></textarea></div>
     <div class="chat-tools">
      <label class="chat-tool" tabindex="0">${icon('attachment')}<span>Attach</span><input name="file" type="file" tabindex="-1" aria-label="Attach a file" accept="${chatFileAccept}"></label>
      <button class="chat-tool" type="button" data-chat-picker="emoji" aria-label="Add emoji">${icon('smile')}<span>Emoji</span></button>
      <button class="chat-tool" type="button" data-chat-picker="stickers" aria-label="Stickers and comics">${icon('sticker')}<span>Stickers</span></button>
      <button class="chat-tool" type="button" data-chat-picker="music" aria-label="Share audio">${icon('music')}<span>Audio</span></button>
      <button class="btn primary chat-send" type="submit">${icon('send')} Send</button>
     </div>
     <p class="chat-visibility meta">Messages and files are visible to anyone with access to this preview.</p>
    </form>
   </section>
   <aside class="chat-details" aria-label="About this group"><div class="chat-side-heading"><h2>About the group</h2></div><p class="muted" id="chat-description"></p><div class="chat-side-heading chat-shared-heading"><h2>Shared in chat</h2></div><div id="chat-shared" class="chat-shared"><p class="meta">Shared files and audio will appear here.</p></div></aside>
  </div>
 </section>`;
 state.history=$('#chat-history');
 state.list=$('#chat-posts');
 state.empty=$('#chat-empty');
 state.form=$('#chat-compose');
 state.olderButton=$('#chat-older');
 state.groupList=$('#chat-groups-list');
 state.status=$('#chat-room-category');
 state.form.onsubmit=e=>sendChat(e,state);
 state.form.elements.file.onchange=e=>setChatFile(state,e.target.files[0]);
 state.form.querySelector('.chat-tool').onkeydown=e=>{
  if(e.key==='Enter'||e.key===' '){e.preventDefault();state.form.elements.file.click()}
 };
 state.form.elements.body.onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();state.form.requestSubmit()}
 };
 state.form.querySelectorAll('[data-chat-picker]').forEach(button=>button.onclick=()=>chatPicker(state,button.dataset.chatPicker));
 state.form.ondragover=e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();state.form.classList.add('dragging')}};
 state.form.ondragleave=e=>{if(!state.form.contains(e.relatedTarget))state.form.classList.remove('dragging')};
 state.form.ondrop=e=>{
  e.preventDefault();state.form.classList.remove('dragging');
  if(e.dataTransfer.files.length){if(e.dataTransfer.files.length>1)toast('Attach one file per message.');setChatFile(state,e.dataTransfer.files[0])}
 };
 state.olderButton.onclick=()=>loadChatPosts(state,true);
 $('#chat-mobile-info').onclick=()=>modal('About the group',`<p class="muted">${esc(state.room?.description||'')}</p><div class="chat-shared-heading"><h3>Shared in chat</h3><div class="chat-shared">${chatShared(state)}</div></div>`);
 loadChatRooms(state);
 loadChatPosts(state);
 state.clock=setInterval(()=>{
  loadChatPosts(state);
  if(!state.nextRoomCheck||Date.now()>state.nextRoomCheck)loadChatRooms(state);
 },2000);
}
async function loadChatRooms(state){
 state.nextRoomCheck=Date.now()+10000;
 try{
  const rooms=await chatRequest('rooms',undefined,state.controller.signal);
  if(chatState!==state)return;
  const signature=JSON.stringify(rooms);
  if(signature===state.roomSignature)return;
  state.roomSignature=signature;
  state.rooms=rooms;
  state.room=rooms.find(room=>room.id===state.roomId);
  state.groupList.innerHTML=rooms.map(room=>`<a class="chat-group ${room.id===state.roomId?'current':''}" href="#chat/${room.id}" ${room.id===state.roomId?'aria-current="page"':''}><span class="chat-group-mark" data-category="${esc(room.category)}" aria-hidden="true">${chatMarks[room.category]||'✦'}</span><span><b>${esc(room.name)}</b><small>${esc(room.category)}</small></span></a>`).join('');
  const selected=state.groupList.querySelector('.current');
  if(selected&&state.groupList.scrollWidth>state.groupList.clientWidth){
   state.groupList.scrollLeft=selected.offsetLeft-state.groupList.offsetLeft-(state.groupList.clientWidth-selected.offsetWidth)/2;
  }
  $('#chat-group-count').textContent=String(rooms.length);
  $('#chat-room-name').textContent=state.room?.name||'Group unavailable';
  $('#chat-room-icon').textContent=chatMarks[state.room?.category]||'✦';
  $('#chat-description').textContent=state.room?.description||'Choose a group from the list.';
  if(state.room&&state.connected)state.status.textContent=state.room.category+' · Live chat';
 }catch(error){if(chatState===state&&!state.rooms.length)state.groupList.innerHTML=empty('Groups are unavailable. Retrying…')}
}
async function loadChatPosts(state,older=false){
 if(state.loading){state.pending=!older;return}
 state.loading=true;
 state.olderButton.disabled=true;
 const earliest=state.posts.keys().next().value;
 const path='rooms/'+encodeURIComponent(state.roomId)+(older&&earliest?'?before='+earliest:'');
 try{
  const result=await chatRequest(path,undefined,state.controller.signal);
  if(chatState!==state)return;
  for(const id of result.removed||[]){
   state.posts.delete(id);
   state.list.querySelector(`[data-post="${id}"]`)?.remove();
  }
  state.connected=true;
  state.status.textContent=(state.room?state.room.category+' · ':'')+'Live chat';
  const distance=state.history.scrollHeight-state.history.scrollTop-state.history.clientHeight;
  const height=state.history.scrollHeight;
  if(!state.posts.size||older)state.older=result.older;
  const firstIncoming=result.posts[0]?.id;
  const lastLoaded=[...state.posts.keys()].at(-1);
  if(!older&&lastLoaded&&firstIncoming>lastLoaded){
   state.posts.clear();state.list.replaceChildren();state.older=result.older;
  }
  const earlier=document.createDocumentFragment();
  for(const post of result.posts){
   const previous=state.posts.get(post.id);
   if(previous){
    if(JSON.stringify(previous.reactions)!==JSON.stringify(post.reactions)){
     state.list.querySelector(`[data-post="${post.id}"] .chat-reactions`).innerHTML=chatReactionButtons(post);
     previous.reactions=post.reactions;
    }
    continue;
   }
   state.posts.set(post.id,post);
   const article=document.createElement('article');
   article.className='chat-post'+(post.mine?' mine':'');
   article.dataset.post=post.id;
   article.innerHTML=chatPost(post);
   if(older)earlier.append(article);
   else state.list.append(article);
  }
  if(older){
   state.list.prepend(earlier);
   state.posts=new Map([...state.posts].sort((a,b)=>a[0]-b[0]));
  }
  state.empty.hidden=state.posts.size>0;
  state.olderButton.hidden=!state.older;
  $('#chat-shared').innerHTML=chatShared(state);
  if(older)state.history.scrollTop+=state.history.scrollHeight-height;
  else if(distance<100||state.scrollLatest){state.history.scrollTop=state.history.scrollHeight;state.scrollLatest=false}
 }catch(error){
  if(chatState===state){
   state.connected=false;
   state.status.textContent=error.message==='Group not found.'?'Group not found':'Reconnecting…';
   if(error.message==='Group not found.'){state.posts.clear();state.list.replaceChildren();state.empty.hidden=false;state.olderButton.hidden=true;$('#chat-shared').innerHTML=chatShared(state)}

  }
 }finally{
  state.loading=false;
  state.olderButton.disabled=false;
  if(state.pending&&chatState===state){state.pending=false;loadChatPosts(state)}
 }
}
function chatPost(post){
 const date=new Date(post.created);
 const video=(post.body.match(/https?:\/\/[^\s<>]+/g)||[]).map(link=>youtubeIdFromLink(link.replace(/[.,)\]]+$/,''))).find(Boolean);
 return `<span class="chat-post-avatar" aria-hidden="true">${esc(post.author.trim().slice(0,1).toUpperCase())}</span><div class="chat-post-content">
  <div class="chat-meta"><b>${esc(post.author)}</b><time datetime="${esc(post.created)}" title="${esc(time(post.created))}">${esc(date.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}))}</time></div>
  <div class="chat-bubble">
   ${post.reply_author?`<button type="button" class="chat-quoted" data-chat-jump="${post.reply_to}"><b>${esc(post.reply_author)}</b><span>${esc(post.reply_body||'Shared item')}</span></button>`:''}
   ${post.body?`<p class="chat-text">${esc(post.body)}</p>`:''}${video?youtubeCard(video,'YouTube shared by '+post.author):''}
   ${post.sticker?chatSticker(post.sticker):''}
   ${post.filename?chatFile(post):''}
   ${post.track?chatTrack(post.track):''}
  </div>
  <div class="chat-message-actions"><div class="chat-reactions">${chatReactionButtons(post)}</div><button class="chat-action" type="button" data-chat-react="${post.id}" aria-label="React to ${esc(post.author)}’s message">${icon('smile')}</button><button class="chat-action" type="button" data-chat-reply="${post.id}" aria-label="Reply to ${esc(post.author)}">${icon('reply')}</button></div>
 </div>`;
}
function chatReactionButtons(post){
 return post.reactions.map(reaction=>`<button class="chat-reaction ${reaction.mine?'active':''}" type="button" data-chat-toggle="${post.id}" data-emoji="${esc(reaction.emoji)}" aria-pressed="${reaction.mine}" aria-label="${esc(reaction.emoji)} ${reaction.count} reactions">${esc(reaction.emoji)} <span>${reaction.count}</span></button>`).join('');
}
function chatSticker(id){
 const art=chatArt[id];
 if(!art)return '';
 return `<div class="chat-art ${art.tone} ${art.line?'comic':''}"><span class="chat-art-image" aria-hidden="true">${art.art}</span><strong>${art.label}</strong>${art.line?`<small>${art.line}</small>`:''}</div>`;
}
function chatFile(post){
 const url='/chat-file/'+post.id;
 const mime=post.mime||'';
 let preview='';
 if(mime.startsWith('image/'))preview=`<a href="${url}" target="_blank" rel="noopener"><img class="chat-media" src="${url}" alt="${esc(post.filename)}" loading="lazy"></a>`;
 if(mime.startsWith('video/'))preview=`<video class="chat-media" src="${url}" controls playsinline preload="metadata" aria-label="${esc(post.filename)}"></video>`;
 if(mime.startsWith('audio/'))preview=`<audio class="chat-audio" src="${url}" controls preload="none" aria-label="${esc(post.filename)}"></audio>`;
 return `<div class="chat-file">${preview}<a class="chat-file-link" href="${url}" download="${esc(post.filename)}">${icon(mime.startsWith('audio/')?'music':'attachment')}<span>${esc(post.filename)}</span><span class="chat-download">${icon('download')}<span class="sr-only">Download file</span></span></a></div>`;
}
function chatTracks(){
 return library.filter(item=>item.kind==='Audio'&&item.mime);
}
function chatTrack(id){
 const track=chatTracks().find(item=>item.id===id);
 if(!track)return `<a class="chat-file-link" href="#read/${id}">${icon('music')} Open shared audio</a>`;
 const source='/media/'+track.id;
 return `<div class="chat-track"><a class="chat-file-link" href="#read/${track.id}">${icon('music')}<span><b>${esc(track.title)}</b><small>${esc(track.author)}</small></span></a><audio class="chat-audio" src="${source}" controls preload="none" aria-label="${esc(track.title)}"></audio></div>`;
}
function chatShared(state){
 const shared=[...state.posts.values()].filter(p=>p.filename||p.track).reverse().slice(0,10);
 return shared.map(post=>`<button type="button" class="chat-shared-item" data-chat-jump="${post.id}">${icon(post.track?'music':'attachment')}<span>${esc(post.filename||chatTracks().find(t=>t.id===post.track)?.title||'Shared audio')}</span></button>`).join('')||'<p class="meta">Shared files and audio will appear here.</p>';
}
function chatDraft(state){
 const draft=state.draft;
 const items=[
  draft.reply&&['reply','Replying to '+draft.reply.author],
  draft.file&&['file',draft.file.name],
  draft.sticker&&['sticker',chatArt[draft.sticker].label],
  draft.track&&['track',chatTracks().find(t=>t.id===draft.track)?.title||'Audio'],
 ].filter(Boolean);
 const tray=$('#chat-draft-assets');
 tray.hidden=!items.length;
 tray.innerHTML=items.map(([name,label])=>`<span class="chat-draft-chip"><span>${esc(label)}</span><button type="button" data-chat-remove="${name}" aria-label="Remove ${name}">${icon('close')}</button></span>`).join('');
}
function setChatFile(state,file){
 if(!file||state.saving)return;
 if(file.size>12*1024*1024){state.form.elements.file.value='';toast('Choose a file up to 12 MB.');return}
 if(!chatFileAccept.split(',').includes('.'+file.name.split('.').at(-1).toLowerCase())){
  state.form.elements.file.value='';toast('Choose a supported image, audio, video, or document.');return;
 }
 state.draft.file=file;
 chatDraft(state);
}
function chatPicker(state,tab,post){
 if(chatState!==state||state.saving)return;
 const emoji=tab==='emoji'||tab==='reactions';
 let content;
 if(emoji){
  const choices=tab==='reactions'?chatReactions:[...chatReactions,'😊','😄','🥹','🤍','🕊️','🌿','🌻','💜','🎉','🤝','📖','☕','😇','💬','😂','💫'].filter((value,index,list)=>list.indexOf(value)===index);
  content=`<div class="chat-emoji-grid">${choices.map(value=>`<button type="button" data-chat-choice="${value}" ${post?`aria-pressed="${post.reactions.some(item=>item.emoji===value&&item.mine)}"`:''}>${value}</button>`).join('')}</div>`;
 }else if(tab==='music'){
  content=`<p class="muted chat-picker-note">Share a group-playable track from the library, or use Attach to send your own audio file.</p><div class="chat-track-picker">${chatTracks().map(item=>`<button type="button" class="chat-file-link" data-chat-choice="${item.id}">${icon('music')}<span><b>${esc(item.title)}</b><small>${esc(item.author)}</small></span></button>`).join('')}</div>`;
 }else{
  content=`<div class="chat-picker-tabs" aria-label="Sticker types"><button type="button" class="pill ${tab==='stickers'?'active':''}" data-art-tab="stickers" aria-pressed="${tab==='stickers'}">Stickers</button><button type="button" class="pill ${tab==='comics'?'active':''}" data-art-tab="comics" aria-pressed="${tab==='comics'}">Comics</button></div><div class="chat-art-picker">${Object.entries(chatArt).filter(([,item])=>Boolean(item.line)===(tab==='comics')).map(([id])=>`<button type="button" data-chat-choice="${id}">${chatSticker(id)}</button>`).join('')}</div>`;
 }
 const heading={emoji:'Add an emoji',reactions:'React to message',music:'Share audio',stickers:'Stickers & comics',comics:'Stickers & comics'};
 modal(heading[tab],content);
 dialog.querySelectorAll('[data-art-tab]').forEach(button=>button.onclick=()=>chatPicker(state,button.dataset.artTab));
 dialog.querySelectorAll('[data-chat-choice]').forEach(button=>button.onclick=()=>{
  const choice=button.dataset.chatChoice;
  dialog.close();
  if(post){toggleChatReaction(state,post.id,choice);return}
  if(tab==='emoji'){
   const textarea=state.form.elements.body;
   if(textarea.value.length+choice.length-(textarea.selectionEnd-textarea.selectionStart)<=textarea.maxLength)textarea.setRangeText(choice,textarea.selectionStart,textarea.selectionEnd,'end');
  }else if(tab==='music')state.draft.track=choice;
  else state.draft.sticker=choice;
  chatDraft(state);
  state.form.elements.body.focus();
 });
}
async function sendChat(event,state){
 event.preventDefault();
 if(state.saving)return;
 const form=state.form;
 const data={
  author:form.elements.author.value.trim(),body:form.elements.body.value.trim(),
  reply_to:state.draft.reply?.id??null,sticker:state.draft.sticker||'',track:state.draft.track||''
 };
 const file=state.draft.file;
 if(!data.body&&!data.sticker&&!data.track&&!file){toast('Write a message or add something to share.');form.elements.body.focus();return}
 const signature=JSON.stringify(data);
 if(signature!==state.sentSignature||file!==state.sentFile){
  state.sentSignature=signature;state.sentFile=file;
  state.nonce=crypto.randomUUID();
 }
 data.nonce=state.nonce;
 state.saving=true;
 const submit=form.querySelector('[type=submit]');
 for(const control of form.elements)control.disabled=true;
 submit.textContent='Sending…';
 try{
  if(file){
   data.filename=file.name;
   data.file=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.onerror=()=>reject(Error('The file could not be read.'));
    reader.readAsDataURL(file);
   });
  }
  await chatRequest('rooms/'+state.roomId+'/posts',data,state.controller.signal);
  if(chatState!==state)return;
  put('chat-name',data.author);
  state.draft={};
  state.sentSignature=null;
  form.elements.body.value='';
  form.elements.file.value='';
  chatDraft(state);
  state.scrollLatest=true;
  loadChatPosts(state);
 }catch(error){if(chatState===state)toast(error.message)}
 finally{
  state.saving=false;
  for(const control of form.elements)control.disabled=false;
  submit.innerHTML=icon('send')+' Send';
 }
}
async function toggleChatReaction(state,id,emoji){
 const post=state.posts.get(id);
 if(!post||state.reacting)return;
 state.reacting=true;
 try{
  const result=await chatRequest('rooms/'+state.roomId+'/reactions',{
   post:id,emoji,active:!post.reactions.some(item=>item.emoji===emoji&&item.mine)
  },state.controller.signal);
  if(chatState===state){
   post.reactions=result.reactions;
   const reactionList=state.list.querySelector(`[data-post="${id}"] .chat-reactions`);
   if(reactionList)reactionList.innerHTML=chatReactionButtons(post);
   loadChatPosts(state);
  }
 }catch(error){if(chatState===state)toast(error.message)}
 finally{state.reacting=false}
}
function newChatGroup(){
 modal('Create a group',`<form class="grid-form">${field('Group name',input('name','e.g. Wednesday Scripture Club',55))}${field('Category',select('category',Object.keys(chatMarks)))}${field('Description','<textarea name="description" maxlength="240" placeholder="What would you like to talk about?"></textarea>')}<p class="meta">Anyone who can access this preview can find and join the group.</p><div><button class="btn primary">Create group</button></div></form>`,async event=>{
  event.preventDefault();
  const form=event.currentTarget;
  const button=form.querySelector('button');
  button.disabled=true;
  try{
   const result=await chatRequest('rooms',Object.fromEntries(new FormData(form)));
   dialog.close();
   location.hash='chat/'+result.id;
  }catch(error){toast(error.message)}
  finally{button.disabled=false}
 });
}
document.addEventListener('click',event=>{
 const state=chatState;
 if(!state)return;
 const button=event.target.closest('[data-chat-reply],[data-chat-react],[data-chat-toggle],[data-chat-remove],[data-chat-jump]');
 if(!button)return;
 if(button.dataset.chatJump){
  const target=state.list.querySelector(`[data-post="${button.dataset.chatJump}"]`);
  if(target){
   if(dialog.open)dialog.close();
   target.scrollIntoView({block:'center'});
   target.classList.add('chat-highlight');
   setTimeout(()=>target.classList.remove('chat-highlight'),1400);
  }else toast('Load earlier messages to find the original post.');
  return;
 }
 if(button.dataset.chatToggle){toggleChatReaction(state,Number(button.dataset.chatToggle),button.dataset.emoji);return}
 if(button.dataset.chatReact){chatPicker(state,'reactions',state.posts.get(Number(button.dataset.chatReact)));return}
 if(state.saving)return;
 if(button.dataset.chatReply){
  state.draft.reply=state.posts.get(Number(button.dataset.chatReply));
  state.form.elements.body.focus();
 }
 if(button.dataset.chatRemove){
  if(button.dataset.chatRemove==='file')state.form.elements.file.value='';
  delete state.draft[button.dataset.chatRemove];
 }
 chatDraft(state);
});
