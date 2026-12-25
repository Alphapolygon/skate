import {tracks} from './tracks.js'

export let course,length,gates,turns
export const clamp = (x,l,h) => Math.max(l,Math.min(h,x))
export const mix = (a,b,f) => a+(b-a)*f
export const bend=s=>heading(s,turns)
function heading(s,turns) {
  let i=1
  while(i<turns.length-1 && s>turns[i][0]) i++
  const [a,u]=turns[i-1], [b,v]=turns[i]
  const f=clamp((s-a)/(b-a),0,1)*Math.PI
  return {angle:mix(u,v,(1-Math.cos(f))/2)*Math.PI/180,
    curve:Math.sin(f)*(v-u)*Math.PI**2/(360*(b-a))}
}
// s measures distance along the surface, including the vertical drop.
export const grade=s=>course.grade(s)
let route
// The picker and the playable track share the same metre-by-metre survey.
// Looking at a locked course never changes the active simulation.
export function survey(track){
  const road=[{x:0,y:0,z:0}]
  for(let i=0;i<track.length+104;i++){
    const {angle}=heading(i+.5,track.turns),drop=track.grade(i+.5),run=Math.sqrt(1-drop*drop)
    road.push({x:road[i].x+Math.sin(angle)*run,y:road[i].y-drop,z:road[i].z-Math.cos(angle)*run})
  }
  return road
}
// A course is changed only from the title or results screen.
export function selectTrack(index){
  if(!tracks[index])throw new RangeError('Unknown track')
  course=tracks[index]
  length=course.length
  gates=course.gates
  turns=course.turns
  route=survey(course)
}
selectTrack(0)
export function elevation(s){
  const i=clamp(Math.floor(s),0,route.length-2)
  return mix(route[i].y,route[i+1].y,s-i)
}
export const bankAngle=s=>bend(s).curve*2.9
export function point(s,x=0,y=0) {
  const i=clamp(Math.floor(s),0,route.length-2),a=route[i],b=route[i+1]
  const {angle,curve}=bend(s)
  return [mix(a.x,b.x,s-i)+x*Math.cos(angle),mix(a.y,b.y,s-i)+y-x*curve*2.9,
    mix(a.z,b.z,s-i)+x*Math.sin(angle)]
}
