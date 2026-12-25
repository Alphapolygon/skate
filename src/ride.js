import {waterDepth,rainExposure} from './water.js'
import {traffic,moveTraffic,contact,position} from './traffic.js'

import {length,gates,grade,bend,clamp,mix} from './road.js'
import {meter,discharge,earn,wipeout} from './rush.js'
export * from './road.js'

export const dt=1/120
export const crashSeconds=2.35

export function ride(random=Math.random,rush=false) {
  const p={s:0,x:0,v:8,lean:0,tuck:0,drag:0,wave:0}
  if(rush)p.boost=0
  return {p,slip:0,rush:rush?meter():null,splits:[],tick:0,time:0,dx:0,off:0,waveEnd:-1,done:false,crash:null,falls:0,peak:0,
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
  r.dx=r.off=r.slip=0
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
  // Water builds up quickly under the wheels, then drains over a few
  // metres. Avoid abrupt steering kicks at puddle edges or roof seams.
  const rain=!!input.rain
  const depth=input.legacy?0:waterDepth(p.s,p.x,rain)
  const speed=clamp((p.v-10)/20,0,1)
  const film=rain?.07+.17*depth*depth:.17*depth
  const slip=film*rainExposure(p.s)*(1-scrub)*(.28+.72*speed)
  r.slip=mix(r.slip,slip,dt*(slip>r.slip?23:9))
  const slope=grade(p.s)
  const goal=23.6+27*(slope-.235)+p.tuck*9.5-p.drag*11
  // A committed slide sheds speed. Entering a switchback at full tuck
  // overcomes even maximum steering until the rider gets back under control.
  const change=(goal-p.v)*(drag?1.62:.69)
  const brake=drag && change<0?1-1.18*r.slip:1
  p.v+=dt*(change*brake-scrub*16-Math.abs(p.lean)*1.48)
  const firing=r.rush && discharge(r,input,dt)
  if(firing)p.v+=dt*(18+Math.max(0,34-p.v)*.7)
  p.v=clamp(p.v,7,r.rush?41.5:34.4)
  r.peak=Math.max(r.peak,p.v)
  const steer=p.lean*(5.65-p.tuck*.95+p.drag*.58)
  const drift=curve*p.v*p.v*.275
  // Let a loaded turn run wider but keep countersteering responsive.
  const correcting=steer*r.dx<0
  const response=(9-2*p.tuck+4*p.drag)*(1-r.slip*(correcting?.36:1.05))
  r.dx=mix(r.dx,steer*(1-.72*r.slip)-drift,dt*response)
  p.x+=dt*r.dx
  // Advance both the rider and traffic to this tick before testing contact.
  const prev=p.s
  const travel=dt*p.v/(1-curve*p.x)
  p.s=Math.min(length,p.s+travel)
  const collision=contact(r)
  if(collision && collision!=='clear'){
    const side=collision.x>0?1:-1
    r.crash={age:0,start:r.time,v:p.v,side,lateral:Math.abs(r.dx),vehicle:collision.id,
      origin:p.x}
    r.under=r.close=null
    r.falls++
    wipeout(r)
    p.v=0
    return 'crash'
  }
  if(Math.abs(p.x)>3.36){
    p.s=prev
    wipeout(r)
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
  if(r.rush)earn(r,curve,collision==='clear',dt)
  r.off=scrub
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
