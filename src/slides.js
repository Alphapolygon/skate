import * as T from '../vendor/three.module.min.js'
import {armPose,legPose,posture} from './pose.js'
import {mix} from './road.js'

// Replay poses use the same joints and triangle intersections as the visible
// rider. Cache only recorded samples. A fractional playhead gets its own tip.
const base=new T.Object3D(),body=new T.Object3D(),torso=new T.Object3D(),head=new T.Object3D()
const hand=new T.Object3D(),shoe=new T.Object3D(),hip=new T.Vector3()
base.add(body);body.add(torso);torso.add(head)
const smooth=T.MathUtils.smoothstep
function patches({p,time,crash}){
  const marks=[]
  if(crash || p.v<7 || Math.max(p.drag,Math.abs(p.lean))<.32)return marks
  posture(p,time,base,body,torso,head)
  for(const side of [-1,1]){
    const load=Math.max(p.drag,p.lean*side)
    if(load<.32)continue
    const index=side<0?0:1
    const pressure=smooth(load,.4,.96)*smooth(p.v,7,23)
    const palm={pressure},sole={pressure}
    armPose(p,side,body,torso,hand,null,palm)
    legPose(p,side,body,hip.set(side*.125,.22,-.162),shoe,null,sole)
    if(palm.pos)marks[index]=palm
    if(sole.pos)marks[index+2]=sole
  }
  return marks
}

// Two half-float texels per cross-section hold the four lateral positions
// and four strengths. The asphalt material shades the streaks in road UVs.
const density=12,span=64,rows=density*span
const half=T.DataUtils.toHalfFloat
function trace(data,origin,i,a,b){
  const start=(a.s-origin)*density,end=(b.s-origin)*density
  if(end<=start || end<0 || start>=rows)return
  const strength=i<2?.21:.35
  for(let j=Math.max(0,Math.ceil(start));j<=Math.min(rows-1,end);j++){
    const u=(j-start)/(end-start)
    const k=j*8+i
    data[k]=half(mix(a.x,b.x,u))
    data[k+4]=half(strength*mix(a.pressure,b.pressure,u))
    // Pad the centre at a lifted limb so filtering fades in place.
    if(j && !data[k-4])data[k-8]=data[k]
    if(j+1<rows)data[k+8]=data[k]
  }
}

const random=n=>{
  const x=Math.sin(n*78.233)*43758.5453
  return x-Math.floor(x)
}
const interval=.014,life=.128
function sparks(scene){
  const count=4*Math.ceil(life/interval)
  const geometry=new T.BufferGeometry()
  const attribute=()=>new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
  const position=attribute(),color=attribute()
  geometry.setAttribute('position',position)
  geometry.setAttribute('color',color)
  const material=new T.LineBasicMaterial({transparent:true,blending:T.AdditiveBlending,vertexColors:true,depthWrite:false})
  const lines=new T.LineSegments(geometry,material)
  lines.frustumCulled=false
  scene.add(lines)
  const origin=new T.Vector3(),forward=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3(),tip=new T.Vector3()
  let n=0
  return {
    add(i,a,b,start,end,held,time){
      if(end<=held+.34 || end<=time-life || end<=start)return
      // Birth times are on the run clock. Pausing, skipping and playing
      // at quarter speed all show the same hot fragments in flight.
      const offset=i*.53
      for(let k=Math.floor(start/interval-offset)+1;k<=(end/interval-offset);k++){
        const born=(k+offset)*interval,age=time-born
        if(age<0 || age>=life || born<held+.34)continue
        const u=(born-start)/(end-start),seed=k+i*811
        const power=mix(a.pressure,b.pressure,u)*smooth(born-held,.34,.58)
        if(random(seed)>.72*power || n+2>count)continue
        origin.lerpVectors(a.pos,b.pos,u)
        forward.subVectors(b.pos,a.pos).normalize()
        right.set(-forward.z,0,forward.x).normalize()
        up.crossVectors(right,forward)
        const side=(i?1:-1)*(.35+random(seed+15)*2.1)
        const lift=.56+random(seed+23)*1.5
        const speed=1.5+random(seed+71)*4
        const heat=(1-age/life)**1.5*(2.5+random(seed+41)*5)
        for(const tail of [false,true]){
          const t=age+(tail?.009:0)
          tip.copy(origin).addScaledVector(forward,age*speed-(tail?.05+.11*random(seed+82):0))
            .addScaledVector(right,side*t).addScaledVector(up,.008+t*(lift-4.9*t))
          position.setXYZ(n,tip.x,tip.y,tip.z)
          const light=tail?.08*heat:heat
          color.setXYZ(n++,light,light*(tail?.12:.42),light*.052)
        }
      }
    },
    finish(){
      geometry.setDrawRange(0,n)
      position.needsUpdate=true
      color.needsUpdate=true
      n=0
    }
  }
}

export function slides(scene){
  const cache=new WeakMap()
  const data=new Uint16Array(rows*8)
  const map=new T.DataTexture(data,2,rows,T.RGBAFormat,T.HalfFloatType)
  map.minFilter=map.magFilter=T.LinearFilter
  const range=new T.Vector2(0,1/span)
  const hot=sparks(scene)
  let active=true
  function update(frames,r,calm){
    if(!frames?.length && !active)return
    active=!!frames?.length
    data.fill(0)
    let surface
    if(active){
      const origin=Math.floor(r.p.s)-span+3
      range.x=origin
      // Include only poses up to the playhead. Reconstruct the visible
      // section on seek, including saved ghosts with no visual history.
      let lo=0,hi=frames.length
      while(lo<hi){
        const m=(lo+hi)>>1
        if(frames[m].time<=r.time)lo=m+1
        else hi=m
      }
      let first=lo
      while(first>0 && frames[first-1].p.s>=origin-2)first--
      const held=[]
      let prev=[],last
      for(let j=first;j<=lo;j++){
        const frame=j===lo?r:frames[j]
        if(frame.time===last)continue
        let now=cache.get(frame)
        if(!now){
          now=patches(frame)
          if(j<lo)cache.set(frame,now)
        }
        for(let i=0;i<4;i++){
          const a=prev[i],b=now[i]
          if(!b)continue
          if(!a){
            held[i]=frame.time
            continue
          }
          if(a.pressure || b.pressure)trace(data,origin,i,a,b)
          if(i<2 && !calm)hot.add(i,a,b,last,frame.time,held[i],r.time)
        }
        last=frame.time
        prev=now
      }
      // Audio shares the exact asphalt hits, even with visual sparks off.
      surface={marks:prev,held}
    }
    hot.finish()
    map.needsUpdate=true
    return surface
  }
  return {map,range,update}
}
