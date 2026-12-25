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

// Woody stems with leaf clusters, seed heads, and a few small blooms.
function brambles(winter){
  const c=document.createElement('canvas')
  c.width=384;c.height=256
  const ctx=c.getContext('2d')
  let state=1281
  const rand=()=>((state=(1664525*state+1013904223)>>>0)/4294967296)
  function leaf(x,y,w,h,angle,color){
    ctx.fillStyle=color
    ctx.beginPath();ctx.ellipse(x,y,w,h,angle,0,Math.PI*2);ctx.fill()
  }
  for(let i=0;i<78;i++){
    const dx=(rand()-.5)*318,height=(.28+.67*rand())*(235-.51*Math.abs(dx))
    const root=192+dx*.47
    ctx.strokeStyle='#594933';ctx.lineWidth=2
    ctx.beginPath();ctx.moveTo(root,258)
    ctx.quadraticCurveTo(root,256-height*.6,192+dx,256-height)
    ctx.stroke()
    for(let j=0;j<20;j++){
      const t=rand(),x=root+dx*.53*t*t,y=256-height*t
      const sign=j%2?1:-1
      const v=Math.floor(45+t*107+rand()*96)
      const tone=winter && rand()<.63?'#ffffff':'rgb('+v+','+v+','+v+')'
      leaf(x+7*sign,y,7+rand()*12,3+rand()*4,-sign*rand(),tone)
    }
    if(!winter && i%5===0){
      for(let j=0;j<5;j++)leaf(192+dx+rand()*13,252-height+rand()*8,2.4,2.4,0,'#fff7a6')
    }
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  return map
}

// Trim transparent corners before rasterisation. Take the union of both
// adjacent bands at each join so no branch can fall outside the strip.
// Keep a generous border for bilinear and mip filtering.
function outline(canvas){
  const {width:w,height:h}=canvas
  const pixels=canvas.getContext('2d').getImageData(0,0,w,h).data
  const rows=8,limits=Array(rows+1).fill(.025)
  for(let y=0;y<h;y++){
    const band=Math.floor((h-1-y)*rows/h)
    let width=0
    for(let x=0;x<w;x++){
      if(pixels[(y*w+x)*4+3])width=Math.max(width,Math.abs((x+.5)/w-.5))
    }
    const edge=Math.min(.5,width+.04)
    limits[band]=Math.max(limits[band],edge)
    limits[band+1]=Math.max(limits[band+1],edge)
  }
  // The depth pass needs only coverage. Keep the same source alpha,
  // anisotropy and mip chain while sampling a quarter of the bytes.
  const alpha=new Uint8Array(w*h)
  for(let i=0;i<alpha.length;i++)alpha[i]=pixels[i*4+3]
  const mask=new T.DataTexture(alpha,w,h,T.RedFormat)
  mask.flipY=mask.generateMipmaps=true
  mask.anisotropy=4
  mask.magFilter=T.LinearFilter
  mask.minFilter=T.LinearMipmapLinearFilter
  mask.needsUpdate=true
  return {limits,mask}
}

function crossing(n,limits=[.5,.5]){
  const pos=[],uv=[],indices=[],normals=[]
  for(let i=0;i<n;i++){
    const a=i*Math.PI/n,x=Math.sin(a),z=Math.cos(a)
    for(let j=0;j<limits.length;j++){
      const v=j/(limits.length-1),k=pos.length/3
      for(const u of [-limits[j],limits[j]]){
        pos.push(x*u,v-.5,z*u)
        uv.push(u+.5,v)
        normals.push(x*u,.82,z*u)
      }
      if(j)indices.push(k-2,k-1,k+1,k-2,k+1,k)
    }
  }
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  shape.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  shape.setIndex(indices)
  return shape
}
export const spruce=crossing(3),grass=crossing(2),brush=crossing(3)
export const breeze={value:0}
function sway(shader,strength){
  shader.uniforms.windTime=breeze
  shader.uniforms.flex={value:strength}
  shader.vertexShader='uniform float windTime,flex;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vec2 root=instanceMatrix[3].xz;
    float phase=dot(root,vec2(.28,.17))-windTime*1.65;
    // Interpolate the original tip offset linearly to the anchored roots.
    float wind=sin(phase)+.42*sin(phase*2.7+1.+windTime*.8);
    vec3 gust=vec3(.88,0.,.48)*wind*flex*uv.y;
    transformed.x+=dot(normalize(instanceMatrix[0].xyz),gust);
    transformed.z+=dot(normalize(instanceMatrix[2].xyz),gust);
  `)
}
const cache=new Map()
export function foliage(shape,winter){
  const key=shape===grass?'grass':shape===brush?'brush'+winter:winter?'frost':'pine'
  if(!cache.has(key)){
    const map=shape===grass?blades():shape===brush?brambles(winter):needles(winter)
    const leaves=new T.MeshLambertMaterial({map,alphaTest:.39,side:T.DoubleSide,
      emissive:0x151a1b,emissiveMap:map})
    // The crossed cards approximate a volume. Both faces share its upward
    // normal, so they don't flash dark as the rider goes past.
    const flex=shape===grass?.104:shape===brush?.061:winter?.023:.035
    if(shape===spruce){
      const {limits,mask}=outline(map.image)
      leaves.crown=crossing(3,limits)
      leaves.windShadow=new T.MeshDepthMaterial({map,alphaTest:.39,side:T.DoubleSide,depthPacking:T.RGBADepthPacking})
      leaves.windShadow.onBeforeCompile=shader=>{
        sway(shader,flex)
        shader.uniforms.coverage={value:mask}
        shader.fragmentShader='uniform sampler2D coverage;\n'+shader.fragmentShader
          .replace('#include <map_fragment>', 'diffuseColor.a=texture2D(coverage,vMapUv).r;')
      }
    }
    leaves.onBeforeCompile=shader=>{
      sway(shader,flex)
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nif (!gl_FrontFacing) normal = -normal;')
    }
    cache.set(key,leaves)
  }
  return cache.get(key)
}
export const seasons=[
  {trees:['#40784b','#496e40','#6d963e','#42684b','#739556'],field:['#616e32','#838333','#61672a'],grass:['#98a846','#829247','#a5ab54'],fog:'#8ba7bd'},
  {trees:['#767349','#818146','#837645','#a07f37'],field:['#9c6746','#a57050','#a77b51'],grass:['#dac08a','#daa958','#b99b62'],fog:'#b39689'},
  {trees:['#bbd4dc','#9abccc','#a9bacc'],field:['#a4b9c9','#aabfd7','#dae3e6'],grass:['#9d9685','#aeb7c0'],fog:'#99b1cb'},
  {trees:['#3d614a','#714929','#4c6539','#945227','#536433'],field:['#6d4a2d','#4c4725','#77532b'],grass:['#ac782b','#be5824','#b48a3a'],fog:'#889596'}
]
