import * as T from '../vendor/three.module.min.js'
import {armPose,legPose,posture,vehiclePose,dimensions} from './pose.js'

// Only the occasional vehicle inside the broad phase needs the joint solver.
// Transform the rider into its local frame, including the long wheelbase
// cutting across bends, pitch and the turning angle of the board.
const base=new T.Object3D(),body=new T.Object3D(),torso=new T.Object3D(),head=new T.Object3D()
const vehicle=new T.Object3D(),shoe=new T.Object3D(),hand=new T.Object3D()
base.add(body);body.add(torso);torso.add(head)
const relative=new T.Matrix4(),pt=new T.Vector3(),part=new T.Vector3()

export function clearance(p,time,car,d){
  const {lift}=car
  const {r,axle,track,w,panels}=dimensions(lift)
  posture(p,time,base,body,torso,head)
  base.updateMatrixWorld(true)
  vehiclePose(vehicle,car,d,axle)
  vehicle.updateMatrix()
  relative.copy(vehicle.matrix).invert().multiply(body.matrixWorld)
  let gap=Infinity,overhead=Infinity

  function sphere(center,radius){
    pt.copy(center).applyMatrix4(relative)
    const x=Math.abs(pt.x),y=pt.y,z=Math.abs(pt.z)
    // Each tyre is a finite cylinder. Open space before, between and
    // behind the wheels stays open for a low hand or a sliding shoe.
    const side=Math.abs(x-track)-w*.5
    const tread=Math.hypot(y-r,z-axle)-r
    const wheel=Math.hypot(Math.max(0,side),Math.max(0,tread))
    gap=Math.min(gap,wheel-radius)
    for(const box of panels){
      const dx=Math.abs(x-box.x)-box.w*.5
      const dy=Math.abs(y-box.y)-box.h*.5
      const dz=Math.abs(z-box.z)-box.d*.5
      const space=Math.hypot(Math.max(0,dx),Math.max(0,dy),Math.max(0,dz))-radius
      // The skid plate can catch a raised helmet, but vertical clearance
      // alone never awards a lateral near miss.
      if(box.overhead)overhead=Math.min(overhead,space)
      else gap=Math.min(gap,space)
    }
  }
  function limb(a,b,r0,r1){
    for(let i=0;i<=4;i++)sphere(part.lerpVectors(a,b,i/4),r0+(r1-r0)*i/4)
  }
  // Sample just inside the actual outer surfaces. Ignore decorative trim,
  // clothing wrinkles and shallow grazes of a centimetre or two.
  sphere(part.set(0,.01,0).applyMatrix4(head.matrix).applyMatrix4(torso.matrix),.148)
  for(const z of [-.105,.07,.247,.36]){
    for(const k of [-1,1])sphere(part.set(k*.096,.28+.13*z,z).applyMatrix4(torso.matrix),.112)
  }
  for(const k of [-1,1]){
    const hip=new T.Vector3(k*.125,.22,-.162)
    const {bendAt,foot}=legPose(p,k,body,hip,shoe)
    limb(hip,bendAt,.09,.078)
    limb(bendAt,foot,.078,.05)
    for(const t of [-.035,.035,.114,.166]){
      sphere(part.set(0,t,-.08).applyQuaternion(shoe.quaternion).add(foot),t>.15?.038:.05)
    }
    const {a,b,target,wave}=armPose(p,k,body,torso,hand)
    limb(a,b,.084,.066)
    limb(b,target,.066,.049)
    sphere(part.set(0,0,-.055).applyQuaternion(hand.quaternion).add(target),.049)
    sphere(part.set(0,0,-.12-.07*wave).applyQuaternion(hand.quaternion).add(target),.026)
    for(const z of [-.35,.55])sphere(part.set(k*.153,.062,z),.033)
  }
  const center=part.set(0,.15,0).applyMatrix4(relative)
  return {gap,hit:Math.min(gap,overhead)<-.012,inside:lift && Math.abs(center.x)<.96 && Math.abs(center.z)<2.95}
}
