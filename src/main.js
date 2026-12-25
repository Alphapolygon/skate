import {ride,step,bend,gates,length,dt,retry,sample,clamp} from './ride.js'
import {view} from './view.js'
import {RoadSound} from './audio.js'
import {filmFrame} from './film.js'

const $=id=>document.getElementById(id)
const show=(id,on)=>$(id).hidden=!on
const text=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value}
const read=k=>{try{return JSON.parse(localStorage.getItem('rolling.'+k))}catch{return null}}
const save=(k,v)=>{try{localStorage.setItem('rolling.'+k,JSON.stringify(v));return true}catch{return false}}
const sound=new RoadSound()
const defaults={left:'KeyA',right:'KeyD',tuck:'KeyW',drag:'KeyS',wave:'Space',retry:'KeyR',camera:'KeyC'}
const cameras=['Helmet','Low chase','High chase']
const opts={calm:matchMedia('(prefers-reduced-motion: reduce)').matches,wide:false,
  toggle:false,mute:false,...read('options')}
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
let closeAction=null,bind=null,saved=read('film')
let filmTime=0,fromLibrary=false
const held=new Set(),latched={tuck:false,drag:false}
let retryAt=null,gamepad={},analog=0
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
  retryAt=null
}
function transition(next){
  mode=next
  const menu=mode==='menu',running=mode==='ride'
  show('menu',menu);show('footer',menu);show('shade',menu);show('hud',running)
  show('pause',running);show('saved',!!saved)
  show('viewer',mode==='film')
  show('framing',false)
  document.querySelector('header').hidden=mode==='film'
  show('screen',false)
  $('course').innerHTML=menu?courseTitle:'<em>'+(r.day?'NIGHT · KIT':'DAY · PIP')+'</em>'
  document.activeElement?.blur()
  closeAction=null
  resetInput()
  acc=0
  last=performance.now()
  if(!running)sound.update(null)
}
const courseTitle=$('course').innerHTML
function home(){
  r=ride()
  transition('menu')
}
function go(){
  if(!opts.mute)sound.start()
  transition('ride')
}
function start(day=null){
  r=ride(day)
  notice=''
  expiry=0
  go()
}
function replay(i){
  retry(r,i)
  go()
  notify('Retry  /  '+gates[i].name,1.3)
}
function target(){
  const n=r.shots.length
  return n && (n===3 || r.time-r.shots[n-1].time<5)?n-1:n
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
  else finish()
}
function help(){
  dialog('How to play',
    '<p>Ride as Pip by day. At night, ride as Kit alongside your recorded line. Get both riders in the same shot at each of the three cameras.</p>'+
    '<p>Stay on the asphalt, within '+(opts.wide?9:6)+' m of Pip and at least 1.2 m apart sideways. Aim for one keeper to win.</p>'+
    [['Lean',key('left')+' / '+key('right'),'Left stick'],['Tuck · speed up',key('tuck'),'RT'],
      ['Drag · brake',key('drag'),'LT'],['Wave',key('wave'),'A'],['Retry · hold to restart',key('retry'),'Y'],
      ['Camera',key('camera'),'X'],['Pause','Esc','Start']].map(([a,b,c])=>'<div class="row">'+a+'<span>'+c+'</span><kbd>'+b+'</kbd></div>').join(''),
    [[mode==='menu'?'Start run':'Back',mode==='menu'?()=>start():back,'primary']],back)
}
function settings(){
  if(mode==='ride')transition('pause')
  dialog('Settings',
    '<button id="viewpoint" class="row" style="width:100%">Camera <span>'+opts.camera+' ↻</span></button>'+
    [['calm','Reduced motion'],['wide','Wider camera window · ±9 m'],['toggle','Toggle tuck and drag']].map(([k,label])=>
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
  dialog('Paused','<p>'+Math.round(r.p.s)+' m of 720 m  ·  '+format(r.time)+'</p>',
    [['Resume',go,'primary'],['Retry approach',()=>replay(target())],['Restart ride',()=>start(r.day)],
    ['How to play',help],['Settings',settings],['Title screen',home]],go)
}
function watch(library=false){
  fromLibrary=library
  if(library)r=saved
  filmTime=0
  if(!opts.mute)sound.start()
  transition('film')
}
function endFilm(){
  if(fromLibrary)home()
  else finish()
}
function saveFilm(){
  // Store a snapshot so retrying the current run never edits the saved cut.
  const ok=save('film',r)
  if(ok)saved=read('film')
  dialog(ok?'Film saved':'Storage full',ok?
    '<p>Watch your latest film from the title screen on this device.</p>':
    '<p>Browser storage is unavailable. You can still watch this cut now.</p>',
    [['Watch film',()=>watch(),'primary'],['Back',finish]],finish)
}
function finish(){
  transition('finish')
  const count=r.shots.filter(s=>!s.miss).length
  const best=read('best')
  if(!r.day && (!best || best>r.time))save('best',r.time)
  const summary='<p>'+format(r.time)+'  ·  '+(r.day?'Night run':'Day run  /  Best '+format(read('best')||r.time))+'</p>'+
    r.shots.map((a,i)=>'<div class="row">'+gates[i].name+'<span>'+(a.miss|| (r.day?'✓ Keeper':'✓ '+format(a.time)))+'</span></div>').join('')
  if(!r.day){
    dialog('Day run <em>done</em>',summary+
      '<p>Now ride as Kit. Stay within '+(opts.wide?9:6)+' m of Pip, leaving 1.2 m to the side. Get one shot together to win.</p>',
      [['Start night run',()=>start(r),'primary'],['Ride again',()=>start()],['Title screen',home]])
  }else{
    const miss=r.shots.findIndex(a=>a.miss)
    dialog(count?count+' / 3 <em>keepers</em>':'Try another line',summary,
      [['Watch film  ·  35 s',()=>watch(),'primary'],
        ['Save film locally',saveFilm],
        ...(miss>=0?[['Retry '+gates[miss].name,()=>replay(miss)]]:[]),
        ['Restart night',()=>start(r.day)],['New day run',()=>start()],['Title screen',home]])
  }
}
function press(k){
  if(mode!=='ride'||held.has(k))return
  held.add(k)
  if(k==='camera')cycleCamera()
  if(k==='wave')r.waveEnd=r.time+1
  if(k==='retry')retryAt=performance.now()
  if(opts.toggle && k in latched){
    latched[k]=!latched[k]
    latched[k==='drag'?'tuck':'drag']=false
  }
}
function release(k){
  held.delete(k)
  if(mode==='ride' && k==='retry' && retryAt!==null)replay(target())
}
function escape(){
  if(closeAction)closeAction()
  else if(mode==='ride')pause()
  else if(mode==='film')endFilm()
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
  for(const [k,i] of Object.entries({wave:0,camera:2,retry:3,drag:6,tuck:7,pause:9,back:1,up:12,down:13})){
    const down=value(i)>.2
    if(down && !gamepad[k]){
      if(k==='pause'||k==='back')escape()
      else if(mode==='ride')press(k)
      else if(k==='wave' && mode!=='film'){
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
  const p=r.p,n=r.shots.length,gate=gates[n]
  $('fill').style.width=p.s/length*100+'%'
  gateIcons.forEach((g,i)=>g.className=i>=n?'':r.shots[i].miss?'miss':'done')
  text('clock',format(r.time))
  $('speed').firstElementChild.textContent=Math.round(p.v*3.6)
  const ghost=r.day && sample(r.day.frames,r.time)
  const gap=ghost?ghost.s-p.s:0
  let cue='',hint=''
  const touch=matchMedia('(pointer:coarse)').matches
  if(p.s<58) hint=touch?'Lean into turns · Tuck for speed':key('left')+' / '+key('right')+'  Lean     ·     '+key('tuck')+'  Tuck     ·     '+key('drag')+'  Drag'
  else if(r.day && gate)hint=Math.abs(gap).toFixed(1)+' m '+(gap>=0?'behind':'ahead')+'   /   '+(Math.abs(gap)>5?(gap>0?'Tuck':'Drag'):'Stay alongside')
  else if(p.s>580&&p.s<650)hint=key('wave')+'  /  Wave for the camera'
  else if(r.off>.1)hint='On the verge'
  const near=gate && gate.s-p.s<Math.max(18,p.v*3.2)
  show('framing',!!(ghost && near && r.time>=expiry))
  if(near){
    const remaining=gate.s-p.s
    cue=gate.name+'  /  '+Math.ceil(remaining)+' m'
    if(ghost){
      const pred=sample(r.day.frames,r.time+remaining/p.v)
      const delta=pred.s-gate.s
      const late=Math.abs(delta)>(opts.wide?9:6)
      const overlap=Math.abs(pred.x-p.x)<1.2
      $('pip').style.left=clamp(50+pred.x*15,4,96)+'%'
      $('pip').style.top=clamp(50-delta*3.5,12,88)+'%'
      $('kit').style.left=clamp(50+p.x*15,4,96)+'%'
      $('framing').classList.toggle('ready',!late&&!overlap && Math.abs(p.x)<3 && Math.abs(pred.x)<3)
      const advice=late?delta>0?'Tuck ↑':'Drag ↓':
        Math.abs(p.x)>=3?'Back on the road':overlap?(pred.x>0?'← Move left':'Move right →'):'Hold your line'
      cue=advice+'  /  '+Math.ceil(remaining)+' m'
      hint=gate.name+'  ·  '+Math.abs(ghost.x-p.x).toFixed(1)+' m apart'
      if(n===2 && pred.wave>.2 && remaining<p.v*1.1)hint='Wave together  /  '+(touch?'V':key('wave'))
    }
  }else if(Math.abs(bend(p.s+16).curve)>.049)cue=(bend(p.s+16).curve>0?'Sharp right ↗':'↖ Sharp left')+'  ·  Drag'
  if(r.time<expiry){
    cue=notice
    if(r.shots.at(-1)?.miss && notice===r.shots.at(-1).miss)hint=touch?'Pause to retry':key('retry')+'  /  Retry approach'
  }
  if(retryAt!==null)cue='Hold to restart'
  text('hint',hint);text('cue',cue)
}
function simulate(elapsed){
  const active=k=>opts.toggle?latched[k]:held.has(k)
  const input={steer:+held.has('right')-held.has('left')||analog,tuck:+active('tuck'),drag:+active('drag')}
  acc+=elapsed
  while(acc>=dt && mode==='ride'){
    acc-=dt
    const event=step(r,input,opts.wide?9:6)
    if(event==='off'){
      retry(r,r.shots.length,true)
      notify('Off road  /  Lean into the bend',1.25)
    }else if(event==='shot'){
      const a=r.shots.at(-1),name=gates[r.shots.length-1].name
      if(!opts.mute)sound.shutter()
      notify(a.miss||name+(r.day?'  ✓ Keeper':'  ✓ Captured'),2.15)
    }else if(event==='finish')finish()
  }
  if(mode==='ride'){
    hud()
    sound.update(opts.mute?null:{...r.p,off:r.off})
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
$('options').onclick=settings
$('saved').onclick=()=>watch(true)
$('exit').onclick=endFilm
function frame(now){
  const elapsed=clamp((now-last)/1000,0,.2)
  time+=elapsed
  last=now
  poll()
  if(mode==='ride'){
    if(retryAt!==null && now-retryAt>=1000)start(r.day)
    simulate(elapsed)
  }
  if(mode==='film'){
    filmTime+=elapsed
    const film=filmFrame(r,filmTime)
    text('film-caption',film.caption)
    sound.update(opts.mute||filmTime>32||filmTime<4?null:film.p)
    draw({mode,r,time,opts,film})
    if(filmTime>=35)endFilm()
  }else draw({mode,r,time,opts})
  requestAnimationFrame(frame)
}
mute()
home()
frame(performance.now())
show('load',false)
