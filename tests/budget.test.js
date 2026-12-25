import test from 'node:test'
import assert from 'node:assert/strict'
import {mobileBudget} from '../src/budget.js'

function run(sample,hz,frames){
  let scale
  for(let i=0;i<frames;i++)scale=sample(1/hz)
  return scale
}

test('normal refresh intervals, an upload hitch and a suspended tab retain full detail',()=>{
  const sample=mobileBudget()
  for(const hz of [60,90,120]){
    assert.equal(run(sample,hz,125),1)
    assert.equal(sample(.07),1)
    assert.equal(run(sample,hz,125),1)
    assert.equal(sample(.2),1)
  }
})

test('Medium responds to sustained misses, with a bounded resolution floor',()=>{
  const sample=mobileBudget()
  assert.equal(run(sample,55,50),1)
  assert.equal(run(sample,55,40),.88)
  assert.equal(run(sample,30,24),.8)
  assert.equal(run(sample,30,24),.72)
  assert.equal(run(sample,25,200),.72)
  assert.equal(sample(0),.72)
})

test('a brief recovery cannot oscillate the canvas size and repeated probes back off',()=>{
  const sample=mobileBudget()
  assert.equal(run(sample,40,31),.88)
  assert.equal(run(sample,60,240),.88)
  assert.equal(run(sample,60,150),1)
  sample(0)
  assert.equal(run(sample,30,24),.88)
  assert.equal(run(sample,60,420),.88)
  assert.equal(run(sample,60,360),1)
})
