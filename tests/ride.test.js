import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ride,step,bend,score,retry,sample} from '../src/ride.js'

function run(tuck,day,target=0){
  const r=ride(day)
  while(!r.done && r.time<180){
    const p=r.p
    const steer=(bend(p.s+2.6).curve*p.v*p.v*.435+(target-p.x)*2.1)/(4.25-tuck*.6)
    const result=step(r,{steer:Math.max(-1,Math.min(1,steer)),tuck})
    assert.notEqual(result,'off')
  }
  assert.equal(r.shots.length,3)
  assert.equal(r.p.s,720)
  return r
}
test('Mill Road pace and gates',()=>{
  const fast=run(1), cruise=run(0)
  console.log('Full tuck', fast.time,'Coasting',cruise.time)
  assert.ok(fast.time>=58 && fast.time<65)
  assert.ok(cruise.time>70 && cruise.time<=90)
})
test('paired ride, resync and replay',()=>{
  const day=run(0)
  const night=run(0,day,1.55)
  assert.equal(night.shots.filter(x=>!x.miss).length,3)
  retry(night,1)
  assert.equal(night.shots.length,1)
  assert.ok(Math.abs(day.shots[1].time-night.time-8)<.034)
  assert.equal(night.p.v,sample(day.frames,night.time).v)
})
test('camera boundaries',()=>{
  const kit={x:0,s:150}
  assert.equal(score({x:1.2,s:156},kit),'')
  assert.match(score({x:1.19,s:150},kit),/close/)
  assert.match(score({x:1.2,s:158},kit),/ahead/)
  assert.equal(score({x:-2,s:142},kit,9),'')
  assert.match(score({x:3.1,s:154},kit),/road/)
})
