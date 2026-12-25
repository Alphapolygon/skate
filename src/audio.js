import {scrapes} from './scrape.js'
import {course,clamp} from './road.js'
import {position} from './traffic.js'
import {structures,seam} from './landmarks.js'

// Attenuation, Doppler shift and stereo position come from the same
// vehicle schedule as contact. No second set of traffic timers.
export function acoustics(r){
  const {p}=r
  const {start,end,cover}=structures[course.index]
  const echo=cover*clamp((Math.min(p.s-start,end-p.s)+2)/6,0,1)
  let distance=38,car,gap=0
  for(const other of r.fleet){
    const d=position(other,r)-p.s
    if(Math.abs(d)<distance){
      distance=Math.abs(d)
      gap=d
      car=other
    }
  }
  if(!car)return {echo,volume:0,pan:0,hz:120}
  const dx=car.x-p.x
  const along=Math.sign(gap)*Math.max(0,distance-car.half)
  const radius=Math.hypot(dx,along,1.3)
  const approach=(p.v-car.speed)*along/radius
  const volume=clamp(1-radius/36,0,1)**2/(1+.075*radius)
  const hz=(car.lift?96:146)*(1+Math.abs(car.speed)*.013)*343/(343-approach)
  return {echo,volume,pan:clamp(dx/Math.hypot(dx,along*.32,1),-.93,.93),hz}
}

// A soft wash with separate drops hitting leaves, pavement and the shell.
// Bake the short transients into two independent loops instead of scheduling
// hundreds of AudioNodes each second. Wrap the tails across the loop point.
const rainRate=24000
export function rainChannel(data,seed){
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  let wash=0
  for(let i=0;i<data.length;i++){
    wash+=(rand()-.5-wash)*.56
    data[i]=wash*.58
  }
  for(let i=0;i<data.length;i+=1+Math.floor(rand()*127)){
    const large=rand()<.061
    const hz=large?740+rand()*1380:1600+rand()*4600
    const decay=large?104+rand()*118:35+rand()*74
    const strength=(large?.34:.24)*(.11+.89*rand()**3)
    const damp=Math.exp(-1/decay)
    const a=2*damp*Math.cos(2*Math.PI*hz/rainRate)
    let last=0,value=strength*Math.sin(2*Math.PI*hz/rainRate),env=strength
    for(let j=0;j<decay*5;j++){
      data[(i+j)%data.length]+=value*.34+(rand()-.5)*env*2.7
      const next=a*value-damp*damp*last
      last=value
      value=next
      env*=damp
    }
  }
}

export function wetMix(r,surface,rate=1){
  const p=r.p
  const speed=clamp(p.v/34,0,1.2)
  const outside=surface.rain??0
  const water=surface.water
  const road=r.crash?0:(surface.rain??water)*clamp(1-(r.off||0)*2,0,1)
  const load=1+.39*p.drag+.17*Math.abs(p.lean)
  return {
    rain:surface.rain==null?0:(.125+.067*speed)*(.12+.88*outside),
    cutoff:650+outside*(5100+1500*speed),
    spray:road*speed*load*(.041+.057*water),
    hz:(1450+1950*speed-775*water)*Math.sqrt(rate),
    dry:1-road*(.36+.3*water)
  }
}

