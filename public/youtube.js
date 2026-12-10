const youtubeIdPattern=/^[A-Za-z0-9_-]{11}$/;
function youtubeIdFromLink(input){
 try{
  const url=new URL(input.trim());
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.port)return '';
  const host=url.hostname.toLowerCase(), parts=url.pathname.split('/').filter(Boolean);
  let id;
  if(host==='youtu.be'&&parts.length===1)id=parts[0];
  if(['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com','youtube-nocookie.com'].includes(host)){
   if(url.pathname==='/watch')id=url.searchParams.get('v');
   else if(parts.length===2&&['embed','shorts','live'].includes(parts[0]))id=parts[1];
  }
  return youtubeIdPattern.test(id||'')?id:'';
 }catch{return ''}
}
function youtubeWatchUrl(id){return 'https://www.youtube.com/watch?v='+id}
function youtubeCard(id,label='YouTube video'){
 if(!youtubeIdPattern.test(id||''))return '';
 return `<div class="youtube-card"><div class="youtube-stage"><button type="button" class="youtube-play" data-youtube-id="${id}" data-youtube-title="${esc(label)}">${icon('video')} <span>Load YouTube video</span></button></div><div class="youtube-caption"><span>Loads from YouTube when selected.</span><a class="text-link" href="${youtubeWatchUrl(id)}" target="_blank" rel="noopener noreferrer">Watch on YouTube ${icon('right')}</a></div></div>`;
}
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-youtube-id]');
 if(!button||!youtubeIdPattern.test(button.dataset.youtubeId))return;
 const panel=button.closest('.youtube-card');
 const frame=document.createElement('iframe');
 frame.title=button.dataset.youtubeTitle;
 frame.src='https://www.youtube-nocookie.com/embed/'+button.dataset.youtubeId+'?rel=0';
 frame.referrerPolicy='strict-origin-when-cross-origin';
 frame.allow='encrypted-media; picture-in-picture; fullscreen';
 frame.allowFullscreen=true;
 if(typeof stopNarration==='function')stopNarration();
 if(typeof prayerMixer!=='undefined'&&prayerMixer?.running)clearPrayerPlayback(prayerMixer,'Paused while video plays.');
 document.querySelectorAll('audio,video').forEach(player=>player.pause());
 panel.querySelector('.youtube-stage').replaceChildren(frame);
 frame.focus();
});
function videoFields(id=''){
 return `<div class="youtube-fields" hidden>${field('YouTube video link',`<input name="youtube" type="url" maxlength="600" placeholder="https://www.youtube.com/watch?v=…" value="${id?esc(youtubeWatchUrl(id)):''}">`)}<p class="meta">Paste a single YouTube video link or upload a video file.</p></div>`;
}
function configureVideoField(form){
 const video=form.elements.kind.value==='Video';
 const group=form.querySelector('.youtube-fields');
 group.hidden=!video;
 form.elements.youtube.disabled=!video;
}
function mediaYoutubeId(form){
 const value=form.elements.kind.value==='Video'?form.elements.youtube.value.trim():'';
 if(!value)return '';
 const id=youtubeIdFromLink(value);
 if(!id)throw Error('Enter a YouTube video link.');
 if(form.elements.media.files.length)throw Error('Choose either a YouTube link or a video file.');
 return id;
}
