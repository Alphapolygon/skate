import {structures} from './landmarks.js'
import {course,mix,point,clamp} from './ride.js'
import {position} from './traffic.js'

// Copy at 30 Hz, keeping sub-frame timestamps for impacts, recoveries and finish.
export function record(frames,r,hour,event,weather='Clear'){
  if(r.tick%4 && !event && frames.at(-1)?.starts===r.starts)return
  frames.push({time:r.time,p:{...r.p},falls:r.falls,passes:r.passes,boosts:r.rush?.used,off:r.off,fleet:r.fleet,starts:r.starts,miss:r.miss,hour,weather,crash:r.crash?{...r.crash}:null})
}

export function sample(frames,t){
  let lo=0,hi=frames.length-1
  if(t<=0)return frames[lo]
  if(t>=frames[hi].time)return frames[hi]
  while(hi-lo>1){
    const m=(lo+hi)>>1
    if(frames[m].time<=t)lo=m
    else hi=m
  }
  const a=frames[lo],b=frames[hi]
  if(a.crash)return {...a,time:t,crash:{...a.crash,age:t-a.crash.start}}
  if(b.crash||Math.abs(a.p.x-b.p.x)>1)return {...a,time:t}
  const f=(t-a.time)/(b.time-a.time),p={}
  for(const k in a.p)p[k]=mix(a.p[k],b.p[k],f)
  return {time:t,p,falls:a.falls,passes:a.passes,boosts:a.boosts,off:mix(a.off,b.off,f),fleet:a.fleet,starts:a.starts,miss:a.miss,hour:a.hour,weather:a.weather,crash:null}
}

// Mark the first frame of an impact or the clean exit of a pass.
// Sliding under a truck can be a near miss too. Keep just one marker.
export function highlights(frames){
  const marks=[]
  let passes=0,crash,miss
  for(const frame of frames){
    const {time}=frame
    if(frame.crash && frame.crash.start!==crash)
      marks.push({time:frame.crash.start,kind:'Wipeout'})
    else if(frame.passes>passes)marks.push({time,kind:'Truck slide'})
    else if(frame.miss && frame.miss.time!==miss)
      marks.push({time:frame.miss.time,kind:'Near miss'})
    passes=frame.passes
    crash=frame.crash?.start
    miss=frame.miss?.time
  }
  return marks
}

// Jump back far enough to see the approach, or advance to the next pass.
export function jump(marks,time){
  if(!marks.length)return time
  const start=m=>Math.max(0,m.time-1.25)
  return start(marks.find(m=>start(m)>time+.08)??marks[0])
}

// Choose the verge once per pass so a rider on the outside line cannot
// run through the camera. The mount remains still throughout the pan.
export function mounts(frames){
  const sides=new Map()
  let anchor=20
  for(const {p} of frames){
    if(p.s<anchor)continue
    if(Math.abs(p.x)>.7)sides.set(anchor,-Math.sign(p.x))
    anchor+=anchor%240===20?119:121
  }
  return sides
}

function angle(s){
  const d=s%240
  return d<40?0:d<121?1:d<157?2:3
}

// Decide the angle at closest approach, then hold it across the pass.
// Planning from recorded time makes scrubbing and slow motion repeatable.
export function passShots(frames){
  const nearest=new Map(),cuts=[]
  let last
  for(const frame of frames){
    const {p,time,fleet,starts,crash}=frame
    const next=angle(p.s)
    if(next!==last)cuts.push(time)
    last=next
    if(crash)continue
    const car=fleet[starts.length-1]
    if(!car)continue
    const gap=Math.abs(position(car,frame)-p.s)
    if(gap<10 && gap<(nearest.get(car)?.gap??Infinity))
      nearest.set(car,{p,time,gap})
  }
  const shots=[]
  for(const [car,{p,time}] of nearest){
    const low=car.lift && Math.abs(p.x-car.x)<1.5
    const half=clamp((low?16:10)/Math.max(1,p.v-car.speed),.5,1.15)
    const side=car.lift?Math.sign(p.x-car.x):-Math.sign(car.x)
    const shot={start:time-half,end:time+half,low,x:car.x,side:side||1}
    // Absorb short fragments of the surrounding shot at either cut.
    for(const cut of cuts){
      if(cut<shot.start && shot.start-cut<.44)shot.start=cut
      if(cut>shot.end && cut-shot.end<.44)shot.end=cut
    }
    const previous=shots.at(-1)
    if(previous && shot.start-previous.end<.44)
      previous.end=shot.start=(shot.start+previous.end)/2
    shots.push(shot)
  }
  return shots
}

// The recording clock stays untouched. A short ramp takes the edge off
// the transition back to normal speed after the first bounce.
export function impactRate(age){
  if(age<0 || age>=1.04)return 1
  const u=clamp((age-.54)/.5,0,1)
  return .4+.6*u*u*(3-2*u)
}

// Distance-based cuts keep the rider in frame even after a slow corner.
export function shot(p,aspect,calm,verges,pass){
  const vertical=aspect<.82
  const {s,x}=p
  const to=point(s,x,.37)
  const section=Math.floor(s/240),d=s%240,side=section%2?1:-1
  const lens=f=>vertical?Math.min(96,f*1.7):f
  if(calm)return {from:point(s-4,x*.6,2),to,fov:lens(48)}
  if(pass){
    if(pass.low)return {from:point(s-2.85,pass.x,.56),to:point(s+1,x,.36),fov:vertical?82:59}
    return {from:point(s-3.4,pass.side*2.35,1.3),to:point(s,x,.45),fov:vertical?76:49}
  }
  const cut=angle(s)
  if(cut===0 || cut===2){
    const low=cut===2
    const offset=d-(low?139:20)
    const verge=verges.get(Math.round(s-offset))??(low?-side:side)
    const from=point(s-offset,verge*2.88,low?.38:1.55)
    // Ease the zoom with subject distance. A soft minimum keeps the
    // lens from snapping wide open as the rider passes the tripod.
    const distance=Math.hypot(offset,x-verge*2.88)
    const field=2*Math.atan((low?1.13:1.26)/Math.hypot(distance,1.3))*180/Math.PI
    // Wide side profiles need enough horizontal room for the rider's
    // feet, especially on tall phones at the closest point of the pan.
    const telephoto=!low && section%2===1
    const base=Math.hypot(telephoto?5.15:9.4,field)
    const fit=2*Math.atan(Math.tan(base*Math.PI/360)*1.13/aspect)*180/Math.PI
    return {from,to,fov:Math.max(base,Math.min(106,fit)),fixed:true}
  }
  if(cut===1){
    const t=(d-40)/81
    return {from:point(s+(vertical?4.05:3.45)-t*.94,clamp(x+side*(1.9-t),-2.7,2.7),.98-.53*t),to,fov:lens(vertical?51:40)}
  }
  const u=(d-157)/83
  // Plan the entire flight from its start. Never put the camera behind
  // a tunnel portal, the roof of a gallery or a bridge cross-member.
  const span=structures[course.index],start=section*240+157
  if(section%2===0 && (start+86<span.start || start-14>span.end)){
    const ease=.5-.5*Math.cos(Math.PI*u)
    const height=4.2+3.85*Math.sin(Math.PI*u)
    return {from:point(s-6.7+2.6*ease,1.58*(1-2*ease),height),
      to:point(s+1.25,x*.74,.32),fov:lens(43),aerial:true}
  }
  return {from:point(s-2.3-3.1*u,clamp(x*.61+side*(u-.5)*4.5,-2.62,2.62),.44+3.15*u*u),to,fov:lens(49)}
}
