import {version,pack,maxNameLength,validName} from './run.js'
import {challenge} from './turnstile.js'

const origin=location.origin==='https://alphapolygon.github.io'?'https://keep-rolling-scores.janne-piekkola.workers.dev':''
const $=id=>document.getElementById(id)
const week=ms=>Math.floor((ms+3*86400000)/604800000)
const errors={
  403:'Verification failed. Try again.',409:'That run has already been used.',
  410:'Run expired. Start a new run.',422:'Replay not verified. Reload the game and try a fresh run.',
  425:'Check was early. Wait a second and retry.',429:'Too many requests. Try again in a minute.'
}

export function rankings({read,save,dialog,back,format}){
  let player=read('player')
  let scope=origin?'world':'device',weekly=false,metric='time'
  let pass,run,posted=false,current
  async function request(path,signal,body){
    if(!/^[a-f0-9]{64}$/.test(player)){
      player=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')
      save('player',player)
    }
    const timeout=new AbortController()
    const cancel=()=>timeout.abort()
    const timer=setTimeout(cancel,12000)
    try{
      signal.throwIfAborted()
      signal.addEventListener('abort',cancel,{once:true})
      const headers=new Headers({Authorization:'Bearer '+player})
      if(body)headers.set('Content-Type','application/json')
      const result=await fetch(origin+path,{
        headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
        redirect:'error',credentials:'omit',signal:timeout.signal
      })
      if(!result.ok)throw Error(errors[result.status]||'Score service unavailable.')
      return await result.json()
    }catch(error){
      if(timeout.signal.aborted&&!signal.aborted)throw Error('Score service timed out. Try again.')
      if(error instanceof TypeError)throw Error('Couldn’t reach the score service. Check your connection.')
      throw error
    }finally{
      signal.removeEventListener('abort',cancel)
      clearTimeout(timer)
    }
  }
  function begin(race){
    run?.abort()
    run=new AbortController()
    posted=false
    current=null
    pass=origin?request('/runs',run.signal,race).catch(()=>null):Promise.resolve(null)
  }
  function finish(r,words){
    current={time:Math.round(r.time*100),inputs:origin && words.length===r.tick?pack(words):null}
  }
  function entry(boards){
    const signal=dialog('Post <em>run</em>',
      '<div class="result">'+format(current.time/100)+'</div><p>'+boards.course.name+' · '+boards.mode+'</p>'+
      '<label for="rider-name">Leaderboard name · 1–'+maxNameLength+' letters (A–Z)</label><input id="rider-name" type="text" autocomplete="off" autocapitalize="characters" maxlength="'+maxNameLength+'" spellcheck="false">'+
      '<p>Posting shares your leaderboard name, country, time, near misses and falls. The server replays your inputs to check the run.</p>'+
      '<p id="status" role="status"></p>',
      [['Post run',submit,'primary'],['Back',back]],back)
    const input=$('rider-name'),button=$('panel').querySelector('.primary'),status=$('status')
    const saved=read('name')
    input.value=validName(saved)?saved:'ACE'
    input.focus();input.select()
    input.oninput=()=>{
      const clean=s=>s.toUpperCase().replace(/[^A-Z]/g,'').slice(0,maxNameLength)
      const caret=clean(input.value.slice(0,input.selectionStart)).length
      input.value=clean(input.value)
      input.setSelectionRange(caret,caret)
      button.disabled=!validName(input.value)
    }
    input.onkeydown=e=>{if(e.key==='Enter')button.click()}
    async function submit(){
      const name=input.value
      if(button.disabled||!validName(name))return
      input.disabled=button.disabled=true
      status.textContent='Checking run ticket…'
      const ticketData=await pass
      if(signal.aborted)return
      if(!ticketData?.sitekey||!ticketData.ticket){
        status.textContent='No online ticket for this run. Check Device for your local times.'
        return
      }
      try{
        status.textContent='Verifying with Cloudflare…'
        const {ticket,sitekey}=ticketData
        const token=await challenge(sitekey,ticket.id,signal)
        if(signal.aborted)return
        status.textContent='Replaying run…'
        const data=await request('/scores',signal,{ticket,challenge:token,version,inputs:current.inputs,name})
        if(signal.aborted)return
        if(data.time!==current.time)throw Error('Game version mismatch.')
        posted=true
        save('name',name)
        scope='world';weekly=false;metric='time'
        board(boards,true)
      }catch(error){
        if(!signal.aborted){
          input.disabled=button.disabled=false
          status.textContent=error.message||'Verification failed. Try again.'
        }
      }
    }
  }
  function board({course,mode,records},verified=false){
    const signal=dialog('Leader<em>boards</em>',
      '<p>'+course.name+' · '+mode+'</p>'+
      '<div id="scopes"><button id="scope-world">World</button><button id="scope-country">Country</button><button id="scope-device">Device</button></div>'+
      '<div id="filters"><button id="period"></button><button id="metric"></button></div>'+
      '<div class="standing labels"><span>#</span><span>Rider</span><span>Falls</span><span>Near</span><span>Time</span></div>'+
      '<div id="standings"></div><p role="status" id="status"></p>'+
      '<div id="pages"><button id="earlier" aria-label="Previous page">‹</button><button id="return">Back</button><button id="later" aria-label="Next page">›</button></div>',
      [],back)
    let page=0,seq=0,rows=[]
    const list=$('standings'),status=$('status')
    const prev=$('earlier'),next=$('later')
    function render(){
      list.replaceChildren()
      rows.slice(page*8,(page+1)*8).forEach((row,i)=>{
        const item=document.createElement('div')
        item.className='standing'+(row.me?' self':'')
        const columns=[page*8+i+1,row.name,row.falls??'–',row.passes??'–',format(row.time/100)]
        for(const [column,label] of columns.entries()){
          const cell=document.createElement('span')
          cell.textContent=label
          if(column===1 && (scope==='device'||row.country)){
            const detail=document.createElement('small')
            detail.textContent=scope==='device'?new Date(row.date).toLocaleDateString():row.country
            cell.append(detail)
          }
          item.append(cell)
        }
        list.append(item)
      })
      prev.disabled=!page
      next.disabled=(page+1)*8>=rows.length
    }
    async function load(){
      const id=++seq
      page=0;rows=[]
      for(const key of ['world','country','device'])$('scope-'+key).setAttribute('aria-pressed',scope===key)
      $('period').textContent=weekly?'This week ↻':'All time ↻'
      $('metric').textContent=metric==='time'?'Fastest ↻':'Near misses ↻'
      render()
      if(scope==='device'){
        const now=week(Date.now())
        rows=records.filter(r=>!weekly||week(r.date)===now)
          .map(r=>({name:r.rider,passes:r.misses,falls:r.falls,time:Math.round(r.time*100),date:r.date}))
        if(metric==='time')rows.sort((a,b)=>a.time-b.time||a.date-b.date)
        if(metric==='passes')rows=rows.filter(r=>Number.isInteger(r.passes)).sort((a,b)=>b.passes-a.passes||a.date-b.date)
        rows=rows.slice(0,100)
        status.textContent='Saved on this device.'
      }else if(!origin){
        status.textContent='Online boards are available on GitHub Pages. Choose Device for local times.'
        return
      }else{
        status.textContent='Loading standings…'
        try{
          const query=new URLSearchParams({scope,period:weekly?'week':'all',metric,track:course.index,mode:mode==='Rush'?'rush':'trial'})
          const data=await request('/scores?'+query,signal)
          if(signal.aborted||id!==seq)return
          if(scope==='country'&&!data.country){
            status.textContent='Country unavailable for this connection.'
            return
          }
          rows=data.rows
          status.textContent=(verified?'Verified '+format(current.time/100)+' · ':'')+(scope==='country'?data.country:'World')+
            (data.mine?' · Your rank #'+data.mine.rank:'')
        }catch{
          if(signal.aborted||id!==seq)return
          status.textContent='Leaderboard offline. Check Device or try again.'
          const retry=document.createElement('button')
          retry.className='secondary'
          retry.textContent='Retry'
          retry.onclick=load
          list.append(retry)
          return
        }
      }
      render()
      if(!rows.length)list.textContent='No runs yet.'
    }
    prev.onclick=()=>{page--;render()}
    next.onclick=()=>{page++;render()}
    $('return').onclick=back
    for(const key of ['world','country','device'])$('scope-'+key).onclick=()=>{scope=key;load()}
    $('period').onclick=()=>{weekly=!weekly;load()}
    $('metric').onclick=()=>{metric=metric==='time'?'passes':'time';load()}
    $('scope-'+scope).focus({preventScroll:true})
    load()
  }
  return {begin,finish,entry,board,get canPost(){return !!origin&&!posted&&!!current?.inputs}}
}
