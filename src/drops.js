import * as T from '../vendor/three.module.min.js'

// One small quad per bead, after focus and before the HTML instruments.
// Distance advances the wind-driven part of the motion, so a replay seek
// or a slow frame doesn't have to reconstruct a particle simulation.
export function lensDrops(screen,frame,resolution,night){
  const geometry=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
  geometry.instanceCount=64
  const flow={value:new T.Vector4()}
  const material=new T.ShaderMaterial({
    uniforms:{flow,frame,resolution,night},
    depthWrite:false,depthTest:false,transparent:true,
    vertexShader:`
      uniform vec4 flow;
      uniform vec2 resolution;
      varying vec2 local;
      varying vec4 bead;
      float random(float x){
        x=fract(x*.1031);
        x*=x+33.33;
        return fract(x*(x+x));
      }
      void main(){
        float id=float(gl_InstanceID)+1.;
        float clock=flow.x*(.13+.23*random(id))+random(id*4.32);
        float age=fract(clock);
        float k=id*19.73+floor(clock)*13.17;
        vec2 start=vec2(random(k),random(k+2.85))-.5;
        float size=pow(random(k*1.74),3.);
        float speed=flow.y;
        float slip=smoothstep(.22,1.,age)*(.12+.88*size);
        // Gravity at low speed gives way to outward air flow. The lean
        // nudges water downhill across the glass rather than moving the HUD.
        vec2 drift=start*speed*.38+vec2(-flow.z*.027,-.091+.13*speed);
        vec2 center=start+drift*slip;
        center.x+=.003*sin(12.*age+k)*slip;
        float clear=smoothstep(.14,.34,length(center*vec2(1.,1.4)));
        float fade=smoothstep(.0,.07,age)*(1.-smoothstep(.74,1.,age));
        float radius=(.003+.013*size)*min(resolution.x,resolution.y);
        vec2 axis=normalize(drift+vec2(.0001));
        vec2 q=position.xy*1.35;
        vec2 offset=vec2(axis.y,-axis.x)*q.x+axis*q.y*(1.+slip*.47);
        gl_Position=vec4((center+offset*radius/resolution)*2.,0.,1.);
        local=q;
        bead=vec4(radius,flow.w*fade*clear,axis);
      }`,
    fragmentShader:`
      uniform sampler2D frame;
      uniform vec2 resolution;
      uniform float night;
      varying vec2 local;
      varying vec4 bead;
      void main(){
        vec2 q=local;
        q.x*=1.-.15*q.y;
        float r=length(q);
        float cover=bead.y*(1.-smoothstep(.72,1.22,r));
        if(cover<.01)discard;
        vec2 n=vec2(bead.w,-bead.z)*q.x+bead.zw*q.y;
        // A curved meniscus refracts a soft, inverted patch of the scene.
        vec2 at=(gl_FragCoord.xy-n*bead.x*(2.6+.7*r))/resolution;
        vec2 blur=vec2(1.+bead.x*.45)/resolution;
        vec3 col=(texture2D(frame,at+blur).rgb+texture2D(frame,at-blur).rgb+
          texture2D(frame,at+vec2(blur.x,-blur.y)).rgb+texture2D(frame,at+vec2(-blur.x,blur.y)).rgb)*.25;
        float rim=smoothstep(.48,.95,r);
        col=col/(.81+col)*(.96-.72*rim);
        vec2 spot=n-vec2(-.29,.53);
        float glint=exp(-19.*dot(spot,spot))+.24*rim*max(0.,-n.y);
        col+=vec3(.82,.92,1.)*glint*(.61-.37*night);
        gl_FragColor=vec4(col,cover*.57);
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
