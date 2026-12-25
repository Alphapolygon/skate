import {ride,step,selectTrack,course,dt} from './ride.js'
import {tracks} from './tracks.js'
import {trafficRandom} from './traffic.js'

// A run is defined by the track, rules, traffic seed and actual inputs.
// The score service never needs to trust a reported finish time.
export const version=2
export const limit=300/dt
export const maxNameLength=10
export function validName(name){
  return typeof name==='string' && name.length<=maxNameLength && /^[A-Z]+$/.test(name)
}
export function validRace(race){
  return !!race && typeof race==='object' && Object.keys(race).length===3 &&
    Number.isInteger(race.track) && !!tracks[race.track] &&
    typeof race.rush==='boolean' && Number.isInteger(race.seed) && race.seed===(race.seed>>>0)
}
export function currentRace(rush){
  return {track:course.index,rush,seed:course.trafficSeed}
}
// Recorded ghosts and previously issued score tickets keep their original traffic.
export function raceRide({seed,rush}){
  return ride(trafficRandom(seed),rush)
}

// Signed 12-bit steering, four controls and rain. Quantize on the device before
// advancing the board so the server always sees exactly the same stick values.
export function encode({steer=0,tuck,drag,boost,wave,rain}){
  return Math.round(steer*2047)+2047 | (tuck?4096:0) | (drag?8192:0) |
    (boost?16384:0) | (wave?32768:0) | (rain?65536:0)
}
export function advance(r,word,rules=version){
  if(word&32768)r.waveEnd=r.time+1
  return step(r,{steer:((word&4095)-2047)/2047,tuck:(word>>12)&1,
    drag:(word>>13)&1,boost:!!(word&16384),rain:!!(word&65536),legacy:rules===1})
}
export function pack(words){
  let bytes=''
  // Keep the full steering precision. A trailing bit per tick records
  // changes made while paused and fits the five-minute upload budget.
  const rain=new Uint8Array(Math.ceil(words.length/8))
  for(let i=0;i<words.length;i++){
    const word=words[i]
    bytes+=String.fromCharCode(word&255,(word>>8)&255)
    if(word&65536)rain[i>>3]|=1<<(i&7)
  }
  return btoa(bytes+String.fromCharCode(...rain))
}
export function verify(race,inputs,onTick,rules=version){
  if(!validRace(race)||typeof inputs!=='string'||inputs.length>limit*17/6)return null
  let bytes
  try{bytes=atob(inputs)}catch{return null}
  // Only saved local ghosts may request the pre-weather rules.
  const old=rules===1
  const ticks=old?bytes.length/2:Math.floor(bytes.length*8/17)
  if(!Number.isInteger(ticks)||ticks>limit||btoa(bytes)!==inputs)return null
  if(!old && (bytes.length!==2*ticks+Math.ceil(ticks/8) ||
    (ticks%8 && bytes.charCodeAt(bytes.length-1)>>(ticks%8))))return null
  if(course.index!==race.track)selectTrack(race.track)
  const r=raceRide(race)
  onTick?.(r)
  for(let tick=0;tick<ticks;tick++){
    const i=tick*2
    const rain=!old && (bytes.charCodeAt(ticks*2+(tick>>3)) & (1<<(tick&7)))
    const word=bytes.charCodeAt(i)|(bytes.charCodeAt(i+1)<<8)|(rain?65536:0)
    if(r.done || (word&4095)===4095)return null
    const event=advance(r,word,rules)
    onTick?.(r,event)
  }
  if(!r.done)return null
  return {time:Math.round(r.time*100),passes:r.misses,falls:r.falls}
}
