import {ride,step,selectTrack,course,dt} from './ride.js'
import {tracks} from './tracks.js'

// A run is defined by the track, rules, traffic seed and actual inputs.
// The score service never needs to trust a reported finish time.
export const version=1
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
export function raceRide({seed,rush}){
  return ride(()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296),rush)
}

// Signed 12-bit steering and four controls. Quantize on the device before
// advancing the board so the server always sees exactly the same stick values.
export function encode({steer=0,tuck,drag,boost,wave}){
  return Math.round(steer*2047)+2047 | (tuck?4096:0) | (drag?8192:0) |
    (boost?16384:0) | (wave?32768:0)
}
export function advance(r,word){
  if(word&32768)r.waveEnd=r.time+1
  return step(r,{steer:((word&4095)-2047)/2047,tuck:(word>>12)&1,
    drag:(word>>13)&1,boost:!!(word&16384)})
}
export function pack(words){
  let bytes=''
  for(const word of words)bytes+=String.fromCharCode(word&255,word>>8)
  return btoa(bytes)
}
export function verify(race,inputs,onTick){
  if(!validRace(race)||typeof inputs!=='string'||inputs.length>limit*8/3)return null
  let bytes
  try{bytes=atob(inputs)}catch{return null}
  if(bytes.length%2 || btoa(bytes)!==inputs)return null
  if(course.index!==race.track)selectTrack(race.track)
  const r=raceRide(race)
  onTick?.(r)
  for(let i=0;i<bytes.length;i+=2){
    const word=bytes.charCodeAt(i)|(bytes.charCodeAt(i+1)<<8)
    if(r.done || (word&4095)===4095)return null
    const event=advance(r,word)
    onTick?.(r,event)
  }
  if(!r.done)return null
  return {time:Math.round(r.time*100),passes:r.misses,falls:r.falls}
}
