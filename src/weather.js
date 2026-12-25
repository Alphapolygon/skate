import * as T from '../vendor/three.module.min.js'

import {aggregate,repairs} from './surface.js'

const patches=repairs()
// Tileable value noise. Integer periods keep both the panorama and the
// pavement continuous across their texture seams.
function noise(x,y,w,h){
  const cell=(a,b)=>{
    let n=Math.imul(1327217885,a%w)^Math.imul(1588635695,b%h)
    n=Math.imul(n^(n>>>16),0x45d9f3b)
    return ((n^(n>>>16))>>>0)/4294967296
  }
  const i=Math.floor(x),j=Math.floor(y)
  const f=t=>t*t*(3-2*t)
  const u=f(x-i),v=f(y-j)
  return T.MathUtils.lerp(T.MathUtils.lerp(cell(i,j),cell(i+1,j),u),
    T.MathUtils.lerp(cell(i,j+1),cell(i+1,j+1),u),v)
}

function panorama(){
  const w=512,h=256,data=new Uint16Array(w*h*4)
  for(let i=0;i<w;i++){
    const u=(i+.5)/w
    const canopy=.06+.35*noise(u*12,2,12,8)+.22*noise(u*118,2,118,8)
    for(let j=0;j<h;j++){
      const v=(j+.5)/h,y=Math.sin(Math.PI*(v-.5))
      const cloud=noise(u*12,v*15,12,15)*.64+noise(u*36,v*45,36,45)*.26+noise(u*84,v*96,84,96)*.1
      const haze=Math.exp(-Math.abs(y)*3)
      const white=T.MathUtils.smoothstep(cloud,.46,.74)*(1-y**4)
      let r=.35+1.41*haze+1.48*white,g=.77+1.15*haze+1.3*white,b=1.38+.87*haze+white
      if(y<canopy){
        const shade=.026+.14*cloud**2
        r=shade*.63;g=shade;b=shade*.76
      }
      if(y<-.09){r=.095;g=.09;b=.087}
      const k=(i+j*w)*4
      data[k]=T.DataUtils.toHalfFloat(r)
      data[k+1]=T.DataUtils.toHalfFloat(g)
      data[k+2]=T.DataUtils.toHalfFloat(b)
      data[k+3]=T.DataUtils.toHalfFloat(cloud)
    }
  }
  const map=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType)
  map.mapping=T.EquirectangularReflectionMapping
  map.magFilter=map.minFilter=T.LinearFilter
  map.wrapS=T.RepeatWrapping
  map.needsUpdate=true
  return map
}

