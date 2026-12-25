import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../vendor/three.module.min.js'
import {dust} from '../src/motion.js'

function slide(hz,drag=1,lean=0){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const update=dust(scene,new T.Texture())
  const cloud=scene.children[0]
  const player={base:new T.Group()}
  function frame(t,planted=true,enabled=true){
    const s=27*t
    player.contacts=[-1,1,-1,1].map(side=>planted && (drag>.32||side*lean>.32)
      ?new T.Vector3(side*.4,0,-s):null)
    update(player,{s,v:27,lean,drag},t,camera,enabled)
  }
  for(let i=0;i<=hz;i++)frame(i/hz)
  function opacity(){
    let total=0
    for(let i=0;i<cloud.count;i++)total+=cloud.geometry.attributes.color.getW(i)
    return total
  }
  return {cloud,frame,opacity}
}

test('tyre mist follows the replay clock and clears under cover or with reduced motion',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const update=dust(scene,new T.Texture())
  const cloud=scene.children[0]
  const player={base:new T.Group(),contacts:[]}
  const nearby={gap:5,car:{speed:6,x:.8,lift:false}}
  const frame=(s,t,on=true)=>update(player,{s},t,camera,on,true,nearby)
  frame(130,3)
  assert.ok(cloud.count>0)
  const positions=cloud.instanceMatrix.array.slice()
  frame(130,4)
  assert.notDeepEqual(cloud.instanceMatrix.array,positions)
  frame(130,3)
  assert.deepEqual(cloud.instanceMatrix.array,positions)
  frame(715,5)
  assert.equal(cloud.count,0)
  frame(130,3,false)
  assert.equal(cloud.count,0)
})

test('dust stays low and consistent across frame rates and paused replays',()=>{
  const {cloud,frame,opacity}=slide(30)
  const slow=slide(144)
  const strength=opacity()
  assert.ok(strength>0)
  assert.equal(cloud.count,slow.cloud.count)
  assert.ok(Math.abs(strength-slow.opacity())<1e-5)
  frame(1)
  assert.equal(opacity(),strength)
  for(let i=0;i<cloud.count;i++){
    const m=new T.Matrix4()
    cloud.getMatrixAt(i,m)
    assert.ok(m.elements[13]>0 && m.elements[13]<.11)
  }
})

test('drag lifts more grit than a light turn and the trace clears promptly',()=>{
  const {frame,opacity}=slide(60)
  const turn=slide(60,0,1)
  assert.ok(opacity()>turn.opacity())
  assert.ok(turn.opacity()>slide(60,0,.4).opacity())
  const before=opacity()
  frame(1.09,false)
  assert.ok(opacity()<before)
  frame(1.19,false)
  assert.equal(opacity(),0)
  turn.frame(.5)
  assert.equal(turn.opacity(),0)
  const still=slide(60)
  still.frame(1.01,true,false)
  assert.equal(still.opacity(),0)
})
