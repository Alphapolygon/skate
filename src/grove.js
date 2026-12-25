import * as T from '../vendor/three.module.min.js'

// Forks share the same endpoints as the smaller sprays of leaves. Build
// the crown once per season, including gaps large enough for direct light.
export function canopy(winter){
  const c=document.createElement('canvas')
  c.width=640;c.height=896
  const g=c.getContext('2d')
  g.translate(43,88);g.scale(.865,.885)
  g.lineCap='round'
  let seed=341
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function fork(x,y,a,len,r,n){
    const u=x+len*Math.sin(a),v=y-len*Math.cos(a)
    g.lineWidth=r;g.strokeStyle=n>2?'#736455':'#514c39'
    g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+(u-x)*.35+6,(y+v)*.5,u,v);g.stroke()
    if(n){
      for(const side of [-1,1]){
        fork(u,v,a*.71+side*(.29+rand()*.63),len*(.56+.29*rand()),r*.67,n-1)
      }
      return
    }
    const value=(.64+rand()*.34)*(.79+.23*(1-v/896))
    for(let i=0;i<88;i++){
      const theta=rand()*6.28,spread=rand()**.7
      const dx=43*spread*Math.sin(theta),dy=32*spread*Math.cos(theta)
      const l=Math.floor((152+103*rand()-dy*.83)*value)
      g.fillStyle=winter && dy<-5?'#effaff':'rgb('+l+','+l+','+l+')'
      g.beginPath();g.ellipse(u+dx,v+dy,4+rand()*7,2+rand()*4,a+theta*.35,0,Math.PI*2);g.fill()
    }
  }
  g.fillStyle='#726454';g.fillRect(313,257,14,630)
  for(let i=0;i<13;i++){
    const t=i/13
    fork(320,601-333*t,(i%2?1:-1)*(.94-t*.51),87+rand()*26,9-4*t,4)
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

// Integrate the angular area of nearby crowns along the route so
// adjacent crowns overlap smoothly without summing to total darkness.
export function canopySurvey(length){
  const shade=new Float32Array(length+1)
  function plant(s,d,h,w){
    const density=Math.min(.32,.68*w/(d+2)*h/(h+d))
    for(let j=Math.max(0,Math.floor(s)-12);j<=Math.min(length,s+12);j++){
      const t=(s-j)/12
      if(Math.abs(t)<1)shade[j]+=density*(1-t*t)**3
    }
  }
  function cover(s){
    const u=Math.min(length,Math.max(0,s)),i=Math.floor(u)
    const depth=shade[i]+(u-i)*(shade[Math.min(i+1,length)]-shade[i])
    return 1-Math.exp(-depth*.43)
  }
  return {plant,cover}
}

// Bake small contact shadows into the verge UVs, keeping the roots and
// rocks grounded even when they fall beyond the screen-space depth taps.
export function forestFloor(length){
  const w=256,h=4096,scale=h/(length+96)
  const data=new Uint8Array(w*h).fill(255)
  const texture=new T.DataTexture(data,w,h,T.RedFormat)
  texture.magFilter=T.LinearFilter
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true
  texture.needsUpdate=true
  function stain(s,x,r,strength){
    const u=(x/36+.5)*w-.5,v=(s+32)*scale-.5
    const a=r*w/36,b=Math.max(1.3,r*scale)
    for(let j=Math.max(0,Math.ceil(v-b));j<=Math.min(h-1,v+b);j++){
      const dy=((j-v)/b)**2
      for(let i=Math.max(0,Math.ceil(u-a));i<=Math.min(w-1,u+a);i++){
        const d=1-dy-((i-u)/a)**2
        if(d>0)data[j*w+i]=Math.min(data[j*w+i],255-strength*d*d)
      }
    }
  }
  function apply(material){
    material.aoMap=texture
    texture.repeat.set(1/6,6/(length+96))
    texture.offset.set(5/12,32/(length+96))
    material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`
        float rootShade=texture2D(aoMap,vAoMapUv).r;
        reflectedLight.indirectDiffuse*=rootShade;
        reflectedLight.directDiffuse*=mix(.48,1.,rootShade);
      `)
    }
  }
  return {stain,apply}
}

// Bark ridges, lichen and darker bases, all in a single instanced draw.
export function bark(){
  const c=document.createElement('canvas')
  c.width=128;c.height=512
  const g=c.getContext('2d')
  g.fillStyle='#c8c0b4';g.fillRect(0,0,128,512)
  for(let i=0;i<1600;i++){
    const x=(i*93.1)%128,y=(i*154.43)%512
    g.fillStyle=i%3?'#392f2849':'#fff4d85c'
    g.fillRect(x,y,1+i%4,4+17*Math.sin(i*9))
  }
  const moss=g.createLinearGradient(0,408,0,512)
  moss.addColorStop(0,'#61623200');moss.addColorStop(.71,'#657134ad');moss.addColorStop(1,'#292a21')
  g.fillStyle=moss;g.fillRect(0,408,128,104)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  return new T.MeshLambertMaterial({map})
}
