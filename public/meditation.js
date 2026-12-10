const meditationSuggestions=[
 {book:'sl',chapter:46,first:10,last:10,theme:'Stillness',prompt:'Read slowly. What does this verse say about God? Name a burden you can entrust to him.'},
 {book:'sl',chapter:23,first:1,last:4,theme:'Comfort',prompt:'Notice how the Shepherd cares for his sheep. Where do you need his guidance or comfort today?'},
 {book:'mt',chapter:11,first:28,last:30,theme:'Rest',prompt:'Listen to Jesus’ invitation. What would it look like to bring a specific burden to him?'},
 {book:'fp',chapter:4,first:6,last:7,theme:'Peace',prompt:'Name a concern in prayer. Then take a moment to thank God for one thing.'},
 {book:'is',chapter:40,first:28,last:31,theme:'Renewal',prompt:'Notice the contrast between God’s strength and our weariness. Ask him for strength for the next step.'}
];
function loadBibleBooks(){
 biblePromise??=fetch('/bible.json').then(response=>{
  if(!response.ok)throw Error('Scripture could not be loaded.');
  return response.json();
 }).catch(error=>{biblePromise=null;throw error});
 return biblePromise;
}
function meditationPassage(books,selection){
 const book=books.find(item=>item.abbrev===selection?.book);
 if(!book)return null;
 const chapter=Number(selection.chapter);
 const verses=book.chapters[chapter-1];
 if(!verses)return null;
 const first=Number(selection.first??1),last=Number(selection.last??verses.length);
 if(!Number.isInteger(first)||!Number.isInteger(last)||first<1||last<first||last>verses.length)return null;
 return {book,chapter,first,last,verses:verses.slice(first-1,last)};
}
function meditationReference(passage){
 const bookName=passage.book.abbrev==='sl'?'Psalm':passage.book.name;
 return `${bookName} ${passage.chapter}:${passage.first}${passage.last===passage.first?'':'–'+passage.last}`;
}
function meditate(book,chapter){
 main.innerHTML=`<div class="meditation-hero"><div><span class="eyebrow">${icon('leaf')} SCRIPTURE & PRAYER</span><h1>Meditation</h1><p>Choose a passage, listen slowly, and make room for prayer.</p></div></div>
 <div class="meditation-grid"><div class="stack">
  <section class="box stack meditation-scripture"><div class="section-head"><div><h2>Choose your Scripture</h2><p class="meta">King James Version</p></div></div>
   <div id="meditation-suggestions" class="meditation-suggestions" aria-label="Suggested passages"></div>
   <details id="meditation-custom"><summary>Choose another Bible passage</summary><div id="meditation-picker" class="muted">Loading Scripture…</div></details>
   <div id="meditation-passage" aria-live="polite"><p class="muted">Loading Scripture…</p></div>
  </section>
  <section class="box stack"><h2>Private prayer journal</h2><p class="muted">Write what stood out or turn a thought from the passage into prayer. Your journal stays in this browser.</p>
  <form class="grid-form" id="journal">${field('Today’s reflection',`<textarea name="entry" maxlength="15000" placeholder="Write a reflection or prayer…">${esc(local('journal',''))}</textarea>`)}<div><button class="btn primary">Save reflection</button></div></form></section>
 </div><div class="stack meditation-tools">
  <section class="box meditation-timer stack"><div class="row space wrap"><h2>Quiet-time timer</h2>${icon('sparkle')}</div><div class="timer" id="timer" aria-label="Time remaining">05:00</div><div class="row wrap">${field('Quiet time',select('minutes',['2','5','10','15','20'],'5'))}${action('Start timer','timer','primary')}${action('Reset','reset')}</div></section>
  ${prayerMixerMarkup()}
  <section class="box stack"><div><h2>Guided audio & video</h2><p class="muted">Choose something to accompany your quiet time.</p></div><div id="meditation-media-tabs" class="filters"><button class="pill active" type="button" data-meditation-media="audio" aria-pressed="true">${icon('audio')} Audio</button><button class="pill" type="button" data-meditation-media="video" aria-pressed="false">${icon('video')} Video</button></div><div id="meditation-media" class="stack"></div></section>
 </div></div>`;
 $('#journal').onsubmit=event=>{event.preventDefault();put('journal',event.currentTarget.elements.entry.value);toast('Reflection saved on this device.')};
 $('[name=minutes]').onchange=()=>resetTimer();
 $('#meditation-media-tabs').onclick=event=>{
  const button=event.target.closest('[data-meditation-media]');
  if(button)showMeditationMedia(button.dataset.meditationMedia);
 };
 mountPrayerMixer();
 showMeditationMedia('audio');
 const host=$('#meditation-passage');
 loadBibleBooks().then(books=>{
  if(!host.isConnected)return;
  const suggested=meditationSuggestions.map(item=>({item,passage:meditationPassage(books,item)})).filter(item=>item.passage);
  const stored=local('meditation-passage',null);
  const choice=meditationPassage(books,book?{book,chapter}:stored)||suggested[0].passage;
  const picker=$('#meditation-picker');
  picker.innerHTML=`<form class="meditation-fields">${field('Book',`<select name="book">${books.map(item=>`<option value="${esc(item.abbrev)}">${esc(item.name)}</option>`).join('')}</select>`)}
   ${field('Chapter','<select name="chapter"></select>')}${field('Start verse','<select name="first"></select>')}${field('End verse','<select name="last"></select>')}
   <div><button class="btn primary">Use passage</button></div></form>`;
  const fields=picker.querySelector('form').elements;
  const numbered=(from,end)=>Array.from({length:end-from+1},(_,index)=>`<option>${from+index}</option>`).join('');
  const fillEnd=(first,length,last=first)=>{
   fields.last.innerHTML=numbered(first,length);
   fields.last.value=String(Math.max(first,Math.min(last,length)));
  };
  const fillVerses=(first=1,last=first)=>{
   const count=books.find(item=>item.abbrev===fields.book.value).chapters[Number(fields.chapter.value)-1].length;
   fields.first.innerHTML=numbered(1,count);fields.first.value=String(first);fillEnd(first,count,last);
  };
  const fillChapters=(n=1,first=1,last=first)=>{
   const count=books.find(item=>item.abbrev===fields.book.value).chapters.length;
   fields.chapter.innerHTML=numbered(1,count);fields.chapter.value=String(n);fillVerses(first,last);
  };
  fields.book.onchange=()=>fillChapters();
  fields.chapter.onchange=()=>fillVerses();
  fields.first.onchange=()=>fillEnd(Number(fields.first.value),fields.first.options.length,Number(fields.last.value));
  const display=passage=>{
   stopNarration();
   const selection={book:passage.book.abbrev,chapter:passage.chapter,first:passage.first,last:passage.last};
   put('meditation-passage',selection);
   fields.book.value=selection.book;
   fillChapters(selection.chapter,selection.first,selection.last);
   const reference=meditationReference(passage);
   const prompt=suggested.find(entry=>meditationReference(entry.passage)===reference)?.item.prompt;
   host.innerHTML=`<div class="meditation-verse"><div class="row space wrap"><h3>${esc(reference)}</h3><span class="meta">KJV</span></div><div class="reader-copy">${passage.verses.map((verse,i)=>`<p><sup>${passage.first+i}</sup>${esc(verse)}</p>`).join('')}</div></div>
    <p class="muted meditation-prompt">${esc(prompt||'Read the passage slowly. What word or phrase stays with you? Bring it into prayer.')}</p>
    <div class="row wrap">${action('Listen to this passage','speak','primary','audio')}${btn('Open in the Bible',`bible/${selection.book}/${selection.chapter}`,'secondary','book')}</div>`;
   $('#meditation-suggestions').querySelectorAll('button').forEach((button,index)=>{
    const active=meditationReference(suggested[index].passage)===reference;
    button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));
   });
  };
  $('#meditation-suggestions').innerHTML=suggested.map(({item,passage})=>`<button type="button" class="pill" aria-pressed="false"><strong>${item.theme}</strong><span>${esc(meditationReference(passage))}</span></button>`).join('');
  $('#meditation-suggestions').querySelectorAll('button').forEach((button,index)=>button.onclick=()=>display(suggested[index].passage));
  picker.querySelector('form').onsubmit=event=>{
   event.preventDefault();
   const passage=meditationPassage(books,Object.fromEntries(new FormData(event.currentTarget)));
   if(passage)display(passage);
  };
  display(choice);
 }).catch(()=>{if(host.isConnected){host.innerHTML='<p class="muted">Scripture could not be loaded.</p>'+action('Retry','reload');$('#meditation-picker').textContent='Scripture is temporarily unavailable.'}});
}
function showMeditationMedia(kind){
 const host=$('#meditation-media');
 if(!host)return;
 const active=$('#meditation-media-tabs');
 if(active.querySelector('[aria-pressed=true]')?.dataset.meditationMedia!==kind)stopNarration();
 active.querySelectorAll('button').forEach(button=>{
  const selected=button.dataset.meditationMedia===kind;
  button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected));
 });
 if(kind==='audio'){
  const audio=['presence','amazing-grace'].map(id=>library.find(item=>item.id===id&&item.kind==='Audio'&&item.mime)).filter(Boolean);
  host.innerHTML=audio.map(item=>`<div class="meditation-media-item"><a href="#read/${item.id}"><strong>${esc(item.title)}</strong></a><audio controls preload="none" src="/media/${item.id}" aria-label="${esc(item.title)}"></audio></div>`).join('')||'<p class="muted">Listen to your selected Scripture using the passage player.</p>';
 }else{
  const guide=library.find(item=>item.id==='seasons'&&item.kind==='Video');
  const savedVideo=local('meditation-video','');
  host.innerHTML=`${guide?`<div class="meditation-media-item"><a href="#read/${guide.id}"><strong>${esc(guide.title)}</strong></a>${guide.youtube_id?youtubeCard(guide.youtube_id,guide.title):`<video controls playsinline preload="none" poster="/field.jpg" src="/media/${guide.id}" aria-label="${esc(guide.title)}">${guide.sample?'<track kind="captions" src="/seasons.vtt" srclang="en" label="English">':''}</video>`}</div>`:''}
  <form class="grid-form" id="meditation-youtube">${field('Your YouTube video',`<input name="link" type="url" placeholder="Paste a YouTube video link" maxlength="600" value="${youtubeIdPattern.test(savedVideo)?esc(youtubeWatchUrl(savedVideo)):''}" required>`)}<div class="row wrap"><button class="btn secondary">Add video</button>${savedVideo?'<button class="text-link" type="button" id="meditation-remove-video">Remove video</button>':''}</div></form><div id="meditation-personal-video">${youtubeCard(savedVideo,'Your meditation video')}</div>`;
  $('#meditation-youtube').onsubmit=event=>{
   event.preventDefault();
   const id=youtubeIdFromLink(event.currentTarget.elements.link.value);
   if(!id){toast('Paste a link to a single YouTube video.');return}
   put('meditation-video',id);showMeditationMedia('video');
   $('#meditation-personal-video button')?.focus();
  };
  const remove=$('#meditation-remove-video');
  if(remove)remove.onclick=()=>{put('meditation-video','');showMeditationMedia('video');$('#meditation-youtube input').focus()};
 }
 host.querySelectorAll('audio,video').forEach(player=>player.addEventListener('play',()=>{
  stopNarration();
  if(prayerMixer?.running)clearPrayerPlayback(prayerMixer,'Paused while guided media plays.');
  host.querySelectorAll('audio,video').forEach(other=>{if(other!==player)other.pause()});
 }));
}
