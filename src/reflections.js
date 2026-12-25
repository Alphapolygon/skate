import * as T from '../vendor/three.module.min.js'
import {course,point,clamp} from './road.js'

// Only the hillside, sky and lights occupy layer 2. A raw cube sampler
// avoids regenerating specular mip chains or reflecting the wearer.
export const localSky={value:null},reflectionStrength={value:0}
export function reflections(renderer,scene){
  const target=new T.WebGLCubeRenderTarget(96,{generateMipmaps:false,minFilter:T.LinearFilter})
  const probe=new T.CubeCamera(.23,300,target)
  probe.coordinateSystem=renderer.coordinateSystem
  probe.updateCoordinateSystem()
  probe.layers.set(2)
  localSky.value=target.texture
  const order=[5,0,4,1,2,3]
  let last,face=0,track,lastCloud,lastHour
  return (p,t,quality,helmet,nearby,hour)=>{
    if(quality<2 || !scene.userData.air.shadow.map){
      reflectionStrength.value=0
      last=undefined
      return
    }
    const cloud=scene.userData.air.cloud
    const reset=last===undefined || track!==course || t<last || t-last>.16 ||
      cloud!==lastCloud || Math.abs(hour-lastHour)>.04
    // The helmet view hides the visor. Refresh the environment less often
    // while no car is close enough to show the reflected landscape.
    const hz=!helmet || nearby?(quality===3?115:56):14
    if(!reset && t-last<1/hz)return
    const old=renderer.getRenderTarget()
    const auto=renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate=false
    track=course
    last=t
    lastCloud=cloud
    lastHour=hour
    // Follow the racing line. In helmet view the car is the only visible
    // reflective subject, so move the probe towards its windows on approach.
    const blend=nearby?(helmet?.83:.34)*(1-T.MathUtils.smoothstep(Math.abs(nearby.gap),4,18)):0
    const x=p.x+blend*((nearby?.car.x??p.x)-p.x)
    const s=p.s+clamp(blend*(nearby?.gap??0),-6,6)
    probe.position.fromArray(point(s,x,.86+blend*(nearby?.car.lift?1.38:.57)))
    probe.updateMatrixWorld()
    // Refresh all directions on timeline jumps, then stagger the faces.
    try{
      for(let i=0;i<(reset?6:1);i++){
        const side=order[face++%6]
        renderer.setRenderTarget(target,side)
        renderer.render(scene,probe.children[side])
      }
      reflectionStrength.value=1
    }finally{
      renderer.setRenderTarget(old)
      renderer.shadowMap.autoUpdate=auto
    }
  }
}

// Filter across the reflection vector instead of blurring the glass
// and paint equally. The cube is refreshed one face at a time.
export const coatedLight=`
  vec3 scenery(vec3 ray,float spread){
    vec3 u=normalize(cross(ray,abs(ray.y)<.96?vec3(0.,1.,0.):vec3(1.,0.,0.)))*spread;
    vec3 v=cross(ray,u);
    return textureCube(localSky,ray).rgb*.4+.15*(
      textureCube(localSky,ray+u).rgb+textureCube(localSky,ray-u).rgb+
      textureCube(localSky,ray+v).rgb+textureCube(localSky,ray-v).rgb);
  }`

export function clearcoat(shader,amount){
  Object.assign(shader.uniforms,{localSky,reflectionStrength,coatWeight:{value:amount}})
  shader.fragmentShader='uniform samplerCube localSky; uniform float reflectionStrength,coatWeight;\n'+coatedLight+'\n'+shader.fragmentShader
    .replace('#include <opaque_fragment>',`
      if(reflectionStrength>0.){
        vec3 V=normalize(vViewPosition);
        vec3 r=inverseTransformDirection(reflect(-V,normal),viewMatrix);
        vec3 reflected=scenery(r,.006+roughnessFactor*roughnessFactor*.58);
        float grazing=pow(1.-clamp(dot(V,normal),0.,1.),3.);
        outgoingLight=mix(outgoingLight,reflected,coatWeight*(.47+1.25*grazing));
      }
      #include <opaque_fragment>`)
}
