import * as T from '../vendor/three.module.min.js'
import {clearcoat} from './reflections.js'
import {dimensions,vehiclePose} from './pose.js'
import {models,position} from './traffic.js'

const cube=new T.BoxGeometry()
const tire=new T.CylinderGeometry(1,1,1,24)
tire.rotateZ(Math.PI/2)
const trim=0x172025,steel=0x879293,glass=0x21394d,white=0xf5ebca
const matte=new T.MeshStandardMaterial({roughness:.48})
const luminous=new T.MeshBasicMaterial({color:new T.Color(3.2,2.4,1.8)})
const dummy=new T.Object3D()

// Subdivide only near the rim. Keeping the face centres flat preserves the
// blocky silhouettes but gives the clearcoat a continuous edge highlight.
function pressed(radius){
  const g=new T.BoxGeometry(1,1,1,5,5,5)
  const p=g.attributes.position,n=g.attributes.normal
  const center=new T.Vector3(),v=new T.Vector3()
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i)
    for(const axis of ['x','y','z']){
      const a=v[axis]
      v[axis]=Math.sign(a)*(.5-radius*(.5-Math.abs(a))*3.6)
    }
    center.copy(v).clampScalar(radius-.5,.5-radius)
    v.sub(center).normalize()
    n.setXYZ(i,v.x,v.y,v.z)
    v.multiplyScalar(radius).add(center)
    p.setXYZ(i,v.x,v.y,v.z)
  }
  return g
}
const mould=pressed(.095)
// A bowed windscreen and side glass catch the sky as the camera passes.
const curved=pressed(.072)
{
  const p=curved.attributes.position
  for(let i=0;i<p.count;i++){
    const y=p.getY(i)
    p.setX(i,p.getX(i)*(1-.11*y-.105*y*y))
    p.setZ(i,p.getZ(i)*(1-.04*y-.066*y*y))
  }
  curved.computeVertexNormals()
}
const paint=new T.MeshPhysicalMaterial({metalness:.28,roughness:.3,clearcoat:1,clearcoatRoughness:.14})
paint.onBeforeCompile=shader=>clearcoat(shader,.19)
const chrome=new T.MeshStandardMaterial({roughness:.24,metalness:.77})
const windows=new T.MeshPhysicalMaterial({metalness:.54,roughness:.09,clearcoat:1,clearcoatRoughness:.07})
// The laminated glass is darker near the roof and the lower seal.
windows.onBeforeCompile=shader=>{
  shader.vertexShader='varying float paneHeight;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\npaneHeight = position.y + 0.5;')
  shader.fragmentShader='varying float paneHeight;\n'+shader.fragmentShader.replace(
    '#include <opaque_fragment>',`
      outgoingLight *= .64+.36*smoothstep(.04,.77,paneHeight);
      outgoingLight += vec3(.12,.22,.29)*
        #ifdef USE_ENVMAP
          envMapIntensity*
        #else
          .21*
        #endif
        smoothstep(.16,.83,paneHeight)*(1.-smoothstep(.86,1.,paneHeight));
      #include <opaque_fragment>`)
  clearcoat(shader,.43)
}
const rubber=new T.MeshStandardMaterial({roughness:.88})


// Bake the body panels into one instanced draw per material. Wheels keep a
// separate local transform so the hubs turn at the vehicle's actual speed.
function parts(parent,geometry=cube,material=matte){
  const list=[]
  function add(color,x,y,z,w,h,d,pitch=0,roll=0){
    dummy.position.set(x,y,z)
    dummy.scale.set(w,h,d)
    dummy.rotation.set(pitch,0,roll)
    dummy.updateMatrix()
    list.push([dummy.matrix.clone(),new T.Color(color)])
  }
  function finish(){
    const mesh=new T.InstancedMesh(geometry,material,list.length)
    list.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)})
    mesh.castShadow=mesh.receiveShadow=material!==luminous
    parent.add(mesh)
    return mesh
  }
  return {add,finish}
}

