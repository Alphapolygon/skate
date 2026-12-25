import {test} from 'node:test'
import assert from 'node:assert/strict'
import {steering,pulse} from '../src/input.js'
import {seam,structures,spacing} from '../src/landmarks.js'
import {selectTrack} from '../src/ride.js'

test('thumb steering can coast, feather, cross the dead zone and reach both locks',()=>{
  for(const size of [20,30,44]){
    assert.equal(steering(100,100,size),0)
    assert.equal(steering(100-size,100,size),-1)
    assert.equal(steering(100+size,100,size),1)
    assert.equal(steering(100+2*size,100,size),1)
    assert.ok(Math.abs(steering(100+.5*size,100,size)-.5)<1e-8)
  }
})

test('controller effects are optional and bounded',()=>{
  const calls=[]
  const pad={vibrationActuator:{playEffect:(...args)=>calls.push(args)}}
  for(const effect of ['crash','boost','slide','pass']){
    pulse(null,effect)
    pulse({},effect)
    pulse({vibrationActuator:{playEffect(){throw Error()}}},effect)
    pulse(pad,effect)
  }
  assert.equal(calls.length,4)
  for(const [type,options] of calls){
    assert.equal(type,'dual-rumble')
    assert.ok(options.duration<=250 && options.duration>0)
    assert.ok(options.weakMagnitude<=1 && options.strongMagnitude<=1)
  }
})

test('bridge joints follow deck pitch and never extend onto the rest of the course',()=>{
  structures.forEach((span,i)=>{
    selectTrack(i)
    assert.equal(seam(span.start-3),Infinity)
    assert.equal(seam(span.end+2),Infinity)
    if(i>1)assert.equal(seam(span.start),Infinity)
    else for(let s=span.start;s<=span.end;s+=spacing(span)){
      assert.equal(seam(s),0)
      assert.equal(seam(s+.25),.25)
      assert.equal(seam(s-.25),-.25)
    }
  })
})
