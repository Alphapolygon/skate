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
