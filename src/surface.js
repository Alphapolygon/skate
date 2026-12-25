import * as T from '../vendor/three.module.min.js'

// Tileable tangent-space detail derived from the exact aggregate in the albedo.
// CanvasTexture flips Y at upload, so image rows increase towards negative V.
export function aggregate(image){
  const n=image.width
  const ctx=image.getContext('2d')
  const src=ctx.getImageData(0,0,n,n).data
  const pixels=ctx.createImageData(n,n)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=(y*n+x)*4
    const a=src[x?i-4:i+4*n-4]-src[x===n-1?i-4*n+4:i+4]
    const b=src[y===n-1?i-4*n*(n-1):i+4*n]-src[y?i-4*n:i+4*n*(n-1)]
    const g=127/Math.hypot(a,b,78)
    pixels.data[i]=128+a*g
    pixels.data[i+1]=128+b*g
    pixels.data[i+2]=128+78*g
    pixels.data[i+3]=255
  }
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=n
  canvas.getContext('2d').putImageData(pixels,0,0)
  return tile(canvas)
}

function tile(canvas){
  const map=new T.CanvasTexture(canvas)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=4
  return map
}

// Independent 64 metre repeat so joints don't recur with the six metre grit.
// Neutral gray is untouched pavement, dark values are tar, pale ones are chips.
export function repairs(){
  let seed=3411
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const c=document.createElement('canvas')
  c.width=384;c.height=4096
  const ctx=c.getContext('2d')
  ctx.fillStyle='#808080';ctx.fillRect(0,0,c.width,c.height)
  ctx.lineJoin='round'
  for(let i=0;i<9;i++){
    const x=rand()*320,y=rand()*3660+48,w=33+rand()*74,h=49+rand()*221
    ctx.fillStyle=i%3?'#747474':'#888888'
    ctx.strokeStyle='#555';ctx.lineWidth=1.6
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+w,y+5)
    ctx.lineTo(x+w-4,y+h);ctx.lineTo(x-3,y+h-3);ctx.closePath()
    ctx.fill();ctx.stroke()
  }
  function crack(x,y,dx,dy,n,width){
    ctx.beginPath();ctx.moveTo(x,y)
    for(let i=0;i<n;i++){
      x+=dx+rand()*7-3.5;y+=dy+rand()*6-3
      ctx.lineTo(x,y)
    }
    ctx.lineWidth=width;ctx.strokeStyle='#383838b0';ctx.stroke()
    return [x,y]
  }
  for(let i=0;i<46;i++){
    const x=rand()*384,y=32+rand()*3740
    const [a,b]=crack(x,y,rand()*3-1.5,5,8+rand()*35,1+rand()*2.5)
    crack(a,b,x<192?4:-4,2,9+rand()*12,.85)
  }
  for(let i=0;i<16200;i++){
    const x=(i%2?384:0)-(i%2?1:-1)*36*rand()**2
    ctx.fillStyle=rand()<.52?'#363636':'#bcbcbc'
    ctx.fillRect(x,rand()*4096,1+rand()*2,1+rand()*4)
  }
  return tile(c)
}
