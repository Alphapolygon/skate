import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../vendor/three.module.min.js'
import {slides} from '../src/slides.js'
import {friction,scrapeTexture} from '../src/scrape.js'

test('steel has brighter transients and sustained grit than rubber',()=>{
  // Compare first-difference energy, so near-silent tails and variations
  // in overall level don't dominate the high-frequency measurement.
  function brightness(data){
    let total=0,high=0
    for(let i=1;i<data.length;i++){
      assert.ok(Math.abs(data[i])<=1)
      total+=data[i]**2
      high+=(data[i]-data[i-1])**2
    }
    return high/total
  }
  for(const strike of [false,true]){
    const sole=scrapeTexture(false,strike),puck=scrapeTexture(true,strike)
    assert.ok(brightness(puck)>brightness(sole)*2)
    if(!strike)for(const bed of [sole,puck]){
      assert.equal(Math.abs(bed[0]),0)
      assert.equal(Math.abs(bed.at(-1)),0)
    }
  }
})

test('speed, braking and pressure change the scrape, with extra bite only on sustained palm slides',()=>{
  for(const i of [0,1,2,3]){
    const sound=(v,drag,pressure,age=.05,rate=1)=>friction({v,drag},{pressure},i,age,rate)
    const base=sound(18,.45,.5)
    for(const harder of [sound(32,.45,.5),sound(18,1,.5)]){
      for(const key of ['gain','pitch','hz'])assert.ok(harder[key]>base[key])
    }
    assert.ok(sound(18,.45,.9).gain>base.gain)
    assert.equal(sound(0,1,1).gain,0)
    const sustained=sound(18,.45,.5,.75)
    assert.equal(sustained.hz>base.hz,i<2)
    const slow=sound(18,.45,.5,.05,.25)
    assert.ok(slow.pitch<base.pitch && slow.hz<base.hz)
    assert.equal(slow.gain,base.gain)
  }
})

test('contact audio follows the visible hands and shoes in both replay motion settings',()=>{
  const rig=slides(new T.Scene())
  const frames=Array.from({length:31},(_,i)=>({time:i/30,
    p:{s:60+i*.8,v:24,lean:0,drag:1,tuck:0,wave:i>=20 && i<27?1:0}}))
  for(const calm of [false,true]){
    const wave=rig.update(frames,frames[23],calm)
    assert.ok(wave.marks[0] && wave.marks[2] && wave.marks[3])
    assert.equal(wave.marks[1],undefined)
    const landed=rig.update(frames,frames[30],calm)
    assert.deepEqual(landed.held,[0,.9,0,0])
    assert.ok(landed.marks.every(mark=>mark.pressure>0))
    assert.deepEqual(rig.update(frames,frames[23],calm).marks,wave.marks)
  }
})
