import {version,validRace} from '../src/run.js'

const lifetime=15*60*1000
const encoder=new TextEncoder()
const siteverify='https://challenges.cloudflare.com/turnstile/v0/siteverify'
const testSecret='1x0000000000000000000000000000000AA'
const testSite='1x00000000000000000000AA'

export function configured(env){
  return /^[a-f0-9]{64}$/.test(env.RUN_SECRET)&&
    !!env.TURNSTILE_SITE_KEY&&!!env.TURNSTILE_SECRET&&
    env.TURNSTILE_SITE_KEY!==env.TURNSTILE_SECRET
}

function key(env){
  return crypto.subtle.importKey('raw',encoder.encode(env.RUN_SECRET),
    {name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
}
function message(env,player,id,start,race){
  return encoder.encode(JSON.stringify(['keep-rolling',env.GAME_ORIGIN,version,player,id,start,race.track,race.rush,race.seed]))
}

// No D1 writes until a completed run is accepted. The Worker authenticates
// the issue time and player without relying on the browser's clock.
export async function issue(env,player,start,race){
  const id=crypto.randomUUID()
  const mac=await crypto.subtle.sign('HMAC',await key(env),message(env,player,id,start,race))
  const signature=Array.from(new Uint8Array(mac),b=>b.toString(16).padStart(2,'0')).join('')
  return {ticket:{id,start,race,signature},sitekey:env.TURNSTILE_SITE_KEY}
}

export async function validTicket(env,player,ticket,now){
  if(!ticket||typeof ticket!=='object'||Object.keys(ticket).length!==4||!validRace(ticket.race)) return false
  const {id,start,signature}=ticket
  if(typeof id!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)||
    typeof signature!=='string'||!/^[0-9a-f]{64}$/.test(signature)||
    !Number.isSafeInteger(start)||start>now||now-start>=lifetime) return false
  const mac=Uint8Array.from(signature.match(/../g),hex=>parseInt(hex,16))
  return crypto.subtle.verify('HMAC',await key(env),mac,message(env,player,id,start,ticket.race))
}

export async function verifyChallenge(env,request,token,id){
  const response=await fetch(siteverify,{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({secret:env.TURNSTILE_SECRET,response:token}),
    signal:AbortSignal.timeout(6000),redirect:'manual'
  })
  if(!response.ok) throw Error('Siteverify unavailable')
  const result=await response.json()
  if(result.success!==true) return false
  // Cloudflare's documented test pair returns example.com and omits the
  // custom fields. Only accept that response in the local Wrangler setup.
  if(env.TURNSTILE_SECRET===testSecret||env.TURNSTILE_SITE_KEY===testSite){
    return env.GAME_ORIGIN==='http://127.0.0.1:5173'&&new URL(request.url).hostname==='127.0.0.1'&&
      env.TURNSTILE_SECRET===testSecret&&env.TURNSTILE_SITE_KEY===testSite&&result.hostname==='example.com'
  }
  return result.hostname===new URL(env.GAME_ORIGIN).hostname&&
    result.action==='post_score'&&result.cdata===id
}
