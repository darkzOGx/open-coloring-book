const release='__VERSION__'
const scope=self.registration.scope,prefix='ocb:'+scope+':',cacheName=prefix+release
const files=__SHELL__
const absolute=path=>new URL(path,scope).href
const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('')
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName)
    const pending=Object.entries(files)
    async function next(){
      while(pending.length){
        const [file,hash]=pending.shift()
        const url=absolute(file)
        const res=await fetch(file==='index.html'?scope:url,{cache:'reload'})
        if(!res.ok||await sha(await res.clone().arrayBuffer())!==hash)throw Error('Incomplete app download')
        await cache.put(url,res)
      }
    }
    try{await Promise.all(Array.from({length:5},next))}
    catch(e){pending.length=0;await caches.delete(cacheName);throw e}
    // Never take over until every offline resource has passed its hash check.
    await self.skipWaiting()
  })())
})
self.addEventListener('message',event=>{
  if(event.data==='book-release')event.source?.postMessage({type:'book-release',release})
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key)
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return
  const url=new URL(event.request.url)
  url.search=''
  if(!url.href.startsWith(scope))return
  const name=url.href.slice(scope.length)||'index.html'
  if(/^pages\/[A-Z]{3}-\d{2,3}-[a-f0-9]{12}\.webp$/.test(name)&&!(name in files)){
    event.respondWith((async()=>{
      const cache=await caches.open('ocb-thumbnails-v1')
      const saved=await cache.match(url.href)
      if(saved)return saved
      const response=await fetch(event.request)
      if(response.ok)await cache.put(url.href,response.clone()).catch(()=>{})
      return response
    })())
    return
  }
  if(!Object.hasOwn(files,name))return
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName)
    const item=await cache.match(absolute(name))
    if(item)return item
    return fetch(event.request)
  })())
})
