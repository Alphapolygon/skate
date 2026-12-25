import * as T from '../vendor/three.module.min.js'

import {localSky,reflectionStrength,clearcoat,coatedLight} from './reflections.js'
import {cloth} from './apparel.js'

const {sin,cos,PI}=Math
const black=new T.MeshStandardMaterial({color:0x10151c,roughness:.52})
const graphite=new T.MeshStandardMaterial({color:0x303743,roughness:.34,metalness:.25})
const alloy=new T.MeshStandardMaterial({color:0xadb7c1,roughness:.31,metalness:.45})
const cylinder=new T.CylinderGeometry(1,1,1,32)

// A closed shell and all its inset panels use the same angular coordinates.
// The front is -Z. Each row describes height, half width, nose and rear depth.
const profile=[
  [-.168,.158,.226,.139],[-.158,.174,.246,.156],[-.135,.187,.265,.175],
  [-.091,.204,.272,.201],[-.069,.207,.260,.209],[-.046,.210,.237,.217],
  [.025,.211,.230,.227],[.076,.204,.232,.220],[.099,.196,.231,.211],
  [.128,.183,.212,.197],[.158,.159,.178,.177],[.184,.128,.139,.149],
  [.204,.091,.092,.116],[.217,.047,.034,.073],[.221,0,-.018,.018]
]
function shellPoint(angle,row,offset=0){
  const i=Math.min(Math.floor(row),profile.length-2)
  const [height,width,nose,rear]=profile[i].map((n,j)=>T.MathUtils.lerp(n,profile[i+1][j],row-i))
  const c=cos(angle),chin=T.MathUtils.clamp((7-row)/7,0,1)
  const z=(rear-nose)*.5-c*((nose+rear)*.5+offset)
  return [sin(angle)*(width+offset),height+(.5-.5*c)**2*chin*.056,z]
}
function surface(parent,mat,n,m,point){
  const vertices=[],uv=[],indices=[]
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    const xyz=point(i/n,j/m)
    vertices.push(...xyz)
    uv.push(.5+xyz[0]*2,j/m)
    if(i && j){
      const k=j*(n+1)+i
      indices.push(k-n-2,k-1,k,k-n-2,k,k-n-1)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const part=new T.Mesh(geo,mat)
  part.castShadow=part.receiveShadow=true
  parent.add(part)
  return part
}
function lacquer(kit){
  const c=document.createElement('canvas')
  c.width=512;c.height=2
  const ctx=c.getContext('2d')
  for(const [w,color] of kit?[[512,'#ef422b']]:
      [[512,'#ffab0b'],[117,'#fff6df'],[86,'#131d29'],[15,'#ffbb10']]){
    ctx.fillStyle=color
    ctx.fillRect(Math.floor((512-w)/2),0,w,2)
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const enamel=new T.MeshPhysicalMaterial({map,roughness:.34,clearcoat:1,clearcoatRoughness:.17})
  enamel.onBeforeCompile=shader=>{
    clearcoat(shader,.21)
    shader.uniforms.cloth=cloth
    shader.fragmentShader='uniform vec3 cloth;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 q=vec2(abs(vMapUv.x-.5)-.28,vMapUv.y-.69);
      float streak=abs(fract(q.y*67.+q.x*18.+.16*sin(q.x*52.))-.5);
      float chip=(1.-smoothstep(.0,.13,streak))*(1.-smoothstep(.04,.126,length(q*vec2(1.,2.))));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.106,.094),cloth.z*chip);
    `)
  }
  return enamel
}

// Keep the painted horizon for the lightweight presets.
function shield(){
  return new T.ShaderMaterial({
    uniforms:{localSky,reflectionStrength,sky:{value:new T.Color()},dome:{value:null},sunDir:{value:new T.Vector3()}},
    vertexShader:`
      varying vec3 normalW,eye;
      void main(){
        vec4 world=modelMatrix*vec4(position,1.);
        normalW=mat3(modelMatrix)*normal;
        eye=cameraPosition-world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      varying vec3 normalW,eye;
      uniform vec3 sky,sunDir;
      uniform sampler2D dome;
      uniform samplerCube localSky;
      uniform float reflectionStrength;
      ${coatedLight}
      void main(){
        vec3 N=normalize(normalW),V=normalize(eye);
        vec3 ray=reflect(-V,N);
        vec2 st=vec2(atan(ray.z,ray.x)*.15915494+.5,asin(clamp(ray.y,-1.,1.))*.31830989+.5);
        vec3 landscape=texture2D(dome,st).rgb;
        float rim=pow(1.-clamp(dot(N,V),0.,1.),3.);
        float glint=pow(max(0.,dot(ray,normalize(sunDir))),50.);
        vec3 tint=vec3(.025,.054,.084)+landscape*vec3(.41,.5,.56);
        tint*=.33+.67*smoothstep(-.2,.46,ray.y);
        tint+=vec3(.11,.14,.16)*exp(-abs(ray.y+.27)*12.);
        tint+=.13*exp(-abs(ray.y-.55)*14.);
        vec3 color=vec3(.005,.009,.017)+sky*(tint*(.48+.38*rim)+glint*.93+rim*.17);
        if(reflectionStrength>0.){
          vec3 local=scenery(ray,.009+.019*rim);
          // The lower edge of the shield has a slightly warmer laminate.
          local*=mix(vec3(1.09,.93,.81),vec3(.87,1.03,1.1),smoothstep(-.4,.28,N.y));
          color=color*.48+local*vec3(.29,.344,.39)*(.87+.84*rim);
        }
        gl_FragColor=vec4(color,1.);
      }`
  })
}

export function helmet(root,kit){
  const head=new T.Group()
  root.add(head)
  surface(head,lacquer(kit),80,14,(u,v)=>shellPoint((u*2-1)*PI,14*v))
  surface(head,black,80,3,(u,v)=>shellPoint((u*2-1)*PI,v*1.14,.002))
  surface(head,black,80,1,(u,v)=>shellPoint((u*2-1)*PI,0).map((n,i)=>i===1?n-.002*v:n*v))
  // The rubber seal wraps around the entire aperture, tapering at each pivot.
  function visor(u,v,seal){
    const t=2*u-1,angle=t*(seal?1.402:1.337)
    const corner=Math.pow(Math.abs(t),4)
    const half=.072-.042*corner+(seal?.011:0)
    const rise=(2*v-1)*half
    const y=.019+.011*cos(angle)+rise
    const curve=1-(2*v-1)**2
    const out=(seal?0:.005)+.012*curve
    return [sin(angle)*(.214+out*.56),y,-.009-cos(angle)*(.244+out-.115*rise)]
  }
  surface(head,black,64,12,(u,v)=>visor(u,v,true))
  const glass=surface(head,shield(),64,12,(u,v)=>visor(u,v,false))
  glass.onBeforeRender=(_,scene)=>{
    const u=glass.material.uniforms
    u.sky.value.copy(scene.background)
    u.dome.value=scene.userData.horizon
    u.sunDir.value.copy(scene.userData.sunDir)
  }
  for(const side of [-1,1]){
    for(const [material,radius,x,depth] of [[black,.041,.211,.013],[graphite,.033,.218,.006],
      [alloy,.014,.222,.004],[black,.007,.225,.003]]){
      const pivot=new T.Mesh(cylinder,material)
      pivot.position.set(x*side,.016,-.046)
      pivot.rotation.z=PI/2
      pivot.scale.set(radius,depth,radius)
      head.add(pivot)
    }
    // Tapered intake slots across the brow, exhaust ports and chin bar.
    for(const [angle,row,width,height] of [[.56,9.23,.158,.46],[2.5,8,.21,.53],
      [.59,2.14,.205,.23],[.59,2.55,.17,.19]]){
      surface(head,black,12,2,(u,v)=>shellPoint(side*(angle+.045*v)+(u*2-1)*width*(1-.25*v),row+v*height,.003))
    }
  }
  return head
}
