import test from 'node:test'
import assert from 'node:assert/strict'
import {tumble} from '../src/crash.js'
import {models} from '../src/traffic.js'

test('moving vehicles deflect the ragdoll through slow motion and repeated playback',()=>{
  for(const speed of [-12.7,6])for(const lift of [true,false]){
    const car={...models.find(c=>c.lift===lift),x:lift?.1:1.12,speed,order:0}
    const gap=car.half+.74
    const impact={start:5,side:1,vehicle:car.id,v:34,lateral:1,origin:car.x}
    const run={p:{s:100},fleet:[car],starts:[{time:5,s:100+gap}]}
    const pose=tumble(impact,run)
    for(let i=0;i<140;i++){
      const age=i/60,{hip}=pose(age)
      const dx=Math.abs(hip.x-car.x)
      const dz=Math.abs(hip.z+gap+speed*age)
      assert.ok(hip.y>0 && hip.y<2.1 && Math.abs(hip.x)<3.36 && Math.abs(hip.z)<25)
      assert.ok(dx>car.width || dz>car.half,'hip cleared the moving body')
    }
    assert.deepEqual(tumble(impact,run)(1).hip,tumble(impact,run)(1).hip)
    assert.equal(run.p.s,100)
  }
})
