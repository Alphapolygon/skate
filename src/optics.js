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
  const grid=new T.WebGLRenderTarget(1,1,{depthBuffer:false,count:2})
  const stepCount=compact?18:36
  const uniforms={source:{value:film.texture},quality:{value:2},depthMap:{value:film.depthTexture},shadowMapSun:{value:null},
    toShadow:{value:new T.Matrix4()},toVehicle:{value:new T.Matrix4()},lamps:{value:new T.Vector4()},perspective,daylight:{value:0}}
  const material=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,vertexShader,
    fragmentShader:`
      #include <packing>
      uniform sampler2D depthMap,shadowMapSun,source;
      uniform int quality;
      layout(location=1) out vec4 bounce;
      uniform vec4 perspective;
      uniform mat4 toShadow,toVehicle;
      uniform vec4 lamps;
      uniform float daylight;
      varying vec2 coord;
      // A reduced-resolution fragment can fall exactly between two depth
      // texels. Pick one texel once and reconstruct its actual pixel centre.
      vec3 eyeAt(ivec2 cell){
        vec2 uv=(vec2(cell)+.5)/vec2(textureSize(depthMap,0));
        float z=perspective.w/(texelFetch(depthMap,cell,0).r*2.-1.+perspective.z);
        return vec3((uv*2.-1.)/perspective.xy,-1.)*z;
      }
      // Choose the nearer neighbour on each axis to avoid joining a
      // foreground silhouette to a tree or mountain behind it.
      vec3 tangentAt(vec3 p,ivec2 cell,ivec2 offset){
        vec3 a=p-eyeAt(cell-offset),b=eyeAt(cell+offset)-p;
        return abs(a.z)<abs(b.z)?a:b;
      }
      float occlusion(vec3 p,ivec2 cell,float jitter){
        bounce=vec4(0.);
        ivec2 size=textureSize(depthMap,0);
        // Keep both neighbours in bounds, even during a fullscreen resize.
        if(-p.z>38.||quality==0||any(lessThan(cell,ivec2(1)))||any(greaterThanEqual(cell,size-1)))return 0.;
        vec3 dx=tangentAt(p,cell,ivec2(1,0));
        vec3 dy=tangentAt(p,cell,ivec2(0,1));
        vec3 normal=normalize(cross(dx,dy));
        float r=clamp(-p.z*.16,.18,1.36);
        vec2 radius=.5*r*perspective.xy*vec2(size)/(-p.z);
        vec2 dir=vec2(cos(jitter*6.283),sin(jitter*6.283));
        float sum=0.;
        // Reuse the hemisphere samples for single-bounce diffuse colour.
        // Bound energy from lamps and the sun, and reject sky / hidden taps.
        vec3 transfer=vec3(0.);
        int count=quality==3?18:(quality==2?12:6);
        for(int i=0;i<count;i++){
          float f=(float(i)+.63)/float(count);
          ivec2 tap=cell+ivec2(round(radius*dir*f*(.32+.68*f)));
          tap=clamp(tap,ivec2(0),size-1);
          vec3 delta=eyeAt(tap)-p;
          float d2=dot(delta,delta)+.000001;
          float above=max(0.,(dot(delta,normal)-.004)*inversesqrt(d2)-.075);
          // Favour the small gaps under cuffs, tyres and verge stones.
          float w=above*max(0.,1.-d2/(r*r))*(1.+.42*(1.-smoothstep(.0,.027,d2)));
          sum+=w;
          if(quality>=2 && w>.001){
            vec3 c=texelFetch(source,tap,0).rgb;
            vec3 reflected=c/(vec3(1.)+c*.9);
            float luma=dot(reflected,vec3(.21,.72,.07));
            transfer+=w*max(vec3(0.),mix(vec3(luma),reflected,1.32));
          }
          dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
        }
        float gain=(1.-smoothstep(21.,38.,-p.z))/float(count);
        bounce=vec4(transfer*gain*8.15,1.);
        return min(.69,sum*3.27*gain);
      }
      // March only the visible slice of the paired headlight cones. Their
      // local frame includes body pitch, wheelbase and banking on bends.
      float headlights(vec3 p,float reach,float jitter){
        if(lamps.w<=.001 || reach<.45)return 0.;
        vec3 view=mat3(toVehicle)*normalize(p);
        vec3 origin=toVehicle[3].xyz+vec3(0.,-lamps.y,lamps.z);
        vec3 center=origin+vec3(0.,0.,8.);
        float nearest=clamp(-dot(center,view),0.,reach);
        vec3 miss=center+view*nearest;
        if(dot(miss,miss)>106.)return 0.;
        float start=max(0.,nearest-10.);
        float span=min(reach,nearest+10.)-start;
        float sum=0.;
        const int slices=${compact?10:17};
        for(int i=0;i<slices;i++){
          vec3 q=origin+view*(start+(float(i)+jitter)*span/float(slices));
          float d=clamp(-q.z,0.,18.);
          vec2 offset=vec2(abs(q.x)-lamps.x,q.y+d*.073);
          vec2 r=offset/(vec2(.19,.13)+vec2(.235,.108)*d);
          float scatter=1.-smoothstep(.04,1.3,dot(r,r));
          sum+=scatter*smoothstep(0.,.26,d)*(1.-smoothstep(8.,18.,d))/(1.+.022*d*d);
        }
        float phase=.17+.83*pow(max(0.,view.z),6.);
        return min(1.,sum*(span/float(slices))*.19*phase*lamps.w);
      }
      void main(){
        ivec2 size=textureSize(depthMap,0);
        ivec2 cell=clamp(ivec2(coord*vec2(size)),ivec2(0),size-1);
        vec3 p=eyeAt(cell);
        float reach=min(length(p),44.);
        float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
        float ao=occlusion(p,cell,jitter);
        float car=headlights(p,reach,jitter);
        float z=sqrt(reach/44.);
        if(daylight<=0.||reach<1.){
          gl_FragColor=vec4(0.,z,car,ao);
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
        gl_FragColor=vec4(max(0.,light-.14*weight)/float(steps),z,car,ao);
      }`
  })
  const scales=[5,4,compact?3:2.5,2]
  return {material,grid,setup(size,camera,shadow,daylight,vehicle,night,quality){
    uniforms.quality.value=quality
    uniforms.lamps.value.w=0
    if(vehicle){
      const {car,body,gap}=vehicle
      uniforms.toVehicle.value.copy(body.matrixWorld).invert().multiply(camera.matrixWorld)
      uniforms.lamps.value.set(car.lift?.905:.74,car.lift?1.72:1,car.half+.11,
        night*(1-T.MathUtils.smoothstep(Math.abs(gap),21,33)))
    }
    uniforms.daylight.value=daylight
    const downsample=scales[quality]
    grid.setSize(Math.ceil(size.x/downsample),Math.ceil(size.y/downsample))
    uniforms.shadowMapSun.value=shadow.map.texture
    uniforms.toShadow.value.multiplyMatrices(shadow.matrix,camera.matrixWorld)
  }}
}

