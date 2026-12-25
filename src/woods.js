import * as T from '../vendor/three.module.min.js'

import {canopy} from './grove.js'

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
  for(let i=0;i<150;i++){
    const t=1-i/151,root=256+Math.sin(7*t)*5
    const y=25+t*790+11*Math.sin(t*56)
    const side=i%2?-1:1
    const span=side*(8+211*Math.pow(t,.76))*(.28+.72*rand())
    const h=(.16+rand()*.45)*Math.abs(span)-17
    const value=96+rand()*116+36*(1-t)
    twig(root,y,root+span,y+h,2+t*3,'#554f44')
    for(let k=0;k<34;k++){
      const f=k/34,x=root+f*span,dy=y+h*f+Math.sin(f*3)*11
      const w=(1.15-f*.6)*(10+t*20)*(.4+rand())
      const tip=dy+w*(rand()*1.8-1.08)
      const tone=Math.floor(value*(.58+rand()*.42))
      const color='rgb('+tone+','+tone+','+tone+')'
      const tipX=x+side*w
      twig(x,dy,tipX,tip,2+t*3,color)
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
  // Arching fern fronds with paired leaflets break up the scrub line.
  if(!winter)for(let i=0;i<14;i++){
    const dx=(i%2?1:-1)*(45+rand()*132),x=192+dx*.13,dy=60+rand()*178
    for(let j=1;j<24;j++){
      const t=j/24,h=15*(1.-t*.71),u=x+t*dx,v=253-dy*t*(1.85-t)
      leaf(u,v,h*.54,1.3,Math.atan2(-dy*(1.85-2*t),dx),'#8f9177')
      for(const sign of [-1,1])leaf(u+sign*h*.54,v,h,2.4,-sign*.62,'#d7e3a8')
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
  const rows=10,limits=Array(rows+1).fill(.025)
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
  // including its mip chain, while sampling a quarter of the bytes.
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
        const bow=limits.length>2?.064*Math.sin(j*4.6+i*2.7)*Math.sin(v*Math.PI):0
        pos.push(x*u+z*bow,v-.5,z*u-x*bow)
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
export const spruce=crossing(3),alder=crossing(3),grass=crossing(2),brush=crossing(3)
export const breeze={value:0},windWake={value:new T.Vector4()},leafSun={value:new T.Vector4()}
function sway(shader,strength){
  shader.uniforms.windTime=breeze
  shader.uniforms.flex={value:strength}
  shader.uniforms.windWake=windWake
  shader.uniforms.leafSun=leafSun
  shader.vertexShader='uniform float windTime,flex; uniform vec4 windWake,leafSun; varying float throughLeaf;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vec2 root=instanceMatrix[3].xz;
    float phase=dot(root,vec2(.28,.17))-windTime*1.65;
    vec3 toward=normalize(instanceMatrix[3].xyz-cameraPosition);
    throughLeaf=pow(max(0.,dot(toward,leafSun.xyz)),4.)*leafSun.w*(.14+.86*uv.y);
    // Each bough has a second, faster movement at the tips.
    float wind=sin(phase)+.42*sin(phase*2.7+1.+windTime*.8);
    wind+=.26*sin(phase*3.1+uv.y*23.+windTime*4.)*abs(uv.x-.5)*2.;
    vec3 gust=vec3(.88,0.,.48)*wind*flex*uv.y;
    if(flex>.05){
      // Shrink the fine ground cover into its roots well before the
      // chunk drops it. Keep the full tree silhouette on the horizon.
      float cut=smoothstep(48.,86.,length(root-cameraPosition.xz));
      transformed.y-=cut*uv.y;
      vec2 away=root-windWake.xz;
      float gustPower=windWake.w*(1.-smoothstep(.26,3.8,length(away)));
      gust.xz+=away*gustPower*.19*uv.y;
      transformed.y-=gustPower*uv.y*.19;
    }
    transformed.x+=dot(normalize(instanceMatrix[0].xyz),gust);
    transformed.z+=dot(normalize(instanceMatrix[2].xyz),gust);
  `)
}
const cache=new Map()
export function foliage(shape,winter){
  const key=shape===alder?'alder'+winter:shape===grass?'grass':shape===brush?'brush'+winter:winter?'frost':'pine'
  if(!cache.has(key)){
    const map=shape===alder?canopy(winter):shape===grass?blades():shape===brush?brambles(winter):needles(winter)
    const leaves=new T.MeshLambertMaterial({map,alphaTest:.39,side:T.DoubleSide,
      emissive:0x151a1b,emissiveMap:map})
    // The crossed cards approximate a volume. Both faces share its upward
    // normal, so they don't flash dark as the rider goes past.
    const flex=shape===grass?.104:shape===brush?.061:winter?.023:.035
    if(shape===spruce||shape===alder){
      const {limits,mask}=outline(map.image)
      leaves.setCompact=compact=>{
        const taps=compact?2:4
        if(map.anisotropy===taps)return
        map.anisotropy=taps
        mask.anisotropy=compact?1:4
        map.needsUpdate=mask.needsUpdate=true
      }
      leaves.crown=crossing(3,limits)
      // Cover the same alpha silhouette with half as many vertical bands.
      const wide=limits.filter((_,i)=>i%2===0).map((w,j)=>
        Math.max(w,limits[2*j-1]??0,limits[2*j+1]??0))
      leaves.compactCrown=crossing(3,wide)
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
      shader.fragmentShader='varying float throughLeaf;\n'+shader.fragmentShader
        .replace('#include <opaque_fragment>',`
          // A warm translucent edge on backlit leaves, muted at the roots.
          outgoingLight+=diffuseColor.rgb*vec3(1.48,1.29,.58)*throughLeaf;
          #include <opaque_fragment>
        `)
        .replace('#include <normal_fragment_begin>',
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
