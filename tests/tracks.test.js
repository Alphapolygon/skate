import {test} from 'node:test'
import assert from 'node:assert/strict'
import {chart} from '../src/map.js'
import {tracks,unlockedThrough} from '../src/tracks.js'
import {course,selectTrack,point,bend,ride,step,elevation,length,gates,grade} from '../src/ride.js'

test('course previews use the actual route without switching courses',()=>{
  const selected=course
  const drops=[407,408,447,461]
  for(const t of tracks){
    const map=chart(t)
    assert.equal(map.drop,drops[t.index])
    assert.equal(map.svg.match(/<rect /g).length,3)
    assert.equal(map.svg.match(/<circle /g).length,2)
    assert.doesNotMatch(map.svg,/NaN|Infinity/)
    assert.equal(course,selected)
  }
})

test('fresh saves, legacy finishes and consecutive unlocks',()=>{
  const boards=tracks.map(()=>[])
  assert.equal(unlockedThrough(boards),0)
  assert.equal(unlockedThrough(boards,true),1)
  boards[2].push({})
  assert.equal(unlockedThrough(boards),0)
  boards[2]=[]
  for(let i=0;i<4;i++){
    boards[i].push({time:120})
    assert.equal(unlockedThrough(boards),Math.min(3,i+1))
  }
  assert.equal(new Set(tracks.map(track=>track.key)).size,4)
  assert.equal(tracks[0].key,'mill-road.v5.times')
})

test('changing track replaces the road, splits, traffic and finish distance',()=>{
  const original=point(1093)
  for(const [index,track] of tracks.entries()){
    selectTrack(index)
    assert.equal(track,course)
    assert.equal(length,track.length)
    assert.equal(gates.length,3)
    assert.ok(elevation(length)<-400)
    if(index){
      assert.ok(track.bends>=22)
      assert.notDeepEqual(point(1093),original)
    }
    let previous=0
    const r=ride(()=>.4)
    for(const {s} of gates){
      assert.ok(s>previous && s<length)
      r.p.s=s-.01
      assert.equal(step(r,{}),'split')
      previous=s
    }
    r.p.s=length-.02
    assert.equal(step(r,{}),'finish')
    assert.ok(r.done)
    assert.equal(r.splits.length,3)
    assert.ok(r.fleet.at(-1).s<length)
    for(let s=0;s<length;s++){
      assert.ok(grade(s)>0 && grade(s)<.48)
      assert.ok(1-3.36*Math.abs(bend(s).curve)>.7)
      const a=point(s),b=point(s+1)
      assert.ok(Math.abs(Math.hypot(...a.map((v,i)=>v-b[i]))-1)<1e-8)
    }
  }
  selectTrack(0)
  assert.deepEqual(point(1093),original)
})
