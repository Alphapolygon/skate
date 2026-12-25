import * as T from '../vendor/three.module.min.js'
import {structures,fixture,bulb,landmarks,spacing as baySpacing} from './landmarks.js'
import {solarPath,weatherTypes} from './sun.js'
import {atmosphere,pavement} from './weather.js'
import {bark,canopySurvey,forestFloor} from './grove.js'
import {spruce,alder,grass,brush,foliage,seasons,leafSun} from './woods.js'
import {course,point,bend,gates,mix,length,grade,bankAngle} from './ride.js'

let seed=2345
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const pick=a=>a[Math.floor(random()*a.length)]
const box=new T.BoxGeometry(), rock=new T.DodecahedronGeometry(1)
const trunk=new T.CylinderGeometry(.49,1,1,8),barkMat=bark()
const slimTrunk=new T.CylinderGeometry(.49,1,1,6,1,true)
// Eroded sandstone columns. Warp a rounded profile in layers, with an
// unbroken grain pattern around the circumference and darker seams.
function sandstone(){
  const geometry=new T.SphereGeometry(1,30,26)
  const pos=geometry.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    const a=Math.atan2(z,x)
    const cut=.95+.077*Math.sin(a*7+y)+.061*Math.cos(a*13-y*3)
      +.032*Math.sin(32*y+3*x)+.025*Math.cos(21*z+2*y)
    const rounded=n=>Math.sign(n)*Math.abs(n)**.69
    pos.setXYZ(i,rounded(x)*cut,rounded(y)+.04*Math.cos(a*4)*Math.hypot(x,z),rounded(z)*cut)
  }
  geometry.computeVertexNormals()
  const c=document.createElement('canvas'),n=512
  c.width=c.height=n
  const ctx=c.getContext('2d'),im=ctx.createImageData(n,n)
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const a=i/n*2*Math.PI
    const y=j+2*Math.sin(4*a+j*.04)+4*Math.cos(a*2)
    const seam=Math.sin(.21*y+.8*Math.cos(.16*y))
    const grain=20*Math.sin(a*16+.41*Math.sin(y*.08))+14*Math.sin(y*.81)
    const value=212+grain+seam*22-52*Math.pow(Math.max(0,seam),16)+(random()-.5)*60
    im.data.set([value,value,value,255],(j*n+i)*4)
  }
  ctx.putImageData(im,0,0)
  const map=new T.CanvasTexture(c)
  map.wrapS=T.RepeatWrapping
  map.anisotropy=4
  return {geometry,material:new T.MeshLambertMaterial({map})}
}
const crag=sandstone()
const plank=new T.BoxGeometry()
function wood(){
  const c=document.createElement('canvas')
  c.width=512;c.height=64
  const g=c.getContext('2d')
  g.fillStyle='#f8eadd';g.fillRect(0,0,512,64)
  for(let i=0;i<198;i++){
    g.fillStyle=i%2?'#3221173d':'#fff4dd56'
    const x=(i*163.7)%560-110,y=(i*79.25)%64
    g.fillRect(x,y,45+i%107,1)
  }
  for(let i=0;i<6;i++){
    g.strokeStyle='#23170e55'
    g.beginPath()
    g.ellipse(111,37,8+i*6,1+i*.6,.016,0,2*Math.PI);g.stroke()
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  return new T.MeshLambertMaterial({map})
}
const timber=wood()
// Retroreflective paint and recessed studs return a small amount of the
// rider's beam. A sign around the bend stays dim until it faces the light.
const reflector=new T.BoxGeometry()
const tape=new T.MeshLambertMaterial()
const source={value:new T.Vector4()},aim={value:new T.Vector3()}
tape.onBeforeCompile=shader=>{
  shader.uniforms.headlamp=source
  shader.uniforms.aim=aim
  shader.vertexShader='uniform vec4 headlamp; uniform vec3 aim; varying float returned; varying vec2 signUv;\n'+shader.vertexShader
    .replace('#include <project_vertex>',`
      #include <project_vertex>
      signUv=uv;
      vec3 path=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz-headlamp.xyz;
      float metres=max(.25,length(path));
      float angle=dot(path/metres,aim);
      float falloff=smoothstep(.57,.94,angle)*(1.-smoothstep(24.,51.,metres));
      returned=headlamp.w*falloff*smoothstep(.8,2.4,metres);
    `)
  shader.fragmentShader='varying float returned; varying vec2 signUv;\n'+shader.fragmentShader
    .replace('#include <opaque_fragment>',`
      float facing=max(0.,dot(normal,normalize(vViewPosition)));
      vec2 cell=floor(signUv*vec2(67.,83.));
      float chip=fract(52.982*fract(dot(cell,vec2(.06711,.005837))));
      float wear=1.-.49*step(.97,chip)-.22*(1.-smoothstep(.0,.18,signUv.y));
      outgoingLight=(outgoingLight+diffuseColor.rgb*returned*(.28+1.47*facing))*wear;
      #include <opaque_fragment>
    `)
}
const mat=new T.MeshLambertMaterial({flatShading:true,side:T.DoubleSide})
const dummy=new T.Object3D()
function batch(parent){
  const groups=new Map()
  function put(shape,pos,color,w,h,d,yaw=0,roll=0,pitch=0){
    dummy.position.fromArray(pos)
    dummy.rotation.set(pitch,yaw,roll,'YXZ')
    dummy.scale.set(w,h,d)
    dummy.updateMatrix()
    if(!groups.has(shape)) groups.set(shape,[])
    groups.get(shape).push([dummy.matrix.clone(),new T.Color(color)])
  }
  function finish(){
    for(const [shape,list] of groups){
      const material=shape===reflector?tape:shape===fixture?bulb:shape===crag.geometry?crag.material:
        shape===trunk?barkMat:shape===plank?timber:
        shape===grass||shape===spruce||shape===alder||shape===brush?foliage(shape,course.index===2):mat
      // Keep the larger stones at the front of the same instance buffer.
      // A smaller draw count can then drop sub-pixel gravel without uploads.
      if(shape===rock)list.sort((a,b)=>b[0].getMaxScaleOnAxis()-a[0].getMaxScaleOnAxis())
      const mesh=new T.InstancedMesh(material.crown??shape,material,list.length)
      if(shape===rock){
        mesh.stoneCounts=[0,.09,.26,.56].map(min=>list.filter(([m])=>m.getMaxScaleOnAxis()>=min).length)
      }
      list.forEach(([matrix,col],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,col)})
      // Bounds must include the complete batch even if it first appears far away.
      if(shape===rock)mesh.computeBoundingSphere()
      mesh.castShadow=shape!==fixture && shape!==grass && shape!==brush
      // Fill opaque depth before shading the overlapping cutout branches.
      if(material.alphaTest>0)mesh.renderOrder=1
      if(material.windShadow)mesh.customDepthMaterial=material.windShadow
      mesh.receiveShadow=true
      parent.add(mesh)
    }
  }
  return {put,finish}
}
function asphalt(){
  const c=document.createElement('canvas')
  c.width=c.height=768
  const ctx=c.getContext('2d')
  const im=ctx.createImageData(768,768)
  for(let i=0;i<im.data.length;i+=4){
    const x=(i/4%768)/768
    const y=Math.floor(i/3072)/768
    const wear=Math.exp(-((Math.abs(x-.5)-.177)**2)*175)
    let l=137+random()*36+Math.sin(34*x+Math.sin(y*12.566))*4-14*wear-29*Math.pow(2*x-1,8)
    if(random()<.06) l+=random()*85-50
    im.data.set([l-7,l-2,l,255],i)
  }
  ctx.putImageData(im,0,0)
  for(let i=0;i<5000;i++){
    ctx.fillStyle=random()>.5?'#40293820':'#f1e4d533'
    ctx.fillRect(random()*768,random()*768,random()*3,random()*5)
  }
  // Crumbled edges, longitudinal scuff marks and patched seams.
  for(let i=0;i<650;i++){
    const x=random()*768,y=random()*768
    ctx.fillStyle=random()<.5?'#131a2320':'#e3dbbd1b'
    ctx.fillRect(x,y,.4+random()*1.7,random()*48)
  }
  for(const start of [28,713,86,605]){
    let x=start,y=random()*340
    ctx.beginPath();ctx.moveTo(x,y)
    for(let i=0;i<30;i++){
      x+=random()*16-8;y+=random()*9
      ctx.lineTo(x,y)
    }
    ctx.lineWidth=1.2;ctx.strokeStyle='#231c1960';ctx.stroke()
  }
  const map=new T.CanvasTexture(c)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=8
  map.colorSpace=T.SRGBColorSpace
  return map
}
function ribbon(parent,start,end,material,strips){
  const pos=[],uv=[],colors=[],indices=[],corners=[]
  for(const [left,right,terrain] of strips){
    for(let i=start;i<=end;i++){
      for(const x of [left,right]){
        const [a,b,c]=point(i,x)
        const n=pos.length/3
        if(terrain) {
          const rise=bank(i,x)
          pos.push(a,b+rise,c)
          const col=new T.Color(pick(terrain))
          colors.push(col.r,col.g,col.b)
        } else pos.push(a,b,c)
        uv.push(x/6+.5,i/6)
        if(material.normalMap)corners.push(T.MathUtils.clamp(bend(i+6).curve*32,-1,1))
        if(i>start && x===right) indices.push(n-3,n-2,n,n-3,n,n-1)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  if(corners.length)geo.setAttribute('corner',new T.Float32BufferAttribute(corners,1))
  if(colors.length)geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,material)
  mesh.receiveShadow=true
  parent.add(mesh)
}
function bank(s,x){
  const u=Math.abs(x)
  if(u<3.32)return 0
  const span=structures[course.index]
  const depth=span.kind==='mill'?9:span.kind==='ridge'?18:0
  const gap=T.MathUtils.smoothstep(Math.min(s-span.start,span.end-s),0,17)
  const side=Math.sign(x)
  const rise=.25+.26*Math.cos(s*.053+side*2.7)+.09*Math.sin(s*.42)
  const hillside=Math.min(u-3.32,6)*rise+Math.max(0,u-9)*.08
  if(span.kind==='tunnel'){
    const face=T.MathUtils.smoothstep(Math.min(s-span.start,span.end-s),-6,1)
    return hillside+face*8.4*T.MathUtils.smoothstep(u,4.3,8.8)
  }
  return mix(hillside,-depth*T.MathUtils.smoothstep(u,3.32,7.5),depth?gap:0)
}
// A level foundation and local frame keep the roof and windows together
// even on cambered slopes. All posts and walls stay beyond the guardrail.
function cabin(put,s,side,industrial){
  const origin=point(s,side*8.15,bank(s,side*8.15))
  const yaw=-bend(s).angle
  function part(shape,x,y,z,color,w,h,d,pitch=0){
    put(shape,[origin[0]+x*Math.cos(yaw)+z*Math.sin(yaw),origin[1]+y,
      origin[2]-x*Math.sin(yaw)+z*Math.cos(yaw)],color,w,h,d,yaw,0,pitch)
  }
  part(box,0,-.8,0,'#5d5750',5.38,3.8,6.34)
  part(box,0,2.1,0,industrial?'#41515a':'#813c27',5.4,3.1,6.4)
  for(let i=0;i<14;i++){
    const z=i*.46-3
    part(industrial?box:plank,-side*2.71,2.07,z,industrial?'#727375':'#ac6841',.12,3,.094)
  }
  for(const k of [-1,1]){
    part(box,0,4.23,k*1.82,industrial?'#263645':'#30363a',6.25,.21,4.05,k*.326)
    part(box,0,4.84,k*.09,'#504b4a',6.34,.16,.28)
    part(box,0,3.89,k*.93,industrial?'#465661':'#663724',5.39,.68,1.94)
    for(const z of [k*2.19,k*.79]){
      part(box,-side*2.83,2.24,z,'#242325',.12,1.22,1.02)
      part(fixture,-side*2.91,2.24,z,industrial?'#83aaab':'#eba452',.04,.91,.79)
      part(box,-side*2.95,2.24,z,'#413533',.05,.96,.052)
      part(box,-side*2.95,2.25,z,'#413533',.05,.06,.82)
    }
  }
  part(box,1.45,4.88,1.4,'#653d30',.66,industrial?6.6:2,.62)
  if(industrial){
    for(const y of [6.8,7.8])part(box,1.45,y,1.4,'#eadfc4',.69,.38,.65)
    part(fixture,1.45,8.35,1.4,'#ff3620',.22,.25,.22)
  }
}

function terrain(scene,shadow){
  const season=seasons[course.index],greens=season.field
  const ridge=course.index===1,winter=course.index===2,hollow=course.index===3
  const road=pavement(asphalt(),ridge,shadow)
  const grit=road.map.clone()
  grit.repeat.set(2,2)
  grit.colorSpace=T.NoColorSpace
  grit.needsUpdate=true
  const ground=new T.MeshLambertMaterial({map:grit,vertexColors:true,side:T.DoubleSide})
  const chunks=[],survey=canopySurvey(length),floor=forestFloor(length)
  floor.apply(ground)
  const span=structures[course.index]
  for(let start=-32;start<length+56;start+=32){
    const end=start+32, group=new T.Group()
    const chunk={start,group}
    chunks.push(chunk)
    scene.add(group)
    const {put:insert,finish}=batch(group)
    ribbon(group,start,end,road,[[-3,3]])
    for(const side of [-1,1]){
      // Batch each bank without welding the sharp material seams. Keep
      // the two sides separate for independent frustum culling.
      const strip=(a,b,t=greens)=>side<0?[-b,-a,t]:[a,b,t]
      ribbon(group,start,end,ground,[strip(3,3.32,['#ac9263','#ad915d','#967c50']),
        strip(3.32,4.7),strip(4.7,9),strip(9,24)])
      for(let s=start;s<end;s++){
        const built=s>=span.start-2 && s<=span.end+2
        // Keep the random sequence identical in untouched sections.
        const put=(shape,...args)=>{
          if(!built || shape===spruce || shape===alder || shape===trunk)insert(shape,...args)
        }
        const yaw=-bend(s).angle
        const at=(d,h=0,t=s)=>point(t,d*side,bank(t,d*side)+h)
        const fence=(side===1 && s>=-6 && s<48) || (s>50 && Math.sin(s*.048+side*1.6)>.43)
        if(fence && s%3===0){
          if(!built)floor.stain(s,side*3.58,.48,163)
          put(box,at(3.58,.43),'#7a4c32',.14,1.12,.15,yaw)
          if(!winter)put(box,at(3.58,.084),'#596040',.151,.18,.16,yaw)
          put(box,at(3.58,.92),'#f8deb0',.145,.14,.155,yaw)
          if(s%6===0){
            put(box,at(3.49,.918),'#24282c',.06,.101,.161,yaw)
            put(reflector,at(3.483,.918),'#ff7617',.054,.067,.173,yaw)
          }
          for(const h of [.37,.76]){
            const a=new T.Vector3(...at(3.55,h)),b=new T.Vector3(...at(3.55,h,s+3)),delta=b.clone().sub(a)
            put(box,at(3.486,h),'#4f4a44',.021,.042,.042,yaw)
            put(plank,a.lerp(b,.5).toArray(),'#a87a54',.1,.145,delta.length()+.04,-bend(s+1.5).angle,0,Math.asin(delta.y/delta.length()))
          }
        }
        if(s%9===0){
          const x=side*2.915
          insert(box,point(s,x,.015),'#494843',.101,.035,.119,yaw,-bankAngle(s),-Math.asin(grade(s)))
          insert(reflector,point(s,x,.024),winter?'#ffc664':'#fff4c2',.081,.029,.125,yaw,-bankAngle(s),-Math.asin(grade(s)))
        }
        if(!fence && s%9===0){
          if(!built)floor.stain(s,side*3.28,.39,160)
          put(box,at(3.28,.37),'#faf5d8',.13,.82,.14,yaw)
          put(box,at(3.28,.57),'#263231',.135,.19,.15,yaw)
          put(reflector,at(3.28,.59),'#ff952e',.085,.082,.16,yaw)
        }
        for(let j=0;j<2;j++){
          const d=3.54+random()*4.6,t=s+random(),h=.08+random()**3*.62
          if(!built)floor.stain(t,d*side,.22+h*2.35,164)
          put(rock,at(d,h*.09,t),winter?'#c5ceda':pick(greens),h*1.6,h*.68,h*1.7,random()*6,.22)
        }
        for(let j=0;j<3;j++){
          const d=3.65+random()**2*2.35,h=(.17+random()*.38)*(winter?.56:1),t=s+random()
          if(!winter)put(grass,at(d,h*.27,t),pick(season.grass),.96,h,.96,random()*3)
        }
        // Break up the shoulder with clumps rather than a continuous hedge.
        // Use a separate pattern so adding detail leaves the tree layout intact.
        const patch=Math.sin(s*.43+side*7)+.48*Math.sin(s*.084)
        const drift=.5+.5*Math.sin(74.29*s+side)
        if(patch>-.51){
          const d=4.05+drift*2.35,h=(.59+patch*.47+drift*.52)*(winter?.78:1)
          const tint=winter?'#c5ceda':season.grass[Math.floor(2.99*drift)]
          if(!built)floor.stain(s,d*side,1.16,132)
          put(brush,at(d,h*.39),tint,1.96,h,1.96,s*2.39)
        }
        if(!winter){
          const h=.24+.21*drift
          put(grass,at(3.42+drift*.2,h*.33),season.grass[1],.91,h,.91,s*1.5)
        }
        if(s%2===0){
          for(let j=0;j<4;j++){
            const size=.018+.031*Math.abs(Math.sin(s+j))
            put(rock,at(3.03+.23*drift,size*.21,s+.155*j),'#928475',size*1.45,size,size*1.94,j)
          }
        }
        // Tufts just outside the white line frame the low tripod pans.
        if(!built && !winter && Math.abs(s%240-139)<3){
          const h=.29+.21*Math.abs(Math.cos(s*4.6))
          put(grass,at(3.29,h*.44),season.grass[2],.64,h,.64,yaw+.4)
        }
        const cluster=side>0?116:294
        const offset=((s-cluster+576)%384)-192
        const buildings=!ridge&&!winter&&Math.abs(s-(span.start+span.end)*.5)>88
        if(buildings && offset===0)cabin(put,s,side,hollow)
        if(winter && !built && s%2===0){
          const h=.29+.18*Math.sin(.126*s+side)+.145*Math.cos(.26*s)
          put(rock,at(4.52,h*.19),'#d0e2f5',.94,h+.31,1.95,yaw,.12)
          put(rock,at(3.69,.016),'#b2cfe7',.51,.08+h*.27,1.48,yaw)
        }
        // Exposed rock cuts alternate with open sections on Copper Ridge.
        const cliff=ridge && (side===-1?Math.cos(s*.021)>-.41:Math.sin(s*.023)<-.64)
        if(cliff && s%3===0){
          const h=3+random()*5,d=9+random()*2
          put(crag.geometry,at(d,h*.16),pick(['#885136','#ac704c','#995339','#734431']),3.65,h,4.3,random()*2,.12)
        }
        if(ridge && cliff && s%8===0 && !built){
          const h=7+4*Math.sin(s*.059)
          put(crag.geometry,at(15,h*.67),'#97583a',5,h,6,yaw,.09)
        }
        const valley=(ridge&&!cliff&&Math.sin(s*.025+side*2)>.07) ||
          (hollow&&side===1&&!built&&Math.cos(s*.021)>.76&&s>60)
        const count=cliff?0:ridge?1:2
        for(let j=0;j<count;j++){
          const d=5.1+random()*12
          if(s<46 && s>13 && side===1)continue
          if(s<13 && s>=-2 && side===1 && d<8)continue
          if(j===1 && random()>(hollow?.78:.38))continue
          const t=s+random(),h=(6+random()*12)*(ridge?.65:1),w=h*(.32+random()*.18)
          const twist=random(),tint=pick(season.trees),angle=random()*3
          if((built && d<8.5)||valley||(buildings && Math.abs(offset)<6 && d<12))continue
          const broad=twist<[.31,.57,.07,.63][course.index]
          const crown=broad?Math.min(h*.78,w*1.72,d*1.42):w
          const height=broad?h*.84:h
          const leaf=broad && !winter?(hollow?(twist<.34?'#ba5621':'#d19132'):ridge?'#b4974b':'#87ad49'):tint
          survey.plant(t,d,height,crown)
          floor.stain(t,d*side,.87+w*.26,183)
          put(trunk,at(d,height*.25-.4,t),broad?'#988677':'#775640',w*.039,height*.56+1,w*.039,twist)
          put(broad?alder:spruce,at(d,height*.5,t),leaf,crown,height,crown,angle)
          // Broken limbs and exposed roots along the old forest floor.
          if(d<9 && j===0 && twist>.64){
            put(trunk,at(d-.85,.11,t),winter?'#dcecff':'#80775d',.12,2.1,.12,angle,1.39)
          }
        }
        if(s%3===0){
          const h=10+random()*13
          const outer=at(18+random()*5,h*.43),color=pick(season.trees),rot=random()*3
          if(!valley)put(spruce,outer,color,h*.45,h,h*.45,rot)
        }
        if((s%9===0 && bend(s).curve*side<-.013) || side===-1 && s===12){
          put(box,at(3.68,.7),'#373532',.08,1.45,.08,yaw)
          const a=at(3.68,1.34), face=yaw-side*.32
          put(box,a,'#232a23',.78,.93,.08,face)
          put(reflector,a,'#ffb719',.71,.86,.09,face)
          for(const k of [-1,1]){
            put(box,[a[0]+Math.sin(face)*.06,a[1]+k*.14,a[2]+Math.cos(face)*.06],'#22282a',.19,.47,.03,face,-side*k*.72)
          }
        }
      }
    }
    finish()
    chunk.stones=group.children.find(obj=>obj.geometry===rock)
    chunk.trees=group.children.filter(obj=>obj.geometry===trunk || obj.material.crown)
    chunk.understory=group.children.filter(obj=>obj.geometry===grass || obj.geometry===brush)
  }
  return {chunks,survey}
}
export function sign(text,bg,fg){
  const c=document.createElement('canvas')
  c.width=512;c.height=128
  const ctx=c.getContext('2d')
  ctx.fillStyle=bg;ctx.fillRect(0,0,512,128)
  ctx.fillStyle=fg;ctx.font='88px Anton';ctx.textAlign='center'
  ctx.fillText(text,256,102,478)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  return new T.MeshBasicMaterial({map,side:T.DoubleSide})
}
function markers(scene){
  const {put,finish}=batch(scene)
  for(const [i,{s,name}] of [...gates,{s:length,name:'Finish'}].entries()){
    const yaw=-bend(s).angle
    for(const side of [-1,1]){
      put(box,point(s,side*3.58,2.14),'#ffffee',.15,4.6,.15,yaw)
      put(box,point(s,side*3.58,2.6),'#d0ff35',.19,1.25,.19,yaw)
    }
    for(let n=0;n<16;n++)for(let row=0;row<(i===3?3:1);row++){
      if(i===3 || n%2===0)put(box,point(s+row*.36,(n-7.5)*.37,.022),(n+row)%2?'#222938':'#ffffff',.37,.016,.36,yaw,-bankAngle(s),-Math.asin(grade(s)))
    }
    const banner=new T.Mesh(new T.PlaneGeometry(3,.75),sign(i===3?'FINISH':'0'+(i+1)+'   '+name.toUpperCase(),'#d4ff39','#101d20'))
    banner.position.fromArray(point(s,0,4.32))
    banner.rotation.y=yaw
    scene.add(banner)
    put(box,point(s,0,4.32),'#19252c',7.37,.17,.08,yaw)
    banner.translateZ(.06)
    const reverse=banner.clone()
    reverse.translateZ(-.12)
    reverse.rotateY(Math.PI)
    scene.add(reverse)
  }
  finish()
}
export function hill(scene,hdr,scuffs){
  let loaded,land,chunks,span,structure,fill,survey
  const skyFill=new T.Color(),groundFill=new T.Color(),bounceTint=new T.Color()
  const lamp=new T.PointLight(0xffbf84,0,10.5,1.42)
  scene.add(lamp)
  const shade={scuffs,storm:{value:0},car:new T.Vector4(),lamps:new T.Vector2(),cover:new T.Vector4(),tint:new T.Color(),board:new T.Matrix4(),
    limbs:Array.from({length:4},()=>new T.Vector2()),grounded:new T.Vector2()}
  function rebuild(){
    if(land){
      scene.remove(land)
      const resources=new Set()
      land.traverse(obj=>{
        if(obj.isInstancedMesh)obj.dispose()
        else if(obj.isMesh){
          resources.add(obj.geometry)
          resources.add(obj.material)
          if(obj.material.aoMap)resources.add(obj.material.aoMap)
          if(obj.material.normalMap)resources.add(obj.material.normalMap)
          if(obj.material.map)resources.add(obj.material.map)
        }
      })
      for(const item of resources)item.dispose()
    }
    seed=course.seed
    land=new T.Group()
    const valley=terrain(land,shade)
    chunks=valley.chunks
    survey=valley.survey
    markers(land)
    span=structures[course.index]
    structure=new T.Group()
    landmarks(structure,batch,box,plank,sign)
    land.add(structure)
    shade.cover.set(span.start,span.end,baySpacing(span),span.cover)
    shade.tint.set(span.light)
    lamp.color.copy(shade.tint)
    land.traverse(obj=>obj.layers.enable(2))
    scene.add(land)
    // The survey, props and foliage roots are fixed for the whole run.
    // Wind and moving light are driven by shader uniforms.
    land.updateMatrixWorld(true)
    land.matrixWorldAutoUpdate=false
    loaded=course
    day[1]=seasons[course.index].fog
    bounceTint.set([0x99b266,0xe89b65,0xbbd8ff,0xd19351][course.index])
    last=undefined
  }
  const sky=new T.Group()
  scene.add(sky)
  const mountains=[]
  for(let k=0;k<3;k++){
    const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
    mountains.push(material)
    const pos=[],colors=[]
    // Overlapping, haze-softened ridges with continuous silhouettes.
    const n=768
    function ridge(i){
      const a=i/n*2*Math.PI,r=208-k*22
      let h=.24-.092*k
      for(const frequency of [5,13,31,76,151,309]){
        h+=.46/frequency*Math.sin(a*frequency+k*4.3+frequency)
      }
      const c=.59+.052*Math.cos(a*7+2*k)+.015*Math.sin(a*24)
      return {x:r*Math.sin(a),z:r*Math.cos(a),y:r*h,c}
    }
    for(let j=0;j<n;j++){
      const a=ridge(j),b=ridge(j+1)
      for(const [p,top] of [[a,1],[a,0],[b,1],[b,1],[a,0],[b,0]]){
        pos.push(p.x,top?p.y:-110,p.z)
        const c=top?p.c:1.04
        colors.push(c,c,c)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    const ridgeMesh=new T.Mesh(geo,material)
    ridgeMesh.renderOrder=9-k
    sky.add(ridgeMesh)
  }
  // A band of distant windows follows the valley skyline after dark.
  const windows=[],tints=[]
  for(let i=0;i<1900;i++){
    const a=2*Math.PI*i/1900,block=Math.floor(i/9)
    const y=-14+6*Math.cos(5*a)+2*Math.sin(block*13.47)
    for(let j=0;j<3;j++){
      if(Math.sin(i*31.4+j*9.3)<-.2)continue
      windows.push(152*Math.cos(a),y+j*.96,152*Math.sin(a))
      tints.push(1,.52+.24*Math.cos(i),.21+.49*Math.abs(Math.sin(i)))
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(windows,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  const city=new T.Points(geo,new T.PointsMaterial({vertexColors:true,size:.62,
    transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
  sky.add(city)
  const sun=new T.DirectionalLight()
  sun.castShadow=true
  // Cover the visible road plus the tree crowns casting across it. Keep the
  // light aligned to its texel grid so shadows don't crawl along the asphalt.
  const radius=72, size=matchMedia('(pointer:coarse)').matches?2048:3072
  sun.shadow.mapSize.set(size,size)
  Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius,near:1,far:240})
  sun.shadow.bias=-.00011
  sun.shadow.normalBias=.022
  const moon=new T.Vector3(.35,.68,-.64).normalize()
  const offset=moon.clone().multiplyScalar(120)
  const right=new T.Vector3(0,1,0).cross(offset).normalize()
  const up=offset.clone().cross(right).normalize()
  let texel=2*radius/size
  const shadowCenter=new T.Vector3()
  const ambient=new T.HemisphereLight(),coolSky=new T.Color(0x9abce3)
  scene.add(sun,sun.target,ambient)
  // Interpolate local civil time. No location or network access required.
  // hour, sky, fog, hemisphere, ground bounce, key light, fill strength, key strength, headlight
  const dark=['#15264e','#1a2b47','#87b6ff','#8365b2','#87aaff',.93,1.13,1]
  const dawn=['#d89492','#ac8182','#fdd1cf','#d98786','#ffab74',1.25,1.8,.4]
  const day=['#c2e6ff','#8aa6ba','#cee4ff','#ffd5ad','#fff2da',.79,6.05,0]
  const evening=['#925e93','#896873','#ecbce5','#d88270','#ffac54',1.17,2,.34]
  const palette=[[0,dark],[5,dark],[6.5,dawn],[9,day],[16,day],
    [18.5,evening],[20.5,dark],[24,dark]]
  const daylight=[
    ['#bde3ed','#89c3d2','#62a8b7'],['#f5d6c6','#c1a094','#937e75'],
    ['#d3e6fb','#9cc4da','#7392b0'],['#b4c6bf','#779f97','#486a65']
  ]
  const moonlight=['#293a62','#1f3252','#142741']
  scene.background=new T.Color()
  // The lens integrates the same air over terrain, foliage and ridges.
  const air={color:new T.Color(),sun:sun.color,density:0,daylight:0,shadow:sun.shadow}
  scene.userData.air=air
  const illuminating=atmosphere(scene,sky,offset,hdr)
  sky.traverse(obj=>obj.layers.enable(2))
  let last,climate,lamps,haze
  return (s,hour,cam,nearby,player,fall,beam,weather,mobileDetail=false)=>{
    const pixels=mobileDetail?1536:size
    if(sun.shadow.mapSize.x!==pixels){
      sun.shadow.mapSize.set(pixels,pixels)
      sun.shadow.map?.setSize(pixels,pixels)
      sun.shadow.needsUpdate=true
      texel=2*radius/pixels
    }
    // Express the road and the four touch points in the same frame.
    // The projected shadows then follow bank changes without clipping.
    const anchor=fall?player.base:player.deck
    anchor.updateWorldMatrix(true,false)
    shade.board.copy(anchor.matrixWorld).invert()
    shade.grounded.set(fall?Math.max(.05,1-fall.hip.y):1,fall?0:1)
    player.contacts.forEach((v,i)=>{
      if(!v)shade.limbs[i].set(5,5)
      else{
        const q=v.clone().applyMatrix4(shade.board)
        shade.limbs[i].set(q.x,q.z)
      }
    })
    if(nearby){
      const {car,gap}=nearby
      shade.car.set(car.x,s+gap,car.width,car.half)
      shade.lamps.x=Math.sign(car.speed)
    }else shade.car.set(0,-100,1,1)
    if(loaded!==course)rebuild()
    for(const c of chunks){
      c.group.visible=c.start>s-126 && c.start<s+172
      if(!c.group.visible)continue
      const distance=Math.abs(c.start+16-s)
      const detailed=distance<119
      if(c.stones){
        const level=!mobileDetail||distance<46?0:distance<78?1:distance<110?2:3
        c.stones.count=c.stones.stoneCounts[level]
      }
      if(c.compact!==mobileDetail){
        c.compact=mobileDetail
        for(const tree of c.trees){
          const m=tree.material
          m.setCompact?.(mobileDetail)
          tree.geometry=mobileDetail?(m.compactCrown??slimTrunk):(m.crown??trunk)
        }
      }
      for(const foliage of c.understory)foliage.visible=detailed
      // Only nearby chunks can resolve in a 96px reflection. Layer
      // membership changes as the rider crosses a chunk boundary.
      const close=c.start>s-70 && c.start<s+38
      if(c.reflected!==close){
        c.reflected=close
        for(const child of c.group.children){
          if(close)child.layers.enable(2)
          else child.layers.disable(2)
        }
      }
    }
    const skyMode=weatherTypes[weather]
    if(hour!==last || skyMode!==climate){
      climate=skyMode
      const {cloud,key,fill:diffuse,mist}=climate
      shade.storm.value=weather==='Rain'?1:0
      last=hour
      const i=palette.findIndex(key=>key[0]>hour)
      const [start,a]=palette[i-1],[end,b]=palette[i],t=(hour-start)/(end-start)
      const f=t*t*(3-2*t)
      const colors=[scene.background,air.color,ambient.color,ambient.groundColor,sun.color]
      colors.forEach((c,j)=>c.set(a[j]).lerp(new T.Color(b[j]),f))
      const ground=[0x86a456,0xe38751,0xb3d9f4,0x896148][course.index]
      ambient.groundColor.lerp(new T.Color(ground),.32*(1-a[7]))
      ambient.intensity=mix(a[5],b[5],f)
      sun.intensity=mix(a[6],b[6],f)
      lamps=mix(a[7],b[7],f)
      const path=solarPath(hour)
      air.cloud=cloud
      air.daylight=path.daylight*(1.-cloud*.65)
      air.direct=cloud?0:path.daylight
      if(cloud){
        // Diffuse skylight replaces most of the sun. Keep the existing
        // dawn / dusk palette underneath the cooler layer of cloud.
        const grey=new T.Color(weather==='Rain'?0x768496:weather==='Foggy'?0xa4aeb4:0x9ca7b2)
        grey.multiplyScalar(.09+.91*(1-lamps))
        air.color.lerp(grey,cloud*.86)
        scene.background.lerp(grey,cloud*.9)
        ambient.color.lerp(new T.Color(0xd1ddeb),cloud*(1-lamps)*.82)
        ambient.intensity*=1+(diffuse-1)*(1-lamps)
        sun.color.lerp(new T.Color(0xbfcfdd),cloud*.68)
        sun.intensity*=key
      }
      // Only one shadow map is needed. Hand the key over to the moon
      // during twilight while the sun disk and shafts fade below the peaks.
      const rise=T.MathUtils.smoothstep(hour,5,5.75)*(1-T.MathUtils.smoothstep(hour,19.5,20.5))
      offset.set(path.x,path.y,path.z).lerp(moon,1-rise).setLength(120)
      sun.intensity*=1-.76*rise*(1-path.daylight)
      leafSun.value.set(path.x,path.y,path.z,air.direct*1.36)
      skyFill.copy(ambient.color)
      groundFill.copy(ambient.groundColor)
      illuminating()
      if(hdr)ambient.intensity*=.83
      fill=ambient.intensity
      haze=[.0063,.0049,.0067,.0074][course.index]*(1+lamps*.44)+mist
      mountains.forEach((m,j)=>m.color.set(daylight[course.index][j]).multiplyScalar(.33)
        .lerp(new T.Color(moonlight[j]).multiplyScalar(.41),lamps)
        .lerp(air.color,cloud*.74))
      right.set(0,1,0).cross(offset).normalize()
      up.copy(offset).cross(right).normalize()
    }
    const drivingLights=Math.max(lamps,climate.lamps)
    city.visible=course.index===3 && lamps>.1
    city.material.opacity=lamps*.76
    shade.lamps.y=nearby?drivingLights*(1-T.MathUtils.smoothstep(Math.abs(nearby.gap),13,20)):0
    const d=Math.min(s-span.start,span.end-s)
    structure.visible=d>-198
    const inside=T.MathUtils.smoothstep(d,-3,6)
    const enclosed=span.kind==='tunnel'?inside:0
    // Clear the air in the tunnel. A little more moisture lingers in
    // wooded hollows and sheltered gullies than on an exposed ridge.
    const pocket=.5+.5*Math.cos(.034*s+Math.sin(.012*s))
    air.density=haze*(.91+.19*pocket)*(1-.65*enclosed)
    air.scatter=climate.cloud?0:(.81+.38*pocket)*(1-.82*enclosed)
    const shadeLevel=survey.cover(s)*air.daylight*(1-inside)
    scene.environmentIntensity=(.32*(1-lamps)+.065)*(1-.8*enclosed)*(1-.35*shadeLevel)
    ambient.color.copy(skyFill).lerp(coolSky,.32*shadeLevel)
    ambient.groundColor.copy(groundFill).lerp(bounceTint,.38*shadeLevel)
    const spacing=shade.cover.z
    const nearest=span.start+spacing*Math.round((s-span.start)/spacing)
    const falloff=1-T.MathUtils.smoothstep(Math.abs(nearest-s),1.6,Math.min(7,spacing*.5))
    lamp.position.fromArray(point(nearest,0,4.27))
    lamp.intensity=(lamps+span.cover)*falloff*inside*14
    ambient.intensity=fill*(1-inside*span.cover*.63)*(1-.23*shadeLevel)
    sky.position.copy(cam.position)
    shadowCenter.fromArray(point(s+33))
    for(const axis of [right,up]){
      const d=shadowCenter.dot(axis)
      shadowCenter.addScaledVector(axis,Math.round(d/texel)*texel-d)
    }
    sun.target.position.copy(shadowCenter)
    sun.position.copy(shadowCenter).add(offset)
    const light=drivingLights+(1-drivingLights)*enclosed*.44
    source.value.set(beam.position.x,beam.position.y,beam.position.z,light)
    aim.value.subVectors(beam.target.position,beam.position).normalize()
    return light
  }
}
