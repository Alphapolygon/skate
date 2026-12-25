// Positions are in road coordinates. Moving vehicles start beyond the last
// approach and have a reserved stretch of road, even on a slow run.
export const fleet=[
  // distance, lateral position, speed (negative is oncoming), paint, lift
  [108, 1.12, 0,0xcc3f26],
  [193,-1.23, 0,0xf2bc43],
  [280, .06, 0,0x098787,true],
  [385,-1.05,-11,0xf0f0d7],
  [493, 1.08, 0,0x3381b3],
  [572,-1.02, 0,0xd35223],
  [661, .05, 6,0xe8891a,true],
  [756, 1.06, 0,0xf2ebce],
  [839,-1.13,-10,0x29849e],
  [947, 1.03, 0,0xc3362a],
  [1031,-1.08,0,0xe9aa31],
  [1110,-.08,-9,0x297798,true],
  [1202, 1.13,0,0xe8522d],
  [1300,-1.04,0,0x42937a],
  [1392, 1.14,6,0xf0ce91],
  [1490,-1.06,0,0xc13b29],
  [1564, .11,0,0xb03d26,true],
  [1663, 1.06,-11,0xe1bb58]
].map(([s,x,speed,color,lift=false],id)=>{
  const start=s+(speed<0?31:speed>0?-29:0)
  return {id,s,x,speed,start,color,lift,half:lift?3.04:2.33,width:lift?1.32:1}
})

export function moveTraffic(r){
  for(const car of fleet){
    if(car.speed && r.starts[car.id]==null && car.start-r.p.s<=104){
      // Copy on write so replay samples may safely share the activation times.
      r.starts={...r.starts,[car.id]:r.time}
    }
  }
}

export function position(car,r){
  if(!car.speed)return car.start
  if(r.stops[car.id]!=null)return r.stops[car.id]
  const age=r.time-(r.starts[car.id]??r.time)
  const travel=Math.max(0,age)*Math.abs(car.speed)
  // Ease to a stop before reaching the next vehicle's stretch of road.
  const limit=car.speed<0?94:60
  const remaining=Math.max(0,limit+12-travel)
  const distance=travel<limit-12?travel:limit-remaining*remaining/48
  return car.start+Math.sign(car.speed)*distance
}

// Require the whole board to clear the vehicle. The opening is between
// the tyres, so clipping either wheel is a crash even in a full tuck.
export function contact(r){
  const p=r.p
  for(const car of fleet){
    const gap=position(car,r)-p.s
    if(gap>car.half+1.05 || gap< -car.half-.8)continue
    const dx=Math.abs(p.x-car.x)
    const reach=.41+.13*Math.abs(p.lean)
    if(dx>car.width+reach)continue
    if(car.lift && dx+reach<.96 && p.tuck>=.72 && p.wave<.1){
      r.under=car.id
      return
    }
    return car
  }
  if(r.under!=null){
    r.passes++
    r.under=null
    return 'clear'
  }
}
