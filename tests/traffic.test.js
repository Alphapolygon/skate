import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ride,step} from '../src/ride.js'
import {contact,fleet,position} from '../src/traffic.js'
import {record,sample} from '../src/replay.js'

test('the opening requires a tuck, clear wheels and space for both hands',()=>{
  const truck=fleet.find(c=>c.lift)
  const r=ride()
  Object.assign(r.p,{s:truck.s,x:truck.x,v:32})
  assert.equal(contact(r),truck)
  r.p.tuck=1
  r.p.x+=.7
  assert.equal(contact(r),truck)
  r.p.x=truck.x
  r.p.wave=1
  assert.equal(contact(r),truck)
  r.p.wave=0
  assert.equal(contact(r),undefined)
  assert.equal(r.under,truck.id)
  assert.equal(r.passes,0)
  r.p.s+=5
  assert.equal(contact(r),'clear')
  assert.equal(contact(r),undefined)
  assert.equal(r.passes,1)
  Object.assign(r.p,{x:fleet[0].x,s:fleet[0].s})
  assert.equal(contact(r),fleet[0])
})

test('parked vehicles stay put, moving vehicles travel in both directions and never stack up',()=>{
  const r=ride()
  let previous=-Infinity
  const signs=new Set()
  for(const car of fleet){
    r.starts[car.id]=0
    r.time=0
    const a=position(car,r)
    r.time=2
    const b=position(car,r)
    assert.equal(b-a,car.speed*2)
    signs.add(Math.sign(b-a))
    r.time=80
    const end=position(car,r)
    assert.ok(Math.min(a,end)-car.half>previous+6)
    previous=Math.max(a,end)+car.half
  }
  assert.equal(signs.size,3)
})

test('a hit stops a moving SUV, the replay preserves the approach and recovery leaves room',()=>{
  const car=fleet.find(c=>c.speed<0)
  const r=ride(),frames=[]
  Object.assign(r.p,{s:car.start-103,x:car.x,v:26})
  record(frames,r,12)
  for(let i=0;i<720&&!r.crash;i++){
    // Follow this lane to deliberately hit the car.
    r.p.x=car.x
    const event=step(r,{})
    record(frames,r,12,event)
  }
  assert.equal(r.crash.vehicle,car.id)
  const hit=position(car,r)
  for(let i=0;r.crash&&i<300;i++){
    const event=step(r,{})
    record(frames,r,12,event)
    assert.equal(position(car,r),hit)
  }
  assert.equal(r.crash,null)
  assert.equal(position(car,sample(frames,0)),car.start)
  assert.ok(position(car,sample(frames,1))<car.start)
  assert.equal(position(car,sample(frames,r.time-.2)),hit)
  assert.ok(hit-r.p.s>=15)
  assert.equal(contact(r),undefined)
})

test('crashing beside a truck never forces a second collision',()=>{
  const r=ride()
  Object.assign(r.p,{x:3.37,s:275,v:28})
  assert.equal(step(r,{}),'crash')
  for(let i=0;r.crash&&i<300;i++)step(r,{})
  assert.ok(r.p.s<=260)
  assert.ok(Math.abs(r.p.x)>2)
  assert.equal(contact(r),undefined)
})
