import * as T from '../vendor/three.module.min.js'
import {course,point} from './road.js'
import {structures} from './landmarks.js'

// One draw for the nearby stretch of road. Each seed has a fixed world
// position and phase, so the air moves consistently when a replay is scrubbed.
function scatter(raining=false){
  const density=raining?64:[6,3,21,4][course.index]
  const stride=raining?2:1
  const count=(course.length+(raining?32:0))*density*stride
  const vertices=new Float32Array(count*3),phases=new Float32Array(count*4)
  const span=structures[course.index]
  let seed=course.seed
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  for(let i=0;i<count;i+=stride){
    const s=(i/stride+rand())/density-(raining?16:0)
    const covered=span.kind!=='ridge' && s>span.start-1 && s<span.end+1
    let x=rand()*14-7
    if(!raining && course.index===3)x=Math.sign(x)*(3.1+Math.abs(x)*.64)
    vertices.set(point(s,x),i*3)
    phases.set([rand(),rand(),covered?0:rand(),s],i*4)
    if(raining){
      vertices.copyWithin(i*3+3,i*3,i*3+3)
      phases.copyWithin(i*4+4,i*4,i*4+4)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(vertices,3))
  geo.setAttribute('seed',new T.BufferAttribute(phases,4))
  return {geo,density}
}

// A rain streak joins the current drop to its position a short shutter
// interval ago. Both endpoints share the same landing point on the bank.
export function rainfall(scene){
  const uniforms={time:{value:0},travel:{value:new T.Vector3()},light:{value:0}}
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms,
    vertexShader:`
      attribute vec4 seed;
      uniform float time,light;
      uniform vec3 travel;
      varying vec4 tint;
      void main(){
        float tail=float(gl_VertexID%2);
        float rate=1.1+.63*seed.x;
        float h=fract(seed.y-time*rate);
        vec3 fall=vec3(.85,-6.8*rate,.24);
        vec3 drop=position-fall*(h/rate);
        float d=distance(cameraPosition,drop);
        float fade=smoothstep(.72,2.4,d)*(1.-smoothstep(10.,28.,d));
        fade*=smoothstep(.0,.018,h)*(1.-smoothstep(.91,1.,h));
        vec3 streak=(travel-fall)*(.010+.005*seed.z);
        vec4 eye=viewMatrix*vec4(drop+streak*tail,1.);
        gl_Position=projectionMatrix*eye;
        float beam=light*(1.-smoothstep(1.,5.,length(eye.xy)))*(1.-smoothstep(6.,17.,d));
        vec3 color=mix(vec3(.58,.68,.78),vec3(.17,.24,.31),light)+beam*vec3(.65,.53,.36);
        tint=vec4(color,fade*seed.z*(.24-.19*tail));
      }`,
    fragmentShader:`
      varying vec4 tint;
      void main(){gl_FragColor=tint;}`
  })
  let track,density
  const drops=new T.LineSegments(new T.BufferGeometry(),material)
  drops.frustumCulled=false
  scene.add(drops)
  const back=new T.Vector3()
  return (s,t,speed,light,enabled)=>{
    drops.visible=enabled
    if(!enabled)return
    if(track!==course){
      track=course
      const cloud=scatter(true)
      density=cloud.density
      drops.geometry.dispose()
      drops.geometry=cloud.geo
    }
    drops.geometry.setDrawRange(Math.max(0,Math.floor(s)-32)*density*2,96*density*2)
    uniforms.time.value=t
    uniforms.light.value=light
    uniforms.travel.value.fromArray(point(s+.5)).sub(back.fromArray(point(s-.5))).multiplyScalar(speed)
  }
}

