import * as T from '../vendor/three.module.min.js'
import {rider} from './rider.js'

// A ghost has no physics body, shadow, dust, headlights or traffic.
// The depth buffer keeps it behind the real rider and scenery.
export function ghost(scene){
  let rig
  const fade={value:0}
  const material=new T.ShaderMaterial({
    transparent:true,depthTest:true,depthWrite:true,uniforms:{fade},
    vertexShader:`
      varying float rim;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        rim=1.-abs(dot(normalize(normalMatrix*normal),normalize(eye.xyz)));
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      uniform float fade;
      varying float rim;
      void main(){
        float edge=smoothstep(.22,.96,rim);
        vec3 color=mix(vec3(.015,.39,.62),vec3(.35,1.96,2.1),edge);
        gl_FragColor=vec4(color,fade*(.22+.48*edge));
      }`
  })
  return (pose,p,nearby)=>{
    if(rig)rig.base.visible=rig.deck.visible=false
    if(!pose||pose.crash)return
    const q=pose.p,gap=q.s-p.s
    if(gap<.65||gap>49)return
    const smooth=T.MathUtils.smoothstep
    let opacity=smooth(gap,.65,3.8)*(1-smooth(gap,32,49))
    // A previous run had different traffic. Fade when the two would
    // overlap so that the ghost cannot hide a moving car.
    if(nearby && Math.abs(nearby.car.x-q.x)<nearby.car.width+.76){
      opacity*=smooth(Math.abs(nearby.gap-gap)-nearby.car.half,0,3.7)
    }
    if(opacity<.02)return
    if(!rig){
      rig=rider(scene,false)
      for(const group of [rig.base,rig.deck])group.traverse(node=>{
        if(!node.isMesh)return
        node.material=material
        node.onBeforeRender=()=>{}
        node.castShadow=node.receiveShadow=false
        node.renderOrder=2
      })
    }
    fade.value=opacity
    rig.pose(q,pose.time,null)
  }
}