// Integrate each spoke over the angle swept during a short shutter.
function rimMaterial(){
  const metal=new T.MeshStandardMaterial({color:steel,roughness:.29,metalness:.61})
  const sweep={value:0}
  metal.onBeforeCompile=shader=>{
    shader.uniforms.sweep=sweep
    shader.vertexShader='varying vec2 hub;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nhub=position.xy;')
    shader.fragmentShader='uniform float sweep; varying vec2 hub;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        float a=atan(hub.y,hub.x);
        float coverage=0.;
        for(int i=-4;i<=4;i++){
          float d=abs(sin(6.*(a+float(i)*sweep*.125)))*length(hub);
          coverage+=1.-smoothstep(.15,.26,d);
        }
        diffuseColor.rgb*=.047+.953*coverage/9.;
      `)
  }
  return {metal,sweep}
}
const ring=new T.RingGeometry(.22,.49,40)
function build(scene,model){
  const frame=new T.Group(),body=new T.Group()
  frame.add(body)
  scene.add(frame)
  const panels=parts(body),lamps=parts(body,cube,luminous)
  const enamel=parts(body,mould,paint),glasswork=parts(body,curved,windows),metal=parts(body,cube,chrome)
  const lit=lamps.add
  function box(tint,...args){
    const group=tint===color?enamel:tint===glass?glasswork:tint===steel?metal:panels
    group.add(tint,...args)
  }
  const {color,lift}=model
  const {r,axle,track,w,panels:lowerBody}=dimensions(lift)
  for(const panel of lowerBody){
    const {x,y,z,w,h,d,paint}=panel
    for(const side of x?[-1,1]:[1])for(const end of z?[-1,1]:[1]){
      box(paint==='body'?color:paint??trim,x*side,y,z*end,w,h,d)
    }
  }
  const wheels=[],rim=rimMaterial()
  for(const s of [-1,1])for(const end of [-1,1]){
    const wheel=new T.Group()
    wheel.position.set(track*s,r,axle*end)
    frame.add(wheel)
    wheels.push(wheel)
    const hub=parts(wheel,tire,chrome)
    const face=new T.Mesh(ring,rim.metal)
    face.rotation.y=s*Math.PI/2
    face.scale.setScalar(r)
    face.position.x=s*(w*.5+.024)
    face.receiveShadow=true
    wheel.add(face)
    const tread=parts(wheel,cube,rubber)
    hub.add(0x17181a,0,0,0,w,r*.98,r*.98)
    for(let i=0;i<32;i++){
      const a=i*Math.PI/16
      tread.add(0x242526,0,r*.95*Math.cos(a),r*.95*Math.sin(a),w*1.03,r*.1,r*.14,a)
    }
    wheel.tread=tread.finish()
    wheel.face=face
    hub.add(steel,s*w*.5,0,0,.022,r*.59,r*.59)
    hub.add(trim,s*(w*.5+.013),0,0,.018,r*.49,r*.49)
    hub.add(steel,s*(w*.5+.031),0,0,.034,r*.22,r*.22)
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3
      hub.add(trim,s*(w*.5+.052),r*.15*Math.cos(a),r*.15*Math.sin(a),.018,.017,.017)
    }
    wheel.hub=hub.finish()
  }
  if(lift){
    // Portal hubs and a raised chassis leave a continuous open centre.
    box(trim,0,1.02,0,2.14,.2,5.93)
    for(const k of [-1,1]){
      box(steel,k*.795,.764,0,.104,.059,5.91)
      for(let j=0;j<6;j++)lit(0xffc165,k*.795,.73,j*.96-2.42,.06,.021,.32)
    }
    for(let i=0;i<5;i++)box(0x47535d,0,.751,i*1.14-2.28,1.46,.012,.14)
    box(steel,0,2.044,2.887,.049,1.111,.036)
    for(const k of [-1,1]){
      box(steel,k*.76,2.071,2.891,.036,1.054,.044)
      box(trim,k*.76,2.101,2.923,.23,.041,.045)
      box(color,k*.527,2.46,2.882,.77,.076,.033)
    }
    box(color,0,1.32,0,2.33,.51,5.9)
    box(color,0,1.79,-1.62,2.3,.73,2.48)
    box(glass,0,2.5,-1.53,2.14,.91,2.28)
    box(glass,0,2.526,-2.678,2.09,.86,.088,.135)
    box(trim,0,2.5,-2.736,.036,.86,.084,.135)
    for(let i=-2;i<=2;i++)lit(0xff9f22,i*.29,2.994,-2.783,.127,.046,.026)
    box(color,0,2.99,-1.53,2.34,.16,2.49)
    box(white,0,2.03,1.31,2.25,1.16,3.13)
    box(color,0,2.61,1.31,2.31,.1,3.23)
    box(trim,0,1.67,-2.88,1.26,.42,.055)
    for(let j=0;j<4;j++)box(steel,0,1.54+j*.088,-2.926,1.19,.024,.044)
    for(const k of [-1,1]){
      box(color,k*1.054,2.49,-2.66,.111,.928,.17,.13,k*.095)
      box(trim,k*1.069,2.49,-1.12,.071,.86,.086,0,k*.105)
      box(steel,k*.55,2.222,-2.801,.71,.021,.036,0,.105)
      box(trim,k*1.117,1.717,-1.19,.079,.62,.022)
      box(color,k*1.153,1.681,-.985,.03,.35,.271)
      box(trim,k*1.151,2.109,-1.665,.037,.047,2.04)
      for(let j=0;j<7;j++){
        box(0xc8bc9e,k*1.13,1.576+j*.139,1.34,.021,.014,3.04)
        box(0xbeb394,k*.556,1.576+j*.139,2.879,1.083,.014,.018)
      }
      for(const z of [-2.3,-1.84,1.84,2.3]){
        box(steel,k*.929,.853,z,.12,.476,.088,0,-k*.32)
        box(trim,k*.969,.71,z,.14,.181,.121)
      }
      box(color,k*1.11,2.46,-.44,.125,.95,.13)
      box(trim,k*1.15,1.79,-.67,.04,.055,.28)
      box(trim,k*1.2,2.29,-2.52,.23,.09,.09)
      box(trim,k*1.32,2.4,-2.53,.14,.33,.2)
      box(glass,k*1.32,2.4,-2.421,.121,.299,.022)
      box(trim,k*.905,1.72,-2.884,.43,.237,.121)
      for(const x of [.37,.965])box(steel,k*x,1.742,2.899,.143,.064,.043)
      for(const h of [1.73,2.32])box(steel,k*1.038,h,2.899,.146,.094,.051)
      box(color,k*1.135,2.02,1.34,.05,.3,3.05)
      for(let j=0;j<6;j++)box(steel,k*1.14,2.02,.04+j*.5,.052,1.13,.052)
      for(const end of [-1,1]){
        box(trim,k*1.16,1.31,end*axle,.4,.11,1.48)
        box(trim,k*1.16,1.15,end*axle+.77,.4,.11,.44,.78)
        box(trim,k*1.16,1.15,end*axle-.77,.4,.11,.44,-.78)
      }
      lit(0xff9a0b,k*.88,3.14,-1.65,.21,.16,.19)
    }
    for(const end of [-1,1]){
      for(const side of [-1,1]){
        box(steel,side*.17,1.25,end*3.047,.25,.085,.018)
        for(let i=0;i<3;i++)box(0xffac13,side*(.56+.21*i),1.25,end*3.047,.118,.41,.018,0,side*.41)
        lit(0xffb93c,side*.92,.994,end*2.989,.088,.14,.063)
        lit(end>0?0xff2a0a:0xfff9d1,side*.905,1.72,end*2.895,.335,.16,.135)
      }
    }
  }else{
    // Short overhangs, roof basket, split windows and a rear spare tyre.
    box(glass,0,1.465,.372,1.789,.666,3.31)
    box(trim,0,1.205,.255,1.882,.06,3.819)
    box(glass,0,1.458,-1.244,1.78,.684,.32,.49)
    box(color,0,1.803,.339,1.836,.121,3.485)
    box(color,0,1.167,-1.808,1.89,.123,.768,-.062)
    box(trim,0,1.238,-1.76,.838,.081,.355)
    box(color,0,1.269,-1.76,.9,.052,.39)
    box(trim,0,.717,-2.227,1.07,.125,.11)
    for(let i=0;i<6;i++)box(trim,0,1.94,i*.396-.672,1.54,.049,.044)
    box(glass,0,1.47,2.041,1.692,.53,.105,-.145)
    box(trim,0,.99,-2.216,1.13,.36,.065)
    for(let j=0;j<7;j++)box(steel,(j-3)*.152,1,-2.255,.047,.239,.045)
    for(const k of [-1,1]){
      box(trim,k*.78,1.965,.337,.064,.148,2.878)
      box(trim,0,1.971,.31+k*1.07,1.67,.059,.085)
      box(color,k*.875,1.45,-1.388,.104,.707,.119,.49,k*.12)
      for(const z of [-.32,.877,1.979]){
        box(z===1.979?color:trim,k*.888,1.45,z,.089,.655,z===1.979?.173:.11,0,k*.137)
        box(trim,k*.963,.86,z,.009,.59,.011)
      }
      // Belt line, inset doors, side step and mirror repeaters.
      box(steel,k*.936,1.189,.251,.02,.025,3.776)
      box(color,k*.966,.717,.022,.03,.097,1.863)
      box(steel,k*.999,.467,0,.094,.042,1.886)
      box(glass,k*1.076,1.34,-1.087,.149,.112,.03)
      lit(0xff7108,k*1.114,1.343,-1.272,.118,.026,.018)
      box(steel,k*.533,1.309,-1.565,.695,.018,.036,.47,.11)
      box(color,k*.707,1.218,-1.861,.108,.073,.642,-.056)
      for(const z of [-.494,.686])box(trim,k*.967,1.054,z,.033,.049,.204)
      box(trim,k*1.032,1.34,-1.18,.27,.15,.17)
      for(const end of [-1,1]){
        box(trim,k*.924,.819,end*axle,.2,.11,.96)
        box(trim,k*.928,.653,end*axle+.45,.199,.107,.416,1.02)
        box(trim,k*.928,.653,end*axle-.45,.199,.107,.416,-1.02)
      }
      box(steel,0,.523,k*2.308,1.055,.129,.054)
      box(trim,k*.743,.979,-2.228,.36,.282,.076)
      lit(0xfff6c5,k*.743,1.068,-2.271,.299,.036,.021)
      for(const x of [.668,.813])lit(0xfffbda,k*x,.966,-2.272,.115,.096,.019)
      box(trim,k*.744,.73,-2.215,.326,.124,.051)
      lit(0xffb33e,k*.744,.73,-2.245,.203,.048,.036)
      box(trim,k*.788,.938,2.22,.243,.421,.079)
      box(0x89151a,k*.788,.938,2.262,.21,.391,.024)
      for(let j=0;j<3;j++)lit(0xff1a09,k*.788,.924+j*.067,2.279,.171,.033,.019)
      lit(0xff8e18,k*.788,.844,2.279,.171,.049,.021)
      box(white,k*.788,.782,2.279,.171,.037,.021)
      box(steel,k*.727,.388,2.245,.211,.085,.179)
      box(trim,k*.727,.388,2.337,.171,.057,.012)
      box(trim,k*.581,1.025,2.223,.012,.693,.036)
    }
    box(trim,0,.774,2.227,.515,.179,.062)
    box(white,0,.774,2.26,.432,.117,.015)
    for(let i=0;i<7;i++)box(trim,.045*(i-3),.774,2.271,.019,.071,.008)
    box(trim,0,1.756,2.051,1.739,.089,.168)
    lit(0xe2290f,0,1.752,2.103,.602,.062,.025)
    box(steel,0,1.365,2.11,1.39,.026,.034)
    for(let j=0;j<4;j++)box(trim,.575+j*.044,.78,2.236,.015,.069,.049)
    const spare=new T.Group()
    spare.position.set(0,1.176,2.232)
    spare.rotation.y=-Math.PI/2
    body.add(spare)
    const rim=parts(spare,tire)
    rim.add(trim,0,0,0,.23,.365,.365)
    rim.add(steel,.118,0,0,.023,.22,.22)
    rim.add(trim,.136,0,0,.026,.13,.13)
    const spareTrim=parts(spare)
    for(let i=0;i<28;i++){
      const a=i*Math.PI/14
      spareTrim.add(0x262727,0,.353*Math.cos(a),.353*Math.sin(a),.239,.042,.054,a)
    }
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3
      rim.add(steel,.158,.084*Math.cos(a),.084*Math.sin(a),.024,.018,.018)
      rim.add(trim,.135,.173*Math.cos(a),.173*Math.sin(a),.024,.031,.031)
    }
    rim.add(steel,.163,0,0,.017,.041,.041)
    spareTrim.finish();rim.finish()
  }
  panels.finish();lamps.finish();enamel.finish();glasswork.finish();metal.finish()
  return (car,d,s,start,rate,compact)=>{
    frame.visible=d-s<125 && d-s> -52
    if(!frame.visible)return
    vehiclePose(frame,car,d,axle)
    // Keep wheels registered to the collision pose as the sprung mass
    // settles over bumps. Travel is limited to about one centimetre.
    body.position.y=.008*Math.sin(d*.84)+.003*Math.cos(d*2.7)
    body.rotation.x=.0026*Math.cos(d*.84)
    body.rotation.z=.003*Math.sin(d*.48)
    rim.sweep.value=Math.abs(car.speed)*.011*rate/r
    // At distance, skip sub-pixel wheel studs, individual treads and
    // spinning spokes. The tyre and rim still carry the wheel silhouette.
    const detailed=!compact || Math.abs(d-s)<28
    for(const wheel of wheels){
      wheel.rotation.x=-Math.abs(d-start)/r
      wheel.tread.visible=wheel.face.visible=detailed
      wheel.hub.count=detailed?wheel.hub.instanceMatrix.count:4
    }
    return body
  }
}

// Small, depth-tested halos at the actual lenses. Fade across the side
// of the car so a lamp never shines through the body or follows the camera.
function halos(scene){
  const n=96,data=new Uint8Array(n*n*4)
  for(let i=0;i<n*n;i++){
    const x=(i%n+.5)*2/n-1,y=(Math.floor(i/n)+.5)*2/n-1
    const radius=Math.hypot(x,y)
    const streak=Math.exp(-Math.abs(y)*47-Math.abs(x)*2.8)
    const a=(Math.exp(-radius*5.2)+.32*streak)*Math.max(0,1-radius*radius)
    data.set([255,255,255,Math.min(255,a*255)],i*4)
  }
  const map=new T.DataTexture(data,n,n)
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  const material=new T.SpriteMaterial({map,blending:T.AdditiveBlending,transparent:true,depthWrite:false})
  const lenses=[new T.Sprite(material),new T.Sprite(material)]
  scene.add(...lenses)
  const eye=new T.Vector3()
  return (source,cam,night)=>{
    const active=!!source && night>.005
    for(const lens of lenses)lens.visible=active
    if(!active)return
    const {body,car,gap}=source
    body.worldToLocal(eye.copy(cam.position))
    const front=eye.z<0,truck=car.lift
    const facing=Math.abs(eye.z)/Math.max(.001,eye.length())
    const amount=T.MathUtils.smoothstep(facing,.45,.96)*(1-T.MathUtils.smoothstep(Math.abs(gap),30,56))
    material.opacity=amount*night
    if(front)material.color.setRGB(1.7,1.43,.95)
    else material.color.setRGB(1.18,.029,.008)
    for(const [i,lens] of lenses.entries()){
      const x=truck?.905:front?.74:.788
      body.localToWorld(lens.position.set((i?1:-1)*x,truck?1.72:1,(front?-1:1)*(car.half+.11)))
      const w=front?2.36:1.55
      lens.scale.set(w,w*.78,1)
    }
  }
}

export function vehicles(scene){
  const fleetModels=models.map(car=>build(scene,car))
  // Pool a single broad headlight for the closest moving car. Keep the
  // light count stable across dusk, retries and vehicle changes.
  const beam=new T.SpotLight(0xffedc1,0,31,.49,.82,1.48)
  beam.castShadow=true
  beam.shadow.mapSize.set(512,512)
  beam.shadow.camera.near=.22
  beam.shadow.bias=-.00052
  beam.shadow.normalBias=.012
  beam.shadow.autoUpdate=false
  beam.shadow.needsUpdate=true
  scene.add(beam,beam.target)
  const glow=halos(scene)
  let source
  function place(run,rate,compact){
    let nearest
    source=null
    const s=run.p.s
    for(const car of run.fleet){
      const d=position(car,run),gap=d-s
      const body=fleetModels[car.id](car,d,s,run.starts[car.order]?.s,rate,compact)
      if(body && Math.abs(gap)<Math.abs(source?.gap??56))source={body,car,gap}
      if(Math.abs(gap)<Math.abs(nearest?.gap??20))nearest={car,gap}
    }
    return nearest
  }
  function lights(cam,light,quality){
    beam.shadow.intensity=quality>=2?.86:.55
    glow(source,cam,light)
    scene.userData.headlights=light>.015 && Math.abs(source?.gap)<33?source:null
    beam.intensity=0
    if(source && light>0){
      const {car,body,gap}=source
      body.localToWorld(beam.position.set(0,car.lift?1.71:1,-car.half-.02))
      body.localToWorld(beam.target.position.set(0,.08,-car.half-8.8))
      // Only refresh the shadow while the beam can reach the rider.
      beam.shadow.needsUpdate=Math.abs(gap)<33
      beam.shadow.intensity*=1-T.MathUtils.smoothstep(Math.abs(gap),26,33)
      beam.intensity=light*117*(1-T.MathUtils.smoothstep(Math.abs(gap),26,56))
    }
  }
  return {place,lights}
}
