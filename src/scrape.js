import {clamp} from './road.js'

// A bed of grit punctuated by small impacts. The steel plate rings briefly
// in several high bands. The sole damps the same excitation much sooner.
const sampleRate=32000
const modes=[
  [[212,.0018,.77],[505,.0014,.83],[1180,.0008,.58]],
  [[1450,.0036,.6],[2870,.006,.78],[4710,.0027,.53],[6720,.0013,.33]]
]
export function scrapeTexture(metal,strike=false){
  const data=new Float32Array(sampleRate*(strike?.09:2))
  const bands=modes[+metal].map(([hz,decay,gain])=>{
    const ring=decay*(strike && metal?2.45:1)
    const a=2*Math.PI*hz/sampleRate,d=Math.exp(-1/(sampleRate*ring))
    return {a:2*d*Math.cos(a),b:d*d,g:gain*Math.sin(a)*Math.sqrt(1-d*d),x:0,y:0}
  })
  let seed=metal?179:937,grain=0,rough=0,dc=0
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  let energy=0
  for(let i=0;i<data.length;i++){
    const t=i/sampleRate
    // Irregular clusters of aggregate break up the sustained slide.
    if(rand()<.0028)rough=rand()
    if(rand()<(metal?.018:.009))grain+=rand()**3
    grain*=metal?.944:.972
    let x=(rand()*2-1)*(.13+.32*rough+grain)
    if(strike)x=(x+(i===64?8:0))*Math.exp(-t*(metal?126:64))
    let out=x*(metal?.51:.38)
    for(const band of bands){
      const next=band.a*band.x-band.b*band.y+band.g*x
      band.y=band.x
      band.x=next
      out+=next
    }
    dc+=(out-dc)*.025
    const edge=strike?1:Math.min(1,i/96,(data.length-1-i)/96)
    data[i]=(out-dc)*edge
    energy+=data[i]**2
  }
  const scale=(strike?.14:.18)/Math.sqrt(energy/data.length)
  for(let i=0;i<data.length;i++)data[i]=Math.tanh(data[i]*scale)
  return data
}

export function friction(p,contact,i,age,rate=1){
  const metal=i<2
  const speed=clamp(p.v/36,0,1.15)
  const brake=p.drag
  const heat=metal?clamp((age-.34)/.24,0,1)*contact.pressure:0
  const load=.19+.59*contact.pressure+brake*(metal?.19:.37)
  const pitch=(.69+.43*speed+.084*brake)*Math.sqrt(rate)
  const hz=metal?1900+2700*speed+1050*brake+1100*heat:570+880*speed+720*brake
  const gain=(metal?.166:.177)*load*Math.sqrt(speed)*(1+.26*heat)
  return {gain,hz:hz*Math.sqrt(rate),pitch}
}

// One voice per palm and heel. Only a new plant makes a short impact.
// The shared road bus adds reflections in tunnels and beneath bridges.
export function scrapes(ctx,bus){
  function buffer(metal,strike){
    const data=scrapeTexture(metal,strike)
    const b=ctx.createBuffer(1,data.length,sampleRate)
    b.copyToChannel(data,0)
    return b
  }
  const voices=[]
  for(const metal of [true,false]){
    const bed=buffer(metal,false),tip=buffer(metal,true)
    for(const side of [-1,1]){
      const filter=ctx.createBiquadFilter(),volume=ctx.createGain(),pan=ctx.createStereoPanner()
      filter.Q.value=-3
      volume.gain.value=0
      pan.pan.value=side*(metal?.56:.35)
      filter.connect(volume).connect(pan).connect(bus)
      const src=ctx.createBufferSource()
      src.buffer=bed
      src.loop=true
      src.connect(filter)
      src.start(0,side<0?0:.853)
      voices.push({src,filter,gain:volume.gain,tip,down:false})
    }
  }
  return (r,surface,rate,continuous)=>{
    const t=ctx.currentTime
    voices.forEach((v,i)=>{
      const contact=r && surface?.marks[i]
      if(!contact){
        if(v.down){
          v.gain.cancelScheduledValues(t)
          v.gain.setTargetAtTime(0,t,r?.018:.006)
        }
        v.down=false
        return
      }
      const age=r.time-surface.held[i]
      const {gain,hz,pitch}=friction(r.p,contact,i,age,rate)
      const attack=!v.down && continuous && age<.1
      const glide=v.down?.025:.004
      v.src.playbackRate.setTargetAtTime(pitch,t,glide)
      if(!attack)v.filter.frequency.setTargetAtTime(hz,t,glide)
      if(attack){
        // The first knock cuts through the wind before the slower pressure
        // envelope takes over. Don't re-trigger it on a replay seek.
        const hit=ctx.createBufferSource()
        hit.buffer=v.tip
        hit.playbackRate.value=pitch
        hit.connect(v.filter)
        v.filter.frequency.setValueAtTime(hz,t)
        v.gain.setTargetAtTime(gain+.17*Math.sqrt(r.p.v/36),t,.0014)
        hit.start(t)
      }
      v.gain.setTargetAtTime(gain,t+(attack?.008:0),attack?.019:glide)
      v.down=true
    })
  }
}
