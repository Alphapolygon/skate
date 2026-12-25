import {version,verify,validRace} from './run.js'
import {course,riders,mix} from './ride.js'
import {record} from './replay.js'

// The inputs are local. Rebuild the recorded traffic and poses only
// when the player chooses a ghost or opens a saved replay.
export function compatible(run,rush){
  return run?.version===version && validRace(run.race) &&
    run.race.track===course.index && run.race.rush===rush &&
    riders.includes(run.rider) && Number.isFinite(run.time) && run.time>0 &&
    run.hour>=0 && run.hour<24 && typeof run.hour==='number' && typeof run.inputs==='string'
}
// Only save the frames where the lighting clock changed. A fixed hour
// needs no changes, even for long rides. Older ghosts have no lighting list.
export function lightChanges(frames){
  const changes=[]
  for(let i=1;i<frames.length;i++){
    if(frames[i].hour!==frames[i-1].hour)changes.push([i,frames[i].hour])
  }
  return changes
}
export function rebuild(run,rush){
  if(!compatible(run,rush))return null
  const frames=[]
  const score=verify(run.race,run.inputs,(r,event)=>record(frames,r,(run.hour+r.time/3600)%24,event))
  if(!score || frames.at(-1)?.time!==run.time)return null
  if(Array.isArray(run.lighting)){
    let hour=run.hour,next=0
    for(let i=0;i<frames.length;i++){
      const change=run.lighting[next]
      if(change?.[0]===i){
        hour=change[1]
        if(!Number.isFinite(hour)||hour<0||hour>=24)return null
        next++
      }
      frames[i].hour=hour
    }
    if(next!==run.lighting.length)return null
  }
  return {frames,rider:run.rider,time:run.time}
}

// Return the first time this line was crossed. A fall holds the same
// distance for several seconds, so find the first matching sample.
export function crossing(frames,distance){
  if(distance<=0)return 0
  let lo=0,hi=frames.length-1
  if(distance>=frames[hi].p.s)return frames[hi].time
  while(hi-lo>1){
    const i=(hi+lo)>>1
    if(frames[i].p.s<distance)lo=i
    else hi=i
  }
  const a=frames[lo],b=frames[hi]
  return mix(a.time,b.time,(distance-a.p.s)/(b.p.s-a.p.s))
}
