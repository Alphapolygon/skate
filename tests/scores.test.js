import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import worker,{RunVerifier} from '../worker/index.js'
import {version,currentRace,raceRide,encode,advance,pack,verify} from '../src/run.js'
import {selectTrack,bend,clamp} from '../src/ride.js'
import {compatible,rebuild,crossing,lightChanges} from '../src/personal.js'
import {position} from '../src/traffic.js'

const race={track:0,rush:false,seed:491}
function pilot(config=race,rain=()=>false,rules=version){
  selectTrack(config.track)
  const r=raceRide(config),words=[]
  while(!r.done && r.time<150){
    const {s,v,x,tuck,drag}=r.p
    let c=0
    for(let d=0;d<.82*v;d+=3)c=Math.max(c,Math.abs(bend(s+d).curve))
    const car=r.fleet.find(car=>{
      const gap=position(car,r)-s
      return gap>=-car.half-1 && gap<Math.max(34,1.64*(v-car.speed))
    })
    const target=!car?0:car.lift?car.x:-Math.sign(car.x)*1.28
    const slow=c>.027&&!car?.lift
    const steer=clamp((bend(s+v*.19).curve*v*v*.275+(target-x)*3.2-r.dx*.5)/(5.65-tuck*.95+drag*.58),-1,1)
    const boost=r.rush?.cells>=1&&!r.rush.remaining&&c<.014&&v<32
    const word=encode({rain:rain(r),steer,tuck:!slow,drag:slow&&v>21,boost,wave:r.tick===100})
    words.push(word)
    advance(r,word,rules)
  }
  assert.ok(r.done)
  return {r,words,body:{name:'KIT',version,inputs:pack(words)}}
}

test('the Worker and personal ghost reproduce mid-run rain changes on the exact tick',async t=>{
  const {api,prepare}=service(t)
  const {r,body,words}=pilot(race,r=>r.tick>=97 && r.tick<5203)
  const posted=await api({body:await prepare(body)})
  assert.equal(posted.status,200)
  assert.deepEqual(posted.data,{country:'FI',time:Math.round(r.time*100),passes:r.misses,falls:r.falls})
  const run={race,version,time:r.time,hour:12,rider:'Kit',inputs:body.inputs}
  assert.deepEqual(rebuild(run,false).frames.at(-1).p,r.p)
  assert.equal(rebuild({...run,inputs:pack(words.map(w=>w&65535))},false),null)
  const bytes=atob(body.inputs)
  assert.equal(verify(race,btoa(bytes.slice(0,-1))),null)
  if(words.length%8)assert.equal(verify(race,btoa(bytes.slice(0,-1)+'\x80')),null)
})

test('old local ghosts retain their original grip and two-byte controls',()=>{
  const {r,words}=pilot(race,()=>false,1)
  const inputs=btoa(words.map(w=>String.fromCharCode(w&255,w>>8)).join(''))
  const run={race,version:1,time:r.time,hour:12,rider:'Kit',inputs}
  assert.deepEqual(rebuild(run,false).frames.at(-1).p,r.p)
  assert.equal(verify(race,inputs),null)
})

test('saved ghosts retain a fixed midnight and lighting changes made during pauses',()=>{
  const {r,body}=pilot()
  const run={race,version,time:r.time,hour:0,rider:'Kit',inputs:body.inputs,lighting:[]}
  const {frames}=rebuild(run,false)
  assert.ok(frames.every(f=>f.hour===0))
  assert.deepEqual(lightChanges(frames),[])
  for(const frame of frames){
    if(frame.time>3)frame.hour=frame.time>15?19.5:6.25
  }
  run.lighting=lightChanges(frames)
  assert.equal(run.lighting.length,2)
  assert.deepEqual(rebuild(run,false).frames.map(f=>f.hour),frames.map(f=>f.hour))
  assert.equal(rebuild({...run,lighting:[[5,24]]},false),null)
})

test('personal replays keep changes of weather independent of the lighting clock',()=>{
  const {r,body}=pilot()
  const run={race,version,time:r.time,hour:8,rider:'Kit',inputs:body.inputs,lighting:[]}
  const {frames}=rebuild(run,false)
  assert.ok(frames.every(f=>f.weather==='Clear'))
  for(const [i,frame] of frames.entries()){
    frame.weather=i<12?'Rain':i<50?'Foggy':i<250?'Overcast':'Clear'
    if(i>22)frame.hour=9
  }
  run.lighting=lightChanges(frames)
  assert.deepEqual(run.lighting,[[0,8,'Rain'],[12,8,'Foggy'],[23,9],[50,9,'Overcast'],[250,9,'Clear']])
  assert.deepEqual(rebuild(run,false).frames.map(f=>f.weather),frames.map(f=>f.weather))
  assert.equal(rebuild({...run,lighting:[[0,8,'invalid']]},false),null)
})

