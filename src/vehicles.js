import * as T from '../vendor/three.module.min.js'
import {point,bend,bankAngle} from './ride.js'
import {models,position} from './traffic.js'

const cube=new T.BoxGeometry()
const tire=new T.CylinderGeometry(1,1,1,24)
tire.rotateZ(Math.PI/2)
const trim=0x172025,steel=0x879293,glass=0x15344a,white=0xf5ebca
const matte=new T.MeshStandardMaterial({roughness:.48})
const luminous=new T.MeshBasicMaterial()
const dummy=new T.Object3D()

// Bake the body panels into one instanced draw per material. Wheels keep a
// separate local transform so the hubs turn at the vehicle's actual speed.
function parts(parent,geometry=cube,material=matte){
  const list=[]
  function add(color,x,y,z,w,h,d,pitch=0,roll=0){
    dummy.position.set(x,y,z)
    dummy.scale.set(w,h,d)
    dummy.rotation.set(pitch,0,roll)
    dummy.updateMatrix()
    list.push([dummy.matrix.clone(),new T.Color(color)])
  }
  function finish(){
    const mesh=new T.InstancedMesh(geometry,material,list.length)
    list.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)})
    mesh.castShadow=mesh.receiveShadow=material===matte
    parent.add(mesh)
  }
  return {add,finish}
}

