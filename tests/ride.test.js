import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ride,step,bend,score,retry,sample,clamp,turns,length} from '../src/ride.js'
import {filmFrame} from '../src/film.js'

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
  assert.ok(fast.time>=60 && fast.time<65)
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
test('off-road recovery rewinds both clocks without skipping gates',()=>{
  const night=ride(run(1))
  let event
  for(let i=0;i<500;i++){
    event=step(night,{steer:1})
    if(event==='off')break
  }
  assert.equal(event,'off')
  retry(night,0,true)
  assert.equal(night.p.s,0)
  assert.equal(night.shots.length,0)
  assert.equal(night.time,0)
})
test('saved cut plays from a snapshot with three held crossings',()=>{
  const day=run(0)
  const night=run(0,day,1.55)
  const cut=JSON.parse(JSON.stringify(night))
  retry(night,0)
  for(let frame=0;frame<1050;frame++){
    const f=filmFrame(cut,frame/30)
    assert.ok([...f.from,...f.to,f.p.s].every(Number.isFinite))
    if(f.night)assert.ok(f.ghost)
  }
  for(const [t,s] of [[22,150],[26,390],[30,650]]){
    const f=filmFrame(cut,t)
    assert.ok(Math.abs(f.p.s-s)<.01)
    assert.match(f.caption,/Keeper/)
  }
})
test('a later retry keeps the original shot even when Kit was far behind',()=>{
  const night=ride(run(1))
  // Scrub speed on the verge to create a large gap despite the gentler brake.
  while(night.p.s<185){
    const steer=clamp((2.98-night.p.x)*.65+bend(night.p.s+1).curve*night.p.v**2*.095,-1,1)
    assert.notEqual(step(night,{drag:1,steer}),'off')
  }
  const before=filmFrame(night,22)
  retry(night,1)
  assert.ok(night.time<night.shots[0].time)
  const after=filmFrame(night,22)
  assert.ok(Math.abs(before.p.s-after.p.s)<.001)
  assert.equal(after.caption,before.caption)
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
