import {highlights,jump} from './replay.js'
import {clamp} from './ride.js'

// Replay controls are independent of riding controls. Seeking and changing
// playback speed never touch the original clock or the submitted run.
export function transport({cameras,format,text,position,seek}){
  const $=id=>document.getElementById(id)
  const slider=$('seek'),play=$('play')
  const angles=['Trackside',...cameras],rates=[1,.5,.25,2]
  let angle,rate,marks,end,paused,dragging
  function pause(value){
    paused=value
    play.classList.toggle('paused',paused)
    play.setAttribute('aria-label',paused?'Resume replay':'Pause replay')
  }
  function change(action){
    switch(action){
      case 'play':
        if(paused && position()>=end)seek(0)
        pause(!paused)
        break
      case 'rate':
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
    start(frames,duration){
      end=duration
      slider.max=end
      slider.value=0
      angle=rate=0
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
      if(!dragging)slider.value=t
      slider.setAttribute('aria-valuetext',format(t))
      $('played').style.width=100*t/end+'%'
      text('replayTime',format(t)+'  ·  '+Math.round(speed*3.6)+' KM/H')
      const at=marks.find(m=>t>=m.time-.16 && t<m.time+1.15)
      text('moment',at?.kind||'')
    },
    get camera(){return angles[angle]},
    get speed(){return paused||dragging?0:rates[rate]},
    key(e){
      const id=({Space:'play',KeyV:'rate',KeyC:'lens',KeyJ:'highlight',ArrowLeft:'back',ArrowRight:'forward'})[e.code]
      if(!id)return
      e.preventDefault()
      if(!e.repeat||id==='back'||id==='forward')change(id)
    }
  }
}