function build(scene,model){
  const body=new T.Group()
  scene.add(body)
  const panels=parts(body),lamps=parts(body,cube,luminous)
  const box=panels.add,lit=lamps.add
  const {color,lift}=model
  const r=lift?.62:.395,axle=lift?2.05:1.47,track=lift?1.14:.849
  const wheels=[]
  for(const s of [-1,1])for(const end of [-1,1]){
    const wheel=new T.Group()
    wheel.position.set(track*s,r,axle*end)
    body.add(wheel)
    wheels.push(wheel)
    const hub=parts(wheel,tire),spokes=parts(wheel)
    const w=lift?.36:.29
    hub.add(0x151619,0,0,0,w,r,r)
    hub.add(steel,s*w*.5,0,0,.022,r*.59,r*.59)
    hub.add(trim,s*(w*.5+.013),0,0,.018,r*.49,r*.49)
    hub.add(steel,s*(w*.5+.031),0,0,.034,r*.22,r*.22)
    for(let i=0;i<5;i++)spokes.add(steel,s*(w*.5+.024),0,0,.018,r*.98,r*.095,i*Math.PI/5)
    hub.finish();spokes.finish()
  }
  if(lift){
    // Portal hubs and a raised chassis leave a continuous open centre.
    box(trim,0,1.02,0,2.14,.2,5.93)
    for(const k of [-1,1]){
      box(steel,k*.795,.918,0,.104,.079,5.91)
      for(let j=0;j<6;j++)lit(0xffc165,k*.795,.874,j*.96-2.42,.06,.021,.32)
    }
    for(let i=0;i<5;i++)box(0x47535d,0,.904,i*1.14-2.28,1.46,.061,.14)
    box(steel,0,2.044,2.887,.049,1.111,.036)
    for(const k of [-1,1]){
      box(steel,k*.76,2.071,2.891,.036,1.054,.044)
      box(trim,k*.76,2.101,2.923,.23,.041,.045)
      box(color,k*.527,2.46,2.882,.77,.076,.033)
    }
    box(color,0,1.32,0,2.33,.51,5.9)
    box(color,0,1.89,-1.62,2.3,.96,2.48)
    box(glass,0,2.47,-1.5,2.19,1,2.24)
    box(color,0,2.99,-1.53,2.34,.16,2.49)
    box(white,0,2.03,1.31,2.25,1.16,3.13)
    box(color,0,2.61,1.31,2.31,.1,3.23)
    box(trim,0,1.67,-2.88,1.26,.42,.055)
    for(let j=0;j<4;j++)box(steel,0,1.54+j*.088,-2.926,1.19,.024,.044)
    for(const k of [-1,1]){
      box(color,k*1.11,2.46,-2.62,.105,.95,.1)
      box(color,k*1.11,2.46,-.44,.125,.95,.13)
      box(trim,k*1.15,1.79,-.67,.04,.055,.28)
      box(trim,k*1.2,2.29,-2.52,.23,.09,.09)
      box(trim,k*1.32,2.4,-2.53,.14,.33,.2)
      box(color,k*1.135,2.02,1.34,.05,.3,3.05)
      for(let j=0;j<6;j++)box(steel,k*1.14,2.02,.04+j*.5,.052,1.13,.052)
      for(const end of [-1,1]){
        box(trim,k*1.06,1.06,end*axle,.21,.97,.27)
        box(trim,k*1.16,1.31,end*axle,.4,.11,1.48)
        box(trim,k*1.16,1.15,end*axle+.77,.4,.11,.44,.78)
        box(trim,k*1.16,1.15,end*axle-.77,.4,.11,.44,-.78)
      }
      lit(0xff9a0b,k*.88,3.14,-1.65,.21,.16,.19)
    }
    for(const end of [-1,1]){
      box(trim,0,1.27,end*2.983,2.4,.51,.11)
      for(const side of [-1,1]){
        box(steel,side*.17,1.25,end*3.047,.25,.085,.018)
        for(let i=0;i<3;i++)box(0xffac13,side*(.56+.21*i),1.25,end*3.047,.118,.41,.018,0,side*.41)
        lit(0xffb93c,side*.92,.994,end*2.989,.088,.14,.063)
        lit(end>0?0xff2a0a:0xfff9d1,side*.905,1.72,end*2.895,.335,.16,.135)
      }
    }
  }else{
    // Short overhangs, roof basket, split windows and a rear spare tyre.
    box(trim,0,.47,0,1.81,.33,4.35)
    box(color,0,.847,0,1.93,.693,4.43)
    box(glass,0,1.42,.372,1.78,.665,3.27)
    box(glass,0,1.458,-1.244,1.78,.684,.32,.49)
    box(color,0,1.826,.339,1.93,.127,3.572)
    box(color,0,1.167,-1.808,1.89,.123,.768)
    box(trim,0,1.47,2.041,1.692,.47,.105)
    box(trim,0,.99,-2.216,1.13,.36,.065)
    for(let j=0;j<7;j++)box(steel,(j-3)*.152,1,-2.255,.047,.239,.045)
    for(const k of [-1,1]){
      box(trim,k*.78,1.965,.337,.064,.148,2.878)
      box(trim,0,1.971,.31+k*1.07,1.67,.059,.085)
      box(color,k*.894,1.45,-1.388,.09,.707,.106,.49)
      for(const z of [-.32,.877,1.979])box(color,k*.89,1.45,z,.103,.683,.128)
      for(const z of [-.494,.686])box(trim,k*.967,1.054,z,.033,.049,.204)
      box(trim,k*1.032,1.34,-1.18,.27,.15,.17)
      box(trim,k*.955,.477,0,.146,.114,1.979)
      for(const end of [-1,1]){
        box(trim,k*.924,.819,end*axle,.2,.11,.96)
        box(trim,k*.928,.653,end*axle+.45,.199,.107,.416,1.02)
        box(trim,k*.928,.653,end*axle-.45,.199,.107,.416,-1.02)
      }
      box(trim,0,.535,k*2.227,1.989,.214,.16)
      box(steel,0,.523,k*2.308,1.055,.129,.054)
      lit(0xfff6bd,k*.743,1.012,-2.224,.33,.177,.063)
      lit(0xff4013,k*.803,.973,2.231,.194,.315,.064)
      lit(0xffac32,k*.803,1.105,2.271,.194,.066,.029)
    }
    box(trim,0,.774,2.227,.515,.179,.062)
    box(white,0,.774,2.26,.432,.117,.015)
    lit(0xe2290f,0,1.752,2.103,.602,.062,.025)
    box(steel,0,1.365,2.11,1.39,.026,.034)
    for(let j=0;j<4;j++)box(trim,.575+j*.044,.78,2.236,.015,.069,.049)
    const spare=new T.Group()
    spare.position.set(0,1.176,2.232)
    spare.rotation.y=-Math.PI/2
    body.add(spare)
    const rim=parts(spare,tire)
    rim.add(trim,0,0,0,.23,.365,.365)
    rim.add(steel,.118,0,0,.023,.22,.22)
    rim.add(trim,.136,0,0,.026,.13,.13)
    rim.finish()
  }
  panels.finish();lamps.finish()
  const back=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3(),basis=new T.Matrix4()
  return (car,d,s,start)=>{
    body.visible=d-s<125 && d-s> -52
    if(!body.visible)return
    const a=point(d-axle,car.x),b=point(d+axle,car.x)
    const direction=car.speed<0?-1:1
    body.position.fromArray(a).lerp(back.fromArray(b),.5)
    back.fromArray(a).sub(up.fromArray(b)).multiplyScalar(direction)
    const {angle}=bend(d)
    right.set(Math.cos(angle),-bankAngle(d),Math.sin(angle)).normalize().multiplyScalar(direction)
    up.crossVectors(back,right).normalize()
    back.crossVectors(right,up)
    body.quaternion.setFromRotationMatrix(basis.makeBasis(right,up,back))
    for(const wheel of wheels)wheel.rotation.x=-Math.abs(d-start)/r
  }
}

export function vehicles(scene){
  const fleetModels=models.map(car=>build(scene,car))
  return run=>{
    let nearest
    const s=run.p.s
    for(const car of run.fleet){
      const d=position(car,run),gap=d-s
      fleetModels[car.id](car,d,s,run.starts[car.order]?.s)
      if(Math.abs(gap)<Math.abs(nearest?.gap??20))nearest={car,gap}
    }
    return nearest
  }
}
