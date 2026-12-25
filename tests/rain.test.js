import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../vendor/three.module.min.js'
import {wheelSpray,sprayPath} from '../src/spray.js'
import {lensDrops} from '../src/drops.js'
import {selectTrack} from '../src/road.js'
import {rainExposure,structures} from '../src/landmarks.js'
import {rainChannel,wetMix} from '../src/audio.js'

test('lens motion follows travel and lean and repeats on a replay seek',()=>{
  const screen=new T.Scene()
  const draw=lensDrops(screen,{frame:{value:null},resolution:{value:new T.Vector2(1280,720)},night:{value:0}},'')
  const [glass]=screen.children
  const flow=glass.material.uniforms.flow.value
  const ride={distance:240,speed:.8,lean:-.65,amount:1}
  draw(8,ride)
  const first=flow.clone()
  assert.ok(glass.visible)
  assert.equal(first.y,ride.speed)
  assert.equal(first.z,ride.lean)
  draw(9,{...ride,distance:270})
  assert.ok(flow.x-first.x>1)
  draw(8,ride)
  assert.deepEqual(flow,first)
  draw(8,{...ride,amount:0})
  assert.equal(glass.visible,false)
  draw(8,null)
  assert.equal(glass.visible,false)
})

function pose(s,time=1,v=30){
  return {time,p:{s,x:0,lean:0,v},weather:'Rain'}
}
function sprayAt(r,wet=true,frames=[r]){
  const hits=[]
  sprayPath(frames,r,wet,(s,x,angle,curve,side,v,water,age,id)=>hits.push({s,x,side,v,water,age,id}))
  return hits
}

test('each wheel samples its own puddle depth, including water left after rain',()=>{
  const shallow=sprayAt(pose(22.25)),deep=sprayAt(pose(14))
  assert.equal(deep.length,4)
  assert.equal(shallow.length,4)
  assert.ok(Math.min(...deep.map(p=>p.water))>4*Math.max(...shallow.map(p=>p.water)))
  assert.deepEqual(deep.map(p=>p.x),[-.155,.155,-.155,.155])
  assert.deepEqual(deep.map(p=>p.s),[14.35,14.35,13.45,13.45])
  assert.equal(sprayAt(pose(22.25),false).length,0)
  assert.equal(sprayAt(pose(16),false).length,2)
  assert.equal(sprayAt(pose(14,1,0)).length,0)
  assert.equal(sprayAt(pose(structures[0].start+12)).length,0)
})

test('spray follows the recorded line and speed after a seek, with no future or airborne contacts',()=>{
  const frames=Array.from({length:12},(_,i)=>pose(8+i,i/30,18+i))
  const visible=frames.slice(0,9),r=visible.at(-1)
  const ride=sprayAt(r,true,visible)
  assert.ok(ride.length>100)
  assert.ok(ride.every(p=>p.age>=0 && p.age<.2 && p.v<=26))
  assert.ok(ride.at(-1).v<ride[0].v)
  assert.equal(new Set(ride.map(p=>p.id)).size,ride.length)
  sprayAt(frames.at(-1),true,frames)
  assert.deepEqual(sprayAt(r,true,frames),ride)
  const impact={...frames[3],crash:{age:0}}
  assert.deepEqual(sprayAt({...impact,time:1},true,[impact]),[])
})

test('reduced motion and a dry road clear all wheel spray',()=>{
  const scene=new T.Scene(),draw=wheelSpray(scene),r=pose(22.25)
  const [cloud]=scene.children
  draw([r],r,true,0,true,false)
  assert.ok(cloud.visible && cloud.geometry.instanceCount>0)
  draw([r],r,true,0,false,false)
  assert.equal(cloud.visible,false)
  draw([r],r,false,0,true,false)
  assert.equal(cloud.visible,false)
})

test('rain clears under roofs, lingering briefly on the lens, but falls on the steel bridge',()=>{
  try{
    for(const [index,span] of structures.entries()){
      selectTrack(index)
      assert.equal(rainExposure(span.start-10),1)
      assert.equal(rainExposure(span.start+30),index===1?1:0)
      assert.equal(rainExposure(span.end+22,true),1)
      if(index===1)assert.equal(rainExposure(span.start+30,true),1)
      else{
        assert.ok(rainExposure(span.start+6,true)>rainExposure(span.start+6))
        assert.equal(rainExposure(span.start+30,true),0)
        assert.ok(rainExposure(span.end+4,true)<rainExposure(span.end+4))
      }
    }
  }finally{selectTrack(0)}
})

test('rain patter is stereo with headroom and repeatable tap timing',()=>{
  const left=new Float32Array(144000),right=left.slice(),repeat=left.slice()
  rainChannel(left,617)
  rainChannel(right,2159)
  rainChannel(repeat,617)
  assert.deepEqual(left,repeat)
  assert.notDeepEqual(left,right)
  for(const channel of [left,right]){
    const rms=Math.sqrt(channel.reduce((a,x)=>a+x*x,0)/channel.length)
    assert.ok(rms>.06 && rms<.24)
    assert.ok(channel.every(x=>Number.isFinite(x) && Math.abs(x)<1.5))
  }
})

test('wet rolling sound follows speed, water, load, replay and wheel contact',()=>{
  const r={p:{v:30,lean:0,drag:0}}
  const puddle={rain:1,water:1}
  const deep=wetMix(r,puddle)
  const film=wetMix(r,{rain:1,water:0})
  assert.ok(deep.spray>film.spray && deep.dry<film.dry)
  assert.ok(wetMix(r,puddle,.25).hz<deep.hz)
  assert.equal(wetMix(r,{water:1}).rain,0)
  assert.ok(wetMix(r,{water:1}).spray>0)
  const tunnel=wetMix(r,{rain:0,water:1})
  assert.ok(tunnel.rain<deep.rain && tunnel.cutoff<deep.cutoff)
  assert.equal(tunnel.spray,0)
  assert.equal(tunnel.dry,1)
  assert.equal(wetMix({...r,crash:{}},puddle).spray,0)
  assert.equal(wetMix({...r,off:1},puddle).spray,0)
  assert.ok(wetMix({...r,crash:{}},puddle).rain>0)
  r.p.drag=1
  assert.ok(wetMix(r,puddle).spray>deep.spray)
  r.p.drag=0
  r.p.v=8
  const slow=wetMix(r,puddle)
  assert.ok(slow.spray<deep.spray && slow.hz<deep.hz)
  r.p.v=0
  assert.equal(wetMix(r,puddle).spray,0)
  assert.ok(wetMix(r,puddle).rain>0)
})
