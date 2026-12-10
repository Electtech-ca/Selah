const authorKey=name=>name.trim().normalize('NFKC').toLocaleLowerCase('en');
const authorRoute=name=>'author/'+encodeURIComponent(authorKey(name));
let authorFormat='All';

function authors(){
 const roster=new Map();
 for(const item of library){
  const key=authorKey(item.author);
  if(!roster.has(key))roster.set(key,{name:item.author,items:[]});
  roster.get(key).items.push(item);
 }
 return roster;
}
function authorLabel(name){
 return `<a class="author-link" href="#${esc(authorRoute(name))}">${esc(name)}</a>`;
}
function authorDirectory(){
 main.innerHTML=title('Authors','Find an author and explore their published articles, audio, and videos.')+
 `<label class="field author-search">Find an author<input type="search" name="author-search" placeholder="Search by name"></label><div id="author-results" class="author-grid"></div>`;
 const roster=[...authors().values()].sort((a,b)=>a.name.localeCompare(b.name));
 const show=filter=>{
  const matches=roster.filter(author=>authorKey(author.name).includes(authorKey(filter)));
  $('#author-results').innerHTML=matches.map(author=>`<a class="box author-tile" href="#${esc(authorRoute(author.name))}"><span class="author-monogram" aria-hidden="true">${esc(author.name.slice(0,1).toUpperCase())}</span><span><strong>${esc(author.name)}</strong><small>${author.items.length} contribution${author.items.length===1?'':'s'}</small></span>${icon('chev')}</a>`).join('')||empty('No authors match your search.');
 };
 show('');
 $('[name=author-search]').oninput=event=>show(event.target.value);
}
function authorShelf(encoded){
 let key='';
 try{key=decodeURIComponent(encoded||'')}catch{}
 const author=authors().get(key);
 if(!author){main.innerHTML=title('Author unavailable','Choose an author from the directory.')+btn('Browse authors','authors');return}
 const counts=Object.fromEntries(['Article','Audio','Video'].map(kind=>[kind,author.items.filter(item=>item.kind===kind).length]));
 const contributions=author.items.filter(item=>authorFormat==='All'||item.kind===authorFormat);
 main.innerHTML=`<div class="reader-plan-cover author-cover"><div>${link('All authors','authors')}<h1>${esc(author.name)}</h1><p>${author.items.length} published contribution${author.items.length===1?'':'s'}</p></div>${btn('My Reading Plan','plan','secondary','book')}</div>
 <div class="filters" aria-label="Contribution formats">${[['All','All'],['Article','Read'],['Audio','Listen'],['Video','Watch']].map(([id,label])=>`<button type="button" class="pill ${id===authorFormat?'active':''}" aria-pressed="${id===authorFormat}" data-act="author-format/${id}">${label} <span class="author-count">${id==='All'?author.items.length:counts[id]}</span></button>`).join('')}</div><div class="cards library-cards">${contributions.map(item=>card(item,true)).join('')||empty('This author has no published contributions in this format yet.')}</div>`;
}
function readingPlan(){
 const savedPlan=local('reading-plan',{});
 return {name:savedPlan.name||'My Reading Plan',entries:savedPlan.entries||[],completed:savedPlan.completed||[],last:savedPlan.last||''};
}
function planButton(id){
 const added=readingPlan().entries.includes(id);
 return `<button type="button" class="btn secondary plan-add" data-act="plan-add/${id}" aria-pressed="${added}">${icon(added?'bookmark':'book')}${added?'Added to plan':'Add to plan'}</button>`;
}
function togglePlanItem(id,button){
 const item=library.find(item=>item.id===id);
 if(!item)return;
 const plan=readingPlan(), exists=plan.entries.includes(id);
 if(exists){
  plan.entries=plan.entries.filter(entry=>entry!==id);
  plan.completed=plan.completed.filter(entry=>entry!==id);
  if(plan.last===id)plan.last='';
 }else plan.entries.push(id);
 put('reading-plan',plan);
 if(button){
  button.setAttribute('aria-pressed',String(!exists));
  button.innerHTML=icon(exists?'book':'bookmark')+(exists?'Add to plan':'Added to plan');
 }
 toast(exists?'Removed from your reading plan.':'Added to your reading plan.');
}
function renderReadingPlan(){
 const plan=readingPlan();
 const available=plan.entries.filter(id=>library.some(item=>item.id===id));
 const completed=available.filter(id=>plan.completed.includes(id)).length;
 const resume=available.find(id=>id===plan.last&&!plan.completed.includes(id))||available.find(id=>!plan.completed.includes(id))||available[0];
 const primary=resume?btn(completed===available.length?'Revisit plan':plan.last||completed?'Continue plan':'Begin reading plan','book/'+resume,'primary','book'):btn('Browse authors','authors','primary','users');
 main.innerHTML=`<section class="reader-plan-cover"><div><span class="eyebrow">${icon('book')} PERSONAL READING PLAN</span><h1>${esc(plan.name)}</h1><p>Choose the contributions and read, listen, or watch at your own pace.</p></div><div class="row wrap">${primary}${action('Rename','plan-rename')}</div></section>
 <section class="box plan-contents"><div class="row wrap space"><h2>Table of contents</h2><p class="muted">${completed} of ${available.length} completed</p></div>${available.length?`<progress aria-label="Plan completion" value="${completed}" max="${available.length}"></progress>`:''}
 ${plan.entries.length?`<ol class="plan-list">${plan.entries.map((id,index)=>{
  const item=library.find(item=>item.id===id);
  const arrow=(label,delta,glyph)=>`<button type="button" class="icon-btn" aria-label="${label} ${esc(item?.title||'unavailable contribution')}" data-act="plan-move/${id}/${delta}" ${index+delta<0||index+delta>=plan.entries.length?'disabled':''}>${icon('chev',glyph)}</button>`;
  return `<li><span class="plan-number">${index+1}</span><div class="plan-entry">${item?`<a href="#book/${id}"><strong>${esc(item.title)}</strong></a><p>${authorLabel(item.author)} · ${item.kind} ${plan.completed.includes(id)?' · ✓ Complete':''}</p>`:'<p>Contribution unavailable</p>'}</div><div class="plan-order">${arrow('Move up',-1,'plan-up')}${arrow('Move down',1,'plan-down')}<button type="button" class="icon-btn" aria-label="Remove ${esc(item?.title||'unavailable contribution')}" data-act="plan-remove/${id}">${icon('close')}</button></div></li>`;
 }).join('')}</ol>`:empty('Your plan is empty. Open an author’s page or a resource, then select Add to plan.')}${link('Find more contributions','authors')}</section><p class="plan-local meta">Your plan and progress are saved in this browser.</p>`;
}
function renameReadingPlan(){
 const plan=readingPlan();
 modal('Name your reading plan',`<form class="grid-form">${field('Plan name',`<input name="planName" maxlength="75" value="${esc(plan.name)}" required>`)}<div><button class="btn primary">Save name</button></div></form>`,event=>{
  event.preventDefault();
  const name=event.currentTarget.elements.planName.value.trim();
  if(!name){toast('Enter a plan name.');return}
  put('reading-plan',{...readingPlan(),name});
  dialog.close();renderReadingPlan();
 });
}
function movePlanItem(id,delta){
 const plan=readingPlan();
 const index=plan.entries.indexOf(id), next=index+delta;
 if(index<0||next<0||next>=plan.entries.length||Math.abs(delta)!==1)return;
 [plan.entries[index],plan.entries[next]]=[plan.entries[next],plan.entries[index]];
 put('reading-plan',plan);renderReadingPlan();
 const controls=[...main.querySelectorAll('[data-act^="plan-move/"]')];
 (controls.find(button=>button.dataset.act===`plan-move/${id}/${delta}`&&!button.disabled)||controls.find(button=>button.dataset.act===`plan-move/${id}/${-delta}`))?.focus();
}
function openPlanEntry(id){
 const plan=readingPlan();
 if(!plan.entries.includes(id)||!library.some(item=>item.id===id)){
  main.innerHTML=title('Chapter unavailable','Open your table of contents to choose another contribution.')+btn('Table of contents','plan');
  return;
 }
 if(plan.last!==id){plan.last=id;put('reading-plan',plan)}
 read(id,true);
}
function bookIntro(item){
 const plan=readingPlan(), index=plan.entries.indexOf(item.id);
 return `<section class="book-heading"><div class="row wrap space">${link('Table of contents','plan')}<span class="eyebrow">CHAPTER ${index+1} OF ${plan.entries.length} · ${item.kind.toUpperCase()}</span></div><h1>${esc(item.title)}</h1><p>${authorLabel(item.author)} · ${esc(item.theme)}${item.scripture?' · '+esc(item.scripture):''}</p></section>`;
}
function bookFooter(id){
 const plan=readingPlan(), available=plan.entries.filter(entry=>library.some(item=>item.id===entry));
 const index=available.indexOf(id);
 return `<div class="book-navigation" id="book-navigation">${index>0?btn('Previous chapter','book/'+available[index-1]):'<span></span>'}<div>${plan.completed.includes(id)?'<span class="goal-complete">✓ Chapter complete</span>':action('Mark chapter complete','plan-complete/'+id,'primary','sparkle')}</div>${index<available.length-1?btn('Next chapter','book/'+available[index+1]):btn('Table of contents','plan')}</div>`;
}
function completePlanEntry(id){
 const plan=readingPlan();
 if(!plan.entries.includes(id)||plan.completed.includes(id))return;
 plan.completed.push(id);
 put('reading-plan',plan);
 $('#book-navigation').outerHTML=bookFooter(id);
 const available=plan.entries.filter(entry=>library.some(item=>item.id===entry));
 if(available.every(entry=>plan.completed.includes(entry))){
  celebrateGoal('Reading plan complete!',`You finished every contribution in “${plan.name}.”`,'Plan completed','plan');
 }else toast('Chapter complete. Your progress is saved.');
}