// Three prefilters the floating-point environment once. The direct light
// supplies the moving solar highlight, so it isn't baked into the panorama.
export function atmosphere(scene,sky,offset,hdr){
  const env=panorama()
  scene.userData.horizon=env
  scene.userData.sunDir=offset
  if(hdr)scene.environment=env
  const uniforms={haze:{value:scene.userData.air.color},sunTint:{value:scene.userData.air.sun},
    cloudCover:{value:0},dome:{value:env},tint:{value:scene.background},sunDir:{value:offset},daylight:{value:0}}
  const dome=new T.Mesh(new T.SphereGeometry(246,48,24),new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 ray;
      uniform sampler2D dome;
      uniform vec3 tint,sunDir,haze,sunTint;
      uniform float daylight,cloudCover;
      void main(){
        vec3 dir=normalize(ray);
        float light=max(dot(dir,normalize(sunDir)),0.);
        vec2 st=vec2(atan(dir.z,dir.x)*.15915494+.5,asin(clamp(dir.y,-1.,1.))*.31830989+.5);
        vec4 panorama=texture2D(dome,st);
        vec3 sky=panorama.rgb;
        sky=mix(vec3(1.05),sky*.85,smoothstep(.43,.64,dir.y));
        vec3 halo=sunTint*(.46*pow(light,12.)+3.1*pow(light,156.)+10.*pow(light,2000.)
          +36.*smoothstep(.99991,.99999,light));
        // Carry the colour of the low air up beyond the mountain skyline.
        // The narrow warmer band strengthens as the key light turns amber.
        float twilight=max(0.,sunTint.r-sunTint.b);
        vec3 horizon=haze*1.94+sunTint*twilight*.43;
        vec3 color=mix(horizon,tint*sky,smoothstep(.03,.58,dir.y));
        color=mix(haze*.86,color,smoothstep(-.45,.08,dir.y));
        // Cloud detail lives in the same panorama as the clear sky.
        float cloudLight=mix(1.13,.53,smoothstep(-.05,.72,dir.y));
        cloudLight+=smoothstep(.0,.45,dir.y)*panorama.a*.66;
        color=mix(color,haze*cloudLight+tint*.16*light,cloudCover);
        gl_FragColor=vec4(color+halo*daylight,1.);
      }`
  }))
  // Let opaque scenery fill depth first. Only gaps in the canopy and
  // ridgeline need the panorama, solar disc and atmospheric calculations.
  dome.renderOrder=10
  sky.add(dome)
  return ()=>{
    uniforms.daylight.value=scene.userData.air.direct
    uniforms.cloudCover.value=scene.userData.air.cloud
  }
}

// A long, narrow texture keeps wet patches independent of the 6 m grit tile.
// A second, offset sample breaks up repeated patterns along the descent.
function drainage(){
  const w=256,h=1024,bytes=new Uint8Array(w*h)
  for(let i=0;i<w;i++)for(let j=0;j<h;j++){
    const u=i/w,v=j/h
    let level=0
    for(const f of [1,2,4,8,16]){
      level+=noise(u*4*f,v*12*f,4*f,12*f)*f**(-.75)
    }
    bytes[i+j*w]=Math.min(255,level*114)
  }
  const tex=new T.DataTexture(bytes,w,h,T.RedFormat)
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipMapLinearFilter
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.generateMipmaps=true
  tex.anisotropy=4
  tex.needsUpdate=true
  return tex
}
const moisture=drainage()
// Read the same two drainage layers under the wheels as the road shader.
function pool(u,v){
  const {width:w,height:h,data}=moisture.image
  const x=(u-Math.floor(u))*w-.5,y=(v-Math.floor(v))*h-.5
  const i=Math.floor(x),j=Math.floor(y)
  const left=(i+w)%w,right=(i+1)%w,a=((j+h)%h)*w,b=((j+1)%h)*w
  const mix=T.MathUtils.lerp
  return mix(mix(data[a+left],data[a+right],x-i),mix(data[b+left],data[b+right],x-i),y-j)/255
}
export function waterDepth(s,x,raining=true){
  const u=x/6+.5,v=s/6*.107
  const level=.74*pool(u,v)+.26*pool(u*1.7+.23,v*.58+.23)-.045*(1-Math.abs(x/3))
  return raining?T.MathUtils.smoothstep(level,.31,.59):T.MathUtils.smoothstep(level,.573,.632)
}

export function pavement(map,dry,shadow){
  const m=new T.MeshStandardMaterial({map,color:0xcac8c7,normalMap:aggregate(map.image),normalScale:new T.Vector2(.19,.19)})
  m.onBeforeCompile=shader=>{
    shader.uniforms.underbody={value:shadow.car}
    shader.uniforms.toBoard={value:shadow.board}
    shader.uniforms.grounded={value:shadow.grounded}
    shader.uniforms.limbPoints={value:shadow.limbs}
    shader.uniforms.repairs={value:patches}
    shader.vertexShader='attribute float corner; varying float turn; uniform mat4 toBoard; varying vec2 boardPos;\n'+shader.vertexShader
      .replace('#include <project_vertex>',`
        #include <project_vertex>
        turn=corner;
        boardPos=(toBoard*modelMatrix*vec4(transformed,1.)).xz;
      `)
    shader.uniforms.lamps={value:shadow.lamps}
    shader.uniforms.cover={value:shadow.cover}
    shader.uniforms.tint={value:shadow.tint}
    shader.uniforms.skids={value:shadow.scuffs.map}
    shader.uniforms.skidWindow={value:shadow.scuffs.range}
    shader.uniforms.pools={value:moisture}
    shader.uniforms.residual={value:dry?.62:1}
    shader.uniforms.storm=shadow.storm
    shader.fragmentShader=`
      varying float turn;
      uniform sampler2D skids,repairs;
      uniform vec2 skidWindow;
      vec4 strokeAA(vec4 d,vec4 hw,vec4 px){
        return clamp(.5-(abs(d)-hw)/px,0.,1.)*min(2.*hw/px,1.);
      }
    `+'uniform vec4 cover; uniform vec3 tint; uniform vec2 limbPoints[4],grounded; varying vec2 boardPos; uniform vec2 lamps; uniform vec4 underbody; uniform sampler2D pools; uniform float residual,storm;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        vec2 st=vMapUv*vec2(1.,.107);
        float water=texture2D(pools,st).r*.74+texture2D(pools,st*vec2(1.7,.58)+.23).r*.26;
        // The centre crown drains first. Keep only the deepest pockets,
        // mostly along the shoulders, with a damp fringe around the water.
        float crown=.045*(1.-abs(2.*st.x-1.));
        float run=vMapUv.y*6.-cover.x;
        float roof=smoothstep(-1.,4.,min(run,cover.y-vMapUv.y*6.));
        if(cover.w<.4 && run>=-.12 && run<=cover.y-cover.x+.12){
          // Recessed expansion joint between bridge spans.
          float joint=abs(mod(run+cover.z*.5,cover.z)-cover.z*.5);
          float seam=1.-smoothstep(.043,.085,joint);
          diffuseColor.rgb*=1.-.52*seam;
          diffuseColor.rgb+=vec3(.09)*smoothstep(.05,.07,joint)*(1.-smoothstep(.07,.1,joint));
        }
        float level=water-crown+(diffuseColor.g-.21)*.11;
        float outside=1.-roof*smoothstep(.12,.45,cover.w);
        float wet=smoothstep(.573,.632,level)*residual;
        // A thin film on the crown, deeper water at the shoulders.
        // Leave the covered spans drier than the open steel viaduct.
        wet=mix(wet,.43+.54*smoothstep(.31,.59,level),storm)*outside;
        vec2 metres=vMapUv*6.;
        float patchValue=texture2D(repairs,metres/vec2(6.,64.)).r;
        float tar=1.-smoothstep(.24,.48,patchValue);
        float lane=metres.x-3.-turn*.38-.13*sin(metres.y*.31);
        float rubber=abs(turn)*(1.-smoothstep(.07,.34,abs(abs(lane)-1.12)));
        diffuseColor.rgb*=mix(1.,patchValue*1.992,.74)*(1.-.235*rubber);
        float verge=smoothstep(2.62,3.,abs(metres.x-3.));
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.48,1.22,.92),verge);
        // Keep paint in the pavement shader so scuffs and shadows cross it.
        float px=max(.003,fwidth(metres.x));
        float stripe=strokeAA(vec4(abs(metres.x-3.)-2.815),vec4(.035),vec4(px)).x;
        float wear=smoothstep(.22,.51,patchValue+(diffuseColor.g-.14)*.72);
        diffuseColor.rgb+=stripe*wear*vec3(.62,.59,.46);
        diffuseColor.rgb*=1.-wet*.76;
        // The two columns hold the centres and weights of both palms
        // and soles. Let the road texture break up their feathered edges.
        float row=(vMapUv.y*6.-skidWindow.x)*skidWindow.y;
        float scan=row+.5/float(textureSize(skids,0).y);
        vec4 trackOffset=vMapUv.x*6.-3.-texture2D(skids,vec2(.25,scan)).rgba;
        vec4 pressure=texture2D(skids,vec2(.75,scan)).rgba;
        vec4 width=vec4(.023,.023,.039,.039);
        vec4 edge=strokeAA(trackOffset,width,max(fwidth(trackOffset),width*1.25));
        float grit=clamp(.65+(diffuseColor.g-.13)*3.2,.34,1.);
        float scuff=min(.42,dot(edge,pressure))*smoothstep(.0,.21,row)*grit;
        diffuseColor.rgb*=1.-scuff*(1.-wet*.85);
        float roughnessFactor=mix(.91-.24*tar-.08*rubber,.11,wet);
      `)
      .replace('#include <normal_fragment_maps>',`
        vec3 flatRoad=normal;
        #include <normal_fragment_maps>
        normal=normalize(mix(normal,flatRoad,max(.87*wet,.56*tar)));
      `)
      .replace('#include <opaque_fragment>',`
        // Track coordinates match the bank and pitch under the chassis.
        vec2 delta=abs(vMapUv*6.-vec2(3.,0.)-underbody.xy)/underbody.zw;
        float contact=(1.-smoothstep(.59,1.34,delta.x))*(1.-smoothstep(.67,1.17,delta.y));
        vec2 axle=(delta-vec2(.85,.66))*vec2(2.4,4.);
        outgoingLight*=1.-.52*contact-.32*exp(-dot(axle,axle)*3.);
        if(roof>0.){
          float z=mod(run+cover.z*.5,cover.z)-cover.z*.5;
          float x=vMapUv.x*6.-3.;
          float pool=exp(-z*z*.115-x*x*.086);
          outgoingLight*=1.-roof*cover.w*.57;
          outgoingLight+=roof*pool*tint*diffuseColor.rgb*cover.w*.78;
        }
        if(lamps.y>0.){
          // A pair of warm footprints and a shorter red spill on the
          // trailing side follow the banked road beneath the bumpers.
          float along=(vMapUv.y*6.-underbody.y)*lamps.x;
          float endGap=abs(along)-underbody.w;
          float y=max(0.,endGap);
          float lampX=abs(delta.x-.74)*underbody.z;
          float reach=smoothstep(-.32,1.85,endGap);
          float beam=lampX/(.51+.19*y);
          float pool=exp(-beam*beam-.14*y)*reach;
          float red=exp(-lampX*lampX*1.72-.93*y)*smoothstep(-.54,.18,endGap);
          vec3 spill=along>0.?pool*vec3(3.2,2.7,1.95):red*vec3(1.47,.038,.006);
          outgoingLight+=lamps.y*spill*(diffuseColor.rgb+wet*.23);
        }
        if(dot(boardPos,boardPos)<2.56){
          vec2 offset=boardPos-vec2(0.,.09);
          vec2 broad=offset*vec2(2.85,1.52);
          vec2 narrow=offset*vec2(5.15,1.92);
          float occlusion=grounded.x*.42*exp(-dot(broad,broad));
          occlusion+=grounded.y*.55*exp(-dot(narrow,narrow));
          vec2 bearing=(abs(boardPos-vec2(0.,.10))-vec2(.153,.45))*vec2(13.,10.);
          occlusion+=grounded.y*.64*exp(-dot(bearing,bearing));
          for(int i=0;i<4;i++){
            vec2 q=(boardPos-limbPoints[i])*(i<2?vec2(11.,8.5):vec2(10.,6.5));
            occlusion+=.68*exp(-dot(q,q));
          }
          outgoingLight*=1.-min(.91,occlusion);
          wet*=1.-min(1.,occlusion*1.52);
        }
        #include <opaque_fragment>
        // Only deeper water needs a screen-space reflection. The thin
        // film gets its broader reflection from the prefiltered sky.
        gl_FragColor.a=1.-wet*mix(1.,smoothstep(.61,.85,wet),storm);
      `)
  }
  return m
}
