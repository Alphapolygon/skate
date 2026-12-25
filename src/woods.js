import * as T from '../vendor/three.module.min.js'

// Layered cutouts give distant trees fine silhouettes at speed. Generate each
// texture once, then instance the crossed planes with varied rotation and tint.
function needles(frost){
  const c=document.createElement('canvas')
  c.width=512;c.height=1024
  const ctx=c.getContext('2d')
  let state=981
  const rand=()=>((state=(1664525*state+1013904223)>>>0)/4294967296)
  ctx.lineCap='round'
  function twig(x,y,u,v,size,color){
    ctx.strokeStyle=color
    ctx.lineWidth=size
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke()
  }
  twig(256,28,256,909,10,'#706056')
  for(let i=0;i<195;i++){
    const t=1-i/196,root=256+Math.sin(7*t)*5
    const y=22+t*834
    const side=i%2?-1:1
    const span=side*(15+214*Math.pow(t,.8))*(.35+.65*rand())
    const h=(.3+rand()*.45)*Math.abs(span)-17
    const value=96+rand()*116+36*(1-t)
    twig(root,y,root+span,y+h,2+t*3,'#554f44')
    for(let k=0;k<34;k++){
      const f=k/34,x=root+f*span,dy=y+h*f+Math.sin(f*3)*11
      const w=(1.15-f*.6)*(10+t*20)*(.4+rand())
      const tip=dy+w*(rand()*1.8-1.08)
      const tone=Math.floor(value*(.58+rand()*.42))
      const color='rgb('+tone+','+tone+','+tone+')'
      const tipX=x+side*w
      twig(x,dy,tipX,tip,3+t*4,color)
      for(let j=0;j<7;j++){
        const a=rand(),u=x+side*w*a,v=dy+(tip-dy)*a
        twig(u,v,u+side*(4+rand()*12),v-12+rand()*22,2+rand()*3,color)
      }
      if(frost && tip<dy+3 && rand()>.25)twig(x,dy-3,tipX,tip-4,2+rand()*6,'#f9ffff')
    }
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

function blades(){
  const c=document.createElement('canvas')
  c.width=384;c.height=192
  const ctx=c.getContext('2d')
  for(let j=0;j<230;j++){
    const x=(j*.618033%1)*384,dx=30*Math.sin(j*73)
    const h=(.1+.85*(j*.1169%1)**2)*180*Math.sin(x/384*Math.PI)**.45
    const l=110+j%140
    ctx.fillStyle='rgb('+l+','+l+','+l+')'
    ctx.beginPath();ctx.moveTo(x-2,192)
    ctx.quadraticCurveTo(x,192-h*.5,x+dx,192-h)
    ctx.lineTo(x+2,192);ctx.fill()
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  return map
}

function crossing(n){
  const pos=[],uv=[],indices=[],normals=[]
  for(let i=0;i<n;i++){
    const a=i*Math.PI/n,x=Math.sin(a)*.5,z=Math.cos(a)*.5,k=4*i
    pos.push(-x,-.5,-z,x,-.5,z,x,.5,z,-x,.5,-z)
    uv.push(0,0,1,0,1,1,0,1)
    for(const dir of [-1,1,1,-1])normals.push(x*dir,.82,z*dir)
    indices.push(k,k+1,k+2,k,k+2,k+3)
  }
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  shape.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  shape.setIndex(indices)
  return shape
}
export const spruce=crossing(3),grass=crossing(2)
const cache=new Map()
export function foliage(shape,winter){
  const key=shape===grass?'grass':winter?'frost':'pine'
  if(!cache.has(key)){
    const map=shape===grass?blades():needles(winter)
    cache.set(key,new T.MeshLambertMaterial({map,alphaTest:.39,side:T.DoubleSide,
      emissive:0x151a1b,emissiveMap:map}))
  }
  return cache.get(key)
}
export const seasons=[
  {trees:['#40784b','#496e40','#6d963e','#42684b','#739556'],field:['#616e32','#838333','#61672a'],grass:['#98a846','#829247','#a5ab54'],fog:'#dcefff'},
  {trees:['#767349','#818146','#837645','#a07f37'],field:['#9c6746','#a57050','#a77b51'],grass:['#dac08a','#daa958','#b99b62'],fog:'#ffdeb6'},
  {trees:['#bbd4dc','#9abccc','#a9bacc'],field:['#a4b9c9','#aabfd7','#dae3e6'],grass:['#9d9685','#aeb7c0'],fog:'#ccdee9'},
  {trees:['#3d614a','#714929','#4c6539','#945227','#536433'],field:['#6d4a2d','#4c4725','#77532b'],grass:['#ac782b','#be5824','#b48a3a'],fog:'#e4c9a7'}
]
