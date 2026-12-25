import * as T from '../vendor/three.module.min.js'

// Thin-lens circle of confusion, in pixels at the far limit. Distances
// come from the rider's plane perpendicular to the lens, in metres.
export function aperture(fov,height,focus,compact){
  const sensor=.036
  const focal=sensor*.5/Math.tan(fov*Math.PI/360)
  const stop=compact?1.52:1.24
  const pixels=height*focal*focal/(2*stop*sensor*Math.max(.2,focus-focal))
  const maxRadius=Math.min(compact?8:15,height*.014)
  return {far:Math.min(pixels,maxRadius),maxRadius}
}

const vertexShader=`
  varying vec2 coord;
  void main(){
    coord=uv;
    gl_Position=vec4(position.xy,0.,1.);
  }`

// Resolve the atmosphere and wet-road reflections before focusing them.
// Alpha stores a signed blur radius. Near and far colours are gathered
// separately at silhouettes, then a depth-aware upscale restores the
// in-focus rider from the full-size image.
export function aperturePass(hdr,compact,resolution,grade,seed,night){
  const frame=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:hdr?T.HalfFloatType:T.UnsignedByteType})
  const soft=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:frame.texture.type})
  const optics={value:new T.Vector4()},pan={value:new T.Vector2()}
  const uniforms={resolution,optics,pan,source:{value:frame.texture}}
  const gather=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,vertexShader,
    fragmentShader:`
      uniform vec4 optics;
      uniform vec2 resolution,pan;
      uniform sampler2D source;
      varying vec2 coord;
      void main(){
        vec4 center=texture2D(source,coord);
        float coc=(center.a*2.-1.)*optics.w;
        float radius=abs(coc);
        if(radius<.34){gl_FragColor=center;return;}
        // A panning tripod tracks the board. Its shutter smears only the
        // defocused surroundings along the projected direction of travel.
        vec2 trail=pan*smoothstep(.35,2.4,radius);
        vec2 dir=vec2(1.,0.);
        vec3 sum=center.rgb;
        float total=1.;
        const int count=${compact?16:34};
        for(int i=0;i<count;i++){
          float f=(float(i)+.5)/float(count);
          vec2 offset=dir*sqrt(f)*radius+trail*(fract(float(i)*.75487766)-.5);
          vec4 tap=textureLod(source,coord+offset/resolution,0.);
          float sampleRadius=(tap.a*2.-1.)*optics.w*sign(coc);
          float w=smoothstep(.03,.81,sampleRadius/max(radius,.3));
          // Retain small, bright bokeh discs without allowing a headlight
          // to overexpose a whole neighbourhood.
          w*=1.+.62*smoothstep(.75,2.8,max(tap.r,max(tap.g,tap.b)));
          sum+=tap.rgb*w;
          total+=w;
          dir=mat2(-.7373689,.6754903,-.6754903,-.7373689)*dir;
        }
        gl_FragColor=vec4(sum/total,center.a);
      }`
  })
  const composite=new T.ShaderMaterial({
    uniforms:{...uniforms,soft:{value:soft.texture},seed,night},depthTest:false,depthWrite:false,vertexShader,
    fragmentShader:`
      uniform sampler2D source,soft;
      uniform vec4 optics;
      uniform float seed,night;
      varying vec2 coord;
      ${grade}
      void main(){
        vec4 sharp=texture2D(source,coord);
        float coc=(sharp.a*2.-1.)*optics.w;
        vec3 col=sharp.rgb;
        float blur=smoothstep(.32,1.67,abs(coc));
        if(blur>0.){
          ivec2 size=textureSize(soft,0);
          vec2 pt=coord*vec2(size)-.5;
          vec2 f=fract(pt);
          vec3 sum=vec3(0.);
          float weight=0.;
          for(int y=0;y<2;y++)for(int x=0;x<2;x++){
            ivec2 delta=ivec2(x,y);
            vec4 tap=texelFetch(soft,clamp(ivec2(floor(pt))+delta,ivec2(0),size-1),0);
            float diff=abs(tap.a-sharp.a)*2.*optics.w;
            vec2 spatial=mix(1.-f,f,vec2(delta));
            float w=spatial.x*spatial.y/(1.+diff*diff*3.);
            sum+=w*tap.rgb;
            weight+=w;
          }
          col=mix(col,sum/max(.0001,weight),blur*smoothstep(.0,.08,weight));
        }
        gl_FragColor=vec4(finishFilm(col,night,seed),1.);
        #include <colorspace_fragment>
      }`
  })
  return {optics,
    begin(renderer,camera,focus){
      const size=resolution.value
      const {far,maxRadius}=aperture(camera.fov,size.y,focus.depth,compact)
      optics.value.set(focus.depth,focus.band,far,maxRadius)
      pan.value.copy(focus.pan).multiplyScalar(size.y).clampLength(0,maxRadius*1.65)
      frame.setSize(size.x,size.y)
      soft.setSize(Math.ceil(size.x/2),Math.ceil(size.y/2))
      renderer.setRenderTarget(frame)
    },
    finish(renderer,screen,quad,camera){
      quad.material=gather
      renderer.setRenderTarget(soft)
      renderer.render(screen,camera)
      quad.material=composite
      renderer.setRenderTarget(null)
      renderer.render(screen,camera)
    }
  }
}
