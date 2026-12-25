import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ride,step,selectTrack} from '../src/ride.js'
import {currentRace,raceRide} from '../src/run.js'
import {tracks} from '../src/tracks.js'
import {contact,moveTraffic,position,traffic} from '../src/traffic.js'
import {record,sample} from '../src/replay.js'

function random(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}

function encounter(lift=false,speed=6){
  const r=ride(random(1))
  const car=r.fleet.find(c=>c.lift===lift)
  Object.assign(car,{order:0,speed,x:lift?0:1.1})
  r.fleet=[car]
  r.starts=[{s:100,time:0}]
  Object.assign(r.p,{s:100,v:30,x:car.x})
  return {r,car}
}

test('each course repeats its traffic across retries, mode changes and track switches',()=>{
  const layouts=[]
  for(const track of tracks){
    selectTrack(track.index)
    const first=raceRide(currentRace(false))
    assert.equal(first.fleet.length,18)
    assert.equal(first.fleet.filter(car=>car.lift).length,4)
    assert.deepEqual(ride().fleet,first.fleet)
    assert.deepEqual(raceRide(currentRace(true)).fleet,first.fleet)
    const retry=raceRide(currentRace(false))
    assert.deepEqual(retry.fleet,first.fleet)
    assert.notEqual(retry.fleet[0],first.fleet[0])
    for(let i=0;i<720;i++){
      step(first,{tuck:1})
      step(retry,{tuck:1})
    }
    assert.ok(first.starts.length)
    assert.deepEqual(retry.starts,first.starts)
    layouts.push(first.fleet)
  }
  assert.equal(new Set(layouts.map(cars=>cars.map(c=>c.id).join(','))).size,tracks.length)
  selectTrack(0)
  assert.deepEqual(ride().fleet,layouts[0])
})

test('saved seeds reproduce the original moving vehicles with four distinct trucks',()=>{
  const layouts=new Set()
  for(let seed=1;seed<=100;seed++){
    const cars=traffic(random(seed))
    assert.deepEqual(raceRide({seed,rush:false}).fleet,cars)
    layouts.add(cars.map(c=>c.id).join(','))
    assert.equal(new Set(cars.map(c=>c.id)).size,18)
    assert.equal(cars.filter(c=>c.lift).length,4)
    for(const [i,car] of cars.entries()){
      assert.ok(Math.abs(car.speed)>=4.5)
      if(i)assert.ok(car.s-cars[i-1].s>=60)
    }
  }
  assert.equal(layouts.size,100)
})

test('the opening requires a tuck, clear wheels and space for both hands',()=>{
  const {r,car}=encounter(true)
  assert.equal(contact(r),car)
  r.p.tuck=1
  r.p.x+=.7
  assert.equal(contact(r),car)
  r.p.x=car.x
  r.p.wave=1
  assert.equal(contact(r),car)
  r.p.wave=0
  assert.equal(contact(r),undefined)
  assert.equal(r.under,car.id)
  assert.equal(r.passes,0)
  r.p.s+=5
  assert.equal(contact(r),'clear')
  assert.equal(contact(r),undefined)
  assert.equal(r.passes,1)
  assert.equal(r.misses,0)
})

test('traffic keeps moving through an impact and replay preserves the same path',()=>{
  for(const speed of [-11,6]){
    const {r,car}=encounter(false,speed),frames=[]
    record(frames,r,12)
    assert.equal(step(r,{}),'crash')
    record(frames,r,12,'crash')
    for(let i=0;r.crash&&i<300;i++){
      const event=step(r,{})
      record(frames,r,12,event)
    }
    assert.equal(r.crash,null)
    assert.equal(r.misses,0)
    assert.equal(contact(r),undefined)
    for(const t of [.6,1,1.8,2.1]){
      const frame=sample(frames,t)
      assert.equal(frame.fleet[0].id,car.id)
      assert.equal(position(frame.fleet[0],frame),100+speed*t)
    }
  }
})

test('the next vehicle waits until the previous one has cleared the rider',()=>{
  const r=ride(random(34))
  r.p.s=25
  moveTraffic(r)
  const [a,b]=r.fleet
  r.p.s=b.s-110
  r.starts[0]={s:r.p.s+3,time:0}
  moveTraffic(r)
  assert.equal(position(b,r),Infinity)
  r.p.s=position(a,r)+7
  moveTraffic(r)
  assert.ok(position(b,r)-r.p.s>=49)
  assert.ok(Number.isFinite(position(b,r)))
})

test('near misses count once on exit, keep their side and replay on the same frame',()=>{
  for(const side of [-1,1]){
    const {r,car}=encounter(false,-10),frames=[]
    car.x=side*1.1
    r.p.x=-side*.43
    record(frames,r,12)
    for(let i=0;i<38;i++){
      const event=step(r,{tuck:1})
      record(frames,r,12,event)
    }
    assert.equal(r.misses,1)
    assert.equal(r.miss.side,side)
    assert.equal(sample(frames,r.miss.time-.001).miss,null)
    assert.deepEqual(sample(frames,r.miss.time).miss,r.miss)
  }
})

test('wide passes, crawling past a car and a last-second hit give no near miss',()=>{
  for(const [x,v,crash] of [[-1.6,31,false],[-.43,10,false],[-.43,31,true]]){
    const {r}=encounter()
    Object.assign(r.p,{x,v})
    step(r,{})
    if(crash)r.p.x=.6
    step(r,{})
    assert.equal(!!r.crash,crash)
    r.p.s+=10
    contact(r)
    assert.equal(r.misses,0)
  }
})

test('leaning away clears the same wheel that catches the extended hand',()=>{
  for(const speed of [-11,6])for(const side of [-1,1]){
    const {r,car}=encounter(false,speed)
    car.x=side*1.04
    r.starts[0].s=22.5
    Object.assign(r.p,{s:21,x:car.x-side*1.45,tuck:1,lean:-side})
    assert.equal(contact(r),undefined)
    assert.ok(r.close.gap>.09 && r.close.gap<.12)
    r.p.lean=side
    assert.equal(contact(r),car)
  }
})

test('the approach and exit corners leave room for the narrow ends of the rider',()=>{
  for(const speed of [-11,6]){
    const {r,car}=encounter(false,speed)
    Object.assign(r.p,{s:21,x:car.x-1.31,tuck:1})
    r.starts[0].s=24.05
    assert.equal(contact(r),undefined)
    r.starts[0].s=22.36
    assert.equal(contact(r),car)
    r.starts[0].s=18.05
    assert.equal(contact(r),undefined)
  }
})

test('a tucked rider can slide under a truck without dragging a foot into a tire',()=>{
  for(const side of [-1,1]){
    const {r,car}=encounter(true,-10)
    Object.assign(r.p,{s:21,x:side*.31,tuck:1,lean:side})
    for(let i=40;i>=-40;i--){
      r.starts[0].s=r.p.s+i/10
      assert.equal(contact(r),undefined)
    }
    r.p.s+=2
    assert.equal(contact(r),'clear')
    assert.equal(r.passes,1)
  }
})
