import * as T from '../vendor/three.module.min.js'
import {structures} from './landmarks.js'
import {dimensions} from './pose.js'
import {clamp,point,course} from './ride.js'

function dustMap(){
  const c=document.createElement('canvas')
  c.width=c.height=64
  const ctx=c.getContext('2d')
  // A few uneven wisps, with clear space between their denser centres.
  for(let i=0;i<12;i++){
    const x=32+Math.sin(i*7.7)*17,y=32+Math.cos(i*4.4)*7
    const g=ctx.createRadialGradient(x,y,0,x,y,8+5*Math.sin(i*1.3))
    g.addColorStop(0,'rgba(255,255,255,.62)')
    g.addColorStop(1,'rgba(255,255,255,0)')
    ctx.fillStyle=g
    ctx.fillRect(0,0,64,64)
  }
  return new T.CanvasTexture(c)
}

// Sample the path at fixed distances so slow motion and high refresh rates
// don't stack extra dust under the rider. Only planted limbs supply contacts.
const spacing=.21,life=.18,maxTravelRate=52
export function dust(scene,map=dustMap()){
  const material=new T.MeshLambertMaterial({
    map,color:0xccc6bb,transparent:true,vertexColors:true,depthWrite:false
  })
  const count=4*Math.ceil(life*maxTravelRate/spacing)
  const plane=new T.PlaneGeometry()
  const color=new T.InstancedBufferAttribute(new Float32Array(count*4),4)
  plane.setAttribute('color',color.setUsage(T.DynamicDrawUsage))
  const cloud=new T.InstancedMesh(plane,material,count)
  cloud.instanceMatrix.setUsage(T.DynamicDrawUsage)
  cloud.frustumCulled=false
  cloud.receiveShadow=true
  scene.add(cloud)
  const particle=new T.Object3D(),previous=[],puffs=[]
  const up=new T.Vector3(),normal=new T.Vector3(),inverse=new T.Quaternion()
  let last=-1,distance=0
  return (player,p,t,cam,enabled,wet=false,nearby=null)=>{
    const elapsed=t-last,travel=p.s-distance
    if(!enabled || wet || elapsed<0 || elapsed>life || travel<0 || travel>elapsed*maxTravelRate+.05){
      puffs.length=previous.length=0
    }
    up.set(0,1,0).applyQuaternion(player.base.quaternion)
    if(enabled && !wet && elapsed>0)player.contacts.forEach((v,i)=>{
      const prev=previous[i]
      previous[i]=v
      if(!prev || !v || travel<=0)return
      const glove=i<2,side=i%2?1:-1
      const load=Math.max(p.drag,side*p.lean*(glove?.82:.63))
      const pressure=T.MathUtils.smoothstep(load,.28,1)
      const strength=pressure*T.MathUtils.smoothstep(p.v,7,28)*(glove?.28:.37)
      if(strength<.004)return
      const phase=i*.37
      for(let k=Math.floor(distance/spacing+phase)+1;k<=p.s/spacing+phase;k++){
        const f=((k-phase)*spacing-distance)/travel
        const seed=k*2.4+i*3.1
        const grit=.5+.5*Math.sin(seed*5.13+Math.sin(k*.41)*3)
        if(grit<.18)continue
        const pos=prev.clone().lerp(v,f)
        const drift=v.clone().sub(prev).normalize().multiplyScalar(.7+grit)
        drift.addScaledVector(up,.34+.43*grit)
        puffs.push({pos,drift,start:last+elapsed*f,alpha:strength*grit,size:.145+.088*grit})
      }
    })
    last=t
    distance=p.s
    const shoulder=enabled && !wet && Math.abs(p.x)>2.83 && p.v>9
    const spray=enabled && wet && nearby
    if(!puffs.length && !spray && !shoulder){
      cloud.count=0
      return
    }
    // Face the camera but light the particles from above the banked
    // pavement. Sun, tree shadows and headlights now affect the same dust.
    particle.quaternion.copy(cam.quaternion)
    normal.copy(up).applyQuaternion(inverse.copy(cam.quaternion).invert())
    const normals=plane.attributes.normal
    for(let i=0;i<normals.count;i++)normals.setXYZ(i,normal.x,normal.y,normal.z)
    normals.needsUpdate=true
    let n=0
    for(const puff of puffs){
      const age=t-puff.start
      if(age>=life || n===count)continue
      const u=age/life
      particle.position.copy(puff.pos).addScaledVector(puff.drift,age).addScaledVector(up,.014-1.6*age*age)
      particle.scale.setScalar(puff.size+age*.84)
      particle.updateMatrix()
      cloud.setMatrixAt(n,particle.matrix)
      color.setXYZW(n,1,1,1,puff.alpha*(1-u)**2)
      puffs[n++]=puff
    }
    puffs.length=n
    // A wheel in the loose margin leaves a low fan of ochre dust.
    if(shoulder){
      const side=Math.sign(p.x)
      const amount=clamp((Math.abs(p.x)-2.83)*3.1,0,1)*clamp((p.v-9)/21,0,1)
      for(let i=0;i<18 && n<count;i++){
        const age=(i*.618+t*3.4)%1
        particle.position.fromArray(point(p.s-.48-age*p.v*.21,side*(3.02+age*(.31+.25*Math.sin(i*8))),.04+age*.24))
        particle.scale.setScalar(.125+age*.49)
        particle.updateMatrix()
        cloud.setMatrixAt(n,particle.matrix)
        color.setXYZW(n++,1.16,.91,.65,.31*amount*(1-age)**2)
      }
    }
    // Reuse the empty dust instances for the mist behind wet rear tyres.
    // Reconstruct from the vehicle and playhead so backwards seeks agree.
    if(spray){
      const {car,gap}=nearby
      const {axle,track}=dimensions(car.lift)
      const span=structures[course.index]
      const sign=Math.sign(car.speed)
      const rear=p.s+gap-sign*axle
      const power=Math.min(1,Math.abs(car.speed)/10)*(1-T.MathUtils.smoothstep(Math.abs(gap),14,20))
      for(let i=0;i<32;i++){
        const age=(i*.618+t*2.7)%1
        const s=rear-sign*(.14+age*power*3.1)
        if(span.kind!=='ridge' && s>span.start && s<span.end)continue
        const spread=age*(.13+.26*Math.cos(i*13.7))
        const x=car.x+(i%2?1:-1)*(track+spread)
        particle.position.fromArray(point(s,x,.035+age*(.22+.12*Math.sin(i*9.2))))
        particle.scale.setScalar(.32+age*.91)
        particle.updateMatrix()
        cloud.setMatrixAt(n,particle.matrix)
        color.setXYZW(n++,1.16,1.31,1.52,power*.23*(1-age)**2)
      }
    }
    cloud.count=n
    color.needsUpdate=true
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
  const grit=lines(board,38,0xb19870)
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
    const intensity=off*clamp((p.v-6)/21,0,1)
    grit.obj.visible=enabled && intensity>.32
    if(grit.obj.visible){
      grit.obj.material.opacity=intensity*.61
      for(let i=0;i<38;i++){
        const age=((i*.683+t*(2+i%4))%1)*.34
        const side=Math.sign(p.x)
        const x=side*(.18+age*(.28+i%6*.26))
        const y=.07+age*(.58+i%7*.34-5*age)
        const z=age*(3+i%5*1.1)+.22
        grit.vertices.setXYZ(i*2,x,y,z)
        grit.vertices.setXYZ(i*2+1,x+side*.012,y+.014,z+.083*(.34-age))
      }
      grit.vertices.needsUpdate=true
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
