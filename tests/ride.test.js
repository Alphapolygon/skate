import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ride,step,bend,rankTimes,clamp,turns,length,crashSeconds,dt} from '../src/ride.js'
import {tumble} from '../src/crash.js'

function run(tuck,target=0){
  const r=ride()
  while(!r.done && r.time<180){
    const p=r.p
    const steer=(bend(p.s+2.6).curve*p.v*p.v*.435+(target-p.x)*2.1)/(4.25-tuck*.6)
    const result=step(r,{steer:Math.max(-1,Math.min(1,steer)),tuck})
    assert.ok(!['off','crash'].includes(result))
  }
  assert.equal(r.splits.length,3)
  assert.equal(r.p.s,720)
  return r
}
test('Mill Road pace and gates',()=>{
  const fast=run(1), cruise=run(0)
  console.log('Full tuck', fast.time,'Coasting',cruise.time)
  assert.ok(fast.time>=60 && fast.time<65)
  assert.ok(cruise.time>70 && cruise.time<=90)
})
test('checkpoints give cumulative splits and finish stops the clock',()=>{
  const r=run(0)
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
test('digital steering and braking on the tighter bends',()=>{
  const r=ride()
  let input
  for(let i=0;i<120*95 && !r.done;i++){
    if(i%30===0){
      const curve=bend(r.p.s+2.6).curve
      const error=r.p.x+r.dx*.15-curve*r.p.v*r.p.v*.21
      input={steer:Math.abs(error)>.48?-Math.sign(error):0,drag:Math.abs(curve)>.035?1:0}
    }
    assert.ok(!['off','crash'].includes(step(r,input)))
  }
  assert.ok(r.done)
  console.log('Braking through tighter turns',r.time)
  assert.ok(r.time>=80 && r.time<=90)
})
test('switchbacks have room for both riders and a continuous road surface',()=>{
  const changes=turns.slice(1).map(([,heading],i)=>heading-turns[i][1]).filter(Boolean)
  assert.equal(changes.length,17)
  assert.ok(changes.filter(a=>Math.abs(a)>=90).length>=3)
  for(let s=0;s<length;s+=.25){
    // Even the inside shoulder must advance along the track without folding.
    assert.ok(1-3.36*Math.abs(bend(s).curve)>.7)
  }
})
test('a scrape slows the board without a wipeout',()=>{
  const r=ride()
  Object.assign(r.p,{v:10,x:2.9})
  assert.equal(step(r,{}),undefined)
  assert.ok(r.p.v<10 && r.off>0)
  Object.assign(r.p,{v:4,x:3.37})
  assert.equal(step(r,{}),'off')
  assert.equal(r.falls,0)
})
test('a hard exit on either verge ejects the rider and costs time without advancing the course',()=>{
  for(const side of [-1,1]){
    const r=ride()
    Object.assign(r.p,{x:side*3.35,s:368,v:11})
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
    assert.ok(Math.abs(r.p.x)<2 && r.p.v<4)
    step(r,{tuck:1})
    assert.ok(r.p.s>368)
  }
})
