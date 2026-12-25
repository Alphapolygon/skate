import * as T from '../vendor/three.module.min.js'

const {sin,cos,PI}=Math

// Twill runs diagonally. Put stitching in the same UV space as the weave so
// the seam follows the folds, including when a knee is fully bent.
function weave(denim){
  const c=document.createElement('canvas')
  c.width=c.height=256
  const ctx=c.getContext('2d'),im=ctx.createImageData(256,256)
  let seed=5
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    seed=Math.imul(seed,1664525)+1013904223>>>0
    const thread=sin((x+y*2)*PI/4)*16+cos(x*PI)*7+seed/4294967296*37
    const faded=cos(x*.098+sin(y*.074))*sin(y*.049)
    const value=(denim?188:208)+thread+(denim?22:8)*faded
    im.data.set([value,value,value,255],(256*y+x)*4)
  }
  ctx.putImageData(im,0,0)
  for(const x of [64,192]){
    ctx.fillStyle='#1a162371';ctx.fillRect(x-3,0,6,256)
    ctx.fillStyle=denim?'#ffcd83bb':'#fff4d277'
    for(let i=0;i<256;i+=4)for(const d of [-2,1])ctx.fillRect(x+d,i,1,2.7)
  }
  const map=new T.CanvasTexture(c)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=4
  return map
}
const knit=weave(false),twill=weave(true)
export function fabric(color,denim=false){
  const map=denim?twill:knit
  const material=new T.MeshStandardMaterial({color,map,roughness:denim?.86:.74,bumpMap:map,bumpScale:.0012})
  material.onBeforeCompile=weathering
  return material
}

// Start with a closed unit cylinder. Each row describes an elliptical
// cross-section, its centre, and the strength of the gathered fabric.
function tailor(section,folds=0,power=1,rows=36){
  const round=u=>Math.sign(u)*Math.abs(u)**power
  const g=new T.CylinderGeometry(1,1,1,32,rows)
  const p=g.attributes.position
  for(let i=0;i<p.count;i++){
    const t=p.getY(i)+.5,x=p.getX(i),z=p.getZ(i)
    const [w,d,y,center,weight=1]=section(t)
    const f=t*39+2*x+1.4*z+sin(t*16+z)+.8*cos(7*t+3*x)
    const pleat=folds*weight*(sin(f)+.38*sin(f*2)+.18*cos(3*f+x))
    p.setXYZ(i,round(x)*(w+pleat),y,center+round(z)*(d+pleat))
  }
  g.computeVertexNormals()
  return g
}
export function limb(r,end){
  return tailor(t=>{
    const radius=T.MathUtils.lerp(r,end,t)+.008*sin(PI*t)
    return [radius,radius,t-.5,0,.33+.67*Math.abs(2*t-1)]
  },.0065)
}
// A shared time and wear signal keeps the sleeves, hood and trousers in
// sync across scrubbing, camera changes and retries.
export const cloth={value:new T.Vector3()}
function weathering(shader){
  shader.uniforms.cloth=cloth
  shader.vertexShader='uniform vec3 cloth;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    float phase=uv.y*27.-cloth.x*21.+position.z*19.;
    float wave=sin(phase)+.42*sin(phase*1.72+position.x*37.);
    float flex=sin(3.14159*uv.y)*smoothstep(.012,.065,abs(position.x));
    transformed+=normal*wave*cloth.y*.0038*flex;
  `)
  shader.fragmentShader='uniform vec3 cloth;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
    #include <map_fragment>
    vec2 q=fract(vMapUv)-vec2(.26,.65);
    float scuff=1.-smoothstep(.02,.155,length(q*vec2(1.,.75)));
    float scrape=sin(420.*q.y+q.x*75.+sin(q.x*29.));
    float abrasion=scuff*cloth.z*(.25+.48*smoothstep(.22,.91,scrape));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.24,.18),abrasion);
  `)
}

