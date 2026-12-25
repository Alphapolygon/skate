import {traffic,moveTraffic,contact,position} from './traffic.js'

import {tracks} from './tracks.js'

export let course,length,gates,turns
export const clamp = (x,l,h) => Math.max(l,Math.min(h,x))
export const mix = (a,b,f) => a+(b-a)*f
export function bend(s) {
  let i=1
  while(i<turns.length-1 && s>turns[i][0]) i++
  const [a,u]=turns[i-1], [b,v]=turns[i]
  const f=clamp((s-a)/(b-a),0,1)*Math.PI
  return {angle:mix(u,v,(1-Math.cos(f))/2)*Math.PI/180,
    curve:Math.sin(f)*(v-u)*Math.PI**2/(360*(b-a))}
}
// s measures distance along the surface, including the vertical drop.
export const grade=s=>course.grade(s)
const route=[]
// A course is changed only from the title or results screen.
export function selectTrack(index){
  if(!tracks[index])throw new RangeError('Unknown track')
  course=tracks[index]
  length=course.length
  gates=course.gates
  turns=course.turns
  route.length=0
  route.push({x:0,y:0,z:0})
  for(let i=0;i<length+104;i++){
    const {angle}=bend(i+.5),drop=grade(i+.5),run=Math.sqrt(1-drop*drop)
    route.push({x:route[i].x+Math.sin(angle)*run,y:route[i].y-drop,z:route[i].z-Math.cos(angle)*run})
  }
}
selectTrack(0)
export function elevation(s){
  const i=clamp(Math.floor(s),0,route.length-2)
  return mix(route[i].y,route[i+1].y,s-i)
}
export const bankAngle=s=>bend(s).curve*2.9
export function point(s,x=0,y=0) {
  const i=clamp(Math.floor(s),0,route.length-2),a=route[i],b=route[i+1]
  const {angle,curve}=bend(s)
  return [mix(a.x,b.x,s-i)+x*Math.cos(angle),mix(a.y,b.y,s-i)+y-x*curve*2.9,
    mix(a.z,b.z,s-i)+x*Math.sin(angle)]
}
export const dt=1/120
export const crashSeconds=2.35

export function ride(random=Math.random) {
  const p={s:0,x:0,v:8,lean:0,tuck:0,drag:0,wave:0}
  return {p,splits:[],tick:0,time:0,dx:0,off:0,waveEnd:-1,done:false,crash:null,falls:0,peak:0,
    fleet:traffic(random,length),starts:[],under:null,passes:0,close:null,miss:null,misses:0}
}

function recover(r){
  let x=Math.sign(r.p.x)*1.15
  // Cars keep rolling during the tumble. Restart on the clear side of
  // any vehicle still nearby, without rewinding into the previous car.
  const obstacle=r.fleet.find(car=>{
    const gap=position(car,r)-r.p.s
    return gap>=-car.half-.8 && gap<22
  })
  if(obstacle)x=-Math.sign(obstacle.x)*(obstacle.lift?2.23:1.55)
  r.under=r.close=null
  Object.assign(r.p,{x,v:8,lean:0,tuck:0,drag:0,wave:0})
  r.crash=null
  r.waveEnd=-1
  r.dx=r.off=0
}

export function step(r,input) {
  if(r.done) return
  const p=r.p
  r.time=++r.tick*dt
  moveTraffic(r)
  if(r.crash){
    r.crash.age=r.time-r.crash.start
    if(r.crash.age>=crashSeconds){
      recover(r)
      return 'recover'
    }
    return
  }
  const curve=bend(p.s).curve, drag=input.drag||0, tuck=drag?0:input.tuck||0
  p.tuck=mix(p.tuck,tuck,dt*6)
  p.drag=mix(p.drag,drag,dt*10)
  p.lean=mix(p.lean,input.steer||0,dt*11)
  p.wave=clamp(Math.min((r.waveEnd-r.time)*7,(r.time+1-r.waveEnd)*7),0,1)
  const scrub=clamp((Math.abs(p.x)-2.69)*2.8,0,1)
  const slope=grade(p.s)
  const goal=23.6+27*(slope-.235)+p.tuck*9.5-p.drag*11
  // A committed slide sheds speed. Entering a switchback at full tuck
  // overcomes even maximum steering until the rider gets back under control.
  p.v+=dt*((goal-p.v)*(drag?1.62:.69)-scrub*16-Math.abs(p.lean)*1.48)
  p.v=clamp(p.v,7,34.4)
  r.peak=Math.max(r.peak,p.v)
  const steer=p.lean*(5.65-p.tuck*.95+p.drag*.58)
  const drift=curve*p.v*p.v*.275
  r.dx=mix(r.dx,steer-drift,dt*(9-2*p.tuck+4*p.drag))
  p.x+=dt*r.dx
  const collision=contact(r)
  if(collision && collision!=='clear'){
    const side=collision.x>0?1:-1
    r.crash={age:0,start:r.time,v:p.v,side,lateral:Math.abs(r.dx),vehicle:collision.id,
      origin:p.x}
    r.under=r.close=null
    r.falls++
    p.v=0
    return 'crash'
  }
  if(Math.abs(p.x)>3.36){
    if(p.v>13 || Math.abs(r.dx)>3.15){
      r.close=null
      r.crash={age:0,start:r.time,v:p.v,side:Math.sign(p.x),lateral:Math.abs(r.dx)}
      r.falls++
      p.v=0
      return 'crash'
    }
    recover(r)
    return 'off'
  }
  r.off=scrub
  const prev=p.s
  const travel=dt*p.v/(1-curve*p.x)
  p.s=Math.min(length,p.s+travel)
  const gate=gates[r.splits.length]
  if(gate && p.s>=gate.s){
    r.splits.push(r.time-dt*(p.s-gate.s)/travel)
    return 'split'
  }
  if(p.s===length){
    r.time-=dt*(1-(length-prev)/travel)
    r.done=true
    return 'finish'
  }
  if(collision==='clear')return 'clear'
  if(r.miss?.time===r.time)return 'near'
}

export const riders=['Pip','Kit']
export const rankTimes=entries=>entries.filter(a=>a && riders.includes(a.rider) &&
  Number.isFinite(a.time) && a.time>0 && Number.isFinite(a.date) &&
  Array.isArray(a.splits) && a.splits.length===gates.length && a.splits.every(Number.isFinite)
).sort((a,b)=>a.time-b.time).slice(0,10)
