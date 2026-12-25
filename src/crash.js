import * as T from '../vendor/three.module.min.js'
import {position as carPosition} from './traffic.js'
import {clamp,dt} from './ride.js'

const vec=(...a)=>new T.Vector3(...a)
const mid=(a,b)=>a.clone().lerp(b,.5)
// The crash runs in slow motion for the first .72 seconds, but traffic
// continues in real time. Convert the ragdoll clock back to the race clock.
const ageAt=t=>t<.72*.64?t/.64:t+.36*.72
const restHip=vec(0,.22,-.162)

// Verlet integration in road coordinates. The pelvis, shoulders and helmet
// form a stiff torso. Limbs have independent momentum and limited joint reach.
export function tumble(impact,run){
  const vehicle=run?.fleet.find(c=>c.id===impact.vehicle)
  const gap=vehicle?carPosition(vehicle,{starts:run.starts,time:impact.start})-run.p.s:0
  const dx=vehicle?impact.origin-vehicle.x:0
  // A low hit between a truck's wheels leaves a clear channel under it.
  const inside=vehicle?.lift && Math.abs(dx)<.77 && gap<vehicle.half+.46
  const away=Math.abs(dx)>.15?Math.sign(dx):-impact.side
  const nose=vehicle && gap>vehicle.half-.48 && Math.abs(dx)<vehicle.width-.04
  function deflect(p,radius,age,last){
    if(!vehicle)return
    const z=-gap-vehicle.speed*age
    const edge=vehicle.half+radius+.035
    if(Math.abs(p.z-z)>=edge)return
    const limit=vehicle.width+radius+.055
    if(Math.abs(p.x-vehicle.x)>=limit)return
    // Resolve the nearest face, transferring the bumper's velocity to
    // the body. Projecting a deep overlap must never add launch energy.
    function move(axis,value,velocity){
      if(last){
        const speed=(p[axis]-last[axis])/dt
        const bounce=velocity+.18*(velocity-speed)
        last[axis]=value-clamp(bounce,-21,21)*dt
      }
      p[axis]=value
    }
    if(inside){
      const offset=clamp(p.x-vehicle.x,-.89+radius,.89-radius)
      if(Math.abs(p.x-vehicle.x-offset)>.0001)move('x',vehicle.x+offset,0)
      if(p.y+radius>.72)move('y',.72-radius,0)
      return
    }
    const deep=edge-Math.abs(p.z-z)
    const side=limit-Math.abs(p.x-vehicle.x)
    if(deep<side && (nose || Math.abs(p.x-vehicle.x)<vehicle.width-.13)){
      move('z',z+Math.sign(p.z-z||1)*edge,-vehicle.speed*(age<.72?1/.64:1))
    }else move('x',vehicle.x+away*limit,away*.9)
  }
  const nodes=[],links=[]
  const side=-away
  const speed=clamp(impact.v,5,14)
  const car=impact.vehicle!=null
  const kick=(inside ? .65 : car ? 5.2 : 1.5)+impact.lateral*.22
  const impulse=nose ? Math.max(5,-vehicle.speed/.64+1) : car ? 5 : -speed*.84
  function node(x,y,z,radius,mass,extra=0){
    const p=vec((impact.origin??side*3.06)+x,y,z)
    const velocity=vec(-side*kick+x*2,3.8+z*4.8+side*x*5+extra,impulse-y*4+side*x*2)
    const n={p,last:p.clone().addScaledVector(velocity,-dt),radius,weight:1/mass}
    nodes.push(n)
    return n
  }
  function link(a,b,min=a.p.distanceTo(b.p),max=min){
    links.push({a,b,min,max})
  }
  const head=node(0,.554,.476,.18,3.5)
  const limbs=[-1,1].map(k=>({
    hip:node(k*.125,.22,-.162,.14,4),
    shoulder:node(k*.205,.325,.31,.152,3),
    elbow:node(k*.34,.16,.04,.085,1.3,1),
    hand:node(k*.445,.14,-.28,.088,.7,2.4),
    knee:node(k*.17,.46,-.515,.102,2,-1),
    foot:node(k*.3,.14,-.788,.142,1.2,-1.2)
  }))
  const core=[head,...limbs.flatMap(l=>[l.hip,l.shoulder])]
  core.forEach((a,i)=>core.slice(0,i).forEach(b=>link(a,b)))
  for(const l of limbs){
    link(l.hip,l.knee,.43)
    link(l.knee,l.foot,.44)
    link(l.hip,l.foot,.39,.86)
    link(l.shoulder,l.elbow,.326)
    link(l.elbow,l.hand,.337)
    link(l.shoulder,l.hand,.25,.65)
    link(l.hand,head,.32,1)
    link(l.shoulder,l.knee,.54,.93)
    link(l.hip,l.elbow,.25,.79)
  }
  link(limbs[0].knee,limbs[1].knee,.2,.77)
  link(limbs[0].foot,limbs[1].foot,.24,1.25)
  const delta=vec(),vel=vec()
  let tick=0
  function advance(){
    for(const n of nodes){
      vel.subVectors(n.p,n.last).multiplyScalar(.998)
      n.last.copy(n.p)
      n.p.add(vel)
      n.p.y-=9.81*dt*dt
    }
    for(let i=0;i<9;i++){
      for(const {a,b,min,max} of links){
        delta.subVectors(b.p,a.p)
        const d=delta.length()||.00001
        const adjust=(d-clamp(d,min,max))/d/(a.weight+b.weight)
        a.p.addScaledVector(delta,adjust*a.weight)
        b.p.addScaledVector(delta,-adjust*b.weight)
      }
      for(const n of nodes){
        const {p,last,radius}=n
        if(vehicle)deflect(p,radius,ageAt((tick+1)*dt),last)
        // Bounce off the bank, then skid on the tarmac.
        if(Math.abs(p.x)>3.36-radius){
          const dx=p.x-last.x
          p.x=Math.sign(p.x)*(3.36-radius)
          last.x=p.x+dx*.38
        }
        if(p.y<radius){
          const dy=p.y-last.y
          p.y=radius
          last.y=radius+Math.min(0,dy)*.26
          last.x+=(p.x-last.x)*.085
          last.z+=(p.z-last.z)*.085
        }
      }
    }
    // Prevent large corrections between a moving bumper and a joint
    // constraint from feeding energy back into the next Verlet step.
    if(vehicle)for(const {p,last} of nodes){
      vel.subVectors(p,last)
      vel.x=clamp(vel.x,-9*dt,9*dt)
      vel.y=clamp(vel.y,-10*dt,6.1*dt)
      vel.z=clamp(vel.z,-12*dt,(tick*dt<.46?21:13.6)*dt)
      if(tick>36)vel.z*=.992
      last.copy(p).sub(vel)
    }
    tick++
  }
  return function pose(age){
    // Brief slow motion at impact, then play the landing at full speed.
    const t=age-.36*Math.min(age,.72)
    while(tick<Math.floor(t/dt))advance()
    const [left,right]=limbs
    const hip=mid(left.hip.p,right.hip.p)
    const chest=mid(left.shoulder.p,right.shoulder.p)
    const x=right.shoulder.p.clone().sub(left.shoulder.p).normalize()
    const y=chest.clone().sub(hip).cross(x).normalize()
    const z=x.clone().cross(y)
    const basis=new T.Matrix4().makeBasis(x,y,z)
    basis.multiply(new T.Matrix4().makeRotationX(Math.atan2(.105,.472)))
    const rotation=new T.Quaternion().setFromRotationMatrix(basis)
    const inverse=rotation.clone().invert()
    const local=n=>n.p.clone().sub(hip).applyQuaternion(inverse).add(restHip)
    const joints=limbs.map(({knee,foot,elbow,hand})=>({
      knee:local(knee),foot:local(foot),elbow:local(elbow),hand:local(hand)
    }))
    const position=vec(0,hip.y,0).sub(restHip.clone().applyQuaternion(rotation))
    const spin=Math.min(1,t/.91)
    const boardRotation=new T.Euler(-Math.PI*2*spin,side*4.2*(1-Math.exp(-2*t)),-side*Math.PI*2*spin)
    const height=4*spin*(1-spin)*1.12+.18*Math.abs(Math.sin(t*13))*Math.max(0,1-t/1.6)
    const boardPosition=vec(car?clamp(impact.origin-side*3.2*t,-3.1,3.1):side*(2.85-5*(1-Math.exp(-2.2*t))),
      height,(car?6:-speed*1.08)*(1-Math.exp(-1.53*t)))
    if(nose)boardPosition.z=Math.max(6,impulse*.65)*(1-Math.exp(-1.53*t))
    if(vehicle)deflect(boardPosition,.25,age)
    return {hip,position,rotation,joints,boardRotation,boardPosition,side}
  }
}
