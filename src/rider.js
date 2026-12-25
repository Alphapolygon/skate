import * as T from '../vendor/three.module.min.js'
import {rigidParts} from './rigid.js'
import {helmet} from './helmet.js'
import {align,posture,armPose,legPose,axles,wheelOffset} from './pose.js'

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
// Slide glove. The wear face of the steel puck is the contact plane used
// by armPose, 50 mm below the wrist and 45 mm toward the fingers.
const leather=new T.MeshStandardMaterial({color:0x17191e,roughness:.58})
const suede=fabric(0x303239)
const rubber=new T.MeshStandardMaterial({color:0x101115,roughness:.86})
// Map brushed wear across the flat face and leave a clean machined rim.
function puckFinish(){
  const c=document.createElement('canvas')
  c.width=c.height=256
  const ctx=c.getContext('2d')
  ctx.fillStyle='#eee'
  ctx.fillRect(0,0,256,256)
  ctx.translate(128,128)
  ctx.save()
  ctx.beginPath();ctx.arc(0,0,108,0,Math.PI*2);ctx.clip()
  ctx.fillStyle='#bbb'
  ctx.fillRect(-110,-110,220,220)
  for(let i=1;i<280;i++){
    const d=Math.sin(i*9.41)
    ctx.fillStyle=i%3?'#fff3':'#10101430'
    ctx.fillRect(103*Math.sin(i*27),d*112,.45+i%3*.27,8+i%93)
  }
  ctx.restore()
  for(let i=0;i<3;i++){
    ctx.rotate(2*Math.PI/3)
    for(const [y,r,color] of [[77,10,'#eee'],[76,9,'#666'],[77,6,'#252525']]){
      ctx.fillStyle=color
      ctx.beginPath();ctx.arc(0,y,r,0,Math.PI*2);ctx.fill()
    }
  }
  const map=new T.CanvasTexture(c)
  return new T.MeshStandardMaterial({map,color:0xd9dfe4,metalness:.86,roughness:.51,roughnessMap:map,bumpMap:map,bumpScale:.00038})
}
const steel=puckFinish()
const bevel=new T.LatheGeometry([[0,-.05],[.039,-.05],[.043,-.047],[.044,-.044],
  [.044,-.036],[.042,-.034],[0,-.034]].map(a=>new T.Vector2(...a)),36)
for(let i=0;i<bevel.attributes.position.count;i++){
  const p=bevel.attributes.position
  bevel.attributes.uv.setXY(i,.5+p.getX(i)/.088,.5+p.getZ(i)/.088)
}
const lengths=[.021,.023,.021,.017]
const digit=new T.CapsuleGeometry(1,2.4,4,10)
digit.rotateX(Math.PI/2)
function slideGlove(parent,side){
  const hand=new T.Group()
  parent.add(hand)
  ball(hand,leather,0,0,-.045,.06,.035,.075)
  ball(hand,suede,0,.019,-.041,.055,.021,.055)
  // Padded wrist closure and pull tab.
  mesh(hand,tube,rubber,0,.001,.005,.054,.047,.041).rotation.x=Math.PI/2
  mesh(hand,cube,suede,side*.006,.041,-.015,.076,.008,.026)
  mesh(hand,cube,0x93918b,side*.025,.045,-.015,.023,.002,.005)
  mesh(hand,cube,0xf56626,side*.054,.014,.003,.012,.014,.031).rotation.z=side*.45
  mesh(hand,tube,rubber,0,-.029,-.045,.051,.017,.051)
  mesh(hand,bevel,steel,0,0,-.045)
  const thumb=mesh(hand,digit,leather,-side*.059,-.003,-.06,.018,.018,.025)
  thumb.rotation.y=side*.55
  const fingers=[]
  for(let i=0;i<4;i++){
    const x=side*(i-1.5)*.026
    const finger=mesh(hand,digit,leather,x,0,-.116,.0137,.016,lengths[i])
    finger.rotation.order='YXZ'
    finger.rotation.y=-side*(i-1.5)*.07
    fingers.push(finger)
    const guard=ball(hand,rubber,x,.026,-.083,.012,.011,.022)
    guard.rotation.x=.34
  }
  rigidParts(hand,fingers)
  return {hand,fingers}
}

function arm(parent,side,coat){
  const upper=segment(parent,coat,.089,.073)
  const shoulder=ball(parent,coat,0,0,0,.095,.101,.112)
  const elbow=ball(parent,coat,0,0,0,.077,.078,.079)
  const lower=segment(parent,coat,.073,.052)
  const bands=[segment(parent,white,.083,.08),segment(parent,white,.079),segment(parent,black,.064)]
  const {hand,fingers}=slideGlove(parent,side)
  return (p,torso,fall)=>{
    const {wave,a,b,target,weight}=armPose(p,side,parent,torso,hand,fall)
    if(fall){
      target.copy(fall.hand)
      b.copy(fall.elbow)
    }
    shoulder.position.copy(a)
    elbow.position.copy(b)
    upper(a,b)
    lower(b,target,0,.945)
    bands[0](b,target,.23,.41)
    bands[1](b,target,.5,.57)
    bands[2](b,target,.875,.971)
    hand.position.copy(target)
    if(fall)hand.quaternion.setFromUnitVectors(v(0,0,-1),target.clone().sub(b).normalize())
    fingers.forEach((f,i)=>{
      const raised=wave && i<2
      f.position.z=-.116-(raised?wave*.037:0)
      f.scale.z=lengths[i]+(raised?wave*.015:0)
      f.rotation.y=-side*(i-1.5)*.07+(raised?(i?-.34:.25)*wave:0)
      f.rotation.x=-.14+(i>=2?-wave*.7:0)
    })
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
  rigidParts(shoe)
  return (p,fall)=>{
    const {bendAt,foot,weight}=legPose(p,side,parent,hip,shoe,fall)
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
  for(const z of axles){
    mesh(deck,cube,0x969da0,0,.087,z,.125,.065,.09)
    mesh(deck,tube,black,0,.061,z,.027,.369,.027).rotation.z=1.57
    for(const k of [-1,1]){
      for(const [x,r,col,w] of [[wheelOffset,.062,0xff6623,.064],[.188,.036,black,.012],[.196,.013,0xcacbc1,.012]]){
        mesh(deck,tube,col,k*x,.063,z,r,w,r).rotation.z=1.57
      }
    }
  }
  rigidParts(deck)
  ball(body,jeans,0,.228,-.119,.216,.108,.188)
  const legs=[leg(body,-1),leg(body,1)]
  jacket(torso,coat)
  ball(torso,coat,0,.329,.423,.172,.12,.112)
  ball(torso,black,0,.388,.443,.126,.133,.107)
  const head=helmet(torso,kit)
  rigidParts(head)
  head.scale.setScalar(.76)
  const arms=[arm(body,-1,coat),arm(body,1,coat)]
  const contacts=[]
  return {base,head,deck,contacts,pose(p,time,fall){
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
    }else{
      posture(p,time,base,body,torso,head)
      deck.position.copy(base.position)
      deck.quaternion.copy(base.quaternion).multiply(body.quaternion)
    }
    torso.updateMatrix()
    arms.forEach((move,i)=>contacts[i]=move(p,torso,fall?.joints[i]))
    legs.forEach((move,i)=>contacts[i+2]=move(p,fall?.joints[i]))
  }}
}