// Read the low-resolution scattering field with a depth-aware filter. Near
// silhouettes must stay solid even if the next pixel sees open sky.
export const scatterGLSL=`
  uniform sampler2D beams,bounceMap;
  uniform bool hasBounce;
  uniform float mist;
  uniform float daylight;
  uniform vec2 beamPixel;
  float phaseHG(float mu,float g){
    float g2=g*g;
    return (1.-g2)/(12.56637*pow(max(1.+g2-2.*g*mu,1e-6),1.5));
  }
  vec3 lightField(vec2 uv,vec3 eye,vec3 base){
    float reach=min(length(eye),44.)/44.;
    vec2 totals=vec2(0.);
    vec3 fill=vec3(0.);
    float norm=0.,ao=0.,weight=0.,fillWeight=0.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec2 offset=vec2(float(x),float(y));
      vec4 field=textureLod(beams,uv+offset*beamPixel,0.);
      float dz=abs(field.g*field.g-reach);
      float spatial=1./(1.+dot(offset,offset));
      float a=spatial*(1.-smoothstep(.002,.007+.065*reach,dz));
      ao+=a*field.a;
      if(hasBounce && (x==0||y==0)){
        fill+=a*textureLod(bounceMap,uv+offset*beamPixel,0.).rgb;
        fillWeight+=a;
      }
      weight+=a;
      float w=spatial*(1.-smoothstep(.025,.16,dz));
      // Behind the scattering volume, sky and distant foliage share
      // the same foreground beam. Keep tiny gaps in pine boughs lit.
      w=max(w,spatial*smoothstep(.35,.68,min(reach,field.g*field.g)));
      totals+=field.rb*w;
      norm+=w;
    }
    base*=1.-ao/max(.35,weight);
    if(hasBounce)base+=fill*min(vec3(.45),sqrt(max(base,0.))+.019)*.41/max(.5,fillWeight);
    base+=vec3(.34,.284,.196)*totals.y/max(.16,norm);
    if(daylight<=0. || mist<=0. || -eye.z<.85)return base;
    float mu=dot(normalize(viewToWorld*eye),sunDir);
    float phase=.32+min(5.2,phaseHG(mu,.63)*10.5);
    float lit=totals.x/max(norm,.16);
    // Let long sunlit gaps fall away into the existing valley haze.
    float falloff=1.-.33*smoothstep(29.,94.,length(eye));
    return base+sunTint*daylight*mist*phase*lit*reach*falloff*.154;
  }`

