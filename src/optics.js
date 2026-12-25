import * as T from '../vendor/three.module.min.js'

const vertexShader=`
  varying vec2 coord;
  void main(){
    coord=uv;
    gl_Position=vec4(position.xy,0.,1.);
  }`

// Integrate light in the actual air between the eye and the first visible
// surface. The light's shadow projection already includes cutout pine boughs,
// moving cars and the rider, including casters outside the camera frustum.
export function shafts(film,perspective,compact){
  const grid=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
  const stepCount=compact?18:36
  const uniforms={depthMap:{value:film.depthTexture},shadowMapSun:{value:null},
    toShadow:{value:new T.Matrix4()},perspective,daylight:{value:0}}
  const material=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,vertexShader,
    fragmentShader:`
      #include <packing>
      uniform sampler2D depthMap,shadowMapSun;
      uniform vec4 perspective;
      uniform mat4 toShadow;
      uniform float daylight;
      varying vec2 coord;
      vec3 eyeAt(vec2 uv){
        float z=perspective.w/(textureLod(depthMap,uv,0.).r*2.-1.+perspective.z);
        return vec3((uv*2.-1.)/perspective.xy,-1.)*z;
      }
      // Choose the nearer neighbour on each axis to avoid joining a
      // foreground silhouette to a tree or mountain behind it.
      vec3 tangentAt(vec3 p,vec2 offset){
        vec3 a=p-eyeAt(coord-offset),b=eyeAt(coord+offset)-p;
        return abs(a.z)<abs(b.z)?a:b;
      }
      float occlusion(vec3 p,float jitter){
        if(-p.z>29.)return 0.;
        vec2 pixel=1./vec2(textureSize(depthMap,0));
        vec3 dx=tangentAt(p,vec2(pixel.x,0.));
        vec3 dy=tangentAt(p,vec2(0.,pixel.y));
        vec3 normal=normalize(cross(dx,dy));
        float r=clamp(-p.z*.14,.16,1.15);
        vec2 uvRadius=.5*r*perspective.xy/(-p.z);
        vec2 dir=vec2(cos(jitter*6.283),sin(jitter*6.283));
        float sum=0.;
        const int count=${compact?6:12};
        for(int i=0;i<count;i++){
          float f=(float(i)+.63)/float(count);
          vec3 delta=eyeAt(coord+uvRadius*dir*f)-p;
          float d2=dot(delta,delta)+.000001;
          float above=max(0.,(dot(delta,normal)-.004)*inversesqrt(d2)-.075);
          sum+=above*max(0.,1.-d2/(r*r));
          dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
        }
        return min(.58,sum*(2.9/float(count)))*(1.-smoothstep(17.,29.,-p.z));
      }
      void main(){
        vec3 p=eyeAt(coord);
        float reach=min(length(p),44.);
        float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
        float ao=occlusion(p,jitter);
        float z=sqrt(reach/44.);
        if(daylight<=0.||reach<1.){
          gl_FragColor=vec4(0.,z,0.,ao);
          return;
        }
        vec3 start=toShadow[3].xyz;
        vec3 span=mat3(toShadow)*normalize(p)*reach;
        // A stationary sub-step offset breaks up parallel slices without
        // making the shafts flicker when the game is paused.
        float light=0.,weight=0.;
        const int steps=${stepCount};
        for(int i=0;i<steps;i++){
          float t=(float(i)+jitter)/float(steps);
          vec3 q=start+t*span;
          float edge=max(abs(q.x-.5),abs(q.y-.5));
          float occluder=unpackRGBAToDepth(textureLod(shadowMapSun,q.xy,0.));
          float w=exp(-.044*t*reach);
          w*=1.-smoothstep(.45,.5,edge);
          light+=w*step(q.z-.00015,occluder);
          weight+=w;
        }
        gl_FragColor=vec4(light/float(steps),z,weight/float(steps),ao);
      }`
  })
  const downsample=compact?4:3
  return {material,grid,setup(size,camera,shadow,daylight){
    uniforms.daylight.value=daylight
    grid.setSize(Math.ceil(size.x/downsample),Math.ceil(size.y/downsample))
    uniforms.shadowMapSun.value=shadow.map.texture
    uniforms.toShadow.value.multiplyMatrices(shadow.matrix,camera.matrixWorld)
  }}
}

