export const length = 720
export const gates = [
  {s:150, name:'Fern Gate'}, {s:390, name:'The Elbow'}, {s:650, name:'Last Post'}
]
export const clamp = (x,l,h) => Math.max(l,Math.min(h,x))
export const mix = (a,b,f) => a+(b-a)*f
// Distance and compass heading. The derivative drives both the banking and the handling.
export const turns = [
  // Rolling start, linked S and the opening camera.
  [0,0],[12,0],[44,46],[55,46],[93,-36],[102,-36],[129,5],
  [137,5],[162,32],
  // Fast reversal into two offset bends. A short straight sets up the Elbow.
  [177,32],[212,-51],[218,-51],[251,27],[262,27],[289,-22],
  [298,-22],[333,54],[355,54],[393,-58],
  // Countersteer out of the hairpin, then a descending double switchback.
  [400,-58],[435,24],[442,24],[468,-18],[477,-18],[502,30],
  [511,30],[544,-61],[550,-61],[588,40],
  // Room to pair up at Last Post, then a final flick past the finish.
  [601,40],[636,-9],[666,-9],[688,22],[693,22],[715,-10],[740,-10]
]
export function bend(s) {
  let i=1
  while(i<turns.length-1 && s>turns[i][0]) i++
  const [a,u]=turns[i-1], [b,v]=turns[i]
  const f=clamp((s-a)/(b-a),0,1)*Math.PI
  return {angle:mix(u,v,(1-Math.cos(f))/2)*Math.PI/180,
    curve:Math.sin(f)*(v-u)*Math.PI**2/(360*(b-a))}
}
export function elevation(s) {
  return -.092*s+1.25*Math.sin((s+13)*.045)+.62*Math.sin((s-6)*.08)
}
const route=[{x:0,z:0}]
for(let i=0;i<800;i++){
  const {angle}=bend(i+.5)
  route.push({x:route[i].x+Math.sin(angle),z:route[i].z-Math.cos(angle)})
}
export function point(s,x=0,y=0) {
  const i=clamp(Math.floor(s),0,798), a=route[i],b=route[i+1]
  const {angle,curve}=bend(s)
  return [mix(a.x,b.x,s-i)+x*Math.cos(angle),elevation(s)+y-x*curve*1.35,
    mix(a.z,b.z,s-i)+x*Math.sin(angle)]
}
export const dt=1/120
export const crashSeconds=2.35

export function ride() {
  const p={s:0,x:0,v:4,lean:0,tuck:0,drag:0,wave:0}
  return {p,splits:[],tick:0,time:0,dx:0,off:0,waveEnd:-1,done:false,crash:null,falls:0}
}

function recover(r){
  Object.assign(r.p,{x:Math.sign(r.p.x)*1.15,v:3.6,lean:0,tuck:0,drag:0,wave:0})
  r.crash=null
  r.waveEnd=-1
  r.dx=r.off=0
}

export function step(r,input) {
  if(r.done) return
  const p=r.p
  r.time=++r.tick*dt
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
  const slope=(elevation(p.s)-elevation(p.s+1))-.09
  const goal=9.95+slope*9+p.tuck*2.25-p.drag*3.48
  p.v+=dt*((goal-p.v)*(drag?1.85:.82)-scrub*6.6-Math.abs(p.lean)*.24)
  p.v=clamp(p.v,3.6,16.5)
  const steer=p.lean*(4.25-p.tuck*.6+p.drag*.35)
  const drift=curve*p.v*p.v*.435
  r.dx=mix(r.dx,steer-drift,dt*(8-2*p.tuck+4*p.drag))
  p.x+=dt*r.dx
  if(Math.abs(p.x)>3.36){
    if(p.v>6.8 || Math.abs(r.dx)>3.15){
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
}

export const riders=['Pip','Kit']
export const rankTimes=entries=>entries.filter(a=>a && riders.includes(a.rider) &&
  Number.isFinite(a.time) && a.time>0 && Number.isFinite(a.date) &&
  Array.isArray(a.splits) && a.splits.length===gates.length && a.splits.every(Number.isFinite)
).sort((a,b)=>a.time-b.time).slice(0,10)
