import * as T from '../vendor/three.module.min.js'

import {aperturePass} from './aperture.js'
import {shafts,scatterGLSL,lightMeter} from './optics.js'

const grade=`
      vec3 filmGrain(vec3 col,float amount,float n){
        return col+amount*sqrt(max(col,0.0))*n;
      }
      vec3 finishFilm(vec3 col,float night,float seed){
        // Soft shoulder retains colour in sunlit paint and pale fabric.
        vec3 highlight=max(vec3(0.),col-.66);
        col=min(col,.66)+.39*highlight/(.39+highlight);
        // Keep a little colour in the blacks and roll saturation off in
        // bright foliage, where the sensor response approaches white.
        float luma=dot(col,vec3(.2126,.7152,.0722));
        col=mix(col,vec3(luma),.055+.16*smoothstep(.35,.91,luma));
        col=pow(max(col,0.),vec3(mix(1.14,.96,night)));
        float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))+seed))-.5;
        col=filmGrain(col,.045,noise);
        return max(col,0.)+vec3(.002,.003,.006);
      }`

// Keep the HUD sharp. Only the linear scene passes through the camera shader.
export function lens(renderer){
  const hdr=renderer.extensions.has('EXT_color_buffer_float')
  const compact=matchMedia('(pointer:coarse)').matches
  const film=new T.WebGLRenderTarget(1,1,{samples:compact?0:2,type:hdr?T.HalfFloatType:T.UnsignedByteType})
  film.depthTexture=new T.DepthTexture(1,1)
  const screen=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const size=new T.Vector2()
  // Blur just the brightest parts of the linear image at quarter scale.
  const bloom=new T.WebGLRenderTarget(1,1)
  const blur=new T.ShaderMaterial({
    uniforms:{film:{value:film.texture},resolution:{value:size}},
    depthTest:false,depthWrite:false,
    vertexShader:`
      varying vec2 coord;
      void main(){
        coord=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D film;
      uniform vec2 resolution;
      void main(){
        vec3 glow=vec3(0.);
        for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
          vec2 offset=vec2(float(i),float(j));
          vec3 color=texture2D(film,coord+offset*3.1/resolution).rgb;
          glow+=clamp(color-.74,0.,3.)*exp(-dot(offset,offset)*.29);
        }
        gl_FragColor=vec4(glow*.068,1.);
      }`
  })
  const perspective={value:new T.Vector4()}
  const rays=shafts(film,perspective,compact)
  const source=new T.Vector3(),solar={value:new T.Vector4()}
  const meter=lightMeter(film,hdr,solar)
  const uniforms={
    solar,beams:{value:rays.grid.texture},beamPixel:{value:new T.Vector2()},daylight:{value:0},
    viewToWorld:{value:new T.Matrix3()},airTint:{value:new T.Color()},sunTint:{value:new T.Color()},
    sunDir:{value:new T.Vector3()},density:{value:0},farClip:{value:0},
    bloom:{value:bloom.texture},depthMap:{value:film.depthTexture},perspective,rush:{value:0},boost:{value:0},frame:{value:film.texture},resolution:{value:size},speed:{value:0},
    gain:{value:null},adapt:{value:1},seed:{value:0},night:{value:0}}
  const aperture=aperturePass(hdr,compact,uniforms.resolution,grade,uniforms.seed,uniforms.night)
  uniforms.optics=aperture.optics
  const shader=new T.ShaderMaterial({uniforms,depthWrite:false,depthTest:false,
    vertexShader:`
      varying vec2 coord;
      void main(){
        coord=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`
      uniform sampler2D bloom,frame,depthMap,gain;
      uniform vec2 resolution;
      uniform vec4 perspective;
      float distanceAt(vec2 uv){
        return perspective.w/(texture2D(depthMap,uv).r*2.-1.+perspective.z);
      }
      // Only wet pavement writes a mask into the opaque film's alpha.
      // Trace a short view-space ray against the already-rendered scene.
      // Off-camera reflections fall back to the filtered sky on the road.
      vec3 puddle(vec3 p,vec3 base,float wet){
        vec3 normal=normalize(cross(dFdx(p),dFdy(p)));
        if(wet<.04 || p.z< -26.)return base;
        wet*=1.-smoothstep(14.,26.,-p.z);
        vec3 ray=reflect(normalize(p),normal);
        float fresnel=pow(1.-clamp(dot(normal,-normalize(p)),0.,1.),3.);
        vec3 result=base;
        float last=0.;
        for(int i=1;i<=${compact?11:16};i++){
          float stepLen=${compact?".12":".068"}*float(i*i);
          vec3 q=p+ray*stepLen;
          if(q.z>=-.05)break;
          vec2 pos=.5-.5*q.xy*perspective.xy/q.z;
          if(any(greaterThan(abs(pos-.5),vec2(.5))))break;
          float dz=-q.z-distanceAt(pos);
          if(dz>0.){
            if(dz<.35+float(i)*.146){
              // Refine the crossing for close wheels and small silhouettes.
              for(int j=0;j<4;j++){
                float mid=(last+stepLen)*.5;
                vec3 pt=p+ray*mid;
                vec2 at=.5-.5*pt.xy*perspective.xy/pt.z;
                if(-pt.z>distanceAt(at)){pos=at;stepLen=mid;}
                else last=mid;
              }
              float fade=1.-smoothstep(.42,.5,max(abs(pos.x-.5),abs(pos.y-.5)));
              fade*=1.-smoothstep(8.,18.,stepLen);
              fade*=1.-smoothstep(.12,.52+float(i)*.12,abs(-p.z-ray.z*stepLen-distanceAt(pos)));
              fade*=1.-smoothstep(.72,1.58,dz/(.12+float(i)*.089));
              vec2 spread=(1.5+stepLen*.46)/resolution;
              vec3 bounce=texture2D(frame,pos).rgb*.32;
              bounce+=.17*(texture2D(frame,pos+spread).rgb+texture2D(frame,pos-spread).rgb
                          +texture2D(frame,pos+vec2(spread.x,-spread.y)).rgb
                          +texture2D(frame,pos+vec2(-spread.x,spread.y)).rgb);
              result=mix(base,base*.18+bounce*.76,wet*fade*(.32+.59*fresnel));
            }
            break;
          }
          last=stepLen;
        }
        return result;
      }
      uniform float speed, adapt, seed, night, rush, boost;
      uniform mat3 viewToWorld;
      uniform vec3 airTint,sunTint,sunDir;
      uniform float density,farClip;
      ${scatterGLSL}
      uniform vec4 solar;
      vec3 lensLight(vec2 uv,float disc){
        float power=daylight*disc;
        if(power<.001)return vec3(0.);
        vec2 aspect=vec2(resolution.x/resolution.y,1.);
        vec2 q=(uv-solar.xy)*aspect;
        float r=length(q);
        // Warm veiling light, a restrained horizontal streak and a faint
        // internal reflection on the optical axis opposite the source.
        vec3 veil=sunTint*(.087*exp(-2.8*r)+.26*exp(-15.*r));
        veil+=sunTint*.083*exp(-abs(q.y)*148.-abs(q.x)*6.);
        vec2 axis=(solar.xy-.5)*aspect;
        vec2 p=(uv-.5)*aspect;
        float ring=length(p+axis*.68);
        float ghost=1.-smoothstep(.043,.082,ring);
        float glint=1.-smoothstep(.009,.027,length(p+axis*.32));
        veil+=adapt*(vec3(.008,.025,.02)*ghost+vec3(.038,.024,.009)*glint);
        return veil*power;
      }
      // Integrate an exponentially thinning layer along the sightline.
      // Looking down into the valley crosses denser air than looking up
      // at a crest. The sky dome leaves depth at the far clip plane.
      vec3 aerialPerspective(vec3 eye,vec3 col){
        if(eye.z> -3. || -eye.z>=farClip*.995)return col;
        vec3 ray=viewToWorld*eye;
        float metres=length(ray);
        vec3 dir=ray/metres;
        float h=clamp(ray.y*.029,-2.5,3.);
        float layer=abs(h)<.002 ? 1.-.5*h : (1.-exp(-h))/h;
        float depth=density*metres*smoothstep(0.,54.,metres)*(.32+.68*layer);
        float transmittance=exp(-depth);
        // Haze picks up more of the warm key light towards the sun.
        float mu=max(0.,dot(dir,sunDir));
        float scatter=.27*pow(mu,4.)+1.05*pow(mu,22.);
        vec3 light=airTint*(.86+.25*smoothstep(-.35,.15,dir.y));
        light+=sunTint*scatter*daylight*.32;
        return mix(light,col,transmittance);
      }
      varying vec2 coord;
      ${grade}
      uniform vec4 optics;
      void main(){
        vec2 d=coord*2.-1.;
        float edge=dot(d,d)*.5;
        vec2 uv=coord-d*edge*.009;
        // Very short radial streaks and a sub-pixel color fringe at the edge.
        // A short air wake travels down the side that cleared the vehicle.
        float flank=smoothstep(.04,1.,d.x*sign(rush));
        float wake=flank*abs(rush);
        vec2 streak=d*edge*(speed*.009+wake*.082+boost*.066);
        vec2 shift=d*edge*(.85+wake*7.+boost*3.)/resolution;
        vec4 sample0=texture2D(frame,uv);
        vec3 col=sample0.rgb*.44;
        col+=texture2D(frame,uv-streak*.42).rgb*.23;
        col+=texture2D(frame,uv-streak*.76).rgb*.18;
        col+=texture2D(frame,uv-streak).rgb*.15;
        col.rb+=.38*(vec2(texture2D(frame,uv+shift).r,texture2D(frame,uv-shift).b)-texture2D(frame,uv).rb);
        vec3 eye=vec3((uv*2.-1.)/perspective.xy,-1.)*distanceAt(uv);
        col=puddle(eye,col,1.-sample0.a);
        vec2 stride=vec2(6.)/resolution;
        vec3 glow=texture2D(bloom,uv).rgb*.32;
        glow+=.17*(texture2D(bloom,uv+vec2(stride.x,0.)).rgb+texture2D(bloom,uv-vec2(stride.x,0.)).rgb
                  +texture2D(bloom,uv+vec2(0.,stride.y)).rgb+texture2D(bloom,uv-vec2(0.,stride.y)).rgb);
        col+=glow*(.28+night*.31);
        col=lightField(uv,eye,aerialPerspective(eye,col));
        // Slightly cool overexposed highlights, with less contrast after dark.
        vec2 meter=texture2D(gain,vec2(.5)).rg;
        col+=lensLight(uv,meter.g);
        float exposure=mix(1.34,1.08,night)+adapt*(meter.r-.5)*mix(.81,.23,night);
        col*=exposure*(1.-edge*edge*.39);
        col*=mix(vec3(1.),vec3(.99,1.04,1.12),smoothstep(.15,.83,col.g));
        if(wake+boost>0.){
          float line=atan(d.y,abs(d.x))*46.;
          float threads=pow(max(0.,sin(line)*cos(line*.37)),6.);
          col+=boost*vec3(.75,1.,.51)*(.05+.35*threads)*smoothstep(.3,1.,edge);
          col+=wake*vec3(.69,.88,1.)*(.105+.60*threads)*smoothstep(.15,.95,edge);
        }
        if(optics.x>0.){
          // Reserve the thickness of the rider before opening up the
          // disc. A car between camera and subject cannot move this plane.
          float z=-eye.z;
          float delta=z-optics.x;
          float radius=sign(delta)*max(0.,abs(delta)-optics.y)*optics.z/max(.08,z);
          float code=.5+.5*clamp(radius/optics.w,-1.,1.);
          gl_FragColor=vec4(col,code);
          return;
        }
        gl_FragColor=vec4(finishFilm(col,night,seed),1.);
        #include <colorspace_fragment>
      }`
  })
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),shader)
  screen.add(quad)
  return (scene,cam,t,speed,night,still,rush,boost,focus,prepare)=>{
    renderer.getDrawingBufferSize(size)
    film.setSize(size.x,size.y)
    const p=cam.projectionMatrix.elements
    uniforms.perspective.value.set(p[0],p[5],p[10],p[14])
    uniforms.rush.value=rush
    uniforms.boost.value=boost
    uniforms.speed.value=speed
    uniforms.seed.value=still?0:(Math.floor(t*30)*.618)%1
    uniforms.night.value=night
    uniforms.adapt.value=still?0:1
    renderer.setRenderTarget(film)
    renderer.render(scene,cam)
    if(prepare){
      renderer.setRenderTarget(null)
      return
    }
    const {air,sunDir}=scene.userData
    source.copy(sunDir).transformDirection(cam.matrixWorldInverse)
    if(source.z<-.01 && air.daylight>0){
      const x=-.5*p[0]/source.z,y=-.5*p[5]/source.z
      solar.value.set(.5+x*source.x,.5+y*source.y,x*.016,y*.016)
    }else solar.value.set(-1,-1,0,0)
    const level=meter.next(t)
    quad.material=meter.material
    renderer.setRenderTarget(level)
    renderer.render(screen,camera)
    uniforms.gain.value=level.texture
    uniforms.viewToWorld.value.setFromMatrix4(cam.matrixWorld)
    uniforms.sunDir.value.copy(sunDir).normalize()
    uniforms.airTint.value.copy(air.color)
    uniforms.sunTint.value.copy(air.sun)
    uniforms.density.value=air.density
    uniforms.farClip.value=cam.far
    uniforms.daylight.value=air.daylight
    rays.setup(size,cam,air.shadow,air.daylight,scene.userData.headlights,night)
    uniforms.beamPixel.value.set(1/rays.grid.width,1/rays.grid.height)
    quad.material=rays.material
    renderer.setRenderTarget(rays.grid)
    renderer.render(screen,camera)
    bloom.setSize(Math.ceil(size.x/4),Math.ceil(size.y/4))
    quad.material=blur
    renderer.setRenderTarget(bloom)
    renderer.render(screen,camera)
    quad.material=shader
    if(focus)aperture.begin(renderer,cam,focus)
    else{
      uniforms.optics.value.x=0
      renderer.setRenderTarget(null)
    }
    renderer.render(screen,camera)
    if(focus)aperture.finish(renderer,screen,quad,camera)
  }
}
