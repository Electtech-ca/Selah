const dailyPsalms=[23,27,46,63,84,100,103,121,130,139,150];
let goalsDayShown;

function goalDay(date=new Date()){
 return [date.getFullYear(),date.getMonth()+1,date.getDate()].map((value,index)=>String(value).padStart(index?2:4,'0')).join('-');
}
function shiftGoalDay(day,offset){
 const date=new Date(day+'T12:00:00Z');
 date.setUTCDate(date.getUTCDate()+offset);
 return date.toISOString().slice(0,10);
}
function goalPlan(){
 const stored=local('daily-goals',{});
 return {started:stored.started||'',readings:stored.readings||{},meditations:stored.meditations||{}};
}
function dailyPassage(plan,day){
 const elapsed=Math.max(0,Math.round((Date.parse(day)-Date.parse(plan.started||day))/86400000));
 return dailyPsalms[elapsed%dailyPsalms.length];
}
function readingStreak(plan,day){
 let cursor=plan.readings[day]?day:shiftGoalDay(day,-1);
 let count=0;
 while(plan.readings[cursor]){count++;cursor=shiftGoalDay(cursor,-1)}
 return count;
}
function startGoalPlan(){
 const plan=goalPlan();
 if(!plan.started){plan.started=goalDay();put('daily-goals',plan)}
 renderGoals();
 $('#goals-title').focus();
}
function renderGoals(){
 const plan=goalPlan(), day=goalDay(), yesterday=shiftGoalDay(day,-1);
 goalsDayShown=day;
 const missed=Boolean(plan.started&&yesterday>=plan.started&&!plan.readings[yesterday]);
 const chapter=dailyPassage(plan,day);
 const streak=readingStreak(plan,day), completed=Boolean(plan.readings[day]);
 const count=Object.keys(plan.readings).length;
 const meditated=Boolean(plan.meditations[day]);
 const dateLabel=new Intl.DateTimeFormat(undefined,{weekday:'long',month:'long',day:'numeric'}).format(new Date());
 const history=Array.from({length:7},(_,i)=>{
  const date=shiftGoalDay(day,i-6);
  const status=plan.readings[date]?'Complete':date<plan.started?'Before plan':date===day?'Today':'Missed';
  const label=new Intl.DateTimeFormat(undefined,{weekday:'short',day:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
  return `<li class="goal-day" data-status="${status}"><span>${esc(label)}</span><b>${status}</b></li>`;
 }).join('');
 main.innerHTML=`<div class="goal-page stack">
  <div class="page-title"><span class="eyebrow">${icon('sparkle')} BUILD A DAILY RHYTHM</span><h1 id="goals-title" tabindex="-1">Daily Goals</h1><p>${esc(dateLabel)} · Progress is saved on this device.</p></div>
  ${missed?`<aside class="goal-missed"><span class="goal-alert" aria-hidden="true">!</span><div><h2>Yesterday’s reading goal was missed</h2><p>${completed?'You’ve started a new streak with today’s reading.':'Your reading streak reset. Finish today’s passage to start a new one.'}</p></div>${completed?'':btn('Read today’s passage','bible/ps/'+chapter)}</aside>`:''}
  <div class="goal-grid">
   <section class="goal-feature"><span class="eyebrow">${icon('book')} BIBLE READING</span><h2>${plan.started?'Psalm '+chapter:'A Psalm a day'}</h2><p>${completed?'Today’s passage is complete. Come back tomorrow for the next Psalm.':plan.started?'Read today’s Psalm and mark it complete at the end of the chapter.':'Build a steady reading rhythm with one Psalm each day.'}</p>
    <div class="goal-feature-actions">${plan.started?btn(completed?'Read again':'Open today’s reading','bible/ps/'+chapter,'primary','book'):action('Start daily plan','start-goals','primary','book')}${completed?'<span class="goal-complete">✓ Complete today</span>':''}</div>
   </section>
   <section class="box stack goal-meditation"><span class="eyebrow">${icon('leaf')} QUIET TIME</span><h2>Pause and pray</h2><p class="muted">${meditated?'You finished a quiet-time session today.':'Choose a quiet-time session and stay with it until the timer ends.'}</p><div>${btn(meditated?'Meditate again':'Start quiet time','meditation','secondary','leaf')}</div></section>
  </div>
  ${plan.started?`<section class="box stack"><div class="row space wrap"><h2>Reading progress</h2><span class="goal-stat"><strong>${streak}</strong> day${streak===1?'':'s'} in a row · <strong>${count}</strong> completed</span></div><ol class="goal-history" aria-label="Reading progress for the last seven days">${history}</ol></section>`:''}
 </div>`;
}
function bibleGoal(book,chapter){
 const plan=goalPlan(), day=goalDay();
 if(!plan.started)return {header:`<div class="goal-reader-note">${link('Start a daily reading plan','goals')}</div>`,footer:''};
 if(book!=='sl'||chapter!==dailyPassage(plan,day))return {header:`<div class="goal-reader-note">${link('See today’s reading goal','goals')}</div>`,footer:''};
 return {
  header:`<div class="goal-reader-note">${icon('sparkle')} <span>Today’s reading goal</span>${link('Daily Goals','goals')}</div>`,
  footer:`<div id="goal-reading-footer" class="goal-reading-footer">${readingGoalAction(plan,day,chapter)}</div>`
 };
}
function readingGoalAction(plan,day,chapter){
 return plan.readings[day]
  ?'<span class="goal-complete">✓ Reading goal complete</span>'
  :action('Mark reading complete','complete-reading/'+chapter,'primary','sparkle');
}
function completeReading(chapter){
 const plan=goalPlan(), day=goalDay();
 if(!plan.started||dailyPassage(plan,day)!==chapter){
  toast('Today’s passage has changed. Open Daily Goals to see the new reading.');
  return;
 }
 if(plan.readings[day])return;
 plan.readings[day]=chapter;
 put('daily-goals',plan);
 $('#goal-reading-footer').innerHTML=readingGoalAction(plan,day,chapter);
 const streak=readingStreak(plan,day);
 celebrateGoal(
  'Reading goal complete!',
  `You made time for Psalm ${chapter} today. Let a line from the passage stay with you.`,
  streak===7?'One week of daily reading!':streak===30?'Thirty days of daily reading!':`${streak} day${streak===1?'':'s'} in a row`
 );
}
function completeQuietGoal(){
 const plan=goalPlan(), day=goalDay();
 if(plan.meditations[day]){toast('Quiet time complete.');return}
 plan.meditations[day]=true;
 put('daily-goals',plan);
 celebrateGoal('Quiet-time goal complete!','You made space for prayer and reflection today. Carry that stillness with you.','Today’s quiet time');
}
function celebrateGoal(heading,description,award,destination='goals'){
 const sparks=Array.from({length:28},(_,i)=>{
  const angle=i*Math.PI*2/28, radius=90+(i%5)*28;
  const x=Math.round(Math.cos(angle)*radius), y=Math.round(Math.sin(angle)*radius);
  return `<i style="--spark-x:${x}px;--spark-y:${y}px;--spark-turn:${i*43}deg;--spark-delay:${(i%6)*22}ms"></i>`;
 }).join('');
 modal(heading,`<div class="goal-victory"><div class="goal-stage" aria-hidden="true"><div class="goal-sparks">${sparks}</div><div class="goal-medal">${icon('sparkle')}</div></div><span class="goal-award">${esc(award)}</span><p>${esc(description)}</p><div class="button-row">${btn('See my progress',destination,'primary')}${action('Play fanfare','goal-fanfare','secondary','music')}</div></div>`);
}
async function goalFanfare(button){
 const AudioEngine=window.AudioContext||window.webkitAudioContext;
 if(!AudioEngine){toast('Fanfare audio is unavailable in this browser.');return}
 const audio=new AudioEngine();
 button.disabled=true;
 try{
  await audio.resume();
  const start=audio.currentTime+.03;
  const notes=[[60,0,.23],[64,.18,.23],[67,.36,.28],[72,.57,.73],[64,.57,.54],[67,.57,.63]];
  for(const [midi,delay,duration] of notes){
   const oscillator=audio.createOscillator(), envelope=audio.createGain();
   const time=start+delay;
   oscillator.frequency.value=440*2**((midi-69)/12);
   oscillator.type='sine';
   envelope.gain.setValueAtTime(0.001,time);
   envelope.gain.exponentialRampToValueAtTime(.09,time+.045);
   envelope.gain.exponentialRampToValueAtTime(.001,time+duration);
   oscillator.connect(envelope).connect(audio.destination);
   oscillator.start(time);oscillator.stop(time+duration);
  }
  setTimeout(()=>{audio.close();button.disabled=false},1450);
 }catch{audio.close();button.disabled=false;toast('Fanfare audio could not play.')}
}
window.addEventListener('focus',()=>{
 if(currentRoute==='goals'&&goalsDayShown!==goalDay()&&!dialog.open)renderGoals();
});
window.addEventListener('storage',event=>{
 if(event.key==='selah-daily-goals'&&currentRoute==='goals'&&!dialog.open)renderGoals();
});
