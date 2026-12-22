// Check the static build before deployment. A URL is required for network checks.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {join,sep} from 'node:path'
import {scenes} from '../dist/catalog.js'
import {worldPages} from '../dist/world-pages.js'
import {previousGuides} from '../dist/guide-history.js'

const args=process.argv.slice(2)
let site
if(args.length){
  assert.ok(args.length===2&&args[0]==='--live','Usage: node tests/release.mjs [--live URL]')
  const url=new URL(args[1])
  assert.ok(url.href===url.origin+url.pathname&&url.pathname.endsWith('/'),
    'Use a directory URL ending in / without credentials, parameters or a fragment')
  assert.ok(url.protocol==='https:'||url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname),
    'Use HTTPS or a local loopback server')
  site=url
}

const get=path=>readFileSync(join('dist',path))
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const worker=get('sw.js').toString()
const release=worker.match(/^const release='([0-9a-f]{16})'$/m)?.[1]
assert.ok(release&&get('index.html').includes('data-release="'+release+'"'),'Page and worker releases must match')
const shell=JSON.parse(worker.match(/^const files=(.+)$/m)[1])
assert.ok(shell['updates.js'],'The update listener must work offline')
const valid=new Set(['sw.js','robots.txt','licenses.txt'])
assert.match(get('index.html').toString(),/<title>Open Coloring Book<\/title>/)
assert.match(get('index.html').toString(),/<meta name="referrer" content="no-referrer">/)
assert.equal(get('index.html').toString().split('href="https://customgamesandapps.com/" target="_blank" rel="noopener noreferrer"').length,2)
assert.ok(!Object.keys(shell).some(file=>file.includes('customgamesandapps.com')))
for(const file of ['index.html','catalog.js','guide-history.js','paints.webmanifest','farm/meadow.svg']){
  assert.ok(Object.hasOwn(shell,file),file+' is missing from the offline app')
}
assert.equal(scenes.length,1033)
const expert=scenes.filter(s=>s.theme==='Expert')
assert.equal(expert.length,50)
assert.equal(expert.filter(s=>s.starter).length,4)
assert.ok(expert.every(s=>s.w===2048&&s.h===2048&&s.areas>=290&&!s.guide))
assert.equal(scenes.filter(s=>s.starter).length,53)
assert.equal(scenes.filter(s=>s.guide).length,100)
assert.deepEqual(previousGuides,JSON.parse(readFileSync('art/guide-v1.json')))
assert.deepEqual(previousGuides.map(s=>s.id),scenes.filter(s=>s.guide).map(s=>s.id))
assert.equal(new Set(scenes.filter(s=>s.guide&&s.starter).map(s=>s.level)).size,4)
const animals=scenes.filter(s=>s.theme==='Animals')
assert.equal(animals.length,200)
assert.equal(new Set(animals.map(s=>s.group)).size,10)
const adventures=scenes.filter(s=>s.theme==='Little Adventures')
assert.equal(adventures.length,13)
assert.equal(adventures.filter(s=>s.group==='Farm Friends'&&s.id.startsWith('FRM-')).length,9)
assert.equal(adventures.filter(s=>s.group==='Around the World'&&s.id.startsWith('TRP-')).length,4)

for(const [file,hash] of Object.entries(shell)){
  assert.match(file,/^(?:[a-z-]+\.(?:js|css|svg|webmanifest)|index\.html|apple-touch-icon\.png|updates\/(?:along|materials|palettes|detail|brushes|swatches|layers|light|linked|ramp|surface|movie|book|garden|living|reef|gallery|presets|speed)\.webp|(?:icons|fonts|covers|farm|pages)\/[\w-]+\.(?:woff2|txt|png|webp|svg|bin))$/i)
  assert.equal(digest(get(file)),hash,file)
  valid.add(file)
}
assert.equal(worldPages.length,9)
const pages=[...scenes,...worldPages]
const favoritePages=scenes.filter(s=>s.theme==='Favorites')
assert.equal(favoritePages.length,350)
const starters=['FAV-02','FAV-06','FAV-18','FAV-31','FAV-13']
assert.deepEqual(favoritePages.filter(p=>p.starter).map(p=>p.id),starters)
assert.deepEqual(Object.values(Object.groupBy(favoritePages,p=>p.group)).map(group=>group[0].id),starters)
assert.ok(shell[favoritePages[0].image])
assert.deepEqual(favoritePages.map(p=>p.id),JSON.parse(readFileSync('art/favorites.json')).map(p=>p.id))
assert.equal(new Set(pages.map(page=>page.id)).size,pages.length)
for(const page of worldPages){
  assert.equal(shell[page.src],page.sha)
  assert.ok(shell[page.image])
}
for(const scene of pages){
  assert.match(scene.id,/^[A-Z]{3}-\d{2,3}$/)
  assert.equal(scene.src,'pages/'+scene.id+'-'+scene.sha.slice(0,12)+'.bin')
  const raw=get(scene.src)
  assert.equal(digest(raw),scene.sha,scene.id)
  assert.equal(raw.length,scene.bytes,scene.id)
  assert.match(scene.image,/^pages\/[A-Z]{3}-\d{2,3}-[a-f0-9]{12}\.webp$/)
  const thumb=get(scene.image)
  assert.equal(scene.image,'pages/'+scene.id+'-'+digest(thumb).slice(0,12)+'.webp')
  assert.equal(thumb.length,scene.previewBytes,scene.id)
  valid.add(scene.src)
  valid.add(scene.image)
}
const files=readdirSync('dist',{recursive:true}).map(path=>path.split(sep).join('/'))
const expected=new Set([...valid,'icons','fonts','farm','covers','pages','updates'])
assert.deepEqual(files.filter(path=>!expected.has(path)),[],'Unexpected deployment files')
assert.deepEqual([...expected].filter(path=>!files.includes(path)),[],'Missing deployment files')
console.log('Checked '+valid.size+' public files and '+Object.keys(shell).length+' offline resources')

if(site){
  async function verify(file){
    const url=new URL(file==='index.html'?'':file,site).href
    const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(30000)})
    assert.equal(response.status,200,url)
    const data=Buffer.from(await response.arrayBuffer())
    assert.equal(digest(data),digest(get(file)),'Unexpected release at '+url)
    const type=response.headers.get('content-type')||''
    if(file.endsWith('.webmanifest'))assert.match(type,/manifest\+json/)
    if(file.endsWith('.js'))assert.match(type,/javascript/)
    if(file.endsWith('.svg'))assert.match(type,/image\/svg\+xml/)
    // GitHub Pages sets its own cache and referrer headers.
    if(site.protocol==='https:'&&!site.hostname.endsWith('.github.io')){
      assert.equal(response.headers.get('referrer-policy'),'no-referrer')
      const cache=response.headers.get('cache-control')||''
      if(file.endsWith('.bin'))assert.match(cache,/immutable/)
      if(file==='sw.js')assert.match(cache,/no-cache/)
    }
    return data.length
  }
  const queue=[...valid]
  let bytes=0
  async function next(){
    while(queue.length){
      const file=queue.shift()
      let attempts=0
      while(true){
        try{
          const size=await verify(file)
          bytes+=size
          break
        }
        catch(e){if(e instanceof assert.AssertionError||++attempts>=3)throw e}
      }
    }
  }
  await Promise.all(Array.from({length:5},next))
  console.log('Compared '+valid.size+' responses and '+bytes+' bytes with the local build')
}
