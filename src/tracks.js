// Each bend is [entry distance, exit distance, new compass heading].
// Straight sections between bends are the braking zones.
const mill=[
  // Steep launch, fast sweeper and a tightening left.
  [0,0],[44,0],[131,35],[176,35],[255,-48],[265,-48],[330,12],
  [341,12],[396,48],[416,48],[495,-62],[508,-62],[577,22],
  // Offset gates lead into the 131 degree Elbow.
  [594,22],[655,-26],[666,-26],[730,25],[774,25],[826,65],
  [842,65],[931,-66],[946,-66],[1010,7],[1021,7],[1088,-33],
  // A steep chute and back-to-back switchbacks.
  [1110,-33],[1180,46],[1215,46],[1287,-63],[1299,-63],[1376,52],
  [1392,52],[1454,-21],[1490,-21],[1555,33],[1568,33],[1630,-29],
  [1640,-29],[1694,6],[1760,6]
]
function route(bends,end){
  const points=[[0,0]]
  for(const [a,b,angle] of bends)points.push([a,points.at(-1)[1]],[b,angle])
  points.push([end+40,points.at(-1)[1]])
  return points
}

// Traffic is part of the course. Keep its layout independent of scenery edits.
export const tracks=[
  {name:'The Mill Road',key:'mill-road.v5.times',length:1720,seed:2345,trafficSeed:2396,turns:mill,
    gates:[[403,'Fern Gate'],[925,'The Elbow'],[1515,'Last Post']],
    grade:s=>.235+.094*Math.sin(.014*s+.2)+.052*Math.sin(.043*s-1.6)+.026*Math.cos(.091*s)},
  {name:'Copper Ridge',key:'copper-ridge.v1.times',length:1650,seed:6274,trafficSeed:6429,
    gates:[[388,'Old Quarry'],[791,'Red Bluff'],[1268,'The Cut']],
    grade:s=>.247+.086*Math.sin(.019*s+1)+.055*Math.cos(.054*s)+.028*Math.sin(.087*s),
    turns:route([
      [29,97,-53],[108,172,26],[180,244,-46],[257,330,68],[341,405,-31],
      [414,465,18],[471,531,-52],[544,615,69],[625,701,-71],[709,778,40],
      [790,846,-19],[853,920,57],[929,995,-63],[1006,1066,16],[1075,1126,-28],
      [1137,1197,52],[1210,1283,-72],[1296,1370,66],[1381,1443,-24],
      [1449,1496,21],[1504,1564,-49],[1571,1626,4]
    ],1650)},
  {name:'Frostline Pass',key:'frostline.v1.times',length:1740,seed:1830,trafficSeed:1931,
    gates:[[441,'North Face'],[868,'Icefall'],[1360,'Tree Line']],
    grade:s=>.255+.101*Math.sin(.011*s+.68)+.047*Math.sin(.056*s)+.021*Math.cos(.17*s),
    turns:route([
      [35,96,60],[105,181,-73],[192,266,72],[275,346,-67],[354,423,55],
      [435,493,-18],[504,573,64],[579,655,-78],[664,738,63],[748,806,-22],
      [815,873,35],[879,948,-64],[958,1034,76],[1043,1118,-72],[1126,1188,27],
      [1196,1252,-31],[1260,1319,42],[1330,1401,-72],[1411,1487,77],
      [1496,1563,-43],[1574,1636,51],[1644,1708,-12]
    ],1740)},
  {name:'Black Hollow',key:'black-hollow.v1.times',length:1760,seed:8753,trafficSeed:8913,
    gates:[[377,'The Fork'],[895,'Raven Rock'],[1408,'Deadfall']],
    grade:s=>.263+.088*Math.sin(.024*s+1.4)+.053*Math.cos(.062*s)+.029*Math.sin(.14*s),
    turns:route([
      [23,78,-59],[84,144,36],[152,205,-38],[210,267,49],[273,337,-64],
      [347,416,67],[424,493,-71],[500,560,31],[566,614,-28],[621,680,57],
      [688,757,-76],[765,841,79],[850,924,-70],[931,994,38],[1001,1055,-32],
      [1060,1117,51],[1124,1192,-69],[1200,1270,68],[1278,1347,-64],
      [1353,1410,26],[1415,1462,-31],[1469,1528,59],[1537,1608,-76],
      [1614,1684,66],[1691,1740,1]
    ],1760)}
]
tracks.forEach((track,index)=>{
  track.index=index
  track.gates=track.gates.map(([s,name])=>({s,name}))
  track.bends=track.turns.filter(([,a],i)=>i && track.turns[i-1][1]!==a).length
})

// A finish is enough, independent of rank, crash count or time.
export function unlockedThrough(boards,legacyFinish=false){
  let i=0
  while(i<tracks.length-1 && (boards[i].length || (i===0 && legacyFinish)))i++
  return i
}
