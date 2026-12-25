// Each cell is a committed burst. Press again to spend another.
// Keep the clock and the input edges in fixed-step time for replay verification.
export const capacity=3
export function meter(){
  return {cells:1,held:false,remaining:0,chain:0,expires:0,longest:0,used:0,slide:false}
}
export function discharge(r,input,dt){
  const m=r.rush,p=r.p
  if(r.time>m.expires)m.chain=0
  if(input.drag || Math.abs(p.x)>2.69)m.remaining=0
  else if(input.boost && !m.held && m.cells>=1){
    m.cells--
    m.remaining+=1.05
    m.used++
  }
  m.held=!!input.boost
  const on=m.remaining>0
  m.remaining=Math.max(0,m.remaining-dt)
  p.boost+=((on?1:0)-p.boost)*dt*(on?13:7)
  return on
}
export function earn(r,curve,clear,dt){
  const m=r.rush,p=r.p
  // Count an underpass only once even when both tyres narrowly clear.
  if(clear || r.miss?.time===r.time){
    m.chain++
    m.longest=Math.max(m.longest,m.chain)
    m.expires=r.time+5.25
    m.cells+=(clear?1.5:1)+Math.min(m.chain-1,4)*.125
  }
  // Bank speed from a controlled carve.
  m.slide=p.v>16 && Math.abs(p.x)<2.55 && p.drag>.32 &&
    Math.abs(curve)>.016 && p.lean*Math.sign(curve)>.48
  m.cells=Math.min(capacity,m.cells+(m.slide?dt*.58:0))
}
export function wipeout(r){
  if(!r.rush)return
  Object.assign(r.rush,{chain:0,remaining:0,cells:0,slide:false})
  r.p.boost=0
}