// A tiny ping-pong buffer keeps the camera's exposure on the GPU. Meter the
// centre of the frame in log space so flashes through a branch or a nearby
// headlight cannot drive the whole picture black.
export function lightMeter(film,hdr,solar){
  const targets=Array.from({length:2},()=>new T.WebGLRenderTarget(1,1,{
    type:hdr?T.HalfFloatType:T.UnsignedByteType,depthBuffer:false
  }))
  const uniforms={frame:{value:film.texture},depth:{value:film.depthTexture},solar,previous:{value:null},elapsed:{value:0},daylight:{value:0}}
  const material=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,vertexShader,
    fragmentShader:`
      uniform sampler2D frame,previous,depth;
      uniform vec4 solar;
      uniform float elapsed,daylight;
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
        // Weight the road ahead. Blend in a bounded arithmetic mean so
        // emerging sunlight can pull exposure down even under a dark canopy.
        float sum=0.,weight=0.,linear=0.,castTotal=0.,neutral=0.;
        for(int j=0;j<12;j++)for(int i=0;i<20;i++){
          vec2 uv=(vec2(i,j)+.5)/vec2(20.,12.);
          vec2 d=uv-vec2(.5,.53);
          float w=1./(1.+12.*dot(d,d));
          vec3 color=textureLod(frame,uv,0.).rgb;
          float luma=clamp(dot(color,vec3(.2126,.7152,.0722)),.014,.95);
          // Grey-world estimate from midtones. Keep coloured jackets,
          // tail lamps and clipped sky from steering the white point.
          float high=max(color.r,max(color.g,color.b));
          float chroma=(high-min(color.r,min(color.g,color.b)))/max(.03,high);
          float trust=w*(1.-smoothstep(.2,.62,chroma))*smoothstep(.03,.16,luma)*(1.-smoothstep(.66,.91,luma));
          castTotal+=trust*(color.b-color.r)/luma;
          neutral+=trust;
          sum+=w*log2(luma);
          linear+=w*luma;
          weight+=w;
        }
        float mean=sum/weight;
        float key=mix(mean,log2(linear/weight),.24);
        float nightTarget=clamp(.48-.38*(mean+2.87),0.,1.);
        float target=mix(nightTarget,clamp(.42-.28*(key+3.34),.06,1.),daylight);
        vec4 history=texture2D(previous,vec2(.5));
        float white=.5+clamp(1.35*castTotal/max(neutral,4.),-.5,.5);
        float balance=mix(history.a,white,1.-exp(-elapsed*2.7));
        float old=history.r;
        // Exponential response in stops. Daylight settles 90% of a step
        // in ~85 ms closing the iris, ~130 ms opening it in shade.
        float rate=target<old?mix(6.6,27.,daylight):mix(2.55,18.,daylight);
        float gain=mix(old,target,1.-exp(-elapsed*rate));
        float disc=visibility();
        // Ease in over several frames, but cover the lens immediately at a cut.
        float glare=min(disc,mix(history.g,disc,1.-exp(-elapsed*24.)));
        // Flag short overexposure on exits, using the exposure error
        // rather than scripted distances or a timed white flash.
        // Ignore small deviations from needles and road texture.
        float lag=max(0.,gain-target-.018);
        float iris=smoothstep(.45,.82,gain+.28*glare+1.85*lag);
        gl_FragColor=vec4(gain,glare,iris,balance);
      }`
  })
  let last,index=0
  return {material,next(t,daylight,cut){
    uniforms.daylight.value=daylight
    const dt=t-last
    uniforms.elapsed.value=cut||last===undefined||dt<0||dt>.2?6:dt
    last=t
    uniforms.previous.value=targets[index].texture
    index=1-index
    return targets[index]
  }}
}
