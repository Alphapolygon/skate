import {mix,point,clamp} from './ride.js'

// Copy at 30 Hz, keeping sub-frame timestamps for impacts, recoveries and finish.
export function record(frames,r,hour,event){
  if(r.tick%4 && !event && frames.at(-1)?.starts===r.starts)return
  frames.push({time:r.time,p:{...r.p},off:r.off,fleet:r.fleet,starts:r.starts,miss:r.miss,hour,crash:r.crash?{...r.crash}:null})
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
  return {time:t,p,off:mix(a.off,b.off,f),fleet:a.fleet,starts:a.starts,miss:a.miss,hour:a.hour,crash:null}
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

// Distance-based cuts keep the rider in frame even after a slow corner.
export function shot(p,vertical,calm,verges){
  const {s,x}=p
  const to=point(s,x,.37)
  const section=Math.floor(s/240),d=s%240,side=section%2?1:-1
  const lens=f=>vertical?Math.min(96,f*1.7):f
  if(calm)return {from:point(s-4,x*.6,2),to,fov:lens(48)}
  if(d<40 || (d>=121 && d<157)){
    const low=d>=121
    const offset=d-(low?139:20)
    const verge=verges.get(Math.round(s-offset))??(low?-side:side)
    const from=point(s-offset,verge*2.88,low?.38:1.55)
    const distance=Math.hypot(offset,x-verge*2.88)
    return {from,to,fov:lens(clamp(180/Math.max(distance,3),17,60))}
  }
  if(d<121){
    const t=(d-40)/81
    return {from:point(s+(vertical?4.05:3.45)-t*1.18,clamp(x+side*(1.9-t),-2.7,2.7),.98-.61*t),to,fov:lens(vertical?51:47)}
  }
  const u=(d-157)/83
  return {from:point(s-2.3-3.1*u,clamp(x*.61+side*(u-.5)*4.5,-2.62,2.62),.44+3.15*u*u),to,fov:lens(49)}
}
