import * as T from '../vendor/three.module.min.js'
import {point,bend,course} from './road.js'

// Positions are measured along the actual riding surface. Keep supports
// outside the 3.36 m crash line, with room for a truck on either bank.
export const structures=[
  {kind:'mill',start:674,end:782,bay:6,cover:.35,light:0xffae55},
  {kind:'ridge',start:990,end:1102,bay:7,cover:.1,light:0xff823a},
  {kind:'snow',start:743,end:851,bay:6,cover:.57,light:0xbbdcff},
  {kind:'tunnel',start:1056,end:1188,bay:6,cover:.84,light:0xff8034}
]
// The steel arch has no roof. Give drops already on the lens a little
// longer to run off the glass than water passing under the wheels.
export function rainExposure(s,glass=false){
  const span=structures[course.index]
  if(span.kind==='ridge')return 1
  const depth=glass?Math.min(s-span.start,span.end-s+17):Math.min(s-span.start,span.end-s)
  return 1-T.MathUtils.smoothstep(depth,glass?0:-1,glass?18:4)
}

// The audible bridge seams, road shader and helmet mount share a pitch.
export const spacing=span=>span.bay*(span.kind==='ridge'?4:2)
export function seam(s){
  const span=structures[course.index]
  if(span.cover>.4 || s<span.start-.8 || s>span.end+1)return Infinity
  const gap=spacing(span),d=s-span.start
  return d-gap*Math.round(d/gap)
}

export const fixture=new T.BoxGeometry()
export const bulb=new T.MeshBasicMaterial({color:new T.Color(3.2,2.4,1.65)})

