import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../vendor/three.module.min.js'
import {selectTrack,bend,ride,point,clamp,gates} from '../src/ride.js'
import {landmarks,structures} from '../src/landmarks.js'
import {acoustics} from '../src/audio.js'

test('motor passes pan toward the vehicle and fall in pitch after passing',()=>{
  const r=ride(()=>.5)
  r.p.v=31
  assert.equal(acoustics(r).volume,0)
  r.fleet[0].x=1.2
  r.starts=[{time:0,s:12}]
  const a=acoustics(r)
  r.p.s=12
  const b=acoustics(r)
  r.p.s=24
  const c=acoustics(r)
  assert.ok(a.hz>b.hz && b.hz>c.hz)
  assert.ok(b.volume>c.volume && b.pan>a.pan && a.pan>0)
  r.p.x=2
  assert.ok(acoustics(r).pan<0)
  r.p.s=84
  assert.equal(acoustics(r).volume,0)
})

for(const [i,span] of structures.entries())test(span.kind+' keeps the riding line and truck headroom clear',()=>{
  selectTrack(i)
  assert.equal((span.end-span.start)%span.bay,0)
  assert.ok(gates.every(g=>g.s<span.start||g.s>span.end))
  const r=ride()
  r.p.s=span.start+12
  assert.equal(acoustics(r).echo,span.cover)
  r.p.s=span.end+10
  assert.equal(acoustics(r).echo,0)
  // Project beam corners and panel vertices back into the road frame.
  const stations=[]
  for(let s=span.start-8;s<=span.end+8;s++)stations.push(point(s))
  function check(x,y,z){
    let best=Infinity,s=0
    for(let n=1;n<stations.length;n++){
      const a=stations[n-1],b=stations[n]
      const dx=b[0]-a[0],dz=b[2]-a[2]
      const u=clamp(((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz),0,1)
      const d=(x-a[0]-u*dx)**2+(z-a[2]-u*dz)**2
      if(d<best){best=d;s=n-1+u+span.start-8}
    }
    const p=point(s),angle=bend(s).angle
    const lateral=(x-p[0])*Math.cos(angle)+(z-p[2])*Math.sin(angle)
    const h=y-point(s,lateral)[1]
    if(h>.025 && h<3.48 && Math.abs(lateral)<3.36)
      assert.fail('Intrusion at '+s+' m, lateral '+lateral+', height '+h)
  }
  const pos=new T.Vector3(),euler=new T.Euler()
  const put=(shape,center,color,w,h,d,yaw=0,roll=0,pitch=0)=>{
    euler.set(pitch,yaw,roll,'YXZ')
    for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,0,.5]){
      pos.set(x*w,y*h,z*d).applyEuler(euler)
      check(pos.x+center[0],pos.y+center[1],pos.z+center[2])
    }
  }
  const group=new T.Group()
  landmarks(group,()=>({put,finish(){}}),null,null,()=>new T.MeshBasicMaterial())
  for(const node of group.children){
    node.updateMatrix()
    const attr=node.geometry.getAttribute('position')
    for(let j=0;j<attr.count;j++){
      pos.fromBufferAttribute(attr,j).applyMatrix4(node.matrix)
      check(pos.x,pos.y,pos.z)
    }
  }
})
