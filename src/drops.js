import * as T from '../vendor/three.module.min.js'

// One small quad per bead, after focus and before the HTML instruments.
// Distance advances the wind-driven part of the motion, so a replay seek
// or a slow frame doesn't have to reconstruct a particle simulation.
export function lensDrops(screen,{frame,resolution,night,gain,daylight,adapt,skew,seed,rim},grade){
  const geometry=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
  geometry.instanceCount=52
  const flow={value:new T.Vector4()}
  const material=new T.ShaderMaterial({
    uniforms:{flow,frame,resolution,night,gain,daylight,adapt,skew,seed,rim},
    depthWrite:false,depthTest:false,transparent:true,
    vertexShader:`
      uniform vec4 flow;
      uniform vec2 resolution;
      varying vec4 local;
      varying vec4 bead;
      float random(float x){
        x=fract(x*.1031);
        x*=x+33.33;
        return fract(x*(x+x));
      }
      void main(){
        float id=float(gl_InstanceID)+1.;
        float clock=flow.x*(.16+.21*random(id))+random(id*4.32);
        float age=fract(clock);
        float k=id*19.73+floor(clock)*13.17;
        vec2 start=vec2(random(k),random(k+2.85))-.5;
        float size=pow(random(k*1.74),3.);
        float speed=flow.y;
        float slip=smoothstep(.22,1.,age)*(.045+.955*size);
        // Gravity at low speed gives way to outward air flow. The lean
        // nudges water downhill across the glass rather than moving the HUD.
        vec2 drift=start*speed*.25+vec2(-flow.z*.011,-.081+.114*speed);
        vec2 center=start+drift*slip;
        center.x+=.003*sin(12.*age+k)*slip;
        float clear=smoothstep(.14,.34,length(center*vec2(1.,1.4)));
        float fade=smoothstep(.0,.07,age)*(1.-smoothstep(.74,1.,age));
        float radius=(.0034+.0105*size)*min(resolution.x,resolution.y);
        float stretch=slip*(.32+speed*.76);
        vec2 axis=normalize(drift+vec2(.0001));
        vec2 q=position.xy*1.56;
        q.y-=.32*stretch*(1.-position.y);
        vec2 offset=vec2(axis.y,-axis.x)*q.x+axis*q.y*(1.+stretch*.42);
        gl_Position=vec4((center+offset*radius/resolution)*2.,0.,1.);
        local=vec4(q,stretch,random(k*3.1)-.5);
        bead=vec4(radius,flow.w*fade*clear,axis);
      }`,
    fragmentShader:`
      uniform sampler2D frame;
      uniform vec2 resolution;
      uniform float night,daylight,adapt,skew,seed,rim;
      uniform sampler2D gain;
      ${grade}
      varying vec4 local;
      varying vec4 bead;
      void main(){
        // A pinned bead has an uneven edge. Once it starts to move,
        // stretch a thin, fading tail back along its path.
        vec2 q=local.xy;
        float tail=max(0.,-q.y)*local.z;
        q.x+=local.w*(.22*q.y*q.y+.13*q.y);
        q.x*=1.+.33*tail;
        q.y/=(1.+.32*tail);
        float r=length(q);
        float cover=bead.y*(1.-smoothstep(.36,1.48,r))/(1.+tail);
        if(cover<.01)discard;
        vec2 n=vec2(bead.w,-bead.z)*q.x+bead.zw*q.y;
        // A curved meniscus refracts a soft, inverted patch of the scene.
        vec2 uv=gl_FragCoord.xy/resolution;
        vec2 d=uv*2.-1.;
        float edge=dot(d,d)*.5;
        uv-=d*edge*(.009+.007*rim);
        uv.x+=skew*d.y*(1.+.21*d.y);
        vec2 at=uv-n*bead.x*(3.2+1.9*r)/resolution;
        vec2 blur=vec2(1.7+bead.x*.74)/resolution;
        vec3 col=(texture2D(frame,at+blur).rgb+texture2D(frame,at-blur).rgb+
          texture2D(frame,at+vec2(blur.x,-blur.y)).rgb+texture2D(frame,at+vec2(-blur.x,blur.y)).rgb)*.25;
        // Use the metered scene and film curve of the main lens. A sky
        // reflection catches only the lower edge, with no painted outline.
        vec4 meter=texture2D(gain,vec2(.5));
        float exposure=mix(1.34,1.08,night)+adapt*(meter.r-.5)*mix(.81,.23,night);
        exposure=mix(exposure,1.43*exp2((meter.r-.42)*1.58),daylight*adapt);
        vec3 reflection=texture2D(frame,vec2(at.x,.86-.15*n.y)).rgb;
        col+=min(reflection,vec3(1.4))*.66*smoothstep(.04,.82,-n.y);
        col*=exposure*(1.-edge*edge*.39);
        col*=1.+vec3(.132,.012,-.11)*(meter.a-.5)*daylight*adapt;
        gl_FragColor=vec4(finishFilm(col,night,seed),cover*.54);
        #include <colorspace_fragment>
      }`
  })
  const drops=new T.Mesh(geometry,material)
  drops.frustumCulled=false
  drops.visible=false
  screen.add(drops)
  return (time,water)=>{
    drops.visible=!!water && water.amount>0
    if(drops.visible)flow.value.set(time+water.distance*.052,water.speed,water.lean,water.amount)
  }
}
