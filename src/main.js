import {weatherTypes} from './sun.js'
import {structures} from './landmarks.js'
import {chart} from './map.js'
import {tracks,unlockedThrough} from './tracks.js'
import {rankings} from './scores.js'
import {compatible,rebuild,crossing,lightChanges} from './personal.js'
import {raceRide,encode,advance,limit,pack,version} from './run.js'
import {course,selectTrack,ride,gates,length,dt,rankTimes,riders,clamp} from './ride.js'
import {touchControls,pulse} from './input.js'
import {transport} from './transport.js'
import {record,sample,mounts,passShots} from './replay.js'
import {view} from './view.js'
import {RoadSound} from './audio.js'

const $=id=>document.getElementById(id)
const show=(id,on)=>$(id).hidden=!on
const text=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value}
const read=k=>{try{return JSON.parse(localStorage.getItem('rolling.'+k))}catch{return null}}
const save=(k,v)=>{try{localStorage.setItem('rolling.'+k,JSON.stringify(v));return true}catch{return false}}
const sound=new RoadSound()
const defaults={left:'KeyA',right:'KeyD',tuck:'KeyW',drag:'KeyS',wave:'Space',boost:'ShiftLeft',retry:'KeyR',camera:'KeyC',ghost:'KeyG'}
const cameras=['Helmet','Low chase','High chase']
const graphics=['Low','Medium','High','Ultra']
const defaultQuality=matchMedia('(pointer:coarse)').matches?1:2
const opts={quality:defaultQuality,calm:matchMedia('(prefers-reduced-motion: reduce)').matches,rider:riders[0],
  ghost:false,toggle:false,mute:false,rumble:true,...read('options')}
