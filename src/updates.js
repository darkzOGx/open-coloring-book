// Each tab chooses its own safe moment to move to the verified release.
export function watchUpdates(position,unavailable){
  const workers=navigator.serviceWorker
  if(!workers)return
  const current=document.documentElement.dataset.release
  let registration,checking=false,pending=false,reloading=false,timer

  function apply(){
    clearTimeout(timer)
    if(!pending||reloading)return
    const view=position()
    if(!view){
      timer=setTimeout(apply,1000)
      return
    }
    // The history entry belongs to this tab, even when other books share the origin.
    history.replaceState({...history.state,bookUpdate:view},'')
    reloading=true
    location.reload()
  }
  function identify(){
    workers.controller?.postMessage('book-release')
  }
  workers.addEventListener('message',event=>{
    if(event.source!==workers.controller||event.data?.type!=='book-release')return
    pending=event.data.release!==current
    apply()
  })
  workers.addEventListener('controllerchange',identify)

  async function check(){
    if(checking||document.hidden||!navigator.onLine)return
    checking=true
    try{
      if(!registration)registration=await workers.register('sw.js',{updateViaCache:'none'})
      else if(!registration.installing)await registration.update()
    }catch{
      // A transient network failure must leave the installed book usable.
      if(!registration&&!workers.controller)unavailable()
    }finally{checking=false}
  }
  function resume(){
    if(document.hidden)return
    identify()
    check()
  }
  window.addEventListener('online',resume)
  window.addEventListener('focus',resume)
  window.addEventListener('pageshow',e=>{if(e.persisted)resume()})
  document.addEventListener('visibilitychange',resume)
  setInterval(check,60000)
  resume()
}
