import {ride,step,bend,gates,length,dt,rankTimes,riders,clamp} from './ride.js'
import {record,sample,mounts} from './replay.js'
import {view} from './view.js'
import {RoadSound} from './audio.js'

const $=id=>document.getElementById(id)
const show=(id,on)=>$(id).hidden=!on
const text=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value}
const read=k=>{try{return JSON.parse(localStorage.getItem('rolling.'+k))}catch{return null}}
const save=(k,v)=>{try{localStorage.setItem('rolling.'+k,JSON.stringify(v));return true}catch{return false}}
const sound=new RoadSound()
const defaults={left:'KeyA',right:'KeyD',tuck:'KeyW',drag:'KeyS',wave:'Space',retry:'KeyR',camera:'KeyC'}
const cameras=['Helmet','Low chase','High chase']
const opts={calm:matchMedia('(prefers-reduced-motion: reduce)').matches,rider:riders[0],
  toggle:false,mute:false,...read('options')}
if(!riders.includes(opts.rider))opts.rider=riders[0]
opts.keys={...defaults,...opts.keys}
if(!cameras.includes(opts.camera))opts.camera=opts.high?'High chase':'Helmet'
function cycleCamera(){
  opts.camera=cameras[(cameras.indexOf(opts.camera)+1)%cameras.length]
  save('options',opts)
}
const key=name=>opts.keys[name].replace(/^Key|^Digit/,'')
const format=t=>{
  const cs=Math.round(t*100)
  return Math.floor(cs/6000)+':'+(cs%6000/100).toFixed(2).padStart(5,'0')
}
let mode='menu',r=ride(),time=0,last=0,acc=0,notice='',expiry=0
const timesKey='mill-road.v3.times'
let frames=[],playhead=0,playingCrash,verges
let closeAction=null,bind=null
let scores=rankTimes([read(timesKey)].flat())
let hour=0
function syncTime(){
  const local=new Date()
  hour=local.getHours()+local.getMinutes()/60+local.getSeconds()/3600
  text('localTime',local.toTimeString().slice(0,5)+' · '+(hour<5||hour>=20.5?'Night':hour<8?'Dawn':hour<17?'Day':'Dusk'))
}
syncTime()
setInterval(syncTime,1000)
function selectRider(){
  opts.rider=opts.rider==='Pip'?'Kit':'Pip'
  save('options',opts)
  preview()
}
function preview(){
  $('rider').classList.toggle('kit',opts.rider==='Kit')
  $('rider').querySelector('b').textContent=opts.rider
  $('scores').querySelector('span').textContent=scores.length?'Best  '+format(scores[0].time):'Local times'
}
const held=new Set(),latched={tuck:false,drag:false}
let gamepad={},analog=0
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
  held.clear()
  latched.tuck=latched.drag=false
}
function transition(next){
  mode=next
  const menu=mode==='menu',running=mode==='ride'
  show('menu',menu);show('footer',menu);show('shade',menu);show('hud',running)
  show('pause',running)
  show('replay',mode==='replay')
  show('options',mode!=='replay')
  show('screen',false)
  $('course').innerHTML=menu?courseTitle:'<em>'+opts.rider+'</em>'+(scores.length?'  BEST '+format(scores[0].time):'  TIME TRIAL')
  document.activeElement?.blur()
  closeAction=null
  resetInput()
  acc=0
  last=performance.now()
  if(!running)sound.update(null)
}
const courseTitle=$('course').innerHTML
function home(){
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
  r=ride()
  frames=[]
  record(frames,r,hour)
  notice=''
  expiry=0
  go()
}
function dialog(title,content,actions,close){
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
}
function back(){
  if(mode==='menu')home()
  else if(mode==='pause')pause()
  else results()
}
function help(){
  dialog('How to play',
    '<p>Beat the fastest local time on The Mill Road. Both riders handle the same. Pick a line through 19 bends and watch your split times at the three gates.</p>'+
    '<p>Tuck on straights and brake before tight turns. The verge slows you down. A hard exit sends you tumbling while the clock keeps running.</p>'+
    [['Lean',key('left')+' / '+key('right'),'Left stick'],['Tuck · speed up',key('tuck'),'RT'],
      ['Drag · brake',key('drag'),'LT'],['Wave',key('wave'),'A'],['Restart run',key('retry'),'Y'],
      ['Camera',key('camera'),'X'],['Pause','Esc','Start']].map(([a,b,c])=>'<div class="row">'+a+'<span>'+c+'</span><kbd>'+b+'</kbd></div>').join(''),
    [[mode==='menu'?'Start run':'Back',mode==='menu'?()=>start():back,'primary']],back)
}
function settings(){
  if(mode==='ride')transition('pause')
  dialog('Settings',
    '<button id="viewpoint" class="row" style="width:100%">Camera <span>'+opts.camera+' ↻</span></button>'+
    [['calm','Reduced motion'],['toggle','Toggle tuck and drag']].map(([k,label])=>
      '<label class="row">'+label+'<input type="checkbox" data-opt="'+k+'" '+(opts[k]?'checked':'')+'></label>').join('')+
    '<p>Choose an action to change its key.</p>'+
    Object.keys(defaults).map(k=>'<button class="row" style="width:100%" data-bind="'+k+'">'+k+'<kbd>'+key(k)+'</kbd></button>').join(''),
    [['Done',back,'primary'],['Reset keys',()=>{opts.keys={...defaults};save('options',opts);settings()}]],back)
  $('viewpoint').onclick=()=>{
    cycleCamera()
    $('viewpoint').querySelector('span').textContent=opts.camera+' ↻'
  }
  document.querySelectorAll('[data-opt]').forEach(el=>el.onchange=()=>{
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
  dialog('Paused','<p>'+Math.round(r.p.s)+' m of 1,720 m  ·  '+format(r.time)+'</p>',
    [['Resume',go,'primary'],['Restart run',start],['How to play',help],['Settings',settings],['Title screen',home]],go)
}
function leaderboard(){
  const rows=scores.map((entry,i)=>'<div class="row">'+(i+1)+'　'+entry.rider+
    '<small>'+new Date(entry.date).toLocaleDateString()+'</small><span>'+format(entry.time)+'</span></div>')
  dialog('Local times',rows.join('')||'<p>Finish your first run to set a time. The ten fastest runs are saved in this browser.</p>',
    [['Back',back,'primary']],back)
}
function delta(a,b){
  const gap=Math.round(a*100)-Math.round(b*100)
  return (gap>0?'+':'')+(gap/100).toFixed(2)+' s'
}
function finish(){
  if(mode!=='ride')return
  const entry={time:r.time,splits:r.splits,rider:opts.rider,date:Date.now()}
  r.previous=scores[0]
  scores=rankTimes([...scores,entry])
  r.rank=scores.indexOf(entry)+1
  r.stored=save(timesKey,scores)
  replay()
}
function replay(){
  playhead=0
  playingCrash=null
  verges=mounts(frames)
  transition('replay')
  $('course').innerHTML='<em>'+opts.rider+'</em> '+format(r.time)
}
function playback(elapsed){
  if(document.hidden){sound.update(null);return}
  playhead=Math.min(r.time,playhead+elapsed)
  const pose=sample(frames,playhead)
  const crash=pose.crash?.start
  if(crash!=null && crash!==playingCrash && !opts.mute)sound.crash()
  playingCrash=crash
  sound.update(opts.mute||pose.crash?null:{...pose.p,off:pose.off})
  text('replayTime',format(playhead)+'   ·   '+Math.round((pose.crash?.v??pose.p.v)*3.6)+' KM/H')
  $('played').style.width=100*playhead/r.time+'%'
  draw({mode,r:pose,time:playhead,opts,hour:pose.hour,verges})
  if(playhead>=r.time)results()
}
function results(){
  transition('finish')
  const best=r.previous
  const won=!best || r.time<best.time
  const heading=won?'New <em>best</em>':'Run complete'
  const summary='<div class="result">'+format(r.time)+'</div><p>'+opts.rider+' · '+
    (r.rank?'#'+r.rank+' locally':'Outside the top 10')+(best?' · '+delta(r.time,best.time)+' vs best':'')+'</p>'+
    '<div class="row">Top speed<span>'+Math.round(r.peak*3.6)+' km/h</span></div>'+
    r.splits.map((split,i)=>'<div class="row">'+gates[i].name+
    '<span>'+format(split)+'</span>'+(best?'<small>'+delta(split,best.splits[i])+'</small>':'')+'</div>').join('')+
    (r.falls?'<p>'+r.falls+' wipeout'+(r.falls===1?'':'s')+' · recovery included in your time</p>':'')+
    (r.stored?'':'<p>Storage unavailable. Times last for this session only.</p>')
  dialog(heading,summary,[['Run again',start,'primary'],['Watch replay',replay],['Local times',leaderboard],['Change rider',home]])
}
function press(k){
  if(mode!=='ride'||held.has(k))return
  held.add(k)
  if(k==='camera')cycleCamera()
  if(k==='wave')r.waveEnd=r.time+1
  if(k==='retry')start()
  if(opts.toggle && k in latched){
    latched[k]=!latched[k]
    latched[k==='drag'?'tuck':'drag']=false
  }
}
function release(k){
  held.delete(k)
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
    if(!e.repeat)press(k)
  }
})
window.addEventListener('keyup',e=>release(action(e.code)))
window.addEventListener('blur',()=>{if(mode==='ride')pause()})
document.querySelectorAll('[data-key]').forEach(b=>{
  b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);press(b.dataset.key)}
  b.onlostpointercapture=()=>release(b.dataset.key)
})
function poll(){
  const pad=navigator.getGamepads?.().find(Boolean)
  const value=i=>pad?.buttons[i]?.value||0
  const axis=pad?.axes[0]||0
  analog=Math.sign(axis)*clamp((Math.abs(axis)-.13)/.87,0,1)
  for(const [k,i] of Object.entries({wave:0,camera:2,retry:3,drag:6,tuck:7,pause:9,back:1,up:12,down:13,prev:14,next:15})){
    const down=value(i)>.2
    if(down && !gamepad[k]){
      if(k==='pause'||k==='back')escape()
      else if(mode==='ride')press(k)
      else if(mode==='replay'){if(k==='wave')results()}
      else if(mode==='menu' && $('screen').hidden && (k==='prev'||k==='next'))selectRider()
      else if(k==='wave'){
        if(!$('screen').hidden)($('panel').querySelector(':focus')||$('panel').querySelector('button'))?.click()
        else start()
      }else if((k==='up'||k==='down')&&!$('screen').hidden){
        const all=[...$('panel').querySelectorAll('button,input')]
        all[(all.indexOf(document.activeElement)+(k==='up'?-1:1)+all.length)%all.length]?.focus()
      }
    }else if(!down && gamepad[k])release(k)
    gamepad[k]=down
  }
}
function hud(){
  const p=r.p
  $('fill').style.width=p.s/length*100+'%'
  gateIcons.forEach((g,i)=>g.className=i<r.splits.length?'done':'')
  text('clock',format(r.time))
  show('speed',!r.crash)
  $('speed').firstElementChild.textContent=Math.round(p.v*3.6)
  let cue='',hint=''
  const touch=matchMedia('(pointer:coarse)').matches
  if(p.s<58) hint=touch?'Lean into turns · Tuck for speed':key('left')+' / '+key('right')+'  Lean     ·     '+key('tuck')+'  Tuck     ·     '+key('drag')+'  Drag'
  else if(r.off>.1)hint='On the verge'
  let ahead=0
  for(let d=6;d<Math.max(31,p.v*1.6);d+=4){
    const c=bend(p.s+d).curve
    if(Math.abs(c)>Math.abs(ahead))ahead=c
  }
  if(Math.abs(ahead)>.027)cue=(p.v>23?'Brake  ·  ':'')+(ahead>0?'Sharp right ↗':'↖ Sharp left')
  if(r.time<expiry){
    if(cue)hint=notice
    else cue=notice
  }
  if(r.crash){cue='Wipeout  /  '+Math.round(r.crash.v*3.6)+' km/h';hint='Clock running'}
  text('hint',hint);text('cue',cue)
}
function simulate(elapsed){
  const active=k=>opts.toggle?latched[k]:held.has(k)
  const input={steer:+held.has('right')-held.has('left')||analog,tuck:+active('tuck'),drag:+active('drag')}
  acc+=elapsed
  while(acc>=dt && mode==='ride'){
    acc-=dt
    const event=step(r,input)
    record(frames,r,hour,event)
    if(event==='crash'){
      if(!opts.mute)sound.crash()
    }else if(event==='off')notify('Off road',.9)
    else if(event==='split'){
      const i=r.splits.length-1,split=r.splits[i]
      notify(gates[i].name+'  /  '+format(split)+(scores.length?'   '+delta(split,scores[0].splits[i]):''),1.85)
    }else if(event==='finish')finish()
  }
  if(mode==='ride'){
    hud()
    sound.update(opts.mute||r.crash?null:{...r.p,off:r.off})
  }
}
function mute(){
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
$('start').onclick=()=>start()
$('help').onclick=help
$('pause').onclick=pause
$('skip').onclick=results
$('options').onclick=settings
$('scores').onclick=leaderboard
$('prev').onclick=$('next').onclick=$('rider').onclick=selectRider
function frame(now){
  const elapsed=clamp((now-last)/1000,0,.2)
  time+=elapsed
  last=now
  poll()
  const wasReplay=mode==='replay'
  if(mode==='ride')simulate(elapsed)
  if(mode==='replay')playback(wasReplay?elapsed:0)
  else draw({mode,r,time:mode==='menu'?time:r.time,opts,hour})
  requestAnimationFrame(frame)
}
mute()
home()
frame(performance.now())
show('load',false)
