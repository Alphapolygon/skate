// Weather changes illumination and visibility, never the timed simulation.
export const weatherTypes={
  Clear:    {cloud:0,   key:1,   fill:1,   mist:0,    lamps:0},
  Overcast: {cloud:.84, key:.17, fill:1.9, mist:.003, lamps:0},
  Foggy:    {cloud:.93, key:.12, fill:1.7, mist:.035, lamps:.43},
  Rain:     {cloud:1,   key:.09, fill:1.5, mist:.009, lamps:.52}
}

// A fixed civil-time arc for the fictional mountain. Use the same clock for
// all players, independent of latitude. The replay supplies the recorded hour.
export function solarPath(hour){
  const progress=Math.max(0,Math.min(1,(hour-5.75)/13.75))
  const azimuth=(progress-.5)*Math.PI+.44+.26*Math.sin(progress*Math.PI)**4
  const elevation=progress===1?0:.87*Math.sin(progress*Math.PI)
  const horizontal=Math.cos(elevation)
  const fade=Math.min(1,elevation/.23)
  return {
    x:horizontal*Math.sin(azimuth),y:Math.sin(elevation),z:-horizontal*Math.cos(azimuth),
    daylight:fade*fade*(3-2*fade)
  }
}
