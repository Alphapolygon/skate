import * as T from '../vendor/three.module.min.js'
import {clamp,point,course} from './ride.js'

// Camera-facing dust expands at the actual contact patches and stays behind.
export function dust(scene){
  const c=document.createElement('canvas')
  c.width=c.height=64
  const ctx=c.getContext('2d')
  const g=ctx.createRadialGradient(32,32,1,32,32,32)
  g.addColorStop(0,'rgba(255,244,218,.63)')
  g.addColorStop(.33,'rgba(245,226,194,.36)')
  g.addColorStop(1,'rgba(242,211,172,0)')
  ctx.fillStyle=g
  ctx.fillRect(0,0,64,64)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  const material=new T.MeshBasicMaterial({map,transparent:true,opacity:.26,depthWrite:false})
  const count=280
  const cloud=new T.InstancedMesh(new T.PlaneGeometry(),material,count)
  cloud.frustumCulled=false
  scene.add(cloud)
  const particle=new T.Object3D(),previous=[],puffs=[]
  let last=-1,seq=0
  return (contacts,t,cam,enabled,night)=>{
    material.color.set([0xc3bbaa,0xf3c88a,0xdbefff,0xc0ad98][course.index])
    material.color.multiplyScalar(1-.51*night)
    const elapsed=t-last
    last=t
    if(!enabled || elapsed<0 || elapsed>.22){
      puffs.length=previous.length=0
    }
    if(enabled && elapsed>0)contacts.forEach((v,i)=>{
      const prev=previous[i]
      if(v){
        const n=prev?Math.min(14,Math.ceil(prev.distanceTo(v)/.19)):1
        for(let j=0;j<n;j++){
          const pos=v.clone().lerp(prev||v,j/n)
          puffs.push({pos,start:t-elapsed*j/n,seed:++seq*2.4,side:i%2?1:-1})
        }
      }
      previous[i]=v
    })
    while(puffs.length && (puffs.length>count || t-puffs[0].start>.51))puffs.shift()
    particle.quaternion.copy(cam.quaternion)
    cloud.count=puffs.length
    for(let i=0;i<cloud.count;i++){
      const {pos,start,seed,side}=puffs[i],age=t-start
      const size=(.15+age*(1.52+.58*Math.sin(seed)))*clamp((.51-age)*4.7,0,1)
      particle.position.copy(pos)
      particle.position.x+=age*(Math.sin(seed)*.82+side*.4)
      particle.position.y+=.034+size*.24+age*(.48+.38*Math.cos(seed*4))
      particle.position.z+=age*Math.cos(seed)*.7
      particle.scale.set(size*1.46,size*.89,1)
      particle.updateMatrix()
      cloud.setMatrixAt(i,particle.matrix)
    }
    cloud.instanceMatrix.needsUpdate=true
  }
}

function lines(parent,count,color){
  const vertices=new T.BufferAttribute(new Float32Array(count*6),3)
  vertices.setUsage(T.DynamicDrawUsage)
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',vertices)
  const material=new T.LineBasicMaterial({color,transparent:true,depthWrite:false})
  const obj=new T.LineSegments(geometry,material)
  obj.frustumCulled=false
  parent.add(obj)
  return {obj,vertices}
}

export function motion(camera,board){
  const wind=lines(camera,34,0xfffee1)
  const sparks=lines(board,38,0xffbc46)
  return function animate(p,t,off,enabled){
    const rush=clamp((p.v-21)/12,0,1)*p.tuck
    wind.obj.visible=enabled && rush>.04
    if(wind.obj.visible){
      // Streaks stay in the periphery, outside the rider's sight line.
      wind.obj.material.opacity=rush*.31
      const scale=Math.tan(camera.fov*Math.PI/360)
      for(let i=0;i<34;i++){
        const a=i*2.39996
        const u=(i*.713+t*(1.3+(i%7)*.09))%1
        const x=Math.cos(a)*camera.aspect*scale
        const y=Math.sin(a)*scale
        wind.vertices.setXYZ(i*2,x,y,-1.34+.67*u)
        wind.vertices.setXYZ(i*2+1,x,y,-1.34+.67*u+.13*u)
      }
      wind.vertices.needsUpdate=true
    }
    const intensity=off
    sparks.obj.visible=enabled && intensity>.32
    if(sparks.obj.visible){
      sparks.obj.material.opacity=intensity
      for(let i=0;i<38;i++){
        const age=((i*.683+t*(2+i%4))%1)*.34
        const side=Math.sign(p.x)
        const x=side*(.21+age*(.28+i%6*.26))
        const y=.07+age*(.58+i%7*.34-5*age)
        const z=age*(3+i%5*1.1)+.22
        sparks.vertices.setXYZ(i*2,x,y,z)
        sparks.vertices.setXYZ(i*2+1,x+side*.015,y+.015,z+.16*(.34-age))
      }
      sparks.vertices.needsUpdate=true
    }
  }
}

// Gravel and broken grass kick up at the impact point, then fall behind.
export function spray(scene){
  const chips=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshLambertMaterial(),66)
  const tmp=new T.Object3D()
  chips.frustumCulled=false
  for(let i=0;i<chips.count;i++){
    chips.setColorAt(i,new T.Color([0x93724c,0xacc354,0x594036,0xe3cc8f][i%4]))
  }
  scene.add(chips)
  return (s,impact)=>{
    chips.visible=!!impact && impact.age<1.38
    if(!chips.visible)return
    const t=impact.age*.75
    for(let i=0;i<chips.count;i++){
      const size=(.016+.009*(i%4))*clamp(2-t*2,0,1)
      const h=.07+t*(1.55+i%11*.36)-4.9*t*t
      const x=impact.side*(3.28-t*(2+Math.cos(i*1.53)*2.65))
      const d=s+i%5*.08+t*(impact.v*.37+Math.sin(i*2.7)*3.9)
      tmp.position.fromArray(point(d,x,Math.max(h,.015)))
      tmp.rotation.set(i+t*13,t*9,i*.32+t*5)
      tmp.scale.set(size,.55*size,i%4===1?size*2.7:size)
      tmp.updateMatrix()
      chips.setMatrixAt(i,tmp.matrix)
    }
    chips.instanceMatrix.needsUpdate=true
  }
}
