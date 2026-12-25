import * as T from '../vendor/three.module.min.js'
import {point,bend,bankAngle} from './road.js'

const v=(...p)=>new T.Vector3(...p)
// Two fixed-length segments meet at an elbow or knee. Project the preferred
// bend direction onto the plane perpendicular to the shoulder-to-wrist axis.
function joint(a,b,pole,upper,lower){
  const axis=b.clone().sub(a)
  const distance=axis.length()
  axis.normalize()
  const along=(upper*upper-lower*lower+distance*distance)/(2*distance)
  const height=Math.sqrt(Math.max(0,upper*upper-along*along))
  pole.addScaledVector(axis,-pole.dot(axis)).normalize()
  return a.clone().addScaledVector(axis,along).addScaledVector(pole,height)
}

// Intersect the two actual asphalt triangles in each nearby metre of road.
// Banking changes through a corner, so the deck plane alone can leave a gap.
const ray=new T.Ray(),hit=v(),bary=v(),a0=v(),b0=v(),a1=v(),b1=v()
function ground(body,p,target,offset,print){
  const origin=body.localToWorld(target.clone().add(offset))
  ray.direction.set(0,-1,0).transformDirection(body.matrixWorld)
  ray.origin.copy(origin).addScaledVector(ray.direction,-.25)
  const first=Math.floor(p.s)-1
  a0.fromArray(point(first,-3))
  b0.fromArray(point(first,3))
  for(let i=first+1;i<=first+4;i++){
    a1.fromArray(point(i,-3))
    b1.fromArray(point(i,3))
    const firstHalf=ray.intersectTriangle(a0,b0,b1,false,hit)
    if(firstHalf||ray.intersectTriangle(a0,b1,a1,false,hit)){
      target.y+=.25-hit.distanceTo(ray.origin)
      // Convert the exact triangle hit back to the road mesh's UVs in
      // metres. Only the visual slide recorder needs this extra work.
      if(print){
        T.Triangle.getBarycoord(hit,a0,firstHalf?b0:b1,firstHalf?b1:a1,bary)
        print.x=firstHalf?3-6*bary.x:6*bary.y-3
        print.s=firstHalf?i-1+bary.z:i-bary.x
        print.pos=hit.clone()
      }
      break
    }
    a0.copy(a1)
    b0.copy(b1)
  }
}
function plant(p,side){
  return T.MathUtils.smoothstep(Math.max(p.lean*side,p.drag),.035,.32)
}

export function align(group,s,x,y){
  group.position.fromArray(point(s,x,y))
  const {angle}=bend(s)
  const right=v(Math.cos(angle),-bankAngle(s),Math.sin(angle)).normalize()
  const back=v(...point(s-.5,x)).sub(v(...point(s+.5,x)))
  const up=back.cross(right).normalize()
  group.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right,up,v().crossVectors(right,up)))
}

