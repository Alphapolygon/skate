export class RoadSound {
  start(){
    if(!window.AudioContext)return
    if(this.ctx){this.ctx.resume();return}
    const ctx=this.ctx=new AudioContext()
    const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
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
    this.wind.gain.setTargetAtTime(p?p.v*.024:0,t,.09)
    this.wheels.gain.setTargetAtTime(p?.v*.003+.28*(p?.drag||0)+.33*(p?.off||0)||0,t,.06)
    if(p){
      this.wind.freq.setTargetAtTime(110+p.v*31,t,.09)
      this.wheels.freq.setTargetAtTime(340+p.v*47+Math.abs(p.lean)*360,t,.055)
    }
  }
  shutter(){
    if(!this.ctx)return
    const t=this.ctx.currentTime
    for(const d of [0,.087]){
      this.wheels.gain.setValueAtTime(.8,t+d)
      this.wheels.gain.exponentialRampToValueAtTime(.04,t+d+.042)
    }
  }
}
