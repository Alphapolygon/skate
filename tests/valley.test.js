import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../vendor/three.module.min.js'
import {canopySurvey,forestFloor} from '../src/grove.js'
import {birds} from '../src/drift.js'
import {selectTrack} from '../src/road.js'
import {reflections,reflectionStrength} from '../src/reflections.js'

test('canopy light follows the trees and remains bounded at both track ends',()=>{
  const survey=canopySurvey(100)
  survey.plant(12,5,16,6)
  survey.plant(60,12,16,6)
  assert.ok(survey.cover(12)>survey.cover(60))
  assert.equal(survey.cover(30),0)
  assert.ok(Math.abs(survey.cover(12.001)-survey.cover(11.999))<.0001)
  for(let i=0;i<80;i++)survey.plant(100,4,19,7)
  assert.ok(survey.cover(100)>.95 && survey.cover(101)<=1)
  assert.equal(survey.cover(-1),survey.cover(0))
})

test('baked ground contacts line up with the actual verge UVs, without wrapping across the course',()=>{
  const floor=forestFloor(1800)
  const ground=new T.MeshLambertMaterial()
  floor.apply(ground)
  floor.stain(110,4,1.3,170)
  const map=ground.aoMap
  map.updateMatrix()
  function shade(s,x){
    const uv=new T.Vector2(x/6+.5,s/6)
    map.transformUv(uv)
    const {data,width,height}=map.image
    return data[Math.floor(uv.y*height)*width+Math.floor(uv.x*width)]
  }
  assert.ok(shade(110,4)<116)
  assert.equal(shade(110,-4),255)
  assert.equal(shade(210,4),255)
  assert.equal(shade(110,0),255)
})

test('the flock follows recording time and respects reduced motion and shelter',()=>{
  selectTrack(0)
  const scene=new T.Scene(),draw=birds(scene)
  const frames=Array.from({length:100},(_,i)=>({time:i/30,p:{s:i}}))
  const [flock]=scene.children
  draw(frames,frames[60],true,false)
  assert.ok(flock.visible)
  const verts=flock.geometry.attributes.position.array
  const shot=verts.slice()
  assert.ok(shot.every(Number.isFinite))
  draw(frames,frames[77],true,false)
  assert.notDeepEqual(verts,shot)
  draw(frames,frames[60],true,false)
  assert.deepEqual(verts,shot)
  draw(frames,frames[60],false,false)
  assert.ok(!flock.visible)
  selectTrack(1)
  draw(frames,{time:35,p:{s:1030}},true,false)
  assert.ok(!flock.visible)
  selectTrack(0)
})

test('reflection capture follows a passing vehicle and refreshes all faces at a weather change or seek',()=>{
  const scene=new T.Scene()
  scene.userData.air={cloud:0,shadow:{map:{}}}
  const faces=[]
  const renderer={coordinateSystem:T.WebGLCoordinateSystem,shadowMap:{autoUpdate:true},
    getRenderTarget(){return null},setRenderTarget(){},render(scene,camera){faces.push(camera.parent.position.clone())}}
  const probe=reflections(renderer,scene)
  const p={s:40,x:0},truck={car:{x:1.55,lift:true},gap:4}
  probe(p,1,2,true,null,12)
  assert.equal(faces.length,6)
  probe(p,1.05,2,true,truck,12)
  assert.equal(faces.length,7)
  assert.ok(faces[6].distanceTo(faces[0])>3)
  scene.userData.air.cloud=1
  probe(p,1.05,2,true,truck,12)
  assert.equal(faces.length,13)
  probe(p,.8,2,true,truck,12)
  assert.equal(faces.length,19)
  assert.equal(renderer.shadowMap.autoUpdate,true)
  probe(p,.9,1,true,truck,12)
  assert.equal(reflectionStrength.value,0)
})
