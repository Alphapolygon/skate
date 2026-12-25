import test from 'node:test'
import assert from 'node:assert/strict'
import {ride,step,selectTrack} from '../src/ride.js'
import {waterDepth,structures} from '../src/water.js'

function straight(s=0,v=30){
  const r=ride(()=>.5)
  r.fleet=[]
  Object.assign(r.p,{s,v,tuck:1})
  return r
}

test('rain increases braking distance without pulling the board sideways',()=>{
  function brake(rain){
    const r=straight()
    while(r.p.v>20 && r.time<2)step(r,{drag:1,rain})
    assert.ok(r.p.v<=20)
    assert.equal(r.p.x,0)
    return r.p.s
  }
  const ratio=brake(true)/brake(false)
  assert.ok(ratio>1.05 && ratio<1.25)
})

test('deep puddles reduce braking and turn-in more than the thin film, especially at speed',()=>{
  function sample(s,rain,v=30){
    const r=straight(s,v)
    Object.assign(r.p,{lean:1,drag:1,tuck:0})
    step(r,{steer:1,drag:1,rain})
    return r
  }
  // Opposite extremes of the same drainage map used by the asphalt shader.
  assert.equal(waterDepth(22.25,0),0)
  assert.equal(waterDepth(14,0),1)
  const dry=sample(22.25,false),film=sample(22.25,true),pool=sample(14,true)
  const residual=sample(14,false)
  assert.ok(dry.dx>film.dx && film.dx>pool.dx && pool.dx>0)
  assert.ok(dry.p.v<film.p.v && residual.p.v<pool.p.v)
  assert.ok(dry.slip===0 && residual.slip>film.slip && residual.slip<pool.slip)
  assert.ok(sample(14,true,9).slip<pool.slip*.4)
})

test('a wet turn runs wider but the rider can quickly steer back',()=>{
  const dry=straight(),wet=straight()
  for(let i=0;i<48;i++){
    step(dry,{steer:1})
    step(wet,{steer:1,rain:true})
  }
  assert.ok(wet.p.x<dry.p.x && wet.p.x>dry.p.x*.72)
  for(let i=0;i<30;i++)step(wet,{steer:-1,rain:true})
  assert.ok(wet.dx<0 && wet.p.x<2)
})

test('grip recovers smoothly under roofs while the open bridge stays slick',()=>{
  try{
    for(const [index,span] of structures.entries()){
      selectTrack(index)
      const r=straight(span.start+6)
      r.slip=.24
      step(r,{rain:true})
      assert.ok(r.slip>.2)
      for(let i=0;i<50;i++)step(r,{rain:true})
      assert.ok(span.kind==='ridge'?r.slip>.05:r.slip<.01)
    }
  }finally{selectTrack(0)}
})
