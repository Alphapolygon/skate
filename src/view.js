import * as T from '../vendor/three.module.min.js'
import {point,bend,clamp,sample} from './ride.js'
import {hill} from './hill.js'
import {rider} from './rider.js'
import {motion} from './motion.js'

export function view(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(60,1,.035,300)
  const update=hill(scene)
  const pip=rider(scene,false),kit=rider(scene,true)
  const effects=new T.Group()
  const animate=motion(cam,effects)
  scene.add(cam)
  const lamp=new T.PointLight(0xffdfae,0,20,1.3)
  scene.add(lamp)
  const tail=[]
  for(let i=0;i<34;i++){
    const m=new T.Mesh(new T.BoxGeometry(.115,.025,.32),new T.MeshBasicMaterial({color:0xe6ff60,transparent:true,opacity:.88-i*.022,depthWrite:false}))
    scene.add(m);tail.push(m)
  }
  function resize(){
    cam.aspect=innerWidth/innerHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.6,Math.sqrt(2550000/(innerWidth*innerHeight))))
    renderer.setSize(innerWidth,innerHeight,false)
  }
  window.addEventListener('resize',resize)
  resize()
  return function draw({mode,r,time,opts,film}){
    const menu=mode==='menu'
    let p=r.p,ghost=r.day?sample(r.day.frames,r.time):null
    let night=!!r.day
    if(film){
      p=film.p
      ghost=film.ghost
      night=film.night
    }
    const s=p.s
    pip.pose(ghost||(!night?p:null),time)
    kit.pose(night?p:null,time)
    lamp.intensity=night?26:0
    lamp.position.fromArray(point(s+3,p.x,2.1))
    tail.forEach((m,i)=>{
      m.visible=!!(night && ghost && !film?.solo)
      if(!m.visible)return
      const pose=sample(r.day.frames,(film?.clock??r.time)-i*.04)
      m.position.fromArray(point(pose.s,pose.x+.22*(i%2?1:-1),.072))
      m.rotation.y=-bend(pose.s).angle
    })
    let from,to,roll=0
    const vertical=cam.aspect<.82
    if(menu){
      const pan=opts.calm?0:Math.sin(time*.4)
      cam.fov=vertical?67:52
      from=point(vertical?-2.65:-2.01,-1.46+.055*pan,1.0+.03*pan)
      to=point(3,vertical?1.45:.22,vertical?1.89:.52)
      roll=-.042
    }else if(film){
      ;({from,to,roll=0}=film)
      cam.fov=film.fov||57
    }else{
      const high=opts.high,still=opts.calm
      const f=clamp((p.v-5)/8,0,1)
      cam.fov=(vertical?77:62)+(still?5:12*f)
      const gap=high?4.7:3.2
      const ahead=high?6.5:5.8
      const side=clamp(p.x*.87+(still?0:p.lean*.32),-2.27,2.27)
      from=point(s-gap,side,high?2.85:1.51+(still?0:.095*f-.28*p.tuck))
      to=point(s+ahead,p.x*.61,(high?.1:.34))
      roll=still?0:p.lean*.044+bend(s).curve*.78
    }
    cam.position.fromArray(from)
    cam.lookAt(...to);cam.rotateZ(roll)
    cam.updateProjectionMatrix()
    const board=night?kit.base:pip.base
    if(effects.parent!==board)board.add(effects)
    animate(p,time,r.off,night,!opts.calm && mode==='ride')
    update(s,night,cam)
    renderer.render(scene,cam)
  }
}