if(!Number.isInteger(opts.quality)||!graphics[opts.quality])opts.quality=defaultQuality
if(!riders.includes(opts.rider))opts.rider=riders[0]
opts.keys={...defaults,...opts.keys}
if(!cameras.includes(opts.camera))opts.camera=opts.high?'High chase':'Helmet'
function cycleCamera(){
  opts.camera=cameras[(cameras.indexOf(opts.camera)+1)%cameras.length]
  save('options',opts)
}
const key=name=>opts.keys[name].replace(/^Key|^Digit/,'').replace('ShiftLeft','Left Shift')
const format=t=>{
  const cs=Math.round(t*100)
  return Math.floor(cs/6000)+':'+(cs%6000/100).toFixed(2).padStart(5,'0')
}
const ranks=rankings({read,save,dialog,back,format})
let words=[],dialogController,waveTap=false
const raceKey=(t,rush)=>t.key+(rush?'.rush':'')
const loadTimes=rush=>tracks.map(t=>rankTimes([read(raceKey(t,rush))].flat()))
const trials=loadTimes(false),rushes=loadTimes(true)
// Preserve the existing top ten for PBs and unlocks. A separate recent
// history keeps slower runs eligible for weekly and near-miss boards.
const history=new Map()
function recent(){
  const key=raceKey(course,rush)+'.history'
  if(!history.has(key)){
    const entries=[read(key)].flat().filter(a=>rankTimes([a]).length)
    history.set(key,entries.slice(0,200))
  }
  return history.get(key)
}
let rush=read('rush')===true
let boards=rush?rushes:trials
const discipline=()=>rush?'Rush':'Time trial'
const legacyFinish=[2,3,4].some(v=>rankTimes([read('mill-road.v'+v+'.times')].flat()).length>0)
const unlocked=()=>unlockedThrough(trials.map((list,i)=>list.length?list:rushes[i]),legacyFinish)
const preferred=read('track')
if(Number.isInteger(preferred) && preferred>=0 && preferred<=unlocked())selectTrack(preferred)
let mode='menu',r=ride(),time=0,last=0,acc=0,notice='',expiry=0
let frames=[],playhead=0,playingCrash,playingMiss,verges,inserts
let seeking=false
const controls=transport({cameras,format,text,position:()=>playhead,seek:t=>{playhead=t;seeking=true}})
let closeAction=null,bind=null
let scores=boards[course.index]
let hour=0,race,rival,watching=false
const archives=new Map()
let lastArchive,playbackCache
const personalKey=()=>raceKey(course,rush)+'.ghost'
function personal(){
  const key=personalKey()
  if(!archives.has(key)){
    const run=read(key)
    archives.set(key,compatible(run,rush)?run:null)
  }
  return archives.get(key)
}
function loadGhost(){
  const run=personal()
  if(!run)return null
  if(lastArchive!==run){
    lastArchive=run
    playbackCache=rebuild(run,rush)
    if(!playbackCache)archives.set(personalKey(),null)
  }
  return playbackCache
}
function remember(){
  if(words.length!==r.tick || (personal()?.time<=r.time && loadGhost()))return
  const run={race,version,time:r.time,hour:frames[0].hour,lighting:lightChanges(frames),rider:opts.rider,inputs:pack(words)}
  lastArchive=run
  playbackCache={time:run.time,rider:run.rider,frames}
  save(personalKey(),run)
  archives.set(personalKey(),run)
}
function raceGhost(){
  opts.ghost=true
  save('options',opts)
  start()
}
function toggleGhost(){
  opts.ghost=!opts.ghost
  rival=opts.ghost?loadGhost():null
  save('options',opts)
}
function watchBest(){
  const archive=loadGhost()
  if(!archive){home();return}
  watching=true
  frames=archive.frames
  r={time:archive.time}
  if(!opts.mute)sound.start()
  replay()
}
function ghostMenu(){
  const run=personal()
  if(mode!=='menu'||!run)return
  dialog('Personal <em>ghost</em>',
    '<div class="result">'+format(run.time)+'</div><p>'+course.name+' · '+discipline()+' · '+run.rider+'</p>'+
    '<p>Your fastest recorded run on this device. The cyan rider follows your old line. Traffic changes on every new attempt.</p>',
    [['Race ghost',raceGhost,'primary'],['Watch best replay',watchBest],
     [opts.ghost?'Switch ghost off':'Switch ghost on',()=>{toggleGhost();home()}]],home)
}
// A manual time belongs to this page only. Never save it with player options.
let fixedMinutes=null,weather='Clear'
function syncTime(){
  const local=new Date()
  const auto=fixedMinutes===null
  const minutes=fixedMinutes??(local.getHours()*60+local.getMinutes())
  hour=minutes/60+(auto?local.getSeconds()/3600:0)
  const hhmm=String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')
  const phase=hour<5||hour>=20.5?'Night':hour<8?'Dawn':hour<17?'Day':'Dusk'
  text('localTime',hhmm+' · '+phase)
  if($('screen').hidden)return
  if($('timeLabel'))text('timeLabel',hhmm+' · '+weather+' ›')
  const slider=$('sunTime')
  if(!slider)return
  slider.value=minutes
  slider.setAttribute('aria-valuetext',hhmm+' · '+phase)
  text('sunReadout',hhmm)
  text('sunPhase',phase)
  $('deviceTime').setAttribute('aria-pressed',auto)
}
function timePicker(done){
  const icons={
    Clear:'M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
    Overcast:'M6 17a4 4 0 1 1 .4-8A6 6 0 0 1 18 10a3.5 3.5 0 0 1 0 7Z',
    Foggy:'M3 6h12m3 0h3M5 10h16M2 14h6m3 0h9M4 18h14',
    Rain:'M6 13a3.5 3.5 0 1 1 1-7 5.5 5.5 0 0 1 10.5 0 3.5 3.5 0 0 1 .5 7ZM8 16l-2 4m7-4-3 6m8-6-2 4'
  }
  const signal=dialog('Time &amp; weather',
    '<div class="sunInfo"><output id="sunReadout" for="sunTime"></output><em id="sunPhase"></em>'+
    '<button id="deviceTime">Device time</button></div>'+
    '<input type="range" id="sunTime" min="0" max="1439" step="1" aria-label="Time of day">'+
    '<div class="sunScale" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>'+
    '<div id="weather" role="group" aria-label="Weather">'+Object.keys(weatherTypes).map(name=>
      '<button data-weather="'+name+'" aria-pressed="'+(weather===name)+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[name]+'"/></svg>'+name+'</button>'
    ).join('')+'</div>',
    [['Done',done,'primary']],done)
  document.body.classList.add('sunPreview')
  signal.addEventListener('abort',()=>document.body.classList.remove('sunPreview'))
  const choices=$('weather').querySelectorAll('button')
  for(const button of choices)button.onclick=()=>{
    weather=button.dataset.weather
    for(const choice of choices)choice.setAttribute('aria-pressed',choice===button)
  }
  $('sunTime').oninput=e=>{fixedMinutes=e.target.valueAsNumber;syncTime()}
  $('deviceTime').onclick=()=>{fixedMinutes=null;syncTime()}
  syncTime()
  $('sunTime').focus()
}
syncTime()
setInterval(syncTime,1000)
function selectRider(){
  opts.rider=opts.rider==='Pip'?'Kit':'Pip'
  save('options',opts)
  preview()
}
function chooseMode(value){
  rush=value
  boards=rush?rushes:trials
  scores=boards[course.index]
  save('rush',rush)
  preview()
}
function preview(){
  show('personal',!!personal())
  $('personal').classList.toggle('on',opts.ghost)
  $('trial').setAttribute('aria-pressed',!rush)
  $('rush').setAttribute('aria-pressed',rush)
  $('rider').classList.toggle('kit',opts.rider==='Kit')
  $('rider').querySelector('b').textContent=opts.rider
  $('scores').querySelector('span').textContent=scores.length?'Best  '+format(scores[0].time):'Leaderboards'
  $('scores').setAttribute('aria-label','Leaderboards'+(scores.length?' · Best '+format(scores[0].time):''))
}
const touch=touchControls(press,release)
const activeKeys=new Map()
const held=new Set(),latched={tuck:false,drag:false}
let gamepad={},pad,analog=0,boostTap=false
function rumble(kind){
  if(opts.rumble&&!opts.calm)pulse(pad,kind)
}
const gateIcons=[...$('progress').querySelectorAll('i')]
gateIcons.forEach((g,i)=>g.style.left=gates[i].s/length*100+'%')
await document.fonts.ready
let draw
try{draw=view($('world'))}catch(error){
  text('load','WebGL 2 is required. Enable hardware acceleration and reload.')
  throw error
}

