import {test} from 'node:test'
import assert from 'node:assert/strict'
import {solarPath} from '../src/sun.js'

test('daylight follows local hours and fades away under the horizon',()=>{
  for(const hour of [0,4,5.75,19.5,20,23.99])assert.equal(solarPath(hour).daylight,0)
  assert.ok(solarPath(6).daylight<solarPath(7).daylight)
  assert.ok(solarPath(19.25).daylight<solarPath(18).daylight)
  assert.equal(solarPath(12).daylight,1)
  assert.ok(solarPath(8).x<0 && solarPath(17).x>0)
  assert.ok(solarPath(12).y>solarPath(8).y)
  assert.ok(solarPath(12).y>solarPath(17).y)
})

test('the sun follows a smooth arc with unit length through a recorded descent',()=>{
  let last=solarPath(0)
  for(let second=1;second<86400;second++){
    const p=solarPath(second/3600)
    assert.ok(Math.abs(Math.hypot(p.x,p.y,p.z)-1)<1e-8)
    assert.ok(Math.hypot(p.x-last.x,p.y-last.y,p.z-last.z)<.0002)
    assert.ok(Math.abs(p.daylight-last.daylight)<.001)
    last=p
  }
})
