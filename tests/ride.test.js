import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ride,step,bend,rankTimes,clamp,turns,length,crashSeconds,dt} from '../src/ride.js'
import {position} from '../src/traffic.js'
import {tumble} from '../src/crash.js'

// Aim for the free lane or the centre of a raised truck. The keyboard
// driver can only change buttons every 250 ms, with no analogue steering.
function run(style,seed=11*491){
  const r=ride(()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296))
  let input
  while(!r.done && r.time<180){
    const {s,v,x,tuck,drag}=r.p
    if(style!=='keys' || r.tick%30===0){
      let severity=0
      for(let d=0;d<.82*v;d+=3)severity=Math.max(severity,Math.abs(bend(s+d).curve))
      const car=r.fleet.find(c=>{
        const gap=position(c,r)-s
        return gap>=-c.half-1 && gap<Math.max(34,1.64*(v-c.speed))
      })
      const under=car?.lift && style!=='coast'
      const target=!car?0:under?car.x:-Math.sign(car.x)*(car.lift?2.36:1.28)
      const slow=severity>.027 && !under && style!=='tuck'
      let steer=clamp((bend(s+v*.19).curve*v*v*.275+(target-x)*3.2-r.dx*.5)/(5.65-tuck*.95+drag*.58),-1,1)
      if(style==='keys')steer=Math.abs(steer)>.45?Math.sign(steer):0
      input={steer,tuck:style!=='coast'&&!slow?1:0,drag:slow&&v>21?1:0}
    }
    const result=step(r,input)
    if(style!=='tuck')assert.ok(!['off','crash'].includes(result),'Lost control at '+r.p.s)
  }
  assert.equal(r.starts.length,18)
  assert.equal(r.splits.length,3)
  assert.equal(r.p.s,length)
  return r
}
test('Mill Road pace and gates',()=>{
  const fast=run('race'),cruise=run('coast')
  console.log('Race',fast.time,'Peak km/h',fast.peak*3.6,'Coast',cruise.time)
  assert.equal(fast.passes,4)
  assert.equal(cruise.passes,0)
  assert.ok(fast.time>=60 && fast.time<72)
  assert.ok(fast.peak*3.6>=120 && fast.peak*3.6<125)
  assert.ok(cruise.time>70 && cruise.time<=90)
})
test('staying tucked through the hairpins overwhelms steering',()=>{
  assert.ok(run('tuck').falls>=2)
})
test('checkpoints give cumulative splits and finish stops the clock',()=>{
  const r=run('coast')
  assert.ok(r.splits[0]>0 && r.splits[0]<r.splits[1] && r.splits[1]<r.splits[2] && r.splits[2]<r.time)
  const time=r.time
  step(r,{tuck:1})
  assert.equal(r.time,time)
})
test('top ten local times combine both riders and exclude invalid results',()=>{
  const times=Array.from({length:15},(_,i)=>({rider:i%2?'Pip':'Kit',time:78-i,splits:[15,37,59],date:1234}))
  const scores=rankTimes([null,...times,{...times[0],time:-3}])
  assert.equal(scores.length,10)
  assert.equal(scores[0].time,64)
  assert.equal(scores[0].rider,'Kit')
  assert.equal(scores[1].rider,'Pip')
  assert.equal(scores[9].time,73)
})
test('digital steering and braking can clear every vehicle and slide under four trucks',()=>{
  const r=run('keys')
  assert.equal(r.passes,4)
  assert.ok(r.time>=60 && r.time<=90)
})
test('switchbacks have room for both riders and a continuous road surface',()=>{
  const changes=turns.slice(1).map(([,heading],i)=>heading-turns[i][1]).filter(Boolean)
  assert.equal(changes.length,19)
  assert.ok(changes.filter(a=>Math.abs(a)>=90).length>=3)
  for(let s=0;s<length;s+=.25){
    // Even the inside shoulder must advance along the track without folding.
    assert.ok(1-3.36*Math.abs(bend(s).curve)>.7)
  }
})
test('a scrape slows the board without a wipeout',()=>{
  const r=ride()
  Object.assign(r.p,{v:24,x:2.9})
  assert.equal(step(r,{}),undefined)
  assert.ok(r.p.v<24 && r.off>0)
  Object.assign(r.p,{v:4,x:3.37})
  assert.equal(step(r,{}),'off')
  assert.equal(r.falls,0)
})
test('a hard exit on either verge ejects the rider and costs time without advancing the course',()=>{
  for(const side of [-1,1]){
    const r=ride()
    Object.assign(r.p,{x:side*3.35,s:368,v:28})
    r.dx=side*3.6
    r.splits=[15]
    assert.equal(step(r,{steer:side}),'crash')
    const start=r.time
    const fall=tumble(r.crash)
    let highest=0,separation=0
    for(let i=0;r.crash && i<300;i++){
      const {hip,joints,boardPosition}=fall(r.crash.age)
      assert.ok(hip.y>=.135 && Math.abs(hip.x)<3.36)
      highest=Math.max(highest,hip.y)
      separation=Math.max(separation,hip.distanceTo(boardPosition))
      for(const limb of joints){
        assert.ok(Math.abs(limb.knee.distanceTo(limb.foot)-.44)<.04)
        assert.ok(Math.abs(limb.hand.distanceTo(limb.elbow)-.337)<.04)
      }
      step(r,{})
    }
    assert.equal(r.crash,null)
    assert.ok(highest>.7 && separation>1.5)
    assert.ok(Math.abs(r.time-start-crashSeconds)<=dt)
    assert.equal(r.p.s,368)
    assert.deepEqual(r.splits,[15])
    assert.ok(Math.abs(r.p.x)<2 && r.p.v===8)
    step(r,{tuck:1})
    assert.ok(r.p.s>368)
  }
})
