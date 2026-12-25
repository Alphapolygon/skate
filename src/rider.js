import * as T from '../vendor/three.module.min.js'
import {point,bend,elevation} from './ride.js'

const cube=new T.BoxGeometry()
const globe=new T.SphereGeometry(1,32,20)
const tube=new T.CylinderGeometry(1,1,1,16)
const v=(...p)=>new T.Vector3(...p)
const black=0x16202a, white=0xfff5dc, sole=0x382a2a
const materials=new Map()
function mesh(parent,geo,col,x,y,z,w=1,h=1,d=1){
  if(!materials.has(col)) materials.set(col,new T.MeshStandardMaterial({color:col,roughness:.65}))
  const m=new T.Mesh(geo,materials.get(col))
  m.position.set(x,y,z);m.scale.set(w,h,d)
  m.castShadow=true;m.receiveShadow=true
  parent.add(m)
  return m
}
function ball(parent,...args){return mesh(parent,globe,...args)}
function link(parent,col,a,b,r,end=r){
  const dir=b.clone().sub(a),mid=a.clone().lerp(b,.5)
  const part=mesh(parent,new T.CylinderGeometry(end,r,dir.length(),16),col,...mid.toArray())
  part.quaternion.setFromUnitVectors(v(0,1,0),dir.normalize())
  return part
}
function arm(parent,side,coat){
  const root=new T.Group()
  parent.add(root)
  root.position.set(side*.205,.325,.31)
  const a=v(0,0,0), b=v(side*.125,-.175,-.19), c=v(side*.2,-.188,-.48)
  link(root,coat,a,b,.106,.08)
  ball(root,coat,0,0,0,.115,.118,.125)
  ball(root,coat,...b.toArray(),.081,.084,.085)
  link(root,coat,b,c,.08,.063)
  for(const [f,g,col] of [[.23,.41,white],[.5,.57,white],[.9,1,black]]){
    link(root,col,b.clone().lerp(c,f),b.clone().lerp(c,g),.082-f*.017,.082-g*.017)
  }
  const hand=new T.Group()
  hand.position.copy(c)
  root.add(hand)
  ball(hand,black,0,0,-.045,.066,.05,.083)
  ball(hand,white,side*.022,.022,-.044,.053,.036,.055)
  ball(hand,black,-side*.055,.006,-.07,.03,.03,.05)
  for(let i=0;i<4;i++){
    const x=(i-1.5)*.029
    const finger=ball(hand,black,x,0,-.116,.016,.024,.044)
    if(i<2)finger.name='wave'
  }
  return (wave,lean)=>{
    root.rotation.z=side*wave*1.1
    root.rotation.x=wave*1.32
    root.rotation.y=-side*(Math.max(0,lean*side)*.74+wave*.3)
    hand.rotation.x=wave*.75
    for(const f of hand.children)if(f.name==='wave'){
      f.position.z=-.116-wave*.037
      f.scale.z=.044+wave*.034
      f.rotation.y=(f.position.x<-.03?1:-1)*wave*.32
    }
  }
}
function helmet(root,kit){
  const head=new T.Group()
  root.add(head)
  const paint=kit?0xf25537:0xffae0b
  ball(head,paint,0,0,0,.216,.224,.227)
  if(!kit){
    // Helmet stripes follow the shell from chin guard to nape.
    for(const [width,col,r] of [[.65,white,1.005],[.49,black,1.011],[.105,0xffbb10,1.016]]){
      const shape=new T.SphereGeometry(1,48,8,0,Math.PI*2,(Math.PI-width)/2,width)
      mesh(head,shape,col,0,0,0,.224*r,.216*r,.227*r).rotation.z=Math.PI/2
    }
  }
  ball(head,black,0,-.021,-.078,.221,.143,.196)
  ball(head,0x263c51,0,-.019,-.088,.219,.124,.197)
  ball(head,paint,0,-.128,-.078,.188,.09,.19)
  ball(head,black,0,-.139,0,.187,.063,.193)
  for(const k of [-1,1]){
    for(const [col,rad,x] of [[black,.059,.213],[0x979b91,.037,.221],[black,.016,.228]])
      mesh(head,tube,col,k*x,-.025,-.031,rad,.017,rad).rotation.z=1.57
    ball(head,black,k*.109,.108,.154,.019,.012,.014)
  }
  return head
}
export function rider(scene,kit){
  const base=new T.Group(),body=new T.Group(),torso=new T.Group()
  base.add(body);body.add(torso);scene.add(base)
  const coat=kit?0x2d99ca:0xf1421b
  const jeans=0x263449
  // Deck, maple edge, trucks and bearings
  for(const [y,col] of [[.119,0xd78b3e],[.133,black]]) {
    mesh(body,cube,col,0,y,.09,.29,.015,1.13)
    for(const k of [-1,1]) mesh(body,tube,col,0,y,.09+k*.565,.145,.015,.145)
  }
  for(const z of [-.35,.55]){
    mesh(body,cube,0x969da0,0,.087,z,.125,.065,.09)
    mesh(body,tube,black,0,.061,z,.027,.369,.027).rotation.z=1.57
    for(const k of [-1,1]){
      for(const [x,r,col,w] of [[.155,.062,0xff6623,.064],[.188,.036,black,.012],[.196,.013,0xcacbc1,.012]]){
        mesh(body,tube,col,k*x,.063,z,r,w,r).rotation.z=1.57
      }
    }
  }
  ball(body,jeans,0,.228,-.119,.235,.12,.25)
  const legs=[]
  for(const k of [-1,1]){
    const leg=new T.Group()
    body.add(leg);legs.push(leg)
    const hip=v(k*.125,.22,-.162),knee=v(k*.185,.45,-.515),foot=v(k*.181,.165,-.85)
    link(leg,jeans,hip,knee,.112,.09)
    ball(leg,jeans,...knee.toArray(),.093,.09,.106)
    link(leg,jeans,knee,foot,.094,.069)
    link(leg,0x486076,knee.clone().lerp(foot,.8),knee.clone().lerp(foot,.94),.082)
    ball(leg,0xf5dfb6,k*.18,.179,-.886,.082,.148,.08)
    ball(leg,white,k*.18,.202,-.93,.085,.157,.046)
    ball(leg,sole,k*.18,.202,-.957,.079,.153,.03)
    ball(leg,black,k*.18,.13,-.827,.059,.051,.056)
  }
  ball(torso,coat,0,.286,.148,.265,.174,.389).rotation.x=-.19
  ball(torso,coat,0,.31,.334,.306,.179,.213)
  ball(torso,kit?0x205076:0xaa2c18,0,.337,.44,.255,.141,.129)
  ball(torso,black,0,.388,.427,.155,.143,.13)
  const head=helmet(torso,kit)
  const arms=[arm(torso,-1,coat),arm(torso,1,coat)]
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=96
  const ctx=canvas.getContext('2d')
  const grad=ctx.createRadialGradient(48,48,0,48,48,48)
  grad.addColorStop(0,'rgba(9,12,25,.89)');grad.addColorStop(.58,'rgba(9,12,20,.62)');grad.addColorStop(1,'rgba(9,12,25,0)')
  ctx.fillStyle=grad;ctx.fillRect(0,0,96,96)
  const contact=new T.Mesh(new T.PlaneGeometry(1.34,2.4),new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false}))
  contact.rotation.x=-Math.PI/2;contact.position.y=.024
  base.add(contact)
  return {base,pose(p,time){
    if(!(base.visible=!!p))return
    const {angle,curve}=bend(p.s)
    base.position.fromArray(point(p.s,p.x,.016))
    base.rotation.set(Math.atan(elevation(p.s+.5)-elevation(p.s-.5)),-angle,-curve*1.35,'YXZ')
    body.rotation.y=-p.lean*.215+curve*1.8
    torso.rotation.z=-p.lean*.29
    torso.position.x=p.lean*.082
    torso.position.y=Math.sin(time*16)*.003
    head.position.set(0,.554-.069*p.tuck+.037*p.drag,.476+.077*p.tuck)
    head.rotation.set(.02-p.tuck*.175,-p.lean*.42-curve*2,p.lean*.18)
    arms.forEach((f,i)=>f(i?p.wave:0,p.lean))
    legs.forEach((leg,i)=>{
      leg.rotation.x=-p.tuck*.16+p.drag*.02
      leg.rotation.y=(i?1:-1)*(.08*p.tuck-.22*p.drag)
      leg.position.y=.065*p.tuck-.032*p.drag
    })
  }}
}

