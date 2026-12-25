// Only load the third-party widget when the player chooses Post Score.
let loading
function loadWidget(){
  if(loading) return loading
  loading=new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    const failed=()=>{
      clearTimeout(timer)
      script.remove()
      delete window.onScoreWidgetReady
      loading=null
      reject(new Error('Verification unavailable'))
    }
    const timer=setTimeout(failed,12000)
    script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onScoreWidgetReady'
    script.async=true
    script.onerror=failed
    window.onScoreWidgetReady=()=>{
      if(!window.turnstile) return failed()
      clearTimeout(timer)
      delete window.onScoreWidgetReady
      resolve(window.turnstile)
    }
    document.head.appendChild(script)
  })
  return loading
}

export async function challenge(sitekey,id,signal){
  const api=await loadWidget()
  signal.throwIfAborted()
  const check=document.createElement('dialog')
  check.id='score-check'
  check.setAttribute('aria-label','Verify score')
  const host=document.createElement('div')
  const back=document.createElement('button')
  back.textContent='CANCEL VERIFICATION'
  check.append(host,back)
  document.body.appendChild(check)
  let widget,timer,cancel
  try{
    check.showModal()
    return await new Promise((resolve,reject)=>{
      cancel=()=>{
        reject(new Error('Verification interrupted. You can try again.'))
        return true
      }
      back.onclick=cancel
      check.oncancel=cancel
      check.onkeydown=e=>{if(e.key==='Escape')e.stopPropagation()}
      signal.addEventListener('abort',cancel,{once:true})
      timer=setTimeout(cancel,120000)
      widget=api.render(host,{
        sitekey,action:'post_score',cData:id,size:'compact',theme:'dark',
        retry:'never',callback:resolve,'error-callback':cancel,
        'expired-callback':cancel,'timeout-callback':cancel
      })
    })
  }finally{
    clearTimeout(timer)
    signal.removeEventListener('abort',cancel)
    if(widget!==undefined) api.remove(widget)
    check.close()
    check.remove()
  }
}
