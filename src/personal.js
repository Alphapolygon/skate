import {version,verify,validRace} from './run.js'
import {course,riders,mix} from './ride.js'
import {weatherTypes} from './sun.js'
import {record} from './replay.js'

// The inputs are local. Rebuild the recorded traffic and poses only
// when the player chooses a ghost or opens a saved replay.
export function compatible(run,rush){
  return (run?.version===version || run?.version===1) && validRace(run.race) &&
    run.race.track===course.index && run.race.rush===rush &&
    riders.includes(run.rider) && Number.isFinite(run.time) && run.time>0 &&
    run.hour>=0 && run.hour<24 && typeof run.hour==='number' && typeof run.inputs==='string'
}
// Older recordings start clear and store only hour changes. Include weather
// at the first non-clear frame, then only when it changes.
export function lightChanges(frames){
  const changes=[]
  for(let i=0;i<frames.length;i++){
    const {hour,weather}=frames[i]
    if(weather!==(frames[i-1]?.weather??'Clear'))changes.push([i,hour,weather])
    else if(i && hour!==frames[i-1].hour)changes.push([i,hour])
  }
  return changes
}
export function rebuild(run,rush){
  if(!compatible(run,rush))return null
  const frames=[]
  const score=verify(run.race,run.inputs,(r,event)=>record(frames,r,(run.hour+r.time/3600)%24,event),run.version)
  if(!score || frames.at(-1)?.time!==run.time)return null
  if(Array.isArray(run.lighting)){
    let hour=run.hour,next=0,weather='Clear'
    for(let i=0;i<frames.length;i++){
      const change=run.lighting[next]
      if(change?.[0]===i){
        hour=change[1]
        if(change.length===3){
          weather=change[2]
          if(typeof weather!=='string'||!Object.hasOwn(weatherTypes,weather))return null
        }
        if(!Number.isFinite(hour)||hour<0||hour>=24)return null
        next++
      }
      frames[i].hour=hour
      frames[i].weather=weather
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
