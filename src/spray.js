import * as T from '../vendor/three.module.min.js'
import {bend,point,grade,mix} from './road.js'
import {axles,wheelOffset,deckYaw} from './pose.js'
import {rainExposure,waterDepth} from './water.js'

// Each packet is a little fan of spray from one wheel contact. Fixed birth
// times let the same droplets survive a camera cut, a pause or a rewind.
const hz=150,steps=30,fan=8
export function sprayPath(frames,r,wet,emit){
  if(!frames?.length)return
  let lo=0,hi=frames.length
  while(lo<hi){
    const m=(lo+hi)>>1
    if(frames[m].time<=r.time)lo=m+1
    else hi=m
  }
  let j=lo-1
  const end=Math.floor(r.time*hz)
  for(let k=end;k>=0 && k>end-steps;k--){
    const t=k/hz
    while(j>=0 && frames[j].time>t)j--
    if(j<0)break
    const a=frames[j],b=j+1<lo?frames[j+1]:r
    if(a.crash)continue
    const f=b.time===a.time || b.crash || Math.abs(a.p.x-b.p.x)>1?0:(t-a.time)/(b.time-a.time)
    const s=mix(a.p.s,b.p.s,f),x=mix(a.p.x,b.p.x,f),v=mix(a.p.v,b.p.v,f)
    if(v<4 || (!rainExposure(s-1) && !rainExposure(s+1)))continue
    const rain=t===r.time?wet:a.weather==='Rain'
    const {angle,curve}=bend(s)
    const yaw=deckYaw(mix(a.p.lean,b.p.lean,f),curve)
    const sn=Math.sin(yaw),cs=Math.cos(yaw)
    for(const z of axles)for(let side=-1;side<=1;side+=2){
      const offset=side*wheelOffset
      const u=s+(offset*sn-z*cs)/(1-curve*x),w=x+offset*cs+z*sn
      if(Math.abs(w)>3 || u<0)continue
      const depth=waterDepth(u,w,rain)
      const water=rainExposure(u)*(rain?.19+.81*depth*depth:depth*.78)
      if(water<.012)continue
      emit(u,w,angle,curve,side,v,water,r.time-t,k*4+(z>0?2:0)+(side>0?1:0))
    }
  }
}

export function wheelSpray(scene){
  const geometry=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
  function packets(name){
    const attr=new T.InstancedBufferAttribute(new Float32Array(steps*4*4),4,false,fan)
    geometry.setAttribute(name,attr.setUsage(T.DynamicDrawUsage))
    return attr
  }
  const origin=packets('origin'),road=packets('road'),flow=packets('flow')
  const night={value:0},follow={value:1}
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{night,follow},
    vertexShader:`
      attribute vec4 origin,road,flow;
      uniform float night,follow;
      varying vec2 uvDrop;
      varying vec4 tint;
      vec3 random3(float seed){
        vec3 p=fract(seed*vec3(.1031,.11369,.13787));
        p+=dot(p,p.yzx+19.19);
        return fract((p.xxy+p.yzz)*p.zyx);
      }
      void main(){
        float slot=float(gl_InstanceID%${fan});
        vec3 rnd=random3(flow.w*float(${fan})+slot);
        float age=origin.w, v=flow.x, water=flow.y;
        float speed=clamp((v-4.)/30.,0.,1.);
        float power=speed*(.26+.74*water);
        bool mist=slot<2.;
        vec3 side=normalize(road.xyz),front=normalize(vec3(side.z,road.w,-side.x));
        vec3 up=normalize(cross(side,front));
        float life=(.087+.111*rnd.z)*(.53+.47*power);
        float a=age/life;
        float fade=1.-smoothstep(.15,1.,a);
        float lift=(.45+3.8*rnd.y)*power;
        float spread=(1.3+7.6*rnd.x)*power;
        float carry=.16+.42*rnd.z;
        // The leading edge of a deep pool throws a short bow wave
        // out beside the shoes. Finer spray falls behind the deck.
        if(mod(flow.w,4.)<2. && slot>=4.){
          carry=.86+.13*rnd.z;
          lift=(1.2+4.4*rnd.y)*power;
          spread=(2.7+6.6*rnd.x)*power;
          fade*=1.-smoothstep(.056,.136,age);
        }
        if(mist){lift*=.57;spread*=.65;}
        vec3 velocity=front*v*carry+side*flow.z*spread+up*lift;
        vec3 pos=origin.xyz+age*velocity+up*(.018-4.9*age*age);
        vec4 eye=viewMatrix*vec4(pos,1.);
        vec3 motion=mat3(viewMatrix)*(velocity-front*v*follow-up*9.8*age);
        vec2 delta=motion.xy+eye.xy*motion.z/max(.3,-eye.z);
        vec2 axis=normalize(delta+vec2(.0001));
        float width=mix(.002,.007,rnd.y)*(.53+.47*power);
        float stretch=min(.068,length(delta)*.0017);
        if(mist){
          width=(.036+age*.88)*(.67+.66*power);
          stretch=width*.65;
        }
        uvDrop=position.xy;
        eye.xy+=vec2(axis.y,-axis.x)*uvDrop.x*width+axis*uvDrop.y*(width+stretch);
        gl_Position=projectionMatrix*eye;
        float alpha=fade*power*smoothstep(0.,.18,water)*smoothstep(.39,.92,-eye.z);
        if(!mist)alpha*=smoothstep(slot-1.,slot,1.8+water*5.7);
        if(alpha<.001)gl_Position=vec4(2.,2.,2.,1.);
        vec3 sky=mix(vec3(.64,.77,.91),vec3(.13,.19,.29),night);
        tint=vec4(sky*(mist?1.:.76+rnd.x),alpha*(mist?.102:.54));
      }`,
    fragmentShader:`
      varying vec2 uvDrop;
      varying vec4 tint;
      void main(){
        float edge=max(0.,1.-dot(uvDrop,uvDrop));
        gl_FragColor=vec4(tint.rgb,tint.a*edge*edge);
      }`
  })
  const spray=new T.Mesh(geometry,material)
  spray.frustumCulled=false
  scene.add(spray)
  let count=0
  function emit(s,x,angle,curve,side,v,water,age,id){
    const p=point(s,x)
    origin.setXYZW(count,p[0],p[1],p[2],age)
    road.setXYZW(count,Math.cos(angle),-curve*2.9,Math.sin(angle),-grade(s))
    flow.setXYZW(count++,v,water,side,id)
  }
  return (frames,r,wet,light,enabled,fixed)=>{
    count=0
    if(enabled)sprayPath(frames,r,wet,emit)
    spray.visible=count>0
    if(!count)return
    geometry.instanceCount=count*fan
    origin.needsUpdate=road.needsUpdate=flow.needsUpdate=true
    night.value=light
    follow.value=fixed?0:1
  }
}
