import {clearance} from './contact.js'
import {course} from './road.js'

// Mesh identities stay stable so retries can reuse the same GPU resources.
const paints=[0xcc3f26,0xf2bc43,0xf0f0d7,0x3381b3,0xd35223,0xf2ebce,0x29849e,
  0xc3362a,0xe9aa31,0xe8522d,0x42937a,0xf0ce91,0xc13b29,0xe1bb58]
const trucks=[0x098787,0xe8891a,0x297798,0xb03d26]
export const models=[...paints,...trucks].map((color,id)=>{
  const lift=id>=paints.length
  return {id,color,lift,half:lift?3.04:2.33,width:lift?1.32:1}
})

function shuffle(list,random){
  for(let i=list.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1))
    ;[list[i],list[j]]=[list[j],list[i]]
  }
  return list
}

// Restart the same sequence for each attempt, independent of scenery and mode.
export function trafficRandom(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}

// Preserve the generator and its draw order for saved replays.
export function traffic(random=trafficRandom(course.trafficSeed),length=course.length){
  const small=shuffle(models.filter(m=>!m.lift),random)
  const large=shuffle(models.filter(m=>m.lift),random)
  const slots=[1,5,10,14].map(i=>i+Math.floor(random()*3))
  let lane=0,streak=0
  return models.map((_,i)=>{
    const model=(slots.includes(i)?large:small).pop()
    const s=(105+91*i+(random()-.5)*31)*length/1720
    const down=i<models.length-1 && random()<.47
    const speed=down?4.5+random()*2:-8-random()*5
    let side=random()<.5?-1:1
    if(streak>=2)side=-lane
    streak=side===lane?streak+1:1
    lane=side
    const x=model.lift?(random()-.5)*.44:side*(.98+random()*.29)
    return {...model,order:i,s,x,speed,start:s-speed*4.6}
  })
}

// Start beyond the approach, then travel at a constant m/s independent
// of rider speed. Delay the next arrival after a slow section or wipeout.
export function moveTraffic(r){
  const i=r.starts.length
  const car=r.fleet[i]
  if(!car || car.s-r.p.s>118 || r.crash)return
  if(i && position(r.fleet[i-1],r)-r.p.s> -6)return
  const lead=Math.max(car.start-r.p.s,car.speed<0?85:49)
  // Immutable schedules can be shared by every replay sample.
  r.starts=[...r.starts,{time:r.time,s:r.p.s+lead}]
}

export function position(car,r){
  const start=r.starts[car.order]
  if(!start)return Infinity
  return start.s+car.speed*(r.time-start.time)
}

// Keep the closest point of the encounter, but only reward a clean exit.
// A wheel strike or a late collision cancels the pending near miss.
export function contact(r){
  const p=r.p
  for(const car of r.fleet){
    if(car.order<r.starts.length-1)continue
    const d=position(car,r)
    if(Math.abs(d-p.s)>car.half+1.55)continue
    const {gap,hit,inside}=clearance(p,r.time,car,d)
    if(hit)return car
    if(inside)r.under=car.id
    if(gap<.36 && p.v-car.speed>10 && (!r.close || gap<r.close.gap)){
      const side=Math.sign(car.x-p.x)||1
      r.close={id:car.id,side:r.under==null?side:-side,gap:Math.max(0,gap)}
    }
    return
  }
  if(r.close){
    r.miss={...r.close,time:r.time,strength:1-.55*r.close.gap/.36}
    r.misses++
    r.close=null
  }
  if(r.under!=null){
    r.passes++
    r.under=null
    return 'clear'
  }
}
