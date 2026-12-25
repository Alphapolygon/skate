import {survey} from './road.js'

const charts=new Map()
// Project the centreline left to right with the fall line horizontal.
// Use a common width, exaggerating lateral distances to fit a compact row.
export function chart(track){
  if(charts.has(track))return charts.get(track)
  const path=survey(track).slice(0,track.length+1)
  const end=path.at(-1)
  const heights=path.map(({x,z})=>x-end.x*z/end.z)
  const lo=Math.min(...heights),hi=Math.max(...heights)
  const point=s=>[(6+178*path[s].z/end.z).toFixed(1),(6+46*(heights[s]-lo)/(hi-lo||1)).toFixed(1)]
  const route=[]
  for(let i=0;i<track.length;i+=4)route.push(point(i).join(','))
  route.push(point(track.length).join(','))
  const marker=(s,gate)=>{
    const [x,y]=point(s)
    return gate?'<rect x="-2.6" y="-2.6" width="5.2" height="5.2" transform="translate('+x+' '+y+') rotate(45)"/>':
      '<circle cx="'+x+'" cy="'+y+'" r="3.7"/>'
  }
  const svg='<svg aria-hidden="true" class="chart" viewBox="0 0 190 58">'+
    '<path d="M'+route.join(' L')+'" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/>'+
    '<g fill="currentColor" stroke="#142126" stroke-width="1">'+marker(0)+marker(track.length)+'</g>'+
    '<g fill="#152728" stroke="currentColor" stroke-width="1.5">'+track.gates.map(g=>marker(g.s,true)).join('')+'</g></svg>'
  const value={svg,drop:Math.round(-end.y)}
  charts.set(track,value)
  return value
}
