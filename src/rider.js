import * as T from '../vendor/three.module.min.js'
import {helmet} from './helmet.js'
import {point,bend,bankAngle} from './ride.js'

import {fabric,limb,jacket,sneaker} from './apparel.js'

const denim=fabric(0x507298,true)
const cube=new T.BoxGeometry()
const globe=new T.SphereGeometry(1,32,20)
const tube=new T.CylinderGeometry(1,1,1,16)
const v=(...p)=>new T.Vector3(...p)
const black=0x16202a, white=0xfff5dc
const materials=new Map()
function mesh(parent,geo,col,x,y,z,w=1,h=1,d=1){
  if(!col.isMaterial && !materials.has(col)) materials.set(col,new T.MeshStandardMaterial({color:col,roughness:.65}))
  const m=new T.Mesh(geo,col.isMaterial?col:materials.get(col))
  m.position.set(x,y,z);m.scale.set(w,h,d)
  m.castShadow=true;m.receiveShadow=true
  parent.add(m)
  return m
}
function ball(parent,...args){return mesh(parent,globe,...args)}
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
function segment(parent,col,r,end=r){
  const part=mesh(parent,col.isMaterial?limb(r,end):new T.CylinderGeometry(end,r,1,16),col,0,0,0)
  const up=v(0,1,0),dir=v()
  return (a,b,from=0,to=1)=>{
    dir.subVectors(b,a)
    part.position.lerpVectors(a,b,(from+to)/2)
    part.scale.y=dir.length()*(to-from)
    part.quaternion.setFromUnitVectors(up,dir.normalize())
  }
}
// Intersect the two actual asphalt triangles in each nearby metre of road.
// Banking changes through a corner, so the deck plane alone can leave a gap.
const ray=new T.Ray(),hit=v(),a0=v(),b0=v(),a1=v(),b1=v()
function ground(body,p,target,offset){
  const origin=body.localToWorld(target.clone().add(offset))
  ray.direction.set(0,-1,0).transformDirection(body.matrixWorld)
  ray.origin.copy(origin).addScaledVector(ray.direction,-.25)
  const first=Math.floor(p.s)-1
  a0.fromArray(point(first,-3))
  b0.fromArray(point(first,3))
  for(let i=first+1;i<=first+4;i++){
    a1.fromArray(point(i,-3))
    b1.fromArray(point(i,3))
    if(ray.intersectTriangle(a0,b0,b1,false,hit)||ray.intersectTriangle(a0,b1,a1,false,hit)){
      target.y+=.25-hit.distanceTo(ray.origin)
      break
    }
    a0.copy(a1)
    b0.copy(b1)
  }
}
function plant(p,side){
  return T.MathUtils.smoothstep(Math.max(p.lean*side,p.drag),.035,.32)
}
function arm(parent,side,coat){
  const upper=segment(parent,coat,.089,.073)
  const shoulder=ball(parent,coat,0,0,0,.095,.101,.112)
  const elbow=ball(parent,coat,0,0,0,.077,.078,.079)
  const lower=segment(parent,coat,.073,.052)
  const bands=[segment(parent,white,.083,.08),segment(parent,white,.079),segment(parent,black,.064)]
  const hand=new T.Group()
  parent.add(hand)
  ball(hand,black,0,0,-.045,.066,.05,.083)
  ball(hand,white,side*.011,.022,-.044,.05,.034,.052)
  ball(hand,black,-side*.055,.006,-.07,.03,.03,.05)
  for(let i=0;i<4;i++){
    const finger=ball(hand,black,(i-1.5)*.029,0,-.116,.016,.024,.044)
    const knuckle=ball(hand,0x41494e,(i-1.5)*.026,.041,-.076,.012,.011,.019)
    knuckle.rotation.x=.33
    if(i<2)finger.name='wave'
  }
  return (p,torso,fall)=>{
    const wave=side===1&&!fall?p.wave:0
    const inside=Math.max(0,p.lean*side)
    const slide=Math.max(inside,p.drag)
    const a=v(side*.205,.325,.31).applyMatrix4(torso.matrix)
    const target=v(side*(.410+.203*slide-.038*p.tuck),.165-.112*slide+.025*p.tuck,-.245+.047*slide)
    const weight=plant(p,side)
    target.lerp(v(side*(.55+.12*inside),.05,-.135+.04*inside),weight)
    target.lerp(v(.45,.66,-.16),wave)
    hand.rotation.set(1.46*wave,-side*(.12+.25*slide)-wave*.41,0,'YXZ')
    if(weight===1 && !wave && !fall){
      const offset=target.clone().sub(a)
      offset.y=0
      offset.clampLength(0,Math.sqrt(Math.max(0,.66**2-(target.y-a.y)**2)))
      target.x=a.x+offset.x
      target.z=a.z+offset.z
      ground(parent,p,target,v(0,-.05,-.045).applyQuaternion(hand.quaternion))
    }else target.sub(a).clampLength(0,.655).add(a)
    const b=joint(a,target,v(side,-.75,.3),.326,.337)
    b.y=Math.max(.083,b.y)
    if(fall){
      target.copy(fall.hand)
      b.copy(fall.elbow)
    }
    shoulder.position.copy(a)
    elbow.position.copy(b)
    upper(a,b)
    lower(b,target)
    bands[0](b,target,.23,.41)
    bands[1](b,target,.5,.57)
    bands[2](b,target,.9,1)
    hand.position.copy(target)
    if(fall)hand.quaternion.setFromUnitVectors(v(0,0,-1),target.clone().sub(b).normalize())
    for(const f of hand.children)if(f.name==='wave'){
      f.position.z=-.116-wave*.037
      f.scale.z=.044+wave*.034
      f.rotation.y=(f.position.x<-.03?1:-1)*wave*.38
    }
    if(!fall && weight===1 && !wave)return hand.localToWorld(v(0,-.05,-.045))
  }
}

