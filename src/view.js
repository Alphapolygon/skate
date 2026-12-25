import * as T from '../vendor/three.module.min.js'
import {point,bend,clamp,mix} from './ride.js'
import {reflections} from './reflections.js'
import {vehicles} from './vehicles.js'
import {lens} from './lens.js'
import {mobileBudget} from './budget.js'
import {shot} from './replay.js'
import {cloth} from './apparel.js'
import {breeze,windWake} from './woods.js'
import {hill} from './hill.js'
import {ghost} from './ghost.js'
import {rider} from './rider.js'
import {drift,rainfall,birds} from './drift.js'
import {wheelSpray} from './spray.js'
import {waterDepth} from './water.js'
import {seam,rainExposure} from './landmarks.js'
import {motion,spray,dust} from './motion.js'
import {slides} from './slides.js'
import {tumble} from './crash.js'

export function view(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(60,1,.065,300)
  // Update visible roots once, before both the environment probe and film.
  // Three otherwise walks even hidden riders and the full course per face.
  scene.matrixWorldAutoUpdate=false
  const capture=lens(renderer)
  const scuffs=slides(scene)
  const update=hill(scene,renderer.extensions.has('EXT_color_buffer_float'),scuffs)
  const traffic=vehicles(scene)
  const probe=reflections(renderer,scene)
  const pip=rider(scene,false),kit=rider(scene,true)
  const shadow=ghost(scene)
  const mount=new T.Vector3()
  const focus={depth:0,band:0,pan:new T.Vector2()}
  const helmetPosition=new T.Vector3(),center=new T.Vector3(),direction=new T.Vector3()
  let impact,simulateFall
  const effects=new T.Group()
  const animate=motion(cam,effects)
  const scatter=spray(scene)
  const air=drift(scene,renderer),flock=birds(scene)
  const rain=rainfall(scene)
  const tracks=dust(scene)
  const wake=wheelSpray(scene)
  scene.add(cam)
  const lamp=new T.SpotLight(0xffe6bf,0,29,.54,.75,1.15)
  scene.add(lamp,lamp.target)
  scene.traverse(obj=>{if(obj.isLight)obj.layers.enable(2)})
  const mobile=matchMedia('(pointer:coarse)').matches
  const budget=mobileBudget()
  let quality=2,scale=1,shadowTime,shadowS,shadowHour,shadowWeather
  function resize(){
    cam.aspect=innerWidth/innerHeight
    const limit=Math.sqrt([920000,1560000,2550000,4100000][quality]/(innerWidth*innerHeight))
    const density=Math.min(devicePixelRatio,[1,1.25,1.6,2][quality],limit)
    // Round the ratio before Three floors both pixel dimensions (1.25 × .72).
    renderer.setDrawingBufferSize(innerWidth,innerHeight,Math.round(density*scale*1e6)/1e6)
  }
  window.addEventListener('resize',resize)
  resize()
  return function draw({mode,r,time,elapsed,opts,hour,weather='Clear',verges,pass,rival,frames,rate=1}){
    const adaptive=mobile && opts.quality===1
    const ratio=adaptive?budget(mode==='ride'?elapsed:0):1
    const next=mode==='ride'||mode==='pause'?ratio:1
    if(opts.quality!==quality || next!==scale){
      quality=opts.quality
      scale=next
      resize()
    }
    breeze.value=opts.calm?0:time
    const menu=mode==='menu',prepare=mode==='prepare'
    const p=r.p,s=p.s
    const impacts=(r.falls||0)-(r.crash?.age<.17 ? 1 : 0)
    const wear=clamp(impacts*.62,0,1)
    cloth.value.set(time,opts.calm||r.crash?0:clamp(p.v/31,0,1),wear)
    const nearby=traffic.place(r,opts.calm?0:rate,mobile && quality<=1 && mode!=='replay')
    if(impact?.start!==r.crash?.start || (r.crash && r.crash.age<impact.age)){
      simulateFall=r.crash?tumble(r.crash,r):null
    }
    impact=r.crash
    const fall=impact?simulateFall(impact.age):null
    const trackside=mode==='replay' && opts.camera==='Trackside'
    const helmet=!menu && !fall && opts.camera==='Helmet'
    const player=opts.rider==='Kit'?kit:pip
    pip.pose(player===pip?p:null,time,fall)
    kit.pose(player===kit?p:null,time,fall)
    player.head.visible=!helmet
    const base=player.base.position
    windWake.value.set(base.x,base.y,base.z,opts.calm||fall||menu?0:clamp(p.v/31,0,1))
    shadow(fall?null:rival,p,nearby)
    lamp.position.fromArray(point(s+.22,p.x,1.32))
    lamp.target.position.fromArray(point(s+9,p.x*.8+p.lean*.42,.26))
    let from,to,roll=0,fixed=false
    const vertical=cam.aspect<.82
    if(menu){
      const pan=opts.calm?0:Math.sin(time*.4)
      cam.fov=vertical?67:52
      from=point(vertical?-2.65:-2.01,-1.46+.055*pan,1.0+.03*pan)
      to=point(3,vertical?1.45:.22,vertical?1.89:.52)
      roll=-.042
    }else if(fall){
      const {hip}=fall, focus=s-hip.z, t=impact.age
      const kick=opts.calm?0:Math.exp(-4*t)
      const side=fall.side
      cam.fov=(vertical?83:59)+kick*12
      from=impact.vehicle==null?point(focus-3.1,-side*1.15,1.48+kick*.43):
        point(focus-4.1,-side*2.52,2.38+kick*.43)
      to=point(focus,hip.x*.78,.47+hip.y*.53)
      roll=side*(kick*.18+(opts.calm?0:.045*Math.sin(t*2.7)))
      lamp.position.fromArray(point(focus-3,0,3))
      lamp.target.position.fromArray(point(focus+1,hip.x,.38))
    }else if(trackside){
      const cut=shot(p,cam.aspect,opts.calm,verges,pass)
      fixed=cut.fixed
      cam.fov=cut.fov
      from=cut.from
      to=cut.to
      if(fixed){
        // A little operator drift without moving the tripod or inheriting
        // a different camera history when scrubbing the same recording.
        const scale=Math.min(1,cam.fov/28)
        roll=.004*Math.sin(3.14*time)
        to[1]+=scale*(.024*Math.sin(4.7*time)+.01*Math.sin(11*time))
        cam.fov*=1+.004*Math.sin(5.2*time)
      }
    }else if(helmet){
      // Follow the top mount, but look along the road instead of inheriting
      // the head's full yaw during a quick left-to-right transition.
      const {curve}=bend(s),still=opts.calm
      const speed=clamp((p.v-9)/25,0,1)
      cam.fov=(vertical?91:72)+(still?5:10*speed)
      from=player.head.localToWorld(mount.set(0,.194-.027*p.tuck,.041-.068*p.tuck)).toArray()
      if(still)from=point(s-.61,p.x,.74)
      else{
        // Distance locks small road vibrations to the same patch on a
        // replay. Keep their amplitude below a pixel at cruise speed.
        const buzz=(Math.sin(s*3.1)+.46*Math.sin(s*5.61+1.3))*speed*(.65+.35*p.drag)
        from[1]+=.0034*buzz-.033*p.drag*speed
        const distance=seam(s)
        if(Number.isFinite(distance)){
          const axle=Math.min(Math.abs(distance+.35),Math.abs(distance-.55))
          from[1]+=.012*Math.exp(-axle*axle*16)
        }
      }
      to=point(s+8.5,p.x*.94+(still?0:p.lean*.34),.37+.1*p.tuck-(still?0:.34*p.drag*speed))
      roll=still?0:-curve*2.9-p.lean*.072
    }else{
      const high=opts.camera==='High chase',still=opts.calm
      const f=clamp((p.v-9)/25,0,1)
      cam.fov=(vertical?77:62)+(still?5:12*f)
      const gap=high?4.7:2.68
      const ahead=high?6.5:5.8
      const side=clamp(p.x*.87+(still?0:p.lean*.32),-2.27,2.27)
      from=point(s-gap,side,high?2.85:1.09+(still?0:.065*f-.18*p.tuck))
      to=point(s+ahead,p.x*.61,(high?.1:.34))
      roll=still?0:p.lean*.044+bend(s).curve*.78
    }
    if(!helmet && !fall && !menu && nearby && (!trackside || opts.calm)){
      // A low lens fits through the wheel gap. Blend the chase camera down
      // on approach and leave it low until the rear axle clears the lens.
      const {car,gap}=nearby
      if(car.lift && Math.abs(p.x-car.x)<1.76){
        const blend=
          (1-T.MathUtils.smoothstep(Math.abs(gap+2),6,17))*
          (1-T.MathUtils.smoothstep(Math.abs(p.x-car.x),.74,1.76))
        const low=point(s-2.85,car.x,.56),aim=point(s+1,p.x,.36)
        from=from.map((q,i)=>mix(q,low[i],blend))
        to=to.map((q,i)=>mix(q,aim[i],blend))
        cam.fov=mix(cam.fov,vertical?82:59,blend)
      }
    }
    const age=r.miss?r.time-r.miss.time:1
    let rush=0
    if(!trackside && !opts.calm && !menu && !fall && age>=0 && age<.46){
      const pulse=Math.min(1,age/.045)*(1-age/.46)**2
      rush=r.miss.side*r.miss.strength*pulse
      cam.fov+=Math.abs(rush)*7
      roll+=rush*.028*Math.cos(age*26)
    }
    const boost=opts.calm||fall||menu||trackside?0:p.boost||0
    if(!trackside)cam.fov+=boost*6
    cam.position.fromArray(from)
    cam.lookAt(...to);cam.rotateZ(roll)
    cam.updateProjectionMatrix()
    const wet=weather==='Rain'
    const light=update(s,hour,cam,nearby,player,fall,lamp,weather,mobile && quality<=1)
    // Upload checkpoint banners before the first one enters the frustum.
    if(prepare)scene.traverse(obj=>{
      if(obj.material?.isMeshBasicMaterial && obj.material.map?.isCanvasTexture){
        renderer.initTexture(obj.material.map)
      }
    })
    // Reuse only the weak cloud shadow or the stationary menu view.
    // Direct sunlight in a run, headlights and contacts still move every frame.
    const skyShadow=scene.userData.air.shadow
    const diffuse=mobile && quality<=1 && (menu || weather!=='Clear')
    const reuse=diffuse || (trackside && wet && quality===2)
    skyShadow.autoUpdate=!reuse
    skyShadow.needsUpdate=skyShadow.needsUpdate || !reuse || shadowTime==null ||
      hour!==shadowHour || weather!==shadowWeather || time<shadowTime ||
      time-shadowTime>(diffuse?.03:.016) || Math.abs(s-shadowS)>(diffuse?.66:.23)
    if(skyShadow.needsUpdate){
      shadowTime=reuse?time:null
      shadowS=s
      shadowHour=hour
      shadowWeather=weather
    }
    traffic.lights(cam,light,quality)
    lamp.intensity=light*(fall?29:39)
    air(s,time,cam,light,!opts.calm && !wet,player,nearby,menu?0:p.v)
    flock(frames,r,!opts.calm && !wet && !menu && light<.4,prepare)
    rain(s,time,menu||fall||fixed?0:p.v,light,wet && !opts.calm)
    if(effects.parent!==player.base)player.base.add(effects)
    animate(p,time,r.off,!fall && !opts.calm && (prepare||mode==='ride'||mode==='replay' && !trackside))
    const debris=opts.calm || impact?.vehicle!=null?null:impact
    scatter(s,prepare?{age:.22,v:p.v,side:1}:debris)
    const surface=scuffs.update(frames,r,opts.calm)
    if(surface){
      const outside=rainExposure(s)
      if(wet)surface.rain=outside
      surface.water=waterDepth(s,p.x,wet)*(wet?1:outside)
    }
    // The first residual pool can be just twelve metres from the line.
    // Upload the spray shader during the hidden warm-up frame.
    wake(prepare?[r]:frames,r,wet||prepare,light,prepare||(!opts.calm && !menu),fixed)
    tracks(player,p,r.time,cam,!menu && !prepare && !opts.calm,wet,nearby)
    if(trackside){
      cam.updateMatrixWorld()
      player.head.getWorldPosition(helmetPosition).applyMatrix4(cam.matrixWorldInverse)
      center.fromArray(fall?point(s-fall.hip.z,fall.hip.x,fall.hip.y):point(s,p.x,.29))
      center.applyMatrix4(cam.matrixWorldInverse)
      focus.depth=Math.max(.5,-mix(center.z,helmetPosition.z,.36))
      focus.band=Math.max(fall?.84:.58,Math.abs(helmetPosition.z+focus.depth)+.17)
      focus.pan.set(0,0)
      if(fixed){
        direction.fromArray(point(s+.5,p.x)).sub(mount.fromArray(point(s-.5,p.x)))
        direction.transformDirection(cam.matrixWorldInverse)
        const lag=clamp(direction.z*p.v*.023,-.54,.54)
        focus.depth=Math.max(.5,focus.depth+lag)
        focus.band=Math.max(focus.band,Math.abs(helmetPosition.z+focus.depth)+.12)
        focus.pan.set(direction.x,direction.y).multiplyScalar(
          Math.min(rate,1)*p.v*cam.projectionMatrix.elements[5]/(2*focus.depth*210))
      }
    }
    for(const root of scene.children){
      if(root.visible && root.matrixWorldAutoUpdate)root.updateMatrixWorld()
    }
    if(!prepare)probe(p,time,quality,helmet,nearby,hour)
    const onboard=!menu && !trackside && !fall
    const glass=wet && !opts.calm?{
      amount:rainExposure(s,true)*(onboard?1:.62),
      distance:onboard?s:0,speed:onboard?clamp(p.v/34,0,1):0,lean:onboard?p.lean:0
    }:null
    capture(scene,cam,time,opts.calm||trackside?0:clamp((p.v-11)/23,0,1),light,opts.calm,rush,boost,trackside?focus:null,prepare,quality,helmet,onboard?mode+opts.camera:null,glass)
    return surface
  }
}