// The simulation and the visible rig use exactly the same bank, yaw, joint
// limits and slide targets. No meshes or browser objects are needed here.
export const axles=[-.35,.55],wheelOffset=.155
export const deckYaw=(lean,curve)=>-lean*.215+curve*1.8
export function posture(p,time,base,body,torso,head){
  const {curve}=bend(p.s)
  align(base,p.s,p.x,0)
  body.position.set(0,0,0)
  body.rotation.set(0,deckYaw(p.lean,curve),0)
  torso.rotation.set(-.128*(1-p.tuck),0,-p.lean*.29)
  torso.position.x=p.lean*.082
  torso.position.y=Math.sin(time*16)*.003
  head.position.set(0,.577-.037*p.tuck+.026*p.drag,.497+.056*p.tuck)
  head.rotation.set(.18-p.tuck*.06,-p.lean*.42-curve*2,p.lean*.18)
  torso.updateMatrix()
}
export function armPose(p,side,parent,torso,hand,fall,print){
  const wave=side===1&&!fall?p.wave:0
  const inside=Math.max(0,p.lean*side)
  const slide=Math.max(inside,p.drag)
  const a=v(side*.205,.325,.31).applyMatrix4(torso.matrix)
  const target=v(side*(.410+.203*slide-.038*p.tuck),.165-.112*slide+.025*p.tuck,-.245+.047*slide)
  const weight=plant(p,side)
  // A tucked slide keeps the glove and sole close to the deck. Still solve
  // the actual contact point against the banked road on both sides.
  target.lerp(v(side*(.55+.12*inside)*(1-.39*p.tuck),.05,-.135+.04*inside),weight)
  target.lerp(v(.45,.66,-.16),wave)
  hand.rotation.set(1.46*wave,-side*(.12+.25*slide)-wave*.41,0,'YXZ')
  if(weight===1 && !wave && !fall){
    const offset=target.clone().sub(a)
    offset.y=0
    offset.clampLength(0,Math.sqrt(Math.max(0,.66**2-(target.y-a.y)**2)))
    target.x=a.x+offset.x
    target.z=a.z+offset.z
    ground(parent,p,target,v(0,-.05,-.045).applyQuaternion(hand.quaternion),print)
  }else target.sub(a).clampLength(0,.655).add(a)
  const b=joint(a,target,v(side,-.75,.3),.326,.337)
  b.y=Math.max(.083,b.y)
  return {a,b,target,weight,wave}
}
export function legPose(p,side,parent,hip,shoe,fall,print){
  const inside=Math.max(0,side*p.lean),outside=Math.max(0,-side*p.lean)
  const reach=inside*(1-.28*p.tuck)
  const brake=p.drag
  const foot=v(side*(.248+.363*reach+.132*brake-.067*p.tuck-.048*outside),
    .144+.046*p.tuck-.052*brake+.072*reach*(1-brake),
    -.883-.128*p.tuck+.12*reach+.047*outside+.05*brake)
  const weight=plant(p,side)
  foot.lerp(v(side*(.419+.19*inside)*(1-.48*p.tuck),.142,-.747+.093*inside),weight)
  // Keep the foot within reach, even with full tuck and full lean together.
  foot.sub(hip).clampLength(0,.862).add(hip)
  shoe.rotation.set(-.12-.43*p.tuck+.17*brake,-side*(.09+.62*reach),-side*(.12+.55*reach+.17*brake))
  shoe.quaternion.slerp(new T.Quaternion().setFromEuler(new T.Euler(-Math.PI/2,-side*(.21+.46*reach)*(1-.65*p.tuck),0,'YXZ')),weight)
  if(!fall && weight===1)ground(parent,p,foot,v(0,.058,-.142).applyQuaternion(shoe.quaternion),print)
  const bendAt=joint(hip,foot,v(side*(-.145+.035*brake-.24*reach),1,0),.43,.44)
  return {bendAt,foot,weight}
}

const back=v(),right=v(),up=v(),basis=new T.Matrix4()
// Dimensions in metres. Mirrored panels share their centres and extents
// between the rendered instances and the contact solver.
function panel(x,y,z,w,h,d,paint,overhead=false){
  return {x,y,z,w,h,d,paint,overhead}
}
const suv={r:.395,axle:1.47,track:.849,w:.29,panels:[
  panel(0,.47,0,1.81,.33,4.35),
  panel(0,.847,0,1.93,.693,4.43,'body'),
  panel(.955,.477,0,.146,.114,1.979),
  panel(0,.535,2.227,1.989,.214,.16)
]}
const truck={r:.62,axle:2.05,track:1.14,w:.36,panels:[
  panel(0,.8375,0,1.64,.165,5.9,0x303b43,true),
  panel(.94,.73,0,.25,.38,2.74),
  panel(1.06,1.06,2.05,.21,.97,.27),
  panel(0,1.27,2.983,2.4,.51,.11,undefined,true)
]}
export const dimensions=lift=>lift?truck:suv

export function vehiclePose(body,car,d,axle){
  const a=point(d-axle,car.x),b=point(d+axle,car.x)
  const direction=car.speed<0?-1:1
  body.position.fromArray(a).lerp(back.fromArray(b),.5)
  back.fromArray(a).sub(up.fromArray(b)).multiplyScalar(direction)
  const {angle}=bend(d)
  right.set(Math.cos(angle),-bankAngle(d),Math.sin(angle)).normalize().multiplyScalar(direction)
  up.crossVectors(back,right).normalize()
  back.crossVectors(right,up)
  body.quaternion.setFromRotationMatrix(basis.makeBasis(right,up,back))
}