test('personal ghost rebuilds the exact ride, isolates tracks and modes and rejects bad archives',()=>{
  const {r,body}=pilot()
  const run={race,version,time:r.time,hour:23.999,rider:'Kit',inputs:body.inputs}
  assert.equal(compatible(null,false),false)
  assert.equal(rebuild(run,true),null)
  assert.equal(rebuild({...run,time:r.time-.01},false),null)
  assert.equal(rebuild({...run,inputs:'garbage'},false),null)
  const {frames,rider}=rebuild(run,false)
  assert.equal(rider,'Kit')
  assert.equal(frames[0].hour,run.hour)
  assert.ok(frames.at(-1).hour<.1)
  assert.equal(frames.at(-1).time,r.time)
  assert.deepEqual(frames.at(-1).p,r.p)
  assert.deepEqual(frames.at(-1).fleet,r.fleet)
  assert.equal(crossing(frames,0),0)
  assert.equal(crossing(frames,r.p.s),r.time)
  selectTrack(1)
  assert.equal(rebuild(run,false),null)
  selectTrack(0)
})

test('ghost gaps use first crossing even if a tumble freezes distance',()=>{
  const frames=[0,5,5,10].map((s,time)=>({p:{s},time}))
  assert.equal(crossing(frames,2.5),.5)
  assert.equal(crossing(frames,5),1)
  assert.equal(crossing(frames,7.5),2.5)
})

// Exercise the production SQL, including the conditional upsert, in SQLite.
// Stub Siteverify and edge metadata, but use real signing and replay code.
function service(t,now=Date.now()){
  t.mock.timers.enable({apis:['Date'],now})
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec(readFileSync(new URL('../worker/schema.sql',import.meta.url),'utf8'))
  const DB={
    prepare(sql){
      const stmt=db.prepare(sql)
      return {bind(...values){
        const args=sql.includes('?1')?[Object.fromEntries(values.map((v,i)=>['?'+(i+1),v]))]:values
        return {all:()=>({results:stmt.all(...args)}),first:()=>stmt.get(...args)}
      }}
    },
    batch(statements){
      db.exec('BEGIN')
      try{
        const data=statements.map(s=>s.all())
        db.exec('COMMIT')
        return data
      }catch(e){db.exec('ROLLBACK');throw e}
    }
  }
  const GAME_ORIGIN='https://alphapolygon.github.io'
  const limiter={limit:()=>({success:true})}
  const VERIFIER={idFromName:name=>name,get:()=>({fetch:(...args)=>new RunVerifier().fetch(new Request(...args))})}
  const env={DB,VERIFIER,GAME_ORIGIN,READ_LIMIT:limiter,POST_LIMIT:limiter,RUN_LIMIT:limiter,
    RUN_SECRET:'a'.repeat(64),TURNSTILE_SECRET:'private-test',TURNSTILE_SITE_KEY:'public-test'}
  const verification={}
  const verify=t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify')
    assert.equal(options.redirect,'manual')
    const body=JSON.parse(options.body)
    assert.equal(body.secret,env.TURNSTILE_SECRET)
    return Response.json({success:true,hostname:'alphapolygon.github.io',action:'post_score',
      cdata:body.response,...verification})
  })
  const api=async({body,path='/scores',query='',id='a',country='FI',origin=GAME_ORIGIN,method=body?'POST':'GET'}={})=>{
    const headers={Origin:origin,Authorization:'Bearer '+id.repeat(64),'Content-Type':'application/json','CF-IPCountry':'ZZ'}
    const req=new Request('https://scores.example'+path+query,{method,headers,body:JSON.stringify(body)})
    req.cf={country}
    const res=await worker.fetch(req,env)
    const result=res.headers.get('content-type')?.includes('json')?await res.json():null
    return {status:res.status,data:result,headers:res.headers}
  }
  async function prepare(body,id='a',elapsed=120000,config=race){
    const res=await api({path:'/runs',method:'POST',id,body:config})
    assert.equal(res.status,200)
    assert.equal(res.data.sitekey,env.TURNSTILE_SITE_KEY)
    const {ticket}=res.data
    t.mock.timers.tick(elapsed)
    return {...body,ticket,challenge:ticket.id}
  }
  async function play(body,options={}){
    return api({...options,body:await prepare(body,options.id)})
  }
  return {db,api,env,prepare,play,verification,verify}
}



