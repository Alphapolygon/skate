import * as T from '../vendor/three.module.min.js'
import {clamp} from './ride.js'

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
  return function animate(p,t,off,night,enabled){
    const rush=clamp((p.v-9.85)/3,0,1)*p.tuck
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
    const intensity=Math.max(off,p.drag,night?Math.abs(p.lean)*.8:0)
    sparks.obj.visible=enabled && intensity>.32
    if(sparks.obj.visible){
      sparks.obj.material.opacity=intensity
      for(let i=0;i<38;i++){
        const age=((i*.683+t*(2+i%4))%1)*.34
        const side=off>.1?Math.sign(p.x):p.drag>.3?(i%2?1:-1):Math.sign(p.lean)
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
