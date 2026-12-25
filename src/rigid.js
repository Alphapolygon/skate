import * as T from '../vendor/three.module.min.js'

// Batch untextured, rigid pieces in the local space of their joint.
// Keep the original triangles, normal transforms, colours and shadow flags.
// Fingers, textured details and independently articulated parts stay separate.
export function rigidParts(parent,animated=[]){
  const groups=new Map()
  for(const part of parent.children){
    const m=part.material
    if(!m?.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.map || animated.includes(part))continue
    if(!part.geometry.index || m.normalMap || m.bumpMap || m.transparent)continue
    const key=[m.roughness,m.metalness,part.castShadow,part.receiveShadow].join('/')
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(part)
  }
  for(const parts of groups.values()){
    if(parts.length<2)continue
    const pos=[],norm=[],colors=[],indices=[]
    const vertex=new T.Vector3(),normalMatrix=new T.Matrix3()
    for(const part of parts){
      part.updateMatrix()
      normalMatrix.getNormalMatrix(part.matrix)
      const {attributes,index}=part.geometry
      const start=pos.length/3
      for(let i=0;i<attributes.position.count;i++){
        vertex.fromBufferAttribute(attributes.position,i).applyMatrix4(part.matrix).toArray(pos,pos.length)
        vertex.fromBufferAttribute(attributes.normal,i).applyNormalMatrix(normalMatrix).toArray(norm,norm.length)
        part.material.color.toArray(colors,colors.length)
      }
      for(let i=0;i<index.count;i++)indices.push(start+index.getX(i))
      parent.remove(part)
    }
    const geo=new T.BufferGeometry()
    geo.setIndex(indices)
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    const material=parts[0].material.clone()
    material.color.set(0xffffff)
    material.vertexColors=true
    const mesh=new T.Mesh(geo,material)
    mesh.castShadow=parts[0].castShadow
    mesh.receiveShadow=parts[0].receiveShadow
    parent.add(mesh)
  }
}
