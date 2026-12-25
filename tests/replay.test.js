import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ride,step,length,point} from '../src/ride.js'
import {record,sample,mounts,shot,highlights,jump} from '../src/replay.js'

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
      const camera=d=>shot({s:s+d,x},false,false,verges)
      assert.deepEqual(camera(-6).from,camera(6).from)
      assert.deepEqual(camera(0).to,point(s,x,.37))
      assert.ok(Math.hypot(...camera(0).from.map((v,i)=>v-camera(0).to[i]))>5)
    }
  }
})
