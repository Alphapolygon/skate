import * as T from '../vendor/three.module.min.js'

// Keep the HUD sharp. Only the linear scene passes through the camera shader.
export function lens(renderer){
  const film=new T.WebGLRenderTarget(1,1,{samples:2})
  const screen=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const size=new T.Vector2()
  const uniforms={rush:{value:0},frame:{value:film.texture},resolution:{value:size},speed:{value:0},
    exposure:{value:1},seed:{value:0},night:{value:0}}
  const shader=new T.ShaderMaterial({uniforms,depthWrite:false,depthTest:false,
    vertexShader:`
      varying vec2 coord;
      void main(){
        coord=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`
      uniform sampler2D frame;
      uniform vec2 resolution;
      uniform float speed, exposure, seed, night, rush;
      varying vec2 coord;
      vec3 filmGrain(vec3 col,float amount,float n){
        return col+amount*sqrt(max(col,0.0))*n;
      }
      void main(){
        vec2 d=coord*2.-1.;
        float edge=dot(d,d)*.5;
        vec2 uv=coord-d*edge*.009;
        // Very short radial streaks and a sub-pixel color fringe at the edge.
        // A short air wake travels down the side that cleared the vehicle.
        float flank=smoothstep(.04,1.,d.x*sign(rush));
        float wake=flank*abs(rush);
        vec2 streak=d*edge*(speed*.009+wake*.082);
        vec2 shift=d*edge*(.85+wake*7.)/resolution;
        vec3 col=texture2D(frame,uv).rgb*.44;
        col+=texture2D(frame,uv-streak*.42).rgb*.23;
        col+=texture2D(frame,uv-streak*.76).rgb*.18;
        col+=texture2D(frame,uv-streak).rgb*.15;
        col.rb+=.38*(vec2(texture2D(frame,uv+shift).r,texture2D(frame,uv-shift).b)-texture2D(frame,uv).rb);
        // Slightly cool overexposed highlights, with less contrast after dark.
        col*=exposure*(1.-edge*edge*.39);
        col*=mix(vec3(1.),vec3(.99,1.04,1.12),smoothstep(.15,.83,col.g));
        if(wake>0.){
          float line=atan(d.y,abs(d.x))*46.;
          float threads=pow(max(0.,sin(line)*cos(line*.37)),6.);
          col+=wake*vec3(.69,.88,1.)*(.105+.60*threads)*smoothstep(.15,.95,edge);
        }
        col=pow(max(col,0.),vec3(mix(1.11,.96,night)));
        float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))+seed))-.5;
        col=filmGrain(col,.045,noise);
        gl_FragColor=vec4(max(col,0.)+vec3(.002,.003,.006),1.);
        #include <colorspace_fragment>
      }`
  })
  screen.add(new T.Mesh(new T.PlaneGeometry(2,2),shader))
  return (scene,cam,t,speed,night,still,rush)=>{
    renderer.getDrawingBufferSize(size)
    film.setSize(size.x,size.y)
    uniforms.rush.value=rush
    uniforms.speed.value=speed
    uniforms.seed.value=still?0:(Math.floor(t*30)*.618)%1
    uniforms.night.value=night
    uniforms.exposure.value=T.MathUtils.lerp(1.54+(still?0:.11*Math.sin(t*1.8)),1.08,night)
    renderer.setRenderTarget(film)
    renderer.render(scene,cam)
    renderer.setRenderTarget(null)
    renderer.render(screen,camera)
  }
}
