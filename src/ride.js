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
const fps=30
export function sample(frames,t){
  const k=clamp(t*fps,0,frames.length-1), i=Math.floor(k)
  const a=frames[i],b=frames[i+1]||a
  return {s:mix(a.s,b.s,k-i), x:mix(a.x,b.x,k-i), v:mix(a.v,b.v,k-i),
    lean:mix(a.lean,b.lean,k-i), tuck:mix(a.tuck,b.tuck,k-i),
    drag:mix(a.drag,b.drag,k-i), wave:mix(a.wave,b.wave,k-i)}
}
export function score(pip,kit,window=6) {
  const gap=pip.s-kit.s, space=Math.abs(pip.x-kit.x)
  if(Math.abs(gap)>window) return 'Pip was '+Math.abs(gap).toFixed(1)+' m '+(gap>0?'ahead':'behind')
  if(Math.max(Math.abs(pip.x),Math.abs(kit.x))>3) return 'Outside the road'
  if(space<1.2) return 'Too close · '+space.toFixed(1)+' m apart'
  return ''
}
export function ride(day=null) {
  const p={s:0,x:day?1.5:0,v:4,lean:0,tuck:0,drag:0,wave:0}
  return {p,day,frames:[{...p}],shots:[],tick:0,time:0,dx:0,off:0,waveEnd:-1,done:false}
}
export function retry(r,index,offRoad=false) {
  const source=offRoad?r:r.day||r
  const shot=offRoad?null:source.shots[index]
  const start=shot?shot.time-8:r.time-(offRoad?2.5:4)
  let frame=clamp(Math.floor(start*fps),0,source.frames.length-1)
  if(offRoad)while(frame>0 && Math.abs(source.frames[frame].x)>2.48)frame--
  // Kit may have passed an earlier gate later than the new resync time.
  // Preserve its original footage before truncating the main timeline.
  if(source===r.day){
    for(const a of r.shots.slice(0,index)){
      if(a.clip || a.time+4<frame/fps)continue
      const first=Math.max(0,Math.floor((a.time-2)*fps))
      a.clip={start:first/fps,frames:r.frames.slice(first,first+6*fps)}
    }
  }
  r.p={...source.frames[frame],wave:0}
  if(source===r.day) r.p.x+=r.p.x<=0?1.55:-1.55
  r.frames=r.frames.slice(0,frame)
  // After resync, a gap in Kit's recording is filled along the recorded daylight path.
  for(let i=r.frames.length;i<frame;i++) r.frames.push({...source.frames[i]})
  r.frames.push({...r.p})
  r.tick=frame*4
  r.time=frame/fps
  r.shots=r.shots.filter((_,i)=>gates[i].s<=r.p.s && i<index)
  r.done=false
  r.off=r.dx=0
  r.waveEnd=-1
}
export function step(r,input,window=6) {
  if(r.done) return
  const p=r.p
  r.time=++r.tick*dt
  const curve=bend(p.s).curve, drag=input.drag||0, tuck=drag?0:input.tuck||0
  p.tuck=mix(p.tuck,tuck,dt*6)
  p.drag=mix(p.drag,drag,dt*10)
  p.lean=mix(p.lean,input.steer||0,dt*11)
  p.wave=clamp(Math.min((r.waveEnd-r.time)*7,(r.time+1-r.waveEnd)*7),0,1)
  const scrub=clamp((Math.abs(p.x)-2.69)*2.8,0,1)
  const slope=(elevation(p.s)-elevation(p.s+1))-.09
  const gap=r.day?sample(r.day.frames,r.time).s-p.s:0
  // Extra tuck power when catching a faster recorded line.
  const goal=9.95+slope*9+p.tuck*(2.25+clamp(gap*.28,0,3.8))-p.drag*(3.48+clamp(-gap*.18,0,1.9))
  p.v+=dt*((goal-p.v)*(drag?1.85:.82)-scrub*6.6-Math.abs(p.lean)*.24)
  p.v=clamp(p.v,3.6,16.5)
  const steer=p.lean*(4.25-p.tuck*.6+p.drag*.35)
  const drift=curve*p.v*p.v*.435
  r.dx=mix(r.dx,steer-drift,dt*(8-2*p.tuck+4*p.drag))
  p.x+=dt*r.dx
  if(Math.abs(p.x)>3.36) return 'off'
  r.off=scrub
  const prev=p.s
  p.s=Math.min(length,p.s+dt*p.v/(1-curve*p.x))
  if(r.tick%4===0 || p.s===length) r.frames.push({...p})
  const gate=gates[r.shots.length]
  if(gate && p.s>=gate.s){
    const time=r.time-dt*(p.s-gate.s)/(p.s-prev)
    const pip=r.day?sample(r.day.frames,time):null
    const miss=pip?score(pip,{...p,s:gate.s},window):''
    r.shots.push({time,miss,wave:!!(pip && !miss && pip.wave>.2 && p.wave>.2)})
    return 'shot'
  }
  if(p.s===length){ r.done=true;return 'finish' }
}
