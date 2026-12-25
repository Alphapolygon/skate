import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../vendor/three.module.min.js'
import {slides} from '../src/slides.js'
import {sample} from '../src/replay.js'

function run(change=()=>({})){
  const frames=Array.from({length:91},(_,i)=>{
    const time=i/30
    return {time,p:{s:85+time*27,v:27,x:.28,lean:0,drag:1,tuck:0,wave:0,...change(time)}}
  })
  const scene=new T.Scene(),fx=slides(scene)
  const geometry=scene.children[0].geometry
  function at(t,calm=false,recording=frames){
    fx.update(recording,sample(frames,t),calm)
    const {data}=fx.map.image
    const marks=[0,1,2,3].map(i=>data.some((v,j)=>j%8===4+i && v>0))
    const sparks=geometry.attributes.position.array.slice(0,geometry.drawRange.count*3)
    return {marks,sparks,profile:data.slice(),origin:fx.range.x}
  }
  return {frames,at}
}

test('palm and sole marks follow the planted side, including a lifted waving hand',()=>{
  const turn=run(()=>({lean:-1,drag:0})).at(.9)
  assert.deepEqual(turn.marks,[true,false,true,false])
  const wave=run(()=>({lean:1,drag:0,wave:1})).at(.9)
  assert.deepEqual(wave.marks,[false,false,false,true])
  assert.equal(wave.sparks.length,0)
  assert.deepEqual(run(()=>({lean:.38,drag:0})).at(.9).marks,[false,false,false,false])
})

test('sustained braking sparks only after contact, and a release resets the timer',()=>{
  const {at}=run(t=>({drag:t>=1 && t<1.6?0:1}))
  assert.deepEqual(at(.25).marks,[true,true,true,true])
  assert.equal(at(.33).sparks.length,0)
  assert.ok(at(.86).sparks.length>0)
  assert.equal(at(1.3).sparks.length,0)
  assert.equal(at(1.86).sparks.length,0)
  assert.ok(at(2.4).sparks.length>0)
  const calm=at(2.4,true)
  assert.equal(calm.sparks.length,0)
  assert.deepEqual(calm.marks,[true,true,true,true])
})

test('seeking restores the same slide and never draws marks from the future or a previous run',()=>{
  const {frames,at}=run(t=>({drag:t>.7?1:0}))
  const t=1.647
  const playing=at(t,false,frames.filter(f=>f.time<=t))
  assert.ok(playing.sparks.length)
  assert.deepEqual(at(2.94).marks,[true,true,true,true])
  assert.deepEqual(at(.65).marks,[false,false,false,false])
  assert.deepEqual(at(t),playing)
  assert.deepEqual(at(t),playing)
  const reset=at(0,false,[])
  assert.deepEqual(reset.marks,[false,false,false,false])
  assert.equal(reset.sparks.length,0)
})

test('crashes stop both contact trails without drawing to the recovery point',()=>{
  const {frames,at}=run()
  for(const frame of frames)if(frame.time>=1)frame.crash={start:1}
  const stopped=at(1.5)
  assert.equal(stopped.sparks.length,0)
  assert.deepEqual(stopped.marks,[true,true,true,true])
  assert.ok(stopped.profile.slice((114-stopped.origin)*12*8).every(v=>v===0))
})