export function landmarks(parent,batch,box,wood,sign){
  const span=structures[course.index]
  const {start,end,bay}=span
  const {put,finish}=batch(parent)
  const pos=[],colors=[],surface=[]
  const steel='#3b4347',charcoal='#282b30',rust='#7c3626',cedar='#986044',cream='#fae1ab'
  function beam(a,b,width,height,color,shape=box){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
    const len=Math.hypot(dx,dy,dz)
    put(shape,[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],
      color,width,height,len+.028,Math.atan2(dx,dz),0,-Math.asin(dy/len))
  }
  function panel(a,b,c,d,paint,s=-1,t=-1,y=0,v=0){
    surface.push(s,y,t,y,t,v,s,y,t,v,s,v)
    const color=new T.Color(paint)
    for(const v of [a,b,c,a,c,d]){
      pos.push(...v)
      colors.push(color.r,color.g,color.b)
    }
  }
  // Loft the roof and wall panels along 1 m road samples, including the
  // changing camber. Diagonal ties use the true endpoints of each bay.
  function skin(s,t,x,y,u,v,paint){
    for(let i=s;i<t;i++){
      const j=Math.min(i+1,t)
      panel(point(i,x,y),point(j,x,y),point(j,u,v),point(i,u,v),paint,i-start,j-start,y,v)
    }
  }
  function cross(s,half,h,w,d,tint,shape=box){
    beam(point(s,-half,h),point(s,half,h),d,w,tint,shape)
  }
  function lamp(s,tint){
    const yaw=-bend(s).angle
    if(span.kind==='ridge'){
      for(const side of [-1,1])put(box,point(s,.38*side,4.87),steel,.08,.56,.11,yaw)
    }
    put(box,point(s,0,4.59),charcoal,1.15,.22,.46,yaw)
    put(fixture,point(s,0,4.45),tint,.94,.085,.33,yaw)
  }
  function hazard(s,side){
    const yaw=-bend(s).angle
    const x=side*3.65
    put(box,point(s,x,1.08),charcoal,.39,1.76,.11,yaw)
    for(let i=0;i<5;i++){
      put(box,point(s,x,.45+i*.31),'#ffba30',.41,.148,.135,yaw,side*.4)
    }
  }
  function nameplate(s,height,text,bg,fg){
    const material=sign(text,bg,fg)
    const plate=new T.Mesh(new T.PlaneGeometry(3.2,.8),material)
    plate.position.fromArray(point(s,0,height))
    plate.rotation.order='YXZ'
    plate.rotation.y=-bend(s).angle
    plate.translateZ(.37)
    parent.add(plate)
  }
  function mill(s,t,index){
    const yaw=-bend(s).angle
    const edge=s===start || s===end
    if(s===start){
      cross(s,1.72,5.25,.98,.61,cream,wood)
      nameplate(s,5.25,'MILL CREEK','#492716','#ffebbb')
    }
    cross(s,3.98,4.82,.33,.32,cedar,wood)
    cross(s,3.86,5.08,.14,.36,rust,wood)
    if(index%2===0)lamp(s,cream)
    for(const side of [-1,1]){
      const x=3.79*side
      const at=(d,h,u=s)=>point(u,d*side,h)
      put(wood,at(3.79,2.23),rust,.36,5.25,.36,yaw)
      put(box,at(3.79,.31),steel,.44,.72,.44,yaw)
      for(const h of [.64,3.18,4.47])put(box,at(3.79,h),charcoal,.39,.118,.41,yaw)
      beam(at(3.78,3.17),at(2.17,4.85),.27,.26,cedar,wood)
      beam(at(4.5,4.91),at(0,6.53),.29,.21,rust,wood)
      beam(at(1.44,4.92),at(0,6.46),.16,.13,cedar,wood)
      if(edge){
        hazard(s+(s===start?-.31:.31),side)
        beam(at(4.64,4.85),at(0,6.53),.44,.27,cream,wood)
      }
      if(s===end)continue
      skin(s,t,side*3.32,-.05,side*4.08,-.05,steel)
      skin(s,t,side*3.44,-.46,side*3.44,.15,'#605754')
      skin(s,t,side*3.44,.15,side*3.92,.15,'#958375')
      for(const h of [1.01,4.51]){
        put(box,at(3.55,h),'#404147',.08,.32,.28,yaw)
        for(const y of [-.076,.076])put(box,at(3.50,h+y),'#c3abad',.032,.04,.05,yaw)
      }
      skin(s,t,side*4.54,5.02,side*.59,6.49,'#563429')
      skin(s,t,side*3.89,-.21,side*3.89,1.2,'#733525')
      for(const h of [.2,.56,.91,1.25,4.47]){
        beam(at(3.59,h),at(3.59,h,t),.17,.155,h===1.25?cream:cedar,wood)
      }
      for(const u of [.8,2.12,3.44,4.53]){
        const h=6.49-(u-.59)*.372
        beam(at(u,h),at(u,h,t),.14,.19,cedar,wood)
      }
      beam(at(3.78,1.24),at(3.78,4.56,t),.17,.22,rust,wood)
      beam(at(3.78,4.56),at(3.78,1.24,t),.17,.22,rust,wood)
      if(index%2===1){
        put(fixture,point(s,x*.935,1.09),'#ff8627',.055,.128,.16,yaw)
      }
    }
  }

  function ridge(s,t,index){
    const yaw=-bend(s).angle
    const ochre='#e88926',copper='#ab4a27',oxide='#593934',zinc='#97a7ae'
    const main=index%4===0
    // Each arch spans four bays. Connect its ends to the actual curve
    // rather than stretching one straight bridge through a hairpin.
    const height=u=>2.06+7.86*Math.sin(Math.PI*((u-start)/(4*bay)%1))
    if(index%2===0){
      const h=main?5.25:9.85
      cross(s,4.36,h,.47,.35,copper)
      for(const lift of [-.26,.26])cross(s,4.47,h+lift,.082,.55,ochre)
      for(const side of [-1,1]){
        beam(point(s,side*4.1,h-2),point(s,side*2.35,h),.23,.23,ochre)
        if(main){
          for(let offset=0;offset<4;offset++){
            put(box,point(s,side*(3.92-.46*offset),h),charcoal,.16,.51,.38,yaw,side*.54)
          }
        }
      }
      if(main)lamp(s,'#ffecb4')
    }
    for(const side of [-1,1]){
      const at=(d,h,u=s)=>point(u,d*side,h)
      const h=height(s)
      if(main){
        put(box,at(4.29,-3.3),'#716a67',1.22,10,1.42,yaw)
        put(box,at(4.21,2.95),copper,.67,5.17,.73,yaw)
        put(box,at(4.21,5.73),oxide,.81,.21,.76,yaw)
        put(fixture,at(4.21,5.95),'#ff3e12',.22,.21,.22,yaw)
        for(const y of [1.32,2.09,3.8,5.12]){
          put(box,at(4.19,y),ochre,.79,.2,.79,yaw)
          for(const k of [-1,1])put(box,at(3.77,y,s+.19*k),steel,.077,.083,.086,yaw)
        }
        hazard(s,side)
      }else{
        put(box,at(4.16,h*.5-.51),oxide,.32,h+1,.38,yaw)
        for(const d of [4,4.32])put(box,at(d,h*.5-.51),copper,.07,h+1,.49,yaw)
        put(box,at(4.12,h),ochre,.63,.57,.67,yaw)
        if(index%4===2)put(fixture,at(4.12,h+.51),'#ff3c0e',.19,.25,.19,yaw)
      }
      if(s===end)continue
      const u=index%4<2?s:t,v=u===s?t:s
      beam(at(4.16,1.2,u),at(4.16,height(v)-.19,v),.15,.22,ochre)
      for(let j=s;j<t;j++){
        beam(at(4.16,height(j),j),at(4.16,height(j+1),j+1),.47,.36,copper)
        for(const dy of [-.2,.2]){
          beam(at(4.16,height(j)+dy,j),at(4.16,height(j+1)+dy,j+1),.61,.085,ochre)
        }
      }
      skin(s,t,side*3.32,-.02,side*4.55,-.02,steel)
      skin(s,t,side*3.49,-.1,side*3.64,.52,'#77716f')
      skin(s,t,side*3.64,.52,side*3.94,.52,'#a8a195')
      for(let j=0;j<4;j++){
        const d=s+bay*j/4
        put(box,at(3.8,.58,d),steel,.136,1.18,.18,-bend(d).angle)
        if(j===0)put(fixture,at(3.64,.82,d),'#ff8b16',.07,.09,.16,yaw)
      }
      for(const y of [.72,.91,1.13]){
        beam(at(3.66,y),at(3.66,y,t),.11,.095,y===1.13?ochre:zinc)
      }
    }
  }

  function snow(s,t,index){
    const yaw=-bend(s).angle
    const blue='#277091',ice='#f4fdff',red='#da3421',cement='#818997'
    const edge=s===start || s===end
    cross(s,4.76,4.98,.55,.41,cement)
    cross(s,4.81,5.32,.19,.53,blue)
    if(index%2===0)lamp(s,'#98ceff')
    if(s===start){
      cross(s,4.9,5.43,.95,.58,blue)
      nameplate(s,5.31,'NORTH  PASS','#20506b','#e2f6ff')
      cross(s,4.92,5.93,.23,.69,ice)
      // The entrance carries a frozen cornice, well above the road.
      for(let j=0;j<52;j++){
        const d=Math.sin(j*905.73)
        const x=-4.85+.19*j
        const h=.12+.51*(.5+.5*d)**2
        const at=(a,b)=>point(s-.43,a,b)
        panel(at(x,5.97),at(x+.14,5.91),at(x+.083,5.98-h),at(x+.06,5.98-h),ice)
      }
    }
    for(const side of [-1,1]){
      const at=(x,y,u=s)=>point(u,x*side,y)
      put(box,at(4.09,2.4),cement,.66,5.28,.6,yaw)
      put(box,at(4.04,.74),blue,.72,1.64,.72,yaw)
      put(box,at(4.04,1.52),ice,.74,.12,.76,yaw)
      put(box,at(4.04,3.98),blue,.72,.16,.66,yaw)
      beam(at(4,3.34),at(2.57,4.93),.48,.48,'#a2abba')
      if(edge)hazard(s+(s===start?-.52:.52),side)
      if(s===end)continue
      if(side===-1){
        // Concrete retaining wall on the uphill side.
        skin(s,t,-4.06,-.22,-4.06,5.36,index%2?cement:'#9aa3ae')
        for(const y of [.23,.37,1.13,1.54,3.65,4.02]){
          beam(at(3.84,y),at(3.84,y,t),.12,y<1?.06:.17,y===1.54?ice:blue)
        }
        if(index%3===0){
          put(box,at(3.87,1.91,s+1.6),red,.37,.69,.44,yaw)
          put(fixture,at(3.68,2.15,s+1.6),'#ffb79b',.025,.082,.25,yaw)
        }
      }else{
        skin(s,t,side*3.59,-.3,side*3.59,.66,cement)
        skin(s,t,side*3.59,.66,side*4,.66,ice)
        beam(at(3.67,1.04),at(3.67,1.04,t),.13,.14,blue)
        put(box,at(3.77,1.0,s+3),blue,.115,.96,.12,-bend(s+3).angle)
        put(box,at(3.77,1.64,s+3),red,.112,.44,.12,-bend(s+3).angle)
      }
      put(fixture,at(3.65,.91),'#91e0ff',.06,.08,.23,yaw)
    }
    if(s===end)return
    skin(s,t,-4.97,5.17,4.97,5.17,'#677389')
    skin(s,t,-5.1,5.71,5.1,5.71,ice)
    for(const side of [-1,1]){
      skin(s,t,4.97*side,5.17,4.97*side,5.5,blue)
      skin(s,t,5.01*side,5.5,5.01*side,5.75,ice)
      for(const x of [.63,2.37,3.69]){
        beam(point(s,x*side,5.12),point(t,x*side,5.12),.19,.25,steel)
      }
    }
  }

  function tunnel(s,t,index){
    const yaw=-bend(s).angle
    const cement='#696760',ochre='#cd6822',sand='#ae9f83'
    const edge=s===start || s===end
    const arch=[[4.07,-.2],[4.07,2.44],[3.82,3.54],[3.07,4.52],[1.68,5.21],[0,5.46]]
    const light=index%2===0
    if(edge){
      cross(s,7.42,6.25,1.58,.85,cement)
      cross(s,7.61,7.08,.22,1.18,charcoal)
      cross(s,7.47,6.8,.14,.95,sand)
      if(s===start){
        nameplate(s-.16,6.17,'RAVEN  TUNNEL','#252425','#edc881')
        for(const x of [-2.7,2.7]){
          put(box,point(s-.45,x,6.21),charcoal,.62,.49,.25,yaw)
          put(fixture,point(s-.59,x,6.21),'#48f6b4',.36,.18,.07,yaw)
        }
      }
    }
    if(light){
      cross(s,2.62,4.84,.18,.35,steel)
      lamp(s,'#ffb04e')
    }
    for(const side of [-1,1]){
      const at=(x,y,u=s)=>point(u,x*side,y)
      if(edge){
        put(box,at(5.89,2.62),cement,3.25,5.79,.88,yaw)
        put(box,at(6.88,2.68),steel,.56,6.52,1.22,yaw)
        put(box,at(4.21,1.88),sand,.66,4.61,.91,yaw)
        hazard(s+(s===start?-.62:.62),side)
        for(let i=2;i<arch.length;i++){
          const [a,b]=arch[i-1],[x,y]=arch[i]
          panel(at(a,b),at(x,y),at(x,5.6),at(a,5.6),cement)
          beam(at(a,b),at(x,y),1.01,.42,sand)
        }
      }
      for(let j=1;j<arch.length;j++){
        const [a,b]=arch[j-1],[x,y]=arch[j]
        beam(at(a,b),at(x,y),.24,.19,steel)
        if(s<end)skin(s,t,side*a,b,side*x,y,j===1?'#947e68':j===2?cement:'#494747')
      }
      if(s===end)continue
      // Twin cable runs, a continuous safety stripe and recessed drains.
      skin(s,t,side*3.47,-.28,side*3.52,.23,charcoal)
      skin(s,t,side*3.52,.23,side*4.12,.23,cement)
      skin(s,t,side*3.94,.28,side*3.94,.72,steel)
      skin(s,t,side*3.94,.72,side*3.94,.96,ochre)
      skin(s,t,side*3.94,.96,side*3.94,1.05,cream)
      for(const y of [2.67,2.81]){
        beam(at(3.75,y),at(3.75,y,t),.095,.083,y===2.67?charcoal:steel)
      }
      beam(at(1.05,5.14),at(1.05,5.14,t),.15,.095,steel)
      for(let j=0;j<2;j++){
        const d=s+3*j
        put(box,at(3.83,.77,d),charcoal,.25,.25,.41,-bend(d).angle)
        put(fixture,at(3.68,.78,d),side>0?'#ff6023':'#ffb42c',.06,.083,.32,-bend(d).angle)
      }
      if(light){
        beam(at(3.69,3.51,s+1.05),at(3.69,3.51,s+3.46),.19,.25,charcoal)
        beam(at(3.59,3.39,s+1.08),at(3.59,3.39,s+3.43),.084,.13,'#ffae49',fixture)
      }
      if(index%5===3 && side===1){
        put(box,at(3.83,1.82,s+2.56),charcoal,.17,1.22,.84,-bend(s+2.56).angle)
        put(box,at(3.71,1.82,s+2.56),'#be3920',.09,.92,.62,-bend(s+2.56).angle)
        put(fixture,at(3.67,2.37,s+2.56),'#4fffee',.11,.1,.79,-bend(s+2.56).angle)
      }
    }
  }

  for(let s=start,i=0;s<=end;s+=bay,i++){
    if(span.kind==='mill')mill(s,s+bay,i)
    if(span.kind==='ridge')ridge(s,s+bay,i)
    if(span.kind==='snow')snow(s,s+bay,i)
    if(span.kind==='tunnel')tunnel(s,s+bay,i)
  }
  finish()
  if(pos.length){
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geometry.computeVertexNormals()
    const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
    if(span.kind==='tunnel' || span.kind==='snow'){
      geometry.setAttribute('surface',new T.Float32BufferAttribute(surface,2))
      material.onBeforeCompile=shader=>{
        shader.uniforms.wallTint={value:new T.Color(span.light)}
        shader.vertexShader='attribute vec2 surface; varying vec2 wall;\n'+shader.vertexShader
          .replace('#include <begin_vertex>','#include <begin_vertex>\nwall=surface;')
        shader.fragmentShader='varying vec2 wall;uniform vec3 wallTint;\n'+shader.fragmentShader
          .replace('#include <opaque_fragment>',`
            if(wall.x>=0.){
              // Light pools are baked in road coordinates. The nearby
              // point light adds moving highlights to cars and the rider.
              float d=mod(wall.x+3.8,12.)-6.;
              float h=wall.y-3.36;
              float wash=exp(-.26*d*d-.65*h*h);
              vec2 panel=fract(wall*vec2(.33333,1.33));
              vec2 seam=smoothstep(vec2(0.),fwidth(wall)*vec2(.45,1.9)+.009,panel);
              float speck=fract(sin(dot(floor(wall*vec2(23.,5.)),vec2(8.67,7.23)))*1524.23);
              float weather=.89+speck*.13;
              outgoingLight+=wallTint*wash*(diffuseColor.rgb*.76+.027);
              outgoingLight*=weather*(.86+.14*seam.x*seam.y);
              outgoingLight*=.58+.42*smoothstep(.03,1.35,wall.y);
            }
            #include <opaque_fragment>
          `)
      }
    }
    const shell=new T.Mesh(geometry,material)
    shell.castShadow=shell.receiveShadow=true
    parent.add(shell)
  }
}