function leg(parent,side){
  const jeans=denim
  const hip=v(side*.125,.22,-.162)
  const thigh=segment(parent,jeans,.099,.082)
  const knee=ball(parent,jeans,0,0,0,.087,.087,.089)
  const calf=segment(parent,jeans,.082,.057)
  const cuff=segment(parent,0x6888a2,.076,.067)
  const shoe=new T.Group()
  parent.add(shoe)
  // Heel is the pivot. The sole faces forward while the toes point up.
  ball(shoe,black,0,-.012,.013,.058,.068,.052)
  sneaker(shoe,side)
  return (p,fall)=>{
    const inside=Math.max(0,side*p.lean),outside=Math.max(0,-side*p.lean)
    const reach=inside*(1-.28*p.tuck)
    const brake=p.drag
    const foot=v(side*(.248+.363*reach+.132*brake-.067*p.tuck-.048*outside),
      .144+.046*p.tuck-.052*brake+.072*reach*(1-brake),
      -.883-.128*p.tuck+.12*reach+.047*outside+.05*brake)
    const weight=plant(p,side)
    foot.lerp(v(side*(.419+.19*inside),.142,-.747+.093*inside),weight)
    // Keep the foot within reach, even with full tuck and full lean together.
    foot.sub(hip).clampLength(0,.862).add(hip)
    shoe.rotation.set(-.12-.43*p.tuck+.17*brake,-side*(.09+.62*reach),-side*(.12+.55*reach+.17*brake))
    shoe.quaternion.slerp(new T.Quaternion().setFromEuler(new T.Euler(-Math.PI/2,-side*(.21+.46*reach),0,'YXZ')),weight)
    if(!fall && weight===1)ground(parent,p,foot,v(0,.058,-.142).applyQuaternion(shoe.quaternion))
    const bendAt=joint(hip,foot,v(side*(-.145+.035*brake-.24*reach),1,0),.43,.44)
    if(fall){
      bendAt.copy(fall.knee)
      foot.copy(fall.foot)
    }
    thigh(hip,bendAt)
    knee.position.copy(bendAt)
    calf(bendAt,foot)
    cuff(bendAt,foot,.77,.94)
    shoe.position.copy(foot)
    if(!fall && weight===1)return shoe.localToWorld(v(0,.058,-.142))
    if(fall)shoe.quaternion.setFromUnitVectors(v(0,-.6,-.8),foot.clone().sub(bendAt).normalize())
  }
}
export function rider(scene,kit){
  const base=new T.Group(),body=new T.Group(),torso=new T.Group()
  base.add(body);body.add(torso);scene.add(base)
  const coat=fabric(kit?0x2d99ca:0xf1421b)
  const jeans=denim
  const deck=new T.Group()
  scene.add(deck)
  // Deck, maple edge, trucks and bearings
  const grip=new T.MeshLambertMaterial({color:black})
  for(const [y,col] of [[.119,0xd78b3e],[.133,grip]]) {
    mesh(deck,cube,col,0,y,.09,.29,.015,1.13)
    for(const k of [-1,1]) mesh(deck,tube,col,0,y,.09+k*.565,.145,.015,.145)
  }
  for(const z of [-.35,.55]){
    mesh(deck,cube,0x969da0,0,.087,z,.125,.065,.09)
    mesh(deck,tube,black,0,.061,z,.027,.369,.027).rotation.z=1.57
    for(const k of [-1,1]){
      for(const [x,r,col,w] of [[.155,.062,0xff6623,.064],[.188,.036,black,.012],[.196,.013,0xcacbc1,.012]]){
        mesh(deck,tube,col,k*x,.063,z,r,w,r).rotation.z=1.57
      }
    }
  }
  ball(body,jeans,0,.228,-.119,.216,.108,.188)
  const legs=[leg(body,-1),leg(body,1)]
  jacket(torso,coat)
  ball(torso,coat,0,.329,.423,.172,.12,.112)
  ball(torso,black,0,.388,.443,.126,.133,.107)
  const head=helmet(torso,kit)
  head.scale.setScalar(.76)
  const arms=[arm(body,-1,coat),arm(body,1,coat)]
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=96
  const ctx=canvas.getContext('2d')
  const grad=ctx.createRadialGradient(48,48,0,48,48,48)
  grad.addColorStop(0,'rgba(9,12,25,.89)');grad.addColorStop(.58,'rgba(9,12,20,.62)');grad.addColorStop(1,'rgba(9,12,25,0)')
  ctx.fillStyle=grad;ctx.fillRect(0,0,96,96)
  const contact=new T.Mesh(new T.PlaneGeometry(1.34,2.4),new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false}))
  contact.rotation.x=-Math.PI/2;contact.position.y=.024
  base.add(contact)
  function align(group,s,x,y){
    group.position.fromArray(point(s,x,y))
    const {angle}=bend(s)
    const right=v(Math.cos(angle),-bankAngle(s),Math.sin(angle)).normalize()
    const back=v(...point(s-.5,x)).sub(v(...point(s+.5,x)))
    const up=back.cross(right).normalize()
    group.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right,up,v().crossVectors(right,up)))
  }
  const contacts=[]
  return {base,head,contacts,pose(p,time,fall){
    deck.visible=base.visible=!!p
    if(!p)return
    if(fall){
      const {hip,boardPosition:b}=fall
      align(base,p.s-hip.z,hip.x,0)
      body.position.copy(fall.position)
      body.quaternion.copy(fall.rotation)
      align(deck,p.s-b.z,b.x,b.y)
      deck.quaternion.multiply(new T.Quaternion().setFromEuler(fall.boardRotation))
      torso.rotation.set(0,0,0)
      torso.position.set(0,0,0)
      head.position.set(0,.554,.476)
      head.rotation.set(0,0,0)
      contact.material.opacity=Math.max(.12,1-hip.y)
    }else{
      const {curve}=bend(p.s)
      align(base,p.s,p.x,0)
      body.position.set(0,0,0)
      body.rotation.set(0,-p.lean*.215+curve*1.8,0)
      deck.position.copy(base.position)
      deck.quaternion.copy(base.quaternion).multiply(body.quaternion)
      contact.material.opacity=1
      torso.rotation.z=-p.lean*.29
      torso.position.x=p.lean*.082
      torso.position.y=Math.sin(time*16)*.003
      head.position.set(0,.577-.037*p.tuck+.026*p.drag,.497+.056*p.tuck)
      head.rotation.set(.18-p.tuck*.06,-p.lean*.42-curve*2,p.lean*.18)
    }
    torso.updateMatrix()
    arms.forEach((move,i)=>contacts[i]=move(p,torso,fall?.joints[i]))
    legs.forEach((move,i)=>contacts[i+2]=move(p,fall?.joints[i]))
  }}
}

