import * as T from '../vendor/three.module.min.js'
import {course,point} from './road.js'

// Only the hillside, sky and lights occupy layer 2. A raw cube sampler
// avoids regenerating specular mip chains or reflecting the wearer.
export const localSky={value:null},reflectionStrength={value:0}
export function reflections(renderer,scene){
  const target=new T.WebGLCubeRenderTarget(80,{generateMipmaps:false,minFilter:T.LinearFilter})
  const probe=new T.CubeCamera(.23,300,target)
  probe.coordinateSystem=renderer.coordinateSystem
  probe.updateCoordinateSystem()
  probe.layers.set(2)
  localSky.value=target.texture
  const order=[5,0,4,1,2,3]
  let last,face=0,track
  return (s,t,quality,nearGlass)=>{
    if(quality<2 || !scene.userData.air.shadow.map){
      reflectionStrength.value=0
      last=undefined
      return
    }
    const reset=last===undefined || track!==course || t<last || t-last>.16
    // The helmet view hides the visor. Refresh the environment less often
    // while no car is close enough to show the reflected landscape.
    const hz=nearGlass?(quality===3?115:48):14
    if(!reset && t-last<1/hz)return
    const old=renderer.getRenderTarget()
    const auto=renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate=false
    track=course
    last=t
    probe.position.fromArray(point(s,0,1.22))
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

export function clearcoat(shader,amount){
  Object.assign(shader.uniforms,{localSky,reflectionStrength,coatWeight:{value:amount}})
  shader.fragmentShader='uniform samplerCube localSky; uniform float reflectionStrength,coatWeight;\n'+shader.fragmentShader
    .replace('#include <opaque_fragment>',`
      if(reflectionStrength>0.){
        vec3 V=normalize(vViewPosition);
        vec3 r=inverseTransformDirection(reflect(-V,normal),viewMatrix);
        vec3 reflected=textureCube(localSky,r).rgb;
        float grazing=pow(1.-clamp(dot(V,normal),0.,1.),3.);
        outgoingLight=mix(outgoingLight,reflected,coatWeight*(.56+.86*grazing));
      }
      #include <opaque_fragment>`)
}