export function jacket(parent,coat){
  const shape=t=>[.201+.049*Math.sin(2.42*t)**2-.082*t**12,
    .123+.023*sin(t*PI)-.033*t**9,.67*t-.192,-.255-.084*t]
  const shell=new T.Mesh(tailor(shape,.005),coat)
  shell.rotation.x=PI/2
  shell.receiveShadow=shell.castShadow=true
  parent.add(shell)
  // A folded hood rests behind the neck and wraps onto the shoulders.
  const lining=fabric(coat.color.clone().multiplyScalar(.62))
  for(let i=0;i<3;i++){
    const path=[]
    for(let j=0;j<=32;j++){
      const a=(j/32-.5)*Math.PI*1.12
      path.push(new T.Vector3((.17-i*.011)*sin(a),.362+i*.032-.052*cos(a),.383+.154*cos(a)))
    }
    const edge=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(path),32,.038-i*.004,12),i===1?lining:coat)
    edge.castShadow=edge.receiveShadow=true
    parent.add(edge)
  }
  // Recessed zip and contrasting piping along the raglan sleeve joins.
  for(const side of [-1,0,1]){
    const path=[]
    for(let i=0;i<=36;i++){
      const t=side?.57+i*.011:.026+i*.026
      const [w,h,z,y]=shape(t),angle=side*(1.36-(t-.57)*1.95)
      path.push(new T.Vector3((w+.004)*sin(angle),-y+(h+.003)*cos(angle),z))
    }
    const geo=new T.TubeGeometry(new T.CatmullRomCurve3(path),36,side?.004:.0045,6)
    const trim=new T.Mesh(geo,new T.MeshStandardMaterial({color:side?0xf9dfae:0x202730}))
    trim.receiveShadow=true
    parent.add(trim)
  }
}

export function sneaker(shoe,side){
  function layer(color,profile){
    // The shoe has straight sections between profile points, unlike a
    // pleated sleeve. Keep each contour and a midpoint for smooth normals.
    const geometry=tailor(t=>{
      const i=Math.min(profile.length-2,Math.floor(t*(profile.length-1)))
      const [y,w,back,front]=profile[i].map((v,k)=>T.MathUtils.lerp(v,profile[i+1][k],t*(profile.length-1)-i))
      return [w,(front-back)*.5,y,(front+back)*.5]
    },0,.46,2*(profile.length-1))
    const m=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.72}))
    m.receiveShadow=m.castShadow=true
    shoe.add(m)
  }
  const sole=[[-.087,.018],[-.074,.05],[-.041,.062],[.04,.061],[.118,.07],[.169,.065],[.195,.044],[.204,.014]]
  for(const [color,l,h] of [[0x483633,-.142,-.127],[0xf6e5c4,-.131,-.096],[0x3e4543,-.112,-.108]]){
    layer(color,sole.map(([y,w])=>[y,w+(h===-.108?.001:0),l,h]))
  }
  layer(0xd5b98d,[[-.081,.027,-.101,.006],[-.058,.056,-.105,.035],[.015,.062,-.105,.055],
    [.074,.055,-.103,.039],[.137,.067,-.104,-.002],[.184,.053,-.104,-.022],[.202,.013,-.106,-.054]])
  layer(0xf8edd1,[[.139,.067,-.104,-.001],[.17,.063,-.104,-.011],[.195,.044,-.104,-.023],[.203,.014,-.106,-.054]])
  layer(0x394751,[[-.083,.028,-.096,.008],[-.073,.051,-.096,.024],[-.061,.057,-.095,.035]])
  for(const s of [-1,1]){
    for(let j=0;j<3;j++){
      const stripe=new T.Mesh(new T.BoxGeometry(.012,.017,.103),new T.MeshStandardMaterial({color:0x293941}))
      stripe.position.set(s*.057,.01+j*.029,-.047)
      stripe.rotation.x=-.36
      shoe.add(stripe)
    }
  }
  for(let j=0;j<5;j++){
    const lace=new T.Mesh(new T.CapsuleGeometry(.0045,.078,3,6),new T.MeshStandardMaterial({color:0xfff8e6}))
    lace.position.set(0,.026+j*.021,.055-j*.009)
    lace.rotation.z=PI/2+side*(j%2?.16:-.16)
    shoe.add(lace)
  }
}
