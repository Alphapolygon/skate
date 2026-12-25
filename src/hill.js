import * as T from '../vendor/three.module.min.js'
import {point,bend,gates,mix,length,grade,bankAngle} from './ride.js'

let seed=2345
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const pick=a=>a[Math.floor(random()*a.length)]
const box=new T.BoxGeometry(), rock=new T.DodecahedronGeometry(1), cone=new T.ConeGeometry(1,1,7)
const trunk=new T.CylinderGeometry(.65,1,1,7), tuft=new T.ConeGeometry(1,1,3)
const mat=new T.MeshLambertMaterial({flatShading:true,side:T.DoubleSide})
const dummy=new T.Object3D()
function batch(parent){
  const groups=new Map()
  function put(shape,pos,color,w,h,d,yaw=0,roll=0,pitch=0){
    dummy.position.fromArray(pos)
    dummy.rotation.set(pitch,yaw,roll,'YXZ')
    dummy.scale.set(w,h,d)
    dummy.updateMatrix()
    if(!groups.has(shape)) groups.set(shape,[])
    groups.get(shape).push([dummy.matrix.clone(),new T.Color(color)])
  }
  function finish(){
    for(const [shape,list] of groups){
      const mesh=new T.InstancedMesh(shape,mat,list.length)
      list.forEach(([matrix,col],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,col)})
      mesh.castShadow=shape!==tuft
      mesh.receiveShadow=true
      parent.add(mesh)
    }
  }
  return {put,finish}
}
function asphalt(){
  const c=document.createElement('canvas')
  c.width=c.height=768
  const ctx=c.getContext('2d')
  const im=ctx.createImageData(768,768)
  for(let i=0;i<im.data.length;i+=4){
    const x=(i/4%768)/768
    let l=151+random()*25+Math.cos(x*16)*3-23*Math.pow(2*x-1,8)
    if(random()<.06) l+=random()*85-50
    im.data.set([l-7,l-2,l,255],i)
  }
  ctx.putImageData(im,0,0)
  for(let i=0;i<5000;i++){
    ctx.fillStyle=random()>.5?'#40293820':'#f1e4d533'
    ctx.fillRect(random()*768,random()*768,random()*3,random()*5)
  }
  const map=new T.CanvasTexture(c)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=8
  map.colorSpace=T.SRGBColorSpace
  return map
}
function ribbon(parent,start,end,left,right,material,height=0,terrain=false){
  const pos=[],uv=[],colors=[],indices=[]
  for(let i=start;i<=end;i++){
    for(const x of [left,right]){
      const [a,b,c]=point(i,x,height)
      const n=pos.length/3
      if(terrain) {
        const rise=bank(i,x)
        pos.push(a,b+rise,c)
        const col=new T.Color(pick(terrain))
        colors.push(col.r,col.g,col.b)
      } else pos.push(a,b,c)
      uv.push(x/6+.5,i/6)
      if(i>start && x===right) indices.push(n-3,n-2,n,n-3,n,n-1)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  if(terrain) geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,material)
  mesh.receiveShadow=true
  parent.add(mesh)
}
function bank(s,x){
  const u=Math.abs(x)
  if(u<3.32)return 0
  const side=Math.sign(x)
  const rise=.25+.26*Math.cos(s*.053+side*2.7)+.09*Math.sin(s*.42)
  return Math.min(u-3.32,6)*rise+Math.max(0,u-9)*.08
}
const greens=['#54893e','#769d3e','#94ae48','#abc74e','#709b42']
const shrubs=['#528730','#739e27','#a4bb36','#376e39','#b8c945']
const pines=[['#134a40','#1a6050','#31815c'],['#174f49','#246651','#478a55'],['#1b5040','#347345','#62903e'],['#0c3c39','#154d42','#28674c']]
function terrain(scene){
  const road=new T.MeshLambertMaterial({map:asphalt()})
  const line=new T.MeshLambertMaterial({color:0xfff8d8})
  const ground=new T.MeshLambertMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide})
  const chunks=[]
  for(let start=-32;start<length+56;start+=32){
    const end=start+32, group=new T.Group()
    chunks.push({start,group})
    scene.add(group)
    const {put,finish}=batch(group)
    ribbon(group,start,end,-3,3,road)
    for(const side of [-1,1]){
      const strip=(a,b,m,y,t)=>ribbon(group,start,end,side<0?-b:a,side<0?-a:b,m,y,t)
      strip(2.78,2.85,line,.009)
      strip(3,3.32,ground,0,['#ac9263','#ad915d','#967c50'])
      strip(3.32,4.7,ground,0,greens)
      strip(4.7,9,ground,0,greens)
      strip(9,24,ground,0,['#46663b','#38573c','#69923f'])
      for(let s=start;s<end;s++){
        const yaw=-bend(s).angle
        const at=(d,h=0,t=s)=>point(t,d*side,bank(t,d*side)+h)
        const fence=(side===1 && s>=-6 && s<48) || (s>50 && Math.sin(s*.048+side*1.6)>.43)
        if(fence && s%3===0){
          put(box,at(3.58,.43),'#7a4c32',.14,1.12,.15,yaw)
          put(box,at(3.58,.92),'#f8deb0',.145,.14,.155,yaw)
          for(const h of [.37,.76]){
            const a=new T.Vector3(...at(3.55,h)),b=new T.Vector3(...at(3.55,h,s+3)),delta=b.clone().sub(a)
            put(box,a.lerp(b,.5).toArray(),'#ae7640',.1,.145,delta.length()+.04,-bend(s+1.5).angle,0,Math.asin(delta.y/delta.length()))
          }
        }
        if(!fence && s%9===0){
          put(box,at(3.28,.37),'#faf5d8',.13,.82,.14,yaw)
          put(box,at(3.28,.57),'#263231',.135,.19,.15,yaw)
          put(box,at(3.28,.59),'#ff952e',.085,.082,.16,yaw)
        }
        for(let j=0;j<3;j++){
          const d=3.55+random()*4.6,t=s+random(),h=Math.min((d-3.24)*.67,random()**2*.63+.11)
          const stone=random()<.19
          put(rock,at(d,h*.14,t),stone?pick(['#7f7664','#746e5f','#9a9885']):pick(shrubs),h*1.3,h,h*1.5,random()*6,.22)
        }
        for(let j=0;j<11;j++){
          const d=3.31+random()**2*1.8,h=.1+random()*.32,t=s+random()
          put(tuft,at(d,h*.32,t),pick(['#b2c749','#d4d85b','#7ca832','#638c2b']),.06,h,.055,random()*6,random()-.5)
          if(random()<.058)put(rock,at(d,h*.81,t),pick(['#ffb629','#fff4ba']),.05,.05,.05)
        }
        for(let j=0;j<2;j++){
          let d=4.8+random()*11
          if(s<46 && s>0 && side===1 && s>13) continue
          if(s<13 && s>=-2 && side===1 && d<8)continue
          if(j===1 && random()<.45)continue
          const t=s+random(),h=5+random()*12,w=h*(.12+random()*.07),colors=pick(pines)
          put(trunk,at(d,h*.29-1,t),'#49332b',w*.122,h*.68+2,w*.122,random())
          for(let k=0;k<3;k++){
            const radius=w*(1-.18*k)
            put(cone,at(d,h*(.45+.18*k),t),colors[k],radius,h*.46,radius,random()*6)
          }
        }
        if(s%2===0){
          const h=7+random()*14
          put(cone,at(18+random()*8,h*.36),'#25574e',3,h,3,random())
        }
        if((s%9===0 && bend(s).curve*side<-.013) || side===-1 && s===12){
          put(box,at(3.68,.7),'#373532',.08,1.45,.08,yaw)
          const a=at(3.68,1.34), face=yaw-side*.32
          put(box,a,'#232a23',.78,.93,.08,face)
          put(box,a,'#ffb719',.71,.86,.09,face)
          for(const k of [-1,1]){
            put(box,[a[0]+Math.sin(face)*.06,a[1]+k*.14,a[2]+Math.cos(face)*.06],'#22282a',.19,.47,.03,face,-side*k*.72)
          }
        }
      }
    }
    finish()
  }
  return chunks
}
export function sign(text,bg,fg){
  const c=document.createElement('canvas')
  c.width=512;c.height=128
  const ctx=c.getContext('2d')
  ctx.fillStyle=bg;ctx.fillRect(0,0,512,128)
  ctx.fillStyle=fg;ctx.font='88px Anton';ctx.textAlign='center'
  ctx.fillText(text,256,102)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  return new T.MeshBasicMaterial({map,side:T.DoubleSide})
}
function markers(scene){
  const {put,finish}=batch(scene)
  for(const [i,{s,name}] of [...gates,{s:length,name:'Finish'}].entries()){
    const yaw=-bend(s).angle
    for(const side of [-1,1]){
      put(box,point(s,side*3.13,1.57),'#ffffee',.15,3.4,.15,yaw)
      put(box,point(s,side*3.13,2.1),'#d0ff35',.19,1.25,.19,yaw)
    }
    for(let n=0;n<16;n++)for(let row=0;row<(i===3?3:1);row++){
      if(i===3 || n%2===0)put(box,point(s+row*.36,(n-7.5)*.37,.022),(n+row)%2?'#222938':'#ffffff',.37,.016,.36,yaw,-bankAngle(s),-Math.asin(grade(s)))
    }
    const banner=new T.Mesh(new T.PlaneGeometry(3,.75),sign(i===3?'FINISH':'0'+(i+1)+'   '+name.toUpperCase(),'#d4ff39','#101d20'))
    banner.position.fromArray(point(s,0,3.28))
    banner.rotation.y=yaw
    scene.add(banner)
    put(box,point(s,0,3.28),'#19252c',6.45,.17,.08,yaw)
    banner.translateZ(.06)
    const reverse=banner.clone()
    reverse.translateZ(-.12)
    reverse.rotateY(Math.PI)
    scene.add(reverse)
  }
  finish()
}
export function hill(scene){
  const chunks=terrain(scene)
  markers(scene)
  const sky=new T.Group()
  scene.add(sky)
  const mountains=[]
  for(let k=0;k<3;k++){
    const material=new T.MeshBasicMaterial({vertexColors:true,fog:false,side:T.DoubleSide})
    mountains.push(material)
    const pos=[],colors=[]
    const peak=Array.from({length:96},()=>random()*.14)
    for(let j=0;j<96;j++){
      function pt(i,top){
        const a=i/96*2*Math.PI
        const r=186-k*27
        return [r*Math.sin(a),top?r*(.16-k*.085+peak[i%96]+.08*Math.sin(5*a+2*k)):-65,r*Math.cos(a)]
      }
      pos.push(...pt(j,true),...pt(j,false),...pt(j+1,true),...pt(j+1,true),...pt(j,false),...pt(j+1,false))
      for(let i=0;i<2;i++){
        const c=.76+random()*.24
        for(let z=0;z<3;z++)colors.push(c,c,c)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    sky.add(new T.Mesh(geo,material))
  }
  const sun=new T.DirectionalLight()
  sun.castShadow=true
  // Cover the visible road plus the tree crowns casting across it. Keep the
  // light aligned to its texel grid so shadows don't crawl along the asphalt.
  const radius=72, size=matchMedia('(pointer:coarse)').matches?2048:3072
  sun.shadow.mapSize.set(size,size)
  Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius,near:1,far:240})
  sun.shadow.bias=-.00011
  sun.shadow.normalBias=.022
  const offset=new T.Vector3(24,33,-14).setLength(120)
  const right=new T.Vector3(0,1,0).cross(offset).normalize()
  const up=offset.clone().cross(right).normalize()
  const texel=2*radius/size
  const shadowCenter=new T.Vector3()
  const ambient=new T.HemisphereLight()
  scene.add(sun,sun.target,ambient)
  // Interpolate local civil time. No location or network access required.
  // hour, sky, fog, hemisphere, ground bounce, key light, fill strength, key strength, headlight
  const dark=['#122346','#203765','#87b6ff','#8365b2','#87aaff',.93,1.13,1]
  const dawn=['#ea9581','#fac4ac','#fdd1cf','#d98786','#ffab74',1.25,1.8,.4]
  const day=['#d9f6ff','#d3efff','#daecff','#ffdbb6','#fff5e0',.95,5.25,0]
  const evening=['#a172a5','#ffc3a0','#ecbce5','#d88270','#ffac54',1.17,2,.34]
  const palette=[[0,...dark],[5,...dark],[6.5,...dawn],[9,...day],[16,...day],
    [18.5,...evening],[20.5,...dark],[24,...dark]]
  const daylight=['#bde3ed','#89c3d2','#62a8b7']
  const moonlight=['#293a62','#1f3252','#142741']
  scene.background=new T.Color()
  scene.fog=new T.FogExp2(0,0)
  let last,lamps
  return (s,hour,cam)=>{
    for(const c of chunks)c.group.visible=c.start>s-80 && c.start<s+142
    if(hour!==last){
      last=hour
      const i=palette.findIndex(key=>key[0]>hour)
      const a=palette[i-1],b=palette[i],t=(hour-a[0])/(b[0]-a[0])
      const f=t*t*(3-2*t)
      const colors=[scene.background,scene.fog.color,ambient.color,ambient.groundColor,sun.color]
      colors.forEach((c,j)=>c.set(a[j+1]).lerp(new T.Color(b[j+1]),f))
      ambient.intensity=mix(a[6],b[6],f)
      sun.intensity=mix(a[7],b[7],f)
      lamps=mix(a[8],b[8],f)
      scene.fog.density=mix(.015,.024,lamps)
      mountains.forEach((m,j)=>m.color.set(daylight[j]).lerp(new T.Color(moonlight[j]),lamps).lerp(scene.fog.color,.28))
      const phase=(hour-6)*Math.PI/12
      offset.set(24*Math.cos(phase-1.25),19+16*Math.max(0,Math.sin(phase)),-14).setLength(120)
      right.set(0,1,0).cross(offset).normalize()
      up.copy(offset).cross(right).normalize()
    }
    sky.position.copy(cam.position)
    shadowCenter.fromArray(point(s+33))
    for(const axis of [right,up]){
      const d=shadowCenter.dot(axis)
      shadowCenter.addScaledVector(axis,Math.round(d/texel)*texel-d)
    }
    sun.target.position.copy(shadowCenter)
    sun.position.copy(shadowCenter).add(offset)
    return lamps
  }
}
