const prayerBackgrounds=[
 ['none','Silence'],['rain','Soft rain'],['ocean','Ocean waves'],['instrumental','Soft instrumental'],['local','My background recording']
];
const prayerMixerFiles={};
let prayerMixer;
const prayerVolume=value=>Math.min(100,Math.max(0,Number(value)||0));

function prayerMixerMarkup(){
 return '<section class="box stack prayer-mixer" id="prayer-mixer" aria-label="Prayer sound mixer"></section>';
}
function mountPrayerMixer(){
 const host=$('#prayer-mixer');
 if(!host)return;
 const settings={background:'none',voice:'none',backgroundVolume:35,voiceVolume:75,repeat:false,...local('prayer-mix',{})};
 const state={host,settings,channels:{},running:false,attempt:0,failures:0};
 prayerMixer=state;
 host.innerHTML=`<div class="row space wrap"><div><h2>Prayer sound mixer</h2><p class="muted">Play either layer on its own or blend them at your preferred volume.</p></div><span class="tile" aria-hidden="true">${icon('audio')}</span></div>
  <div class="prayer-mixer-layers">
   <div class="prayer-mixer-layer"><h3>Background</h3>${field('Background sound','<select name="mix-background"></select>')}
   ${field('Background volume','<input type="range" name="mix-background-volume" min="0" max="100">')}
   ${field('Choose your own background','<input type="file" name="mix-background-file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac">')}<div data-mix-file-info="background" class="row wrap"></div></div>
   <div class="prayer-mixer-layer"><h3>Prayer voice</h3>${field('Voice layer','<select name="mix-voice"></select>')}
   ${field('Voice volume','<input type="range" name="mix-voice-volume" min="0" max="100">')}
   ${field('Add a prayer recording','<input type="file" name="mix-voice-file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac">')}<div data-mix-file-info="voice" class="row wrap"></div>
   <p class="meta">Use a recording of prayer in tongues or another spoken prayer. Your file stays in this tab.</p>
   <label class="row prayer-repeat"><input type="checkbox" name="mix-repeat"> Repeat prayer voice</label></div>
  </div>
  <div class="row wrap"><button class="btn primary" type="button" id="prayer-mix-toggle">${icon('music')} Play mix</button><button type="button" class="btn secondary" id="prayer-mix-stop">Stop</button><span class="meta" role="status" id="prayer-mix-status"></span></div>`;
 for(const key of ['background','voice']){
  const player=new Audio();
  player.preload='none';
  player.loop=key==='background'||Boolean(settings.repeat);
  state.channels[key]={player,select:host.querySelector(`[name="mix-${key}"]`)};
  const channel=state.channels[key];
  const volume=host.querySelector(`[name="mix-${key}-volume"]`);
  volume.value=prayerVolume(settings[key+'Volume']);
  volume.oninput=()=>{
   settings[key+'Volume']=Number(volume.value);
   updatePrayerVolume(state,key);
   savePrayerSettings(state);
  };
  channel.select.onchange=()=>{
   settings[key]=channel.select.value;
   switchPrayerSource(state,key);
   savePrayerSettings(state);
  };
  host.querySelector(`[name="mix-${key}-file"]`).onchange=event=>{
   const file=event.currentTarget.files[0];
   event.currentTarget.value='';
   if(file)choosePrayerFile(state,key,file);
  };
  player.onended=()=>{if(state.running&&!activePrayerChannels(state).length)clearPrayerPlayback(state,'Playback ended.')};
 }
 const repeat=host.querySelector('[name=mix-repeat]');
 repeat.checked=Boolean(settings.repeat);
 repeat.onchange=()=>{settings.repeat=repeat.checked;state.channels.voice.player.loop=repeat.checked;savePrayerSettings(state)};
 $('#prayer-mix-toggle').onclick=()=>state.running?clearPrayerPlayback(state,'Paused.'):playPrayerMix(state);
 $('#prayer-mix-stop').onclick=()=>stopPrayerMix();
 host.onclick=event=>{
  const remove=event.target.closest('[data-mix-remove]');
  if(remove)removePrayerFile(state,remove.dataset.mixRemove);
 };
 refreshPrayerMixer();
}
function savePrayerSettings(state){
 put('prayer-mix',state.settings);
}
function refreshPrayerMixer(){
 const state=prayerMixer;
 if(!state?.host.isConnected)return;
 const voiceChoices=[['none','No prayer voice'],...library.filter(item=>item.kind==='Audio'&&item.mime&&item.theme==='Prayer')
  .map(item=>[item.id,item.title]),['local','My prayer recording']];
 for(const [key,choices] of [['background',prayerBackgrounds],['voice',voiceChoices]]){
  const channel=state.channels[key];
  channel.select.innerHTML=choices.map(([value,label])=>`<option value="${esc(value)}" ${value==='local'&&!prayerMixerFiles[key]?'disabled':''}>${esc(label)}</option>`).join('');
  const choice=choices.some(([value])=>value===state.settings[key])&&(state.settings[key]!=='local'||prayerMixerFiles[key])?state.settings[key]:'none';
  channel.select.value=choice;
  const file=prayerMixerFiles[key];
  state.host.querySelector(`[data-mix-file-info="${key}"]`).innerHTML=file?`<span class="meta">${esc(file.name)}</span><button type="button" class="text-link" data-mix-remove="${key}">Remove file</button>`:'';
  switchPrayerSource(state,key);
 }
}
function prayerSource(key,choice){
 if(choice==='none')return '';
 if(choice==='local')return prayerMixerFiles[key]?.url||'';
 return key==='background'?'/sounds/'+choice+'.mp3':'/media/'+choice;
}
function choosePrayerFile(state,key,file){
 if(!file.size||(!file.type.startsWith('audio/')&&!/\.(mp3|m4a|wav|ogg|flac|aac|opus|webm)$/i.test(file.name))){
  toast('Choose an audio recording.');
  return;
 }
 const old=prayerMixerFiles[key];
 prayerMixerFiles[key]={url:URL.createObjectURL(file),name:file.name};
 state.settings[key]='local';
 savePrayerSettings(state);
 refreshPrayerMixer();
 if(old)URL.revokeObjectURL(old.url);
}
function removePrayerFile(state,key){
 const old=prayerMixerFiles[key];
 delete prayerMixerFiles[key];
 state.settings[key]='none';
 savePrayerSettings(state);
 refreshPrayerMixer();
 if(old)URL.revokeObjectURL(old.url);
}
function switchPrayerSource(state,key){
 const channel=state.channels[key],url=prayerSource(key,channel.select.value);
 if(channel.url===url)return;
 channel.url=url;
 channel.player.pause();
 if(url)channel.player.src=url;
 else{channel.player.removeAttribute('src');channel.player.load()}
 if(state.running){
  if(url)playPrayerChannel(state,channel,state.attempt);
  else if(!activePrayerChannels(state).length)clearPrayerPlayback(state,'Choose a background or prayer voice.');
 }
}
function activePrayerChannels(state){
 return Object.values(state.channels).filter(channel=>channel.url&&!channel.player.paused&&!channel.player.ended);
}
function updatePrayerVolume(state,key){
 const channel=state.channels[key], volume=prayerVolume(state.settings[key+'Volume'])/100;
 if(channel.gain)channel.gain.gain.setTargetAtTime(volume,state.context.currentTime,.015);
 else channel.player.volume=volume;
}
function setupPrayerAudio(state){
 const AudioEngine=window.AudioContext||window.webkitAudioContext;
 if(AudioEngine&&!state.context){
  try{
   state.context=new AudioEngine();
   for(const channel of Object.values(state.channels)){
    const source=state.context.createMediaElementSource(channel.player);
    channel.gain=state.context.createGain();
    source.connect(channel.gain).connect(state.context.destination);
   }
  }catch{}
 }
 for(const key of Object.keys(state.channels))updatePrayerVolume(state,key);
 if(state.context?.state==='suspended')state.context.resume().catch(()=>{});
}
async function playPrayerChannel(state,channel,attempt){
 const source=channel.url;
 try{await channel.player.play()}
 catch{
  if(state.running&&prayerMixer===state&&attempt===state.attempt&&source===channel.url){
   state.failures++;
   if(!activePrayerChannels(state).length&&Object.values(state.channels).every(item=>!item.url||item===channel||item.player.error)){
    clearPrayerPlayback(state,'This audio could not play. Try another recording.');
   }else state.host.querySelector('#prayer-mix-status').textContent='One layer could not play.';
  }
 }
}
async function playPrayerMix(state){
 const channels=Object.values(state.channels).filter(channel=>channel.url);
 if(!channels.length){state.host.querySelector('#prayer-mix-status').textContent='Choose a background or prayer voice first.';return}
 setupPrayerAudio(state);
 stopNarration();
 document.querySelectorAll('#meditation-media audio,#meditation-media video').forEach(player=>player.pause());
 document.querySelectorAll('#meditation-media iframe').forEach(frame=>{
  const id=new URL(frame.src).pathname.split('/').at(-1);
  const card=frame.closest('.youtube-card');
  if(card)card.outerHTML=youtubeCard(id,frame.title);
 });
 state.running=true;
 state.failures=0;
 const attempt=++state.attempt;
 state.host.querySelector('#prayer-mix-status').textContent='Starting audio…';
 state.host.querySelector('#prayer-mix-toggle').innerHTML=icon('music')+' Pause mix';
 await Promise.all(channels.map(channel=>playPrayerChannel(state,channel,attempt)));
 if(prayerMixer!==state||!state.running||attempt!==state.attempt)return;
 if(!activePrayerChannels(state).length)clearPrayerPlayback(state,'Audio could not play. Try another recording.');
 else if(!state.failures)state.host.querySelector('#prayer-mix-status').textContent='Playing.';
}
function clearPrayerPlayback(state,message){
 state.attempt++;
 state.running=false;
 for(const channel of Object.values(state.channels))channel.player.pause();
 state.host.querySelector('#prayer-mix-status').textContent=message;
 state.host.querySelector('#prayer-mix-toggle').innerHTML=icon('music')+' Play mix';
}
function stopPrayerMix(){
 if(!prayerMixer)return;
 clearPrayerPlayback(prayerMixer,'');
 for(const channel of Object.values(prayerMixer.channels))if(channel.player.readyState)channel.player.currentTime=0;
}
function closePrayerMixer(){
 if(!prayerMixer)return;
 stopPrayerMix();
 for(const channel of Object.values(prayerMixer.channels)){
  channel.player.onended=null;
  channel.player.removeAttribute('src');channel.player.load();
 }
 prayerMixer.context?.close().catch(()=>{});
 prayerMixer=null;
}
