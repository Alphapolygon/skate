import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ride,step,bend,rankTimes,clamp,turns,length} from '../src/ride.js'

function run(tuck,target=0){
  const r=ride()
  while(!r.done && r.time<180){
    const p=r.p
    const steer=(bend(p.s+2.6).curve*p.v*p.v*.435+(target-p.x)*2.1)/(4.25-tuck*.6)
    const result=step(r,{steer:Math.max(-1,Math.min(1,steer)),tuck})
    assert.notEqual(result,'off')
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
    assert.notEqual(step(r,input),'off')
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
