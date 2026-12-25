import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../vendor/three.module.min.js'
import {rigidParts} from '../src/rigid.js'

test('rigid batches preserve the triangles, normals, colours and shadow flags of each detail',()=>{
  const joint=new T.Group()
  const shape=new T.SphereGeometry(1,8,6)
  function detail(color){
    const part=new T.Mesh(shape,new T.MeshStandardMaterial({color}))
    joint.add(part)
    part.castShadow=part.receiveShadow=true
    return part
  }
  const a=detail(0xf56626),b=detail(0x17191e)
  a.position.set(-.02,.04,.06)
  a.rotation.set(.05,.4,.7)
  a.scale.set(.36,.03,.75)
  b.rotation.y=.56
  b.scale.set(.14,.32,.11)
  const finger=detail(0x333333),lace=detail(0xeeeeee),visor=detail(0x242424)
  lace.castShadow=false
  visor.material.map=new T.Texture()
  const original=[a,b].map(part=>{
    part.updateMatrix()
    return shape.clone().applyMatrix4(part.matrix)
  })
  rigidParts(joint,[finger])
  assert.equal(joint.children.length,4)
  for(const part of [finger,lace,visor])assert.equal(part.parent,joint)
  const mesh=joint.children.at(-1),geo=mesh.geometry
  assert.ok(mesh.castShadow && mesh.receiveShadow && mesh.material.vertexColors)
  assert.equal(geo.index.count,2*shape.index.count)
  const n=shape.attributes.position.count
  for(const [j,g] of original.entries()){
    for(const key of ['normal','position']){
      const attr=geo.attributes[key].array
      assert.deepEqual(attr.slice(3*j*n,3*(j+1)*n),g.attributes[key].array)
    }
    for(let i=0;i<shape.index.count;i++){
      assert.equal(geo.index.getX(i+j*shape.index.count),shape.index.getX(i)+j*n)
    }
    const rgb=geo.attributes.color.array.slice(3*j*n,3*j*n+3)
    assert.deepEqual(rgb,Float32Array.from([a,b][j].material.color.toArray()))
  }
})
