import {sample,point,gates,clamp} from './ride.js'

// Hold each camera crossing briefly so the player can read the framing.
export function filmFrame(run,t){
  const day=run.day
  let clock=t,night=false,caption='',from,to,fov=54,roll=0
  const index=clamp(Math.floor((t-20)/4),0,2)
  const pose=()=>{
    const clip=night && run.shots[index].clip
    return clip?sample(clip.frames,clock-clip.start):sample((night?run:day).frames,clock)
  }
  if(t<4){
    clock=0
    caption='The Mill Road   /   720 m'
    from=point(2.4-t*.36,2.1-t*.23,1.3-t*.21)
    to=point(0,0,.32)
    fov=42
  }else if(t<8){
    clock=t-4
    caption='01   /   Pip'
    const p=sample(day.frames,clock)
    from=point(p.s-1.6,p.x-1.55,.57)
    to=point(p.s+.58,p.x,.37)
    roll=-.045
  }else if(t<12){
    clock=day.shots[0].time+(t-10)*.59
    caption='Fern Gate   /   Daylight'
    from=point(156,-2.68,.64)
    const p=sample(day.frames,clock)
    to=point(p.s,p.x,.39)
    fov=42
  }else if(t<16){
    night=t>=14
    clock=(night?run:day).shots[0].time+(t-14)*.62
    const p=pose()
    from=point(p.s+.86,p.x+(p.x>0?-1:1)*.92,.17)
    to=point(p.s,p.x,.31)
    fov=68
  }else if(t<20){
    night=true
    clock=run.shots[0].time+(t-16)*.85
    const p=pose()
    from=point(p.s-4.1,p.x*.62,1.2+(t-16)*.52)
    to=point(p.s+3,0,.34)
    caption='02   /   Kit'
    fov=69
  }else if(t<32){
    const i=index,gate=gates[i],shot=run.shots[i]
    const u=(t-20)%4
    night=true
    clock=shot.time+Math.min(0,u-1.7)*.78+Math.max(0,u-2.85)*.35
    const p=pose(),q=sample(day.frames,clock)
    const center=shot.miss?p.x:(p.x+q.x)/2
    const ahead=shot.miss?0:clamp(q.s-p.s,0,9)
    from=point(gate.s+8+ahead,i===1?-2.65:2.65,1.54)
    to=point(p.s+ahead/2,center,.74)
    caption=gate.name+'   /   '+(shot.miss||'✓ Keeper')
    fov=43
  }else{
    night=true
    clock=run.shots[2].time+(t-32)*.43
    const p=pose(),q=sample(day.frames,clock)
    const center=run.shots[2].miss?p.x:(p.x+q.x)/2
    from=point(p.s+3.3+clamp(q.s-p.s,0,7),center,.5+(t-32)*.3)
    to=point(p.s,center,.4)
    caption=run.shots[2].wave?'Double wave   /   V for victory':'Keep rolling'
    fov=70
  }
  const p=pose()
  const ghost=night?sample(day.frames,clock):null
  if(t>=32 && run.shots[2].wave)p.wave=ghost.wave=clamp((t-32)*3,0,1)
  return {clock,p,ghost,from,to,fov,roll,night,caption,solo:t>=20}
}