// Read the low-resolution scattering field with a depth-aware filter. Near
// silhouettes must stay solid even if the next pixel sees open sky.
export const scatterGLSL=`
  uniform sampler2D beams;
  uniform float daylight;
  uniform vec2 beamPixel;
  float phaseHG(float mu,float g){
    float g2=g*g;
    return (1.-g2)/(12.56637*pow(max(1.+g2-2.*g*mu,1e-6),1.5));
  }
  vec3 lightField(vec2 uv,vec3 eye,vec3 base){
    float reach=min(length(eye),44.)/44.;
    vec2 totals=vec2(0.);
    float norm=0.,ao=0.,weight=0.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec2 offset=vec2(float(x),float(y));
      vec4 field=textureLod(beams,uv+offset*beamPixel,0.);
      float dz=abs(field.g*field.g-reach);
      float spatial=1./(1.+dot(offset,offset));
      float a=spatial*(1.-smoothstep(.002,.007+.065*reach,dz));
      ao+=a*field.a;
      weight+=a;
      float w=spatial*(1.-smoothstep(.025,.16,dz));
      totals+=field.rb*w;
      norm+=w;
    }
    base*=1.-ao/max(.35,weight);
    if(daylight<=0. || -eye.z<.85)return base;
    float mu=dot(normalize(viewToWorld*eye),sunDir);
    float phase=.32+min(5.2,phaseHG(mu,.63)*10.5);
    float lit=max(0.,totals.x-.14*totals.y)/max(norm,.16);
    // Let long sunlit gaps fall away into the existing valley haze.
    float falloff=1.-.33*smoothstep(29.,94.,length(eye));
    return base+sunTint*daylight*phase*lit*reach*falloff*.154;
  }`

// A tiny ping-pong buffer keeps the camera's exposure on the GPU. Meter the
// centre of the frame in log space so flashes through a branch or a nearby
// headlight cannot drive the whole picture black.
export function lightMeter(film,hdr,solar){
  const targets=Array.from({length:2},()=>new T.WebGLRenderTarget(1,1,{
    type:hdr?T.HalfFloatType:T.UnsignedByteType,depthBuffer:false
  }))
  const uniforms={frame:{value:film.texture},depth:{value:film.depthTexture},solar,previous:{value:null},elapsed:{value:0}}
  const material=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,vertexShader,
    fragmentShader:`
      uniform sampler2D frame,previous,depth;
      uniform vec4 solar;
      uniform float elapsed;
      // Meter the apparent disc once, not once per screen pixel. Only
      // clear sky reaches the far plane. Foliage and ridges occlude glare.
      float visibility(){
        vec2 edge=abs(solar.xy-.5);
        if(max(edge.x,edge.y)>.5)return 0.;
        float light=0.;
        for(int i=0;i<24;i++){
          float a=float(i)*2.39996;
          vec2 offset=vec2(cos(a),sin(a))*sqrt((float(i)+.5)/24.);
          vec2 point=solar.xy+offset*solar.zw;
          light+=step(.999999,textureLod(depth,point,0.).r);
        }
        return light/24.*(1.-smoothstep(.46,.5,max(edge.x,edge.y)));
      }
      void main(){
        float sum=0.,weight=0.;
        for(int j=0;j<9;j++)for(int i=0;i<15;i++){
          vec2 uv=(vec2(i,j)+.5)/vec2(15.,9.);
          vec2 d=uv-vec2(.5,.53);
          float w=1./(1.+12.*dot(d,d));
          vec3 color=textureLod(frame,uv,0.).rgb;
          sum+=w*log2(clamp(dot(color,vec3(.2126,.7152,.0722)),.014,.95));
          weight+=w;
        }
        float target=clamp(.48-.38*(sum/weight+2.87),0.,1.);
        vec2 history=texture2D(previous,vec2(.5)).rg;
        float old=history.r;
        float rate=target<old?5.5:2.1;
        float gain=mix(old,target,1.-exp(-elapsed*rate));
        float disc=visibility();
        // Ease in over several frames, but cover the lens immediately at a cut.
        float glare=min(disc,mix(history.g,disc,1.-exp(-elapsed*24.)));
        gl_FragColor=vec4(gain,glare,0.,1.);
      }`
  })
  let last,index=0
  return {material,next(t){
    const dt=t-last
    uniforms.elapsed.value=last===undefined||dt<0||dt>.5?6:dt
    last=t
    uniforms.previous.value=targets[index].texture
    index=1-index
    return targets[index]
  }}
}
