import {test} from 'node:test'
import assert from 'node:assert/strict'
import {aperture} from '../src/aperture.js'
import {ride,step,length,point} from '../src/ride.js'
import {record,sample,mounts,shot,highlights,jump,passShots,impactRate} from '../src/replay.js'

test('replay keeps the actual pose, clock and exact finish between sample ticks',()=>{
  const r=ride(),frames=[]
  r.p.s=length-1.6
  r.splits=[15,33,57]
  record(frames,r,13.4)
  while(!r.done){
    const event=step(r,{steer:1,tuck:1})
    record(frames,r,13.4,event)
  }
  assert.equal(frames[0].p.lean,0)
  const pose=sample(frames,frames[1].time*.5)
  assert.equal(pose.p.lean,frames[1].p.lean*.5)
  assert.equal(pose.hour,13.4)
  assert.equal(sample(frames,r.time).p.s,length)
  assert.equal(frames.at(-1).time,r.time)
})

test('replay sampling holds the current weather until the recorded switch',()=>{
  const r=ride(),frames=[]
  record(frames,r,12,null,'Rain')
  for(let i=0;i<4;i++)step(r,{steer:0})
  record(frames,r,12,null,'Foggy')
  assert.equal(sample(frames,r.time*.5).weather,'Rain')
  assert.equal(sample(frames,r.time).weather,'Foggy')
})

test('crash playback stays at the verge until recovery and can be watched twice',()=>{
  const frames=[],r=ride()
  Object.assign(r.p,{s:247,x:3.34,v:28})
  r.dx=4
  record(frames,r,17)
  do{
    const event=step(r,{steer:1})
    record(frames,r,17,event)
  }while(r.crash)
  assert.ok(frames.length>60)
  const impact=frames[1]
  assert.equal(impact.crash.age,0)
  assert.equal(sample(frames,0).falls,0)
  assert.equal(sample(frames,impact.time+.12).falls,1)
  assert.equal(sample(frames,r.time).falls,1)
  assert.equal(sample(frames,impact.time-.001).crash,null)
  for(let i=0;i<2;i++){
    const fall=sample(frames,impact.time+.42)
    assert.equal(fall.crash.age,.42)
    assert.equal(fall.crash.v,impact.crash.v)
    assert.ok(sample(frames,r.time-.001).p.x>3.36)
    assert.equal(sample(frames,r.time).crash,null)
    assert.equal(sample(frames,r.time).p.x,1.15)
  }
})

test('impact slowdown respects the recording boundaries and eases back to full speed',()=>{
  assert.equal(impactRate(-.01),1)
  assert.equal(impactRate(0),.4)
  assert.equal(impactRate(.54),.4)
  for(let i=55;i<105;i++)assert.ok(impactRate(i/100)>=impactRate((i-1)/100))
  assert.equal(impactRate(1.04),1)
})

test('camera flights repeat on scrub and give way to structures, passes and reduced motion',()=>{
  const snap=(s,calm=false,pass)=>shot({s,x:.6},16/9,calm,new Map(),pass)
  const flight=snap(194)
  assert.ok(flight.aerial)
  assert.ok(!snap(690).aerial)
  assert.ok(!snap(194,true).aerial)
  assert.ok(!snap(194,false,{low:true,x:0}).aerial)
  assert.deepEqual(snap(194),flight)
})

test('replay markers prefer truck slides and do not duplicate persistent contact events',()=>{
  const miss={time:2},slide={time:5}
  const marks=highlights([
    {time:0,passes:0},{time:2,passes:0,miss},{time:3,passes:0,miss},
    {time:5,passes:1,miss:slide},{time:6,passes:1,miss:slide},
    {time:9,passes:1,miss:slide,crash:{start:9}},
    {time:9.1,passes:1,miss:slide,crash:{start:9}}
  ])
  assert.deepEqual(marks,[{time:2,kind:'Near miss'},{time:5,kind:'Truck slide'},{time:9,kind:'Wipeout'}])
  assert.equal(jump(marks,0),.75)
  assert.equal(jump(marks,.75),3.75)
  assert.equal(jump(marks,8),.75)
  assert.equal(jump([],3),3)
})

test('roadside camera stays fixed on the clear side through each pass',()=>{
  for(const x of [-2.9,2.9]){
    const verges=mounts(Array.from({length:length+1},(_,s)=>({p:{s,x}})))
    for(const s of [20,139,260,1700]){
      const camera=d=>shot({s:s+d,x},16/9,false,verges)
      assert.deepEqual(camera(-6).from,camera(6).from)
      assert.deepEqual(camera(0).to,point(s,x,.37))
      assert.ok(Math.hypot(...camera(0).from.map((v,i)=>v-camera(0).to[i]))>5)
    }
  }
})

test('narrow screens retain horizontal room for the whole board during tripod pans',()=>{
  const fov=aspect=>shot({s:20,x:0},aspect,false,new Map()).fov
  const width=aspect=>aspect*Math.tan(fov(aspect)*Math.PI/360)
  assert.ok(width(390/844)>=width(1)-1e-6)
  assert.ok(fov(390/844)>fov(16/9))
})

test('trackside blur follows focal length, distance and render resolution',()=>{
  const wide=aperture(55,1080,4,false)
  assert.ok(wide.far>0)
  assert.ok(aperture(35,1080,4,false).far>wide.far)
  assert.ok(aperture(55,1080,8,false).far<wide.far)
  assert.equal(aperture(55,540,4,false).far,wide.far*.5)
  assert.equal(aperture(10,2160,2,false).far,15)
  assert.equal(aperture(10,2160,2,true).far,8)
})

test('replay chooses one angle for the whole overtake and absorbs short cuts',()=>{
  const fleet=[{order:0,lift:true,x:.1,speed:5},{order:1,lift:false,x:1,speed:-9}]
  // Cross the truck at 2 s and the SUV at 3.6 s. Swerve across the
  // approach so the truck cannot trigger a second cut on the way in.
  const starts=[{time:0,s:40},{time:3,s:95.4}]
  const frames=Array.from({length:181},(_,i)=>{
    const time=i/30
    return {time,p:{v:25,s:time*25,x:time<1.8?2:time<3?.1:-1},fleet,starts:starts.slice(0,time<3?1:2)}
  })
  const shots=passShots(frames)
  assert.equal(shots.length,2)
  assert.equal(shots[0].low,true)
  assert.equal(shots[1].side,-1)
  assert.equal(shots[0].end,shots[1].start) // absorb the gap between passes
  const camera=i=>{
    const {p,time}=frames[i]
    return shot(p,16/9,false,new Map(),shots.find(c=>time>=c.start && time<c.end))
  }
  for(const i of [60,72,48,60]){
    assert.deepEqual(camera(i).from,point(frames[i].p.s-2.85,.1,.56))
  }
  assert.equal(camera(10).fixed,true)
  assert.deepEqual(camera(108).from,point(90-3.4,-2.35,1.3))
  assert.deepEqual(shot(frames[60].p,16/9,true,new Map(),shots[0]),shot(frames[60].p,16/9,true,new Map()))
})