function notify(msg,duration=2){
  notice=msg
  expiry=r.time+duration
}
function resetInput(){
  activeKeys.clear()
  touch.reset()
  held.clear()
  boostTap=waveTap=false
  latched.tuck=latched.drag=false
}
function transition(next){
  if(mode==='replay' && next!==mode)controls.close()
  dialogController?.abort()
  mode=next
  const menu=mode==='menu',running=mode==='ride'
  show('menu',menu);show('footer',menu);show('shade',menu);show('hud',running)
  show('pause',running)
  show('charge',running && rush)
  document.querySelector('[data-key="boost"]').hidden=!rush
  document.querySelector('[data-key="wave"]').hidden=rush
  show('replay',mode==='replay')
  show('options',mode!=='replay')
  show('screen',false)
  show('tracks',menu)
  show('course',!menu)
  text('trackName',course.name)
  $('course').innerHTML='<em>'+opts.rider+'</em>'+(rush?' RUSH':'')+(scores.length?'  BEST '+format(scores[0].time):rush?'':'  TIME TRIAL')
  document.activeElement?.blur()
  closeAction=null
  resetInput()
  acc=0
  last=performance.now()
  if(!running)sound.update(null)
}
function chooseTrack(i){
  if(!Number.isInteger(i) || i<0 || i>unlocked())return
  const changed=i!==course.index
  selectTrack(i)
  if(changed)prepareRide()
  scores=boards[i]
  save('track',i)
  gateIcons.forEach((g,j)=>g.style.left=gates[j].s/length*100+'%')
  home()
}
function trackList(){
  if(mode!=='menu' && mode!=='finish')return
  const rows=tracks.map((t,i)=>{
    const {svg,drop}=chart(t)
    const locked=i>unlocked(),active=t===course
    const status=locked?'Finish '+tracks[i-1].name:boards[i].length?'Best '+format(boards[i][0].time):'No time yet'
    const lock='<svg width="19" height="22" viewBox="0 0 20 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="2" y="10" width="16" height="12" rx="2"/><path d="M5 10V7a5 5 0 0 1 10 0v3M10 15v4"/></svg>'
    return '<button class="track" data-track="'+i+'" aria-pressed="'+active+'" '+(locked?'disabled':'')+'>'+
      '<span>0'+(i+1)+'</span><div><strong>'+t.name+'</strong><small>'+(t.length/1000).toFixed(2)+' km · '+t.bends+' bends</small><small class="drop">'+drop+' m drop</small></div>'+svg+
      '<div class="state">'+(locked?lock:active?'Selected':'›')+'<small>'+status+'</small></div></button>'
  })
  dialog('Choose <em>track</em>',rows.join(''),[],back)
  const buttons=$('panel').querySelectorAll('[data-track]')
  buttons.forEach((button,i)=>button.onclick=()=>chooseTrack(i))
  buttons[course.index].focus({preventScroll:true})
}
function home(){
  rival=null
  watching=false
  frames=[]
  r=ride()
  preview()
  transition('menu')
}
function go(){
  if(!opts.mute)sound.start()
  transition('ride')
}
function start(){
  watching=false
  rival=opts.ghost?loadGhost():null
  race={track:course.index,rush,seed:crypto.getRandomValues(new Uint32Array(1))[0]}
  r=raceRide(race)
  ranks.begin(race)
  words=[]
  frames=[]
  record(frames,r,hour,null,weather)
  notice=''
  expiry=0
  go()
}
function dialog(title,content,actions,close){
  dialogController?.abort()
  dialogController=new AbortController()
  resetInput()
  closeAction=close
  bind=null
  show('screen',true)
  sound.update(null)
  const el=$('panel')
  el.innerHTML=(close?'<button class="close" aria-label="Close">×</button>':'')+
    '<h2 id="heading">'+title+'</h2>'+content
  if(close)el.querySelector('.close').onclick=close
  for(const [label,action,style='secondary'] of actions){
    const btn=document.createElement('button')
    btn.className=style;btn.textContent=label;btn.onclick=action
    el.append(btn)
  }
  el.scrollTop=0
  const first=el.querySelector('.primary')||el.querySelector('.secondary')
  first?.focus({preventScroll:true})
  return dialogController.signal
}
function back(){
  if(mode==='menu')home()
  else if(mode==='pause')pause()
  else results()
}
function help(){
  dialog('How to play',
    '<p>Finish each track to unlock the next. Both riders handle the same. Each track has three split gates and its own local top ten.</p>'+
    '<p>Choose Ghost after your first recorded finish to challenge that time. A negative gap means you’re ahead. Toggle the ghost during a run with '+key('ghost')+' or LB.</p>'+
    '<p>Tap the replay picture or press H to hide or restore the controls. Space pauses, V changes playback speed and J jumps to a highlight.</p>'+
    '<p>On touchscreens, slide between the arrows for a lighter turn. A controller can also steer with the D-pad.</p>'+
    '<p>Post a run from the results to join World and Country rankings. Device times stay local. Each track and mode has separate boards.</p>'+
    '<p>Dodge SUVs. For a lifted truck, line up between the wheels and hold tuck until clear, or go wide. Brake before tight turns. A crash costs time.</p>'+
    '<p><em>Rush</em> · Tap '+key('boost')+' or RB to spend a cell. Skim a car, slide under a truck or drag through a tight corner to charge. Chain passes within 5 seconds for extra charge. Braking cuts a burst. Crashing empties the meter.</p>'+
    [['Lean',key('left')+' / '+key('right'),'Left stick'],['Tuck · speed up',key('tuck'),'RT'],
      ['Drag · brake',key('drag'),'LT'],['Wave',key('wave'),'A'],['Rush · boost',key('boost'),'RB'],['Restart run',key('retry'),'Y'],
      ['Camera',key('camera'),'X'],['Pause','Esc','Start']].map(([a,b,c])=>'<div class="row">'+a+'<span>'+c+'</span><kbd>'+b+'</kbd></div>').join(''),
    [[mode==='menu'?'Start run':'Back',mode==='menu'?()=>start():back,'primary']],back)
}
function settings(){
  if(mode==='ride')transition('pause')
  dialog('Settings',
    '<button id="viewpoint" class="row" style="width:100%">Camera <span>'+opts.camera+' ↻</span></button>'+
    '<button id="detail" class="row" style="width:100%">Graphics <span></span></button>'+
    '<button id="timeOfDay" class="row" style="width:100%">Time &amp; weather <span id="timeLabel"></span></button>'+
    [['ghost','Race personal ghost'],['calm','Reduced motion'],['rumble','Controller vibration'],['toggle','Toggle tuck and drag']].map(([k,label])=>
      '<label class="row">'+label+'<input type="checkbox" data-opt="'+k+'" '+(opts[k]?'checked':'')+'></label>').join('')+
    '<p>Choose an action to change its key.</p>'+
    Object.keys(defaults).map(k=>'<button class="row" style="width:100%" data-bind="'+k+'">'+k+'<kbd>'+key(k)+'</kbd></button>').join(''),
    [['Done',back,'primary'],['Reset keys',()=>{opts.keys={...defaults};save('options',opts);settings()}]],back)
  const detail=$('detail')
  syncTime()
  $('timeOfDay').onclick=()=>timePicker(settings)
  const label=()=>detail.querySelector('span').textContent=graphics[opts.quality]+' ↻'
  label()
  detail.onclick=()=>{
    opts.quality=(opts.quality+1)%graphics.length
    save('options',opts)
    label()
  }
  $('viewpoint').onclick=()=>{
    cycleCamera()
    $('viewpoint').querySelector('span').textContent=opts.camera+' ↻'
  }
  document.querySelectorAll('[data-opt]').forEach(el=>el.onchange=()=>{
    if(el.dataset.opt==='ghost'){toggleGhost();return}
    opts[el.dataset.opt]=el.checked;save('options',opts)
  })
  document.querySelectorAll('[data-bind]').forEach(el=>el.onclick=()=>{
    if(bind)settings()
    bind=el.dataset.bind
    document.querySelector('[data-bind="'+bind+'"] kbd').textContent='Press a key'
  })
}
function pause(){
  transition('pause')
  dialog('Paused','<p>'+Math.round(r.p.s)+' m of '+length.toLocaleString('en-US')+' m  ·  '+format(r.time)+'</p>',
    [['Resume',go,'primary'],['Restart run',start],['How to play',help],['Settings',settings],['Title screen',home]],go)
}
function standings(){
  const records=[...scores,...recent().filter(a=>!scores.some(b=>a.date===b.date && a.time===b.time))]
  return {course,mode:discipline(),records}
}
function leaderboard(){
  ranks.board(standings())
}
function delta(a,b){
  const gap=Math.round(a*100)-Math.round(b*100)
  return (gap>0?'+':'')+(gap/100).toFixed(2)+' s'
}
function finish(){
  if(mode!=='ride')return
  const entry={time:r.time,splits:r.splits,rider:opts.rider,date:Date.now(),misses:r.misses,falls:r.falls}
  remember()
  ranks.finish(r,words)
  r.previous=scores[0]
  scores=rankTimes([...scores,entry])
  r.rank=scores.indexOf(entry)+1
  const before=unlocked()
  boards[course.index]=scores
  const key=raceKey(course,rush)
  r.stored=save(key,scores)
  const entries=recent()
  entries.unshift(entry)
  if(entries.length>200)entries.length=200
  save(key+'.history',entries)
  r.unlocked=unlocked()>before?tracks[before+1]:null
  replay()
}
function replay(){
  playhead=0
  playingCrash=playingMiss=null
  verges=mounts(frames)
  inserts=passShots(frames)
  seeking=false
  controls.start(frames,r.time)
  transition('replay')
  const who=watching?personal().rider:opts.rider
  text('skip',watching?'Title screen »':'Skip to results »')
  $('course').innerHTML='<em>'+who+'</em> '+(watching?'GHOST ':'')+format(r.time)
}
function playback(elapsed){
  if(document.hidden){sound.update(null);return}
  const rate=controls.speed(opts.calm)
  const audible=rate>0 && !seeking && !opts.mute
  if(!seeking)playhead=Math.min(r.time,playhead+elapsed*rate)
  seeking=false
  const pose=sample(frames,playhead)
  const crash=pose.crash?.start
  if(crash!=null && crash!==playingCrash && audible)sound.crash()
  playingCrash=crash
  if(pose.miss && pose.miss!==playingMiss && playhead-pose.miss.time<.25 && audible)sound.pass(pose.miss)
  playingMiss=pose.miss
  controls.update(playhead,pose.crash?.v??pose.p.v)
  const camera=controls.camera
  const options={...opts,camera,rider:watching?personal().rider:opts.rider}
  const pass=inserts.find(c=>c.start<=playhead && playhead<c.end)
  const surface=draw({mode,r:pose,time:playhead,opts:options,hour:pose.hour,weather:pose.weather,verges,pass,rate,frames})
  sound.update(audible?pose:null,surface,rate)
  if(playhead>=r.time && rate>0)results()
}
function results(){
  if(watching){home();return}
  transition('finish')
  const best=r.previous
  const won=!best || r.time<best.time
  const heading=won?'New <em>best</em>':'Run complete'
  const summary='<div class="result">'+format(r.time)+'</div><p>'+discipline()+' · '+course.name+' · '+opts.rider+' · '+
    (r.rank?'#'+r.rank+' locally':'Outside the top 10')+(best?' · '+delta(r.time,best.time)+' vs best':'')+'</p>'+
    '<div class="row">Top speed<span>'+Math.round(r.peak*3.6)+' km/h</span></div>'+
    r.splits.map((split,i)=>'<div class="row">'+gates[i].name+
    '<span>'+format(split)+'</span>'+(best?'<small>'+delta(split,best.splits[i])+'</small>':'')+'</div>').join('')+
    '<div class="row">Truck slides<span>'+r.passes+' / 4</span></div>'+
    '<div class="row">Near misses<span>'+r.misses+'</span></div>'+
    (r.rush?'<div class="row">Boosts · Best chain<span>'+r.rush.used+' · ×'+r.rush.longest+'</span></div>':'')+
    (r.falls?'<p>'+r.falls+' wipeout'+(r.falls===1?'':'s')+' · recovery included in your time</p>':'')+
    (r.unlocked?'<p><em>Unlocked · '+r.unlocked.name+'</em></p>':'')+
    (r.stored?'':'<p>Storage unavailable. Times last for this session only.</p>')
  const actions=[['Run again',start,'primary'],['Watch replay',replay],['Leaderboards',leaderboard],['Choose track',trackList],['Title screen',home]]
  if(personal() && !opts.ghost)actions.splice(2,0,['Race ghost',raceGhost])
  if(ranks.canPost)actions.splice(1,0,['Post run',()=>ranks.entry(standings()),'post'])
  if(r.unlocked)actions[0][2]='secondary'
  if(r.unlocked)actions.unshift(['Next · '+r.unlocked.name,()=>{chooseTrack(r.unlocked.index);start()},'primary'])
  dialog(heading,'<div class="recap">'+summary+'</div>',actions)
}
function press(k,source){
  if(mode!=='ride')return
  activeKeys.set(source,k)
  if(held.has(k))return
  held.add(k)
  if(k==='ghost' && personal())toggleGhost()
  if(k==='boost')boostTap=true
  if(k==='camera')cycleCamera()
  if(k==='wave')waveTap=true
  if(k==='retry'){
    // Keep held steering and tuck across an instant keyboard or pad retry.
    const carry=[...activeKeys].filter(([key,action])=>typeof key==='string' &&
      (action==='left'||action==='right'||!opts.toggle&&(action==='tuck'||action==='drag')))
    start()
    for(const [key,action] of carry)press(action,key)
  }
  if(opts.toggle && k in latched){
    latched[k]=!latched[k]
    latched[k==='drag'?'tuck':'drag']=false
  }
}
function release(source){
  const k=activeKeys.get(source)
  activeKeys.delete(source)
  if(k && ![...activeKeys.values()].includes(k))held.delete(k)
}
function escape(){
  if(closeAction)closeAction()
  else if(mode==='ride')pause()
  else if(mode==='replay')results()
}
const action=code=>Object.keys(opts.keys).find(k=>opts.keys[k]===code)||
  ({ArrowLeft:'left',ArrowRight:'right',ArrowUp:'tuck',ArrowDown:'drag'})[code]
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return
  if(bind){
    e.preventDefault()
    if(!['Escape','Enter','Tab'].includes(e.code)){
      const old=Object.keys(opts.keys).find(k=>opts.keys[k]===e.code)
      if(old)opts.keys[old]=opts.keys[bind]
      opts.keys[bind]=e.code;save('options',opts)
    }
    settings();return
  }
  if(e.code==='Escape' && !e.repeat){escape();return}
  if(mode==='replay'){controls.key(e);return}
  if(mode==='menu' && $('screen').hidden && action(e.code)==='ghost' && !e.repeat && personal()){ghostMenu();return}
  if(mode==='menu' && $('screen').hidden && e.code==='KeyQ' && !e.repeat){chooseMode(!rush);return}
  if(mode==='menu' && $('screen').hidden && e.code==='KeyT'){trackList();return}
  if(mode==='menu' && $('screen').hidden && ['ArrowLeft','ArrowRight','KeyA','KeyD'].includes(e.code)){
    if(!e.repeat)selectRider()
    return
  }
  if(mode==='menu' && $('screen').hidden && (e.code==='Enter'||e.code==='Space') && document.activeElement===document.body){
    e.preventDefault();start();return
  }
  const k=action(e.code)
  if(k && mode==='ride'){
    e.preventDefault()
    if(!e.repeat)press(k,e.code)
  }
})
window.addEventListener('keyup',e=>release(e.code))
window.addEventListener('blur',()=>{if(mode==='ride')pause()})
function poll(){
  if($('score-check'))return
  pad=navigator.getGamepads?.().find(Boolean)
  const value=i=>pad?.buttons[i]?.value||0
  const axis=pad?.axes[0]||0
  analog=Number(value(15)>.2)-Number(value(14)>.2)||Math.sign(axis)*clamp((Math.abs(axis)-.13)/.87,0,1)
  for(const [k,i] of Object.entries({wave:0,boost:5,ghost:4,camera:2,retry:3,drag:6,tuck:7,pause:9,back:1,up:12,down:13,prev:14,next:15})){
    const down=value(i)>.2
    if(down && !gamepad[k]){
      if(k==='pause'||k==='back')escape()
      else if(mode==='ride')press(k,'pad'+i)
      else if(mode==='replay'){
        if(k==='wave')results()
        else controls.change(({camera:'lens',boost:'rate',ghost:'highlight',retry:'play',prev:'back',next:'forward'})[k])
      }
      else if(mode==='menu' && $('screen').hidden && k==='ghost')ghostMenu()
      else if(mode==='menu' && $('screen').hidden && k==='boost')chooseMode(!rush)
      else if(mode==='menu' && $('screen').hidden && k==='camera')trackList()
      else if(mode==='menu' && $('screen').hidden && (k==='prev'||k==='next'))selectRider()
      else if(document.body.classList.contains('sunPreview') && (k==='prev'||k==='next')){
        const slider=$('sunTime')
        slider.valueAsNumber=(slider.valueAsNumber+(k==='prev'?1425:15))%1440
        slider.dispatchEvent(new Event('input'))
      }
      else if(k==='wave'){
        if(!$('screen').hidden)($('panel').querySelector(':focus')||$('panel').querySelector('button'))?.click()
        else start()
      }else if((k==='up'||k==='down')&&!$('screen').hidden){
        const all=[...$('panel').querySelectorAll('button:not(:disabled),input')]
        all[(all.indexOf(document.activeElement)+(k==='up'?-1:1)+all.length)%all.length]?.focus()
      }
    }else if(!down && gamepad[k])release('pad'+i)
    gamepad[k]=down
  }
}
function hud(){
  const p=r.p
  $('fill').style.width=p.s/length*100+'%'
  gateIcons.forEach((g,i)=>g.classList.toggle('done',i<r.splits.length))
  text('clock',format(r.time))
  show('marker',!!rival)
  show('pace',!!rival)
  if(rival){
    const target=crossing(rival.frames,p.s)
    text('pace',delta(r.time,target))
    $('pace').classList.toggle('ahead',r.time<=target)
    $('marker').style.left=sample(rival.frames,r.time).p.s/length*100+'%'
  }
  show('speed',!r.crash)
  const speed=$('speed').firstElementChild,kmh=String(Math.round(p.v*3.6))
  if(speed.textContent!==kmh)speed.textContent=kmh
  if(r.rush){
    const m=r.rush
    $('energy').firstElementChild.style.transform='scaleX('+m.cells/3+')'
    $('charge').classList.toggle('hot',m.remaining>0)
    $('charge').classList.toggle('carving',m.slide)
    text('chain',m.chain>1?'×'+m.chain:'')
    const left=m.chain?clamp((m.expires-r.time)/5.25,0,1):0
    $('link').style.transform='scaleX('+left+')'
    $('charge').classList.toggle('earned',!opts.calm && left>.942)
  }
  const impact=r.crash
  const result=impact?(impact.vehicle!=null?'Collision':'Wipeout')+'  /  '+Math.round(impact.v*3.6)+' km/h':''
  text('cue',result || (r.time<expiry?notice:''))
}
function simulate(elapsed){
  const active=k=>opts.toggle?latched[k]:held.has(k)
  const input={boost:boostTap||held.has('boost'),steer:+held.has('right')-held.has('left')||touch.value||analog,tuck:+active('tuck'),drag:+active('drag')}
  acc+=elapsed
  while(acc>=dt && mode==='ride'){
    acc-=dt
    const word=encode({...input,wave:waveTap,rain:weather==='Rain'})
    if(words.length<limit)words.push(word)
    const boosts=r.rush?.used,passes=r.passes
    const event=advance(r,word)
    boostTap=waveTap=false
    input.boost=held.has('boost')
    record(frames,r,hour,event,weather)
    if(r.miss?.time===r.time && !opts.mute)sound.pass(r.miss)
    if(event==='crash')rumble('crash')
    else if(r.passes!==passes)rumble('slide')
    else if(r.miss?.time===r.time)rumble('pass')
    else if(r.rush?.used!==boosts)rumble('boost')
    if(event==='crash'){
      if(!opts.mute)sound.crash()
    }else if(event==='split'){
      const i=r.splits.length-1,split=r.splits[i]
      notify(gates[i].name+'  /  '+format(split)+(scores.length?'   '+delta(split,scores[0].splits[i]):''),1.85)
    }else if(event==='finish')finish()
  }
  if(mode==='ride')hud()
}
function mute(){
  sound.mute(opts.mute)
  $('audio').classList.toggle('muted',opts.mute)
  $('audio').setAttribute('aria-label',opts.mute?'Enable sound':'Mute sound')
}
$('audio').onclick=()=>{
  opts.mute=!opts.mute;save('options',opts)
  if(!opts.mute)sound.start()
  else sound.update(null)
  mute()
}
$('fullscreen').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
if(!document.fullscreenEnabled)show('fullscreen',false)
$('trial').onclick=()=>chooseMode(false)
$('rush').onclick=()=>chooseMode(true)
$('tracks').onclick=trackList
$('start').onclick=()=>start()
$('help').onclick=help
$('pause').onclick=pause
$('skip').onclick=results
$('options').onclick=settings
$('stage').onclick=()=>timePicker(home)
$('scores').onclick=leaderboard
$('personal').onclick=ghostMenu
$('prev').onclick=$('next').onclick=$('rider').onclick=selectRider
function frame(now){
  const elapsed=clamp((now-last)/1000,0,.2)
  time+=elapsed
  last=now
  poll()
  const wasReplay=mode==='replay'
  if(mode==='ride')simulate(elapsed)
  if(mode==='replay')playback(wasReplay?elapsed:0)
  else{
    const ghost=mode==='ride' && rival && r.time<rival.time?sample(rival.frames,r.time):null
    const surface=draw({mode,r,elapsed,time:mode==='menu'?time:r.time,opts,hour,weather,rival:ghost,frames:mode==='menu'?null:frames})
    if(mode==='ride')sound.update(opts.mute?null:r,surface)
  }
  requestAnimationFrame(frame)
}
// Render a throwaway frame near the landmark to upload its geometry and
// link vehicle, structure and debris shaders before the first ride or replay.
// No score ticket, recording, game clock or user input is involved.
function prepareRide(){
  const preview=ride(()=>.5)
  Object.assign(preview.p,{s:structures[course.index].start-18,v:32,tuck:1,lean:.68})
  preview.off=.4
  preview.time=1
  for(const lift of [false,true]){
    const car=preview.fleet.find(c=>c.lift===lift)
    preview.starts[car.order]={time:0,s:preview.p.s+(lift?18:9)}
  }
  draw({mode:'prepare',r:preview,time:1,opts:{...opts,camera:'Low chase'},hour:23})
}
mute()
home()
prepareRide()
frame(performance.now())
show('load',false)
