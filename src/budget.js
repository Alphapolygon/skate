// Use display frame intervals, never the simulation clock or replay speed.
// Collect long enough windows to tolerate a missed vsync or shader upload.
const scales=[1,.88,.8,.72]
export function mobileBudget(){
  let level=0,frames=0,total=0,slow=0,fast=0,recovery=8
  return function sample(seconds){
    if(!(seconds>0) || seconds>.1){
      frames=total=slow=fast=0
      return scales[level]
    }
    frames++
    total+=seconds
    if(total<.75)return scales[level]
    const ms=1000*total/frames
    frames=total=0
    slow=ms>17.7?slow+1:0
    fast=ms<17.1?fast+1:0
    if(level<scales.length-1 && (slow>=2 || ms>22)){
      level++
      slow=fast=0
    }else if(level>0 && fast>=recovery){
      level--
      // If the device is capped at 60 we can only probe for headroom.
      // Space out further probes so a marginal phone won't keep resizing.
      recovery=Math.min(40,recovery*2)
      fast=slow=0
    }
    return scales[level]
  }
}