export function drift(scene,renderer){
  const air=scene.userData.air
  const uniforms={
    time:{value:0},zone:{value:0},scale:{value:1},night:{value:0},
    shadowTex:{value:null},toLight:{value:air.shadow.matrix},sun:{value:air.sun},
    vehicle:{value:new T.Vector4()},rider:{value:new T.Vector3()}
  }
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms,
    vertexShader:`
      #include <packing>
      uniform sampler2D shadowTex;
      uniform mat4 toLight;
      attribute vec4 seed;
      uniform float time,zone,scale,night;
      uniform vec3 sun,rider;
      uniform vec4 vehicle;
      varying vec4 tint;
      varying float flutter;
      void main(){
        float s=seed.w;
        float phase=seed.x*6.283;
        bool snow=zone==2., leaf=zone==1., hollow=zone==3.;
        float fall=snow?.118+seed.y*.14:leaf?.146:.018;
        float spin=phase+time*(.8+seed.y);
        float h=fract(seed.y-time*fall);
        vec3 pos=position;
        pos.y+=.035+h*(hollow?2.45:5.7);
        pos.x+=sin(spin)*.63+.29*cos(s*.1+time);
        pos.z+=.39*cos(spin);
        if(snow)pos.x+=1.38*sin(spin*.63+time*.72);
        // Keep dry leaves close to the verge until a car's slipstream
        // reaches them. Evaluate from recorded positions, with no history.
        bool litter=(leaf || zone==0.) && seed.y<.22;
        if(litter){
          pos=position;
          pos.y+=.028;
        }
        vec3 delta=pos-vehicle.xyz;
        float gust=vehicle.w*(1.-smoothstep(.85,4.9,length(delta)));
        pos.x+=gust*(.39*sin(phase)+.23*delta.x);
        pos.y+=gust*(.29+seed.z*.65);
        spin+=gust*4.;
        float wake=1.-smoothstep(.2,3.8,length(pos-rider));
        pos.x+=(pos.x-rider.x)*wake*.28;
        pos.y+=wake*.27;
        vec4 eye=viewMatrix*vec4(pos,1.);
        gl_Position=projectionMatrix*eye;
        float d=length(eye.xyz);
        float a=smoothstep(.78,2.4,d)*(1.-smoothstep(14.,31.,d));
        a*=(litter?1.:smoothstep(.02,.13,h)*(1.-smoothstep(.86,1.,h)))*step(.001,seed.z);
        vec3 coord=(toLight*vec4(pos,1.)).xyz;
        float visible=step(coord.z-.0002,unpackRGBAToDepth(texture2D(shadowTex,coord.xy)));
        float size=.012+.014*seed.z;
        float glint=.6+.4*sin(phase*11.+time*2.7);
        vec3 color=sun*(1.25+glint*2.);
        if(snow){
          color=mix(vec3(.48,.65,.94),vec3(1.7,1.9,2.1),visible);
          a*=.62-.26*night;
          size*=1.35;
        }else if(leaf||litter){
          size*=3.4;
          color=mix(vec3(.71,.16,.03),vec3(1.1,.78,.26),seed.y)*(.24+1.3*visible)*sun;
          a*=litter?.72:.84;
          if(litter)color*=.48;
        }else if(hollow){
          color=vec3(1.15,1.4,.24)*(.55+glint);
          size*=3.5;
          a*=pow(glint,3.)*night;
        }else{
          a*=visible*.35*glint*(1.-night);
        }
        flutter=spin*3.;
        gl_PointSize=clamp(scale*size/max(.1,-eye.z),1.2,21.);
        tint=vec4(color,a);
      }`,
    fragmentShader:`
      uniform float zone;
      varying vec4 tint;
      varying float flutter;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        if(zone==1. || zone==0. && tint.a>.4){
          float c=cos(flutter),s=sin(flutter);
          p=mat2(c,s,-s,c)*p;
          p.y*=1.8+abs(c)*1.7;
        }
        float r=dot(p,p);
        float a=1.-smoothstep(.12,1.,r);
        if(zone==3.)a*=.26+exp(-r*14.);
        gl_FragColor=vec4(tint.rgb,tint.a*a);
      }`
  })
  let track,density
  const flecks=new T.Points(new T.BufferGeometry(),material)
  flecks.frustumCulled=false
  flecks.onBeforeRender=()=>{
    uniforms.shadowTex.value=air.shadow.map.texture
  }
  scene.add(flecks)
  return (s,t,cam,night,enabled,player,nearby)=>{
    flecks.visible=enabled && (course.index!==3 || night>.2)
    if(!flecks.visible)return
    if(track!==course){
      track=course
      const cloud=scatter()
      density=cloud.density
      flecks.geometry.dispose()
      flecks.geometry=cloud.geo
      uniforms.zone.value=course.index
    }
    const start=Math.max(0,Math.floor(s)-52)
    flecks.geometry.setDrawRange(start*density,95*density)
    if(nearby){
      const {car,gap}=nearby
      uniforms.vehicle.value.set(...point(s+gap,car.x,.26),Math.min(1,Math.abs(car.speed)/12))
    }else uniforms.vehicle.value.w=0
    uniforms.time.value=t
    uniforms.night.value=night
    uniforms.rider.value.copy(player.base.position)
    uniforms.scale.value=renderer.domElement.height*.5*cam.projectionMatrix.elements[5]
  }
}
