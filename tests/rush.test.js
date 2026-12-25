import test from 'node:test'
import assert from 'node:assert/strict'
import {ride,step,dt} from '../src/ride.js'
import {earn} from '../src/rush.js'

test('Rush spends once per tap, releases smoothly, and records the peak',()=>{
  const r=ride(Math.random,true)
  r.rush.cells=2
  r.p.v=31
  for(let i=0;i<110;i++)step(r,{boost:true,tuck:1})
  assert.equal(r.rush.cells,1)
  assert.equal(r.rush.used,1)
  assert.equal(r.peak,41.5)
  step(r,{drag:1})
  assert.equal(r.rush.remaining,0)
  assert.ok(r.p.v>34.4 && r.p.v<41.5)
  step(r,{boost:true})
  assert.equal(r.rush.used,2)
  assert.equal(r.rush.cells,0)
})

test('Rush can bank a near miss, a truck or a controlled carve',()=>{
  const r=ride(Math.random,true)
  r.rush.cells=0
  r.miss={time:0}
  earn(r,0,true,dt)
  assert.equal(r.rush.cells,1.5)
  r.time=1
  r.miss={time:1}
  earn(r,0,false,dt)
  assert.equal(r.rush.chain,2)
  assert.ok(r.rush.cells>2.5)
  r.tick=7/dt
  step(r,{})
  assert.equal(r.rush.chain,0)
  Object.assign(r.p,{v:20,drag:.65,lean:.82})
  const cells=r.rush.cells
  earn(r,-.03,false,dt)
  assert.equal(r.rush.cells,cells)
  for(let i=0;i<150;i++)earn(r,.03,false,dt)
  assert.equal(r.rush.cells,3)
  r.p.x=3.55
  assert.equal(step(r,{}),'crash')
  assert.equal(r.rush.cells,0)
  assert.equal(r.rush.longest,2)
})

test('Time trial ignores boost completely',()=>{
  const a=ride(()=>.1),b=ride(()=>.1)
  for(let i=0;i<480;i++){
    step(a,{tuck:1})
    step(b,{tuck:1,boost:true})
  }
  assert.deepEqual(a,b)
})
