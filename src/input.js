import {clamp} from './road.js'

// An initial press is a full lean, just like a key. Sliding toward the
// opposite button continuously unwinds the turn. Pointer capture also
// lets the other thumb tuck, brake or boost without stealing steering.
export function steering(x,center,extent){
  const u=(x-center)/extent
  return Math.sign(u)*clamp((Math.abs(u)-.09)/.82,0,1)
}
export function touchControls(press,release){
  const touches=new Map()
  const buttons=[...document.querySelectorAll('[data-key]')]
  const left=buttons.find(b=>b.dataset.key==='left')
  const right=buttons.find(b=>b.dataset.key==='right')
  let steer=0
  function redraw(){
    steer=[...touches.values()].at(-1)?.value||0
    left.classList.toggle('leaning',steer<0)
    right.classList.toggle('leaning',steer>0)
  }
  for(const button of buttons){
    const key=button.dataset.key
    button.onpointerdown=e=>{
      button.setPointerCapture(e.pointerId)
      if(key!=='left' && key!=='right'){
        press(key,e.pointerId)
        return
      }
      const a=left.getBoundingClientRect(),b=right.getBoundingClientRect()
      const extent=(b.left-a.left)*.5
      const value=key==='left'?-1:1
      touches.set(e.pointerId,{value,extent,center:e.clientX-value*extent})
      redraw()
    }
    button.onpointermove=e=>{
      const touch=touches.get(e.pointerId)
      if(touch){
        touch.value=steering(e.clientX,touch.center,touch.extent)
        redraw()
      }
    }
    button.onlostpointercapture=e=>{
      if(touches.delete(e.pointerId))redraw()
      else release(e.pointerId)
    }
  }
  return {
    reset(){touches.clear();redraw()},
    get value(){return steer}
  }
}

// A short kick on the low motor, a lighter tick on a clean pass.
// Unsupported controllers, disconnected devices and lost focus are silent.
export function pulse(pad,kind){
  const motor=pad?.vibrationActuator
  if(!motor?.playEffect)return
  const [duration,strongMagnitude,weakMagnitude]={
    crash:[245,.86,.54],boost:[126,.37,.45],slide:[74,.19,.54],pass:[52,.08,.42]
  }[kind]
  try{
    motor.playEffect('dual-rumble',{duration,startDelay:0,strongMagnitude,weakMagnitude})?.catch(()=>{})
  }catch{}
}
