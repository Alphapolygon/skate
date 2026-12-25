import {course,clamp} from './road.js'

const mix=(a,b,t)=>(1-t)*a+t*b
function smooth(x,a,b){
  const t=clamp((x-a)/(b-a),0,1)
  return t*t*(3-2*t)
}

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
  return 1-smooth(depth,glass?0:-1,glass?18:4)
}

// Tileable value noise. Integer periods keep both the panorama and the
// pavement continuous across their texture seams.
export function noise(x,y,w,h){
  const cell=(a,b)=>{
    let n=Math.imul(1327217885,a%w)^Math.imul(1588635695,b%h)
    n=Math.imul(n^(n>>>16),0x45d9f3b)
    return ((n^(n>>>16))>>>0)/4294967296
  }
  const i=Math.floor(x),j=Math.floor(y)
  const f=t=>t*t*(3-2*t)
  const u=f(x-i),v=f(y-j)
  return mix(mix(cell(i,j),cell(i+1,j),u),
    mix(cell(i,j+1),cell(i+1,j+1),u),v)
}

const w=256,h=1024
let tile
// A long, narrow texture keeps wet patches independent of the 6 m grit tile.
// A second, offset sample breaks up repeated patterns along the descent.
export function drainage(){
  if(tile)return tile
  const bytes=new Uint8Array(w*h)
  const gain=[1,2,4,8,16].map(f=>f**(-.75))
  for(let i=0;i<w;i++)for(let j=0;j<h;j++){
    const u=i/w,v=j/h
    let level=0
    for(let k=0;k<gain.length;k++){
      const f=1<<k
      level+=noise(u*4*f,v*12*f,4*f,12*f)*gain[k]
    }
    bytes[i+j*w]=Math.min(255,level*114)
  }
  tile={data:bytes,width:w,height:h}
  return tile
}

// Read the same two drainage layers under the wheels as the road shader.
function pool(u,v){
  const {data}=drainage()
  const x=(u-Math.floor(u))*w-.5,y=(v-Math.floor(v))*h-.5
  const i=Math.floor(x),j=Math.floor(y)
  const left=(i+w)%w,right=(i+1)%w,a=((j+h)%h)*w,b=((j+1)%h)*w
  return mix(mix(data[a+left],data[a+right],x-i),mix(data[b+left],data[b+right],x-i),y-j)/255
}
export function waterDepth(s,x,raining=true){
  const u=x/6+.5,v=s/6*.107
  const level=.74*pool(u,v)+.26*pool(u*1.7+.23,v*.58+.23)-.045*(1-Math.abs(x/3))
  return raining?smooth(level,.31,.59):smooth(level,.573,.632)
}
