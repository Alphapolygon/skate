import {highlights,jump,impactRate} from './replay.js'
import {clamp} from './ride.js'

// Replay controls are independent of riding controls. Seeking and changing
// playback speed never touch the original clock or the submitted run.
export function transport({cameras,format,text,position,seek}){
  const $=id=>document.getElementById(id)
  const slider=$('seek'),play=$('play')
  const angles=['Trackside',...cameras],rates=[1,.5,.25,2]
  let angle,rate,marks,end,paused,dragging,manual
  let hideAt=Infinity
  const screen=document.body.classList
  function reveal(){
    screen.remove('clean-replay')
    hideAt=performance.now()+3200
  }
  function toggle(){
    if(screen.contains('clean-replay'))reveal()
    else{
      screen.add('clean-replay')
      hideAt=Infinity
    }
  }
  $('world').addEventListener('click',()=>{if(!$('replay').hidden)toggle()})
  window.addEventListener('pointermove',e=>{
    if(!$('replay').hidden && e.pointerType==='mouse' && !(hideAt===Infinity && screen.contains('clean-replay')))reveal()
  })
  window.addEventListener('focusin',()=>{if(!$('replay').hidden)reveal()})
  function pause(value){
    paused=value
    play.classList.toggle('paused',paused)
    play.setAttribute('aria-label',paused?'Resume replay':'Pause replay')
  }
  function change(action){
    if(!action)return
    reveal()
    switch(action){
      case 'play':
        if(paused && position()>=end)seek(0)
        pause(!paused)
        break
      case 'rate':
        manual=true
        rate=(rate+1)%rates.length
        text('rate',rates[rate]+'×')
        break
      case 'lens':
        angle=(angle+1)%angles.length
        text('lens',angles[angle])
        break
      case 'highlight':
        if(marks.length)seek(jump(marks,position()))
        break
      case 'back':case 'forward':
        seek(clamp(position()+(action==='back'?-3:3),0,end))
        break
    }
  }
  for(const id of ['play','rate','lens','highlight'])$(id).onclick=()=>change(id)
  slider.onpointerdown=e=>{
    slider.setPointerCapture(e.pointerId)
    dragging=true
  }
  slider.onlostpointercapture=()=>{dragging=false}
  slider.oninput=()=>seek(slider.valueAsNumber)
  return {
    change,
    close(){screen.remove('clean-replay');hideAt=Infinity},
    start(frames,duration){
      reveal()
      end=duration
      slider.max=end
      slider.value=0
      angle=rate=0
      manual=false
      text('lens',angles[0])
      text('rate','1×')
      dragging=false
      pause(false)
      marks=highlights(frames)
      $('highlight').hidden=!marks.length
      $('marks').replaceChildren(...marks.map(({time,kind})=>{
        const el=document.createElement('i')
        el.style.left=100*time/end+'%'
        el.className=kind==='Wipeout'?'hit':'clean'
        return el
      }))
    },
    update(t,speed){
      if(!paused && !dragging && !screen.contains('clean-replay') && performance.now()>hideAt && !document.activeElement?.matches(':focus-visible')){
        screen.add('clean-replay')
      }
      if(!dragging)slider.value=t
      slider.setAttribute('aria-valuetext',format(t))
      $('played').style.width=100*t/end+'%'
      text('replayTime',format(t)+'  ·  '+Math.round(speed*3.6)+' KM/H')
      const at=marks.find(m=>t>=m.time-.16 && t<m.time+1.15)
      text('moment',at?.kind||'')
    },
    get camera(){return angles[angle]},
    speed(calm){
      const t=position()
      const impact=!manual && !angle && !calm && marks.find(m=>m.kind==='Wipeout' && t>=m.time && t<m.time+1.04)
      const speed=impact?impactRate(t-impact.time):rates[rate]
      text('rate',(impact?Number(speed.toFixed(1)):speed)+'×')
      return paused||dragging?0:speed
    },
    key(e){
      if(e.code==='KeyH'){
        if(!e.repeat)toggle()
        return
      }
      reveal()
      const id=({Space:'play',KeyV:'rate',KeyC:'lens',KeyJ:'highlight',ArrowLeft:'back',ArrowRight:'forward'})[e.code]
      if(!id)return
      e.preventDefault()
      if(!e.repeat||id==='back'||id==='forward')change(id)
    }
  }
}
