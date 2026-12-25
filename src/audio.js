export class RoadSound {
  start(){
    if(!window.AudioContext)return
    if(this.ctx){this.ctx.resume();return}
    const ctx=this.ctx=new AudioContext()
    const buffer=this.noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
    const data=buffer.getChannelData(0)
    for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1
    this.wind=this.loop(buffer,'lowpass',380)
    this.wheels=this.loop(buffer,'bandpass',980)
  }
  loop(buffer,type,frequency){
    const c=this.ctx, src=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain()
    gain.gain.value=0
    src.loop=true;src.buffer=buffer
    filter.type=type;filter.frequency.value=frequency
    src.connect(filter).connect(gain).connect(c.destination)
    src.start()
    return {gain:gain.gain,freq:filter.frequency}
  }
  update(p){
    if(!this.ctx)return
    const t=this.ctx.currentTime
    this.wind.gain.setTargetAtTime(p?p.v*.011+(p.boost||0)*.06:0,t,.09)
    this.wheels.gain.setTargetAtTime(p?.v*.003+.28*(p?.drag||0)+.33*(p?.off||0)||0,t,.06)
    if(p){
      this.wind.freq.setTargetAtTime(110+p.v*16+(p.boost||0)*990,t,.09)
      this.wheels.freq.setTargetAtTime(340+p.v*29+Math.abs(p.lean)*360,t,.055)
    }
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
    noise.connect(filter).connect(volume).connect(pan).connect(c.destination)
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
      noise.connect(filter).connect(volume).connect(c.destination)
      noise.start(start,delay,.34)
    }
  }
}