test('leaderboard names accept 1–10 letters and preserve three-letter scores',async t=>{
  const {api,prepare,verify}=service(t)
  for(const [id,seed,name] of [['a',410,'KIT'],['b',411,'J'],['c',412,'DOWNHILLER']]){
    const config={...race,seed}
    const {body}=pilot(config)
    const run=await prepare({...body,name},id,140000,config)
    if(id==='a'){
      for(const invalid of ['',null,['KIT'],'a','A B','ABC1','ABCDEFGHIJK']){
        assert.equal((await api({body:{...run,name:invalid},id})).status,422)
      }
      assert.equal(verify.mock.callCount(),0)
    }
    assert.equal((await api({body:run,id})).status,200)
  }
  for(const query of ['?scope=world','?scope=country&metric=passes&period=week']){
    const {data}=await api({query,id:'c'})
    assert.deepEqual(data.rows.map(r=>r.name).sort(),['DOWNHILLER','J','KIT'])
    assert.equal(data.mine.name,'DOWNHILLER')
  }
})

test('verified rides match finish times and close passes on all eight leaderboards',async t=>{
  const {db,api,prepare}=service(t)
  for(const track of [0,1,2,3])for(const rush of [false,true]){
    selectTrack(track)
    const config=currentRace(rush)
    const {r,body}=pilot(config)
    const posted=await api({body:await prepare(body,'a',150000,config)})
    assert.equal(posted.status,200)
    assert.deepEqual(posted.data,{country:'FI',time:Math.round(r.time*100),passes:r.misses,falls:r.falls})
    const query='?track='+track+'&mode='+(rush?'rush':'trial')
    for(const scope of ['country','world'])for(const period of ['week','all'])for(const metric of ['time','passes']){
      const {data}=await api({query:query+'&scope='+scope+'&period='+period+'&metric='+metric})
      assert.equal(data.mine.rank,1)
      assert.equal(data.rows[0].me,1)
      assert.equal(data.rows[0].time,posted.data.time)
      assert.equal(data.rows[0].passes,r.misses)
      assert.deepEqual(Object.keys(data.rows[0]).sort(),['country','falls','me','name','passes','time'])
    }
  }
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM bests').get().n,64)
  assert.deepEqual((await api({query:'?scope=country&country=FI',country:'SE'})).data.rows,[])
  assert.deepEqual((await api({query:'?scope=country',country:'XX'})).data.rows,[])
  assert.equal((await api({country:'CA'})).data.rows.length,1)
  t.mock.timers.tick(604800000)
  assert.equal((await api({query:'?period=week'})).data.rows.length,0)
  assert.equal((await api()).data.rows.length,1)
})

test('receipts are idempotent and scores require the correct player, ticket, inputs and timing',async t=>{
  const {api,prepare,verification,db}=service(t)
  const {body,words}=pilot()
  const run=await prepare(body,'a',50)
  const status=async (body,id='a')=>(await api({body,id})).status
  assert.equal(await status(run),425)
  t.mock.timers.tick(100000)
  assert.equal(await status(run,'b'),410)
  assert.equal(await status({...run,time:1}),422)
  assert.equal(await status({...run,ticket:{...run.ticket,race:{...race,rush:true}}}),410)
  assert.equal(await status({...run,inputs:'not a replay'}),422)
  assert.equal(await status({...run,inputs:pack(words.slice(1))}),422)
  assert.equal(await status({...run,inputs:pack([...words,0])}),422)
  assert.equal(await status({...run,inputs:pack([4095])}),422)
  verification.hostname='example.org'
  assert.equal(await status(run),403)
  verification.hostname='alphapolygon.github.io'
  assert.equal(await status(run),200)
  assert.equal(await status(run),200)
  assert.equal(await status(await prepare(body)),409)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM receipts').get().n,2)
  t.mock.timers.tick(900000)
  assert.equal(await status(run),410)
  assert.equal((await api({origin:'https://example.org'})).status,403)
  assert.equal((await api({path:'/runs',body:{...race,track:4}})).status,422)
  assert.equal(verify(race,'!'),null)
})

test('a faster rider ranks ahead and weekly results roll over independently',async t=>{
  const {api,prepare}=service(t)
  const results=[]
  for(const [id,seed] of [['a',400],['b',401]]){
    const config={...race,seed}
    const {body}=pilot(config)
    const res=await api({body:await prepare(body,id,140000,config),id})
    assert.equal(res.status,200)
    results.push(res.data.time)
  }
  const {data}=await api()
  assert.equal(data.mine.rank,results[0]<=results[1]?1:2)
  assert.deepEqual(data.rows.map(r=>r.time),results.sort((a,b)=>a-b))
})