export class RoadSound {
  start(){
    if(!window.AudioContext)return
    if(this.ctx){this.ctx.resume();return}
    const ctx=this.ctx=new AudioContext()
    const buffer=this.noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
    const data=buffer.getChannelData(0)
    for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1
    this.output=ctx.createGain()
    const limiter=ctx.createDynamicsCompressor()
    limiter.threshold.value=-7;limiter.knee.value=6;limiter.ratio.value=5
    this.output.connect(limiter).connect(ctx.destination)
    this.bus=ctx.createGain()
    this.bus.connect(this.output)
    // Reflections from the walls arrive from opposite sides, with the
    // longer path losing more high frequencies at every bounce.
    this.send=ctx.createGain()
    this.send.gain.value=0
    this.bus.connect(this.send)
    for(const side of [-1,1]){
      const delay=ctx.createDelay(.1),pan=ctx.createStereoPanner()
      const filter=ctx.createBiquadFilter(),feedback=ctx.createGain()
      delay.delayTime.value=side<0?.038:.065
      feedback.gain.value=.39
      filter.frequency.value=side<0?2700:1860
      pan.pan.value=side*.82
      this.send.connect(delay).connect(filter).connect(pan).connect(this.output)
      filter.connect(feedback).connect(delay)
    }
    const traffic=ctx.createStereoPanner()
    traffic.connect(this.bus)
    this.direction=traffic.pan
    this.motor=this.loop(buffer,'bandpass',120,traffic)
    this.tyres=this.loop(buffer,'bandpass',1200,traffic)
    this.wind=this.loop(buffer,'lowpass',380)
    this.wheels=this.loop(buffer,'bandpass',980)
    this.scrape=scrapes(ctx,this.bus)
  }
  mute(value){
    if(this.ctx)this.output.gain.setTargetAtTime(value?0:1,this.ctx.currentTime,.012)
  }
  loop(buffer,type,frequency,destination=this.bus){
    const c=this.ctx, src=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain()
    gain.gain.value=0
    src.loop=true;src.buffer=buffer
    filter.type=type;filter.frequency.value=frequency
    src.connect(filter).connect(gain).connect(destination)
    src.start()
    return {gain:gain.gain,freq:filter.frequency,rate:src.playbackRate}
  }
  update(r,surface,rate=1){
    if(!this.ctx)return
    const t=this.ctx.currentTime
    const wet=r && (surface?.rain!=null || surface?.water>0)?wetMix(r,surface,rate):null
    if(wet?.rain && !this.rain){
      const texture=this.ctx.createBuffer(2,rainRate*6,rainRate)
      rainChannel(texture.getChannelData(0),617)
      rainChannel(texture.getChannelData(1),2159)
      this.rain=this.loop(texture,'lowpass',5600,this.output)
    }
    if(this.rain){
      this.rain.gain.setTargetAtTime(wet?.rain??0,t,wet?.093:.014)
      if(wet?.rain){
        this.rain.freq.setTargetAtTime(wet.cutoff,t,.061)
        this.rain.rate.setTargetAtTime(Math.sqrt(rate),t,.08)
      }
    }
    if(wet && !this.spray)this.spray=this.loop(this.noise,'bandpass',2200)
    if(this.spray){
      this.spray.gain.setTargetAtTime(wet?.spray??0,t,wet?.044:.016)
      if(wet){
        this.spray.freq.setTargetAtTime(wet.hz,t,.028)
        this.spray.rate.setTargetAtTime(.61+wet.hz/5400,t,.05)
      }
    }
    // Keep rainfall audible while the rider tumbles, but stop wheel contact.
    if(r?.crash)r=null
    const p=r?.p
    // Derive transients from changes between neighbouring samples, both
    // live and in a replay. A seek or restart cannot play a string of hits.
    const before=this.previous
    const now=r?{time:r.time,s:p.s,passes:r.passes,boosts:r.boosts??r.rush?.used}:null
    this.previous=now
    const continuous=now && before && now.time>before.time && now.time-before.time<.26 && now.s>=before.s
    this.scrape(r,surface,rate,continuous)
    if(continuous){
      if(now.boosts>before.boosts)this.sweep(92,1250,.46,.32)
      if(now.passes>before.passes)this.sweep(480,76,.32,.55)
      const joint=seam(now.s+.35)
      if(joint>=0 && joint<now.s-before.s){
        const steel=course.index===1
        this.sweep(steel?925:418,steel?340:124,.098,.41)
        this.sweep(steel?850:392,steel?320:108,.086,.34,.9/Math.max(7,p.v))
      }
    }
    const fx=r?acoustics(r):null
    this.send.gain.setTargetAtTime(fx?fx.echo*.46:0,t,.08)
    this.tyres.gain.setTargetAtTime(fx?fx.volume*.21:0,t,.035)
    this.motor.gain.setTargetAtTime(fx?fx.volume*.86:0,t,.046)
    if(fx?.volume){
      this.direction.setTargetAtTime(fx.pan,t,.027)
      this.motor.freq.setTargetAtTime(fx.hz,t,.035)
      this.tyres.freq.setTargetAtTime(420+fx.hz*5,t,.036)
    }
    this.wind.gain.setTargetAtTime(p?p.v*.011+(p.boost||0)*.06:0,t,.09)
    this.wheels.gain.setTargetAtTime(p?p.v*.003*(wet?.dry??1)+.33*(r.off||0):0,t,.06)
    if(p){
      this.wind.freq.setTargetAtTime(110+p.v*16+(p.boost||0)*990,t,.09)
      this.wheels.freq.setTargetAtTime(340+p.v*29+Math.abs(p.lean)*360,t,.055)
    }
  }
  sweep(from,to,duration,peak,delay=0){
    const c=this.ctx,t=c.currentTime+delay
    const noise=c.createBufferSource(),filter=c.createBiquadFilter(),volume=c.createGain()
    noise.buffer=this.noise
    filter.type='bandpass'
    filter.Q.value=.72
    filter.frequency.setValueAtTime(from,t)
    filter.frequency.exponentialRampToValueAtTime(to,t+duration)
    volume.gain.setValueAtTime(0,t)
    volume.gain.linearRampToValueAtTime(peak,t+duration*.12)
    volume.gain.exponentialRampToValueAtTime(.001,t+duration)
    noise.connect(filter).connect(volume).connect(this.bus)
    noise.start(t,.15,duration)
  }
  pass({side,strength}){
    if(!this.ctx)return
    const c=this.ctx,t=c.currentTime
    const noise=c.createBufferSource(),filter=c.createBiquadFilter()
    const volume=c.createGain(),pan=c.createStereoPanner()
    noise.buffer=this.noise
    filter.type='bandpass'
    filter.Q.value=.75
    filter.frequency.setValueAtTime(1650,t)
    filter.frequency.exponentialRampToValueAtTime(145,t+.36)
    volume.gain.setValueAtTime(0,t)
    volume.gain.linearRampToValueAtTime(.57*strength,t+.035)
    volume.gain.exponentialRampToValueAtTime(.001,t+.44)
    pan.pan.setValueAtTime(side*.88,t)
    pan.pan.linearRampToValueAtTime(side*.26,t+.4)
    noise.connect(filter).connect(volume).connect(pan).connect(this.bus)
    noise.start(t,.65,.45)
  }
  crash(){
    if(!this.ctx)return
    const c=this.ctx
    for(const [delay,gain,frequency] of [[0,.85,120],[.055,.25,1600],[.77,.5,95],[.94,.18,330]]){
      const start=c.currentTime+delay
      const noise=c.createBufferSource(),filter=c.createBiquadFilter(),volume=c.createGain()
      noise.buffer=this.noise
      filter.frequency.value=frequency
      volume.gain.setValueAtTime(gain,start)
      volume.gain.exponentialRampToValueAtTime(.001,start+.33)
      noise.connect(filter).connect(volume).connect(this.bus)
      noise.start(start,delay,.34)
    }
  }
}
