import {mkdirSync,readFileSync,readdirSync,writeFileSync,lstatSync,unlinkSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {inflateSync} from 'node:zlib'

process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const load=path=>JSON.parse(readFileSync(path))
const base='dist'
// Never remove an arbitrary output directory. Only prune obsolete hashed pages.
mkdirSync(base,{recursive:true})
if(lstatSync(base).isSymbolicLink())throw Error('Unexpected output link')
const previous=new Set()
function inspect(dir){
  for(const entry of readdirSync(join(base,dir),{withFileTypes:true})){
    const file=dir+entry.name
    if(entry.isFile())previous.add(file)
    else if(!dir&&entry.isDirectory()&&['icons','fonts','covers','farm','pages','updates'].includes(file))inspect(file+'/')
    else throw Error('Unexpected build output: '+file)
  }
}
inspect('')
const records=load('art/files.json'),titles=load('art/titles.json')
const guides=load('art/paintbook.json').filter(Boolean)
const expert=load('art/expert.json')
const digest=data=>createHash('sha256').update(data).digest('hex')
const core={},scenes=[],ids=new Set()
function write(name,data,shell=true){
  previous.delete(name)
  const path=join(base,name)
  mkdirSync(dirname(path),{recursive:true})
  writeFileSync(path,data)
  if(shell)core[name]=digest(data)
}
const worldPages=[]
function addPage(entry,{id,title,theme,group,level,brief,guide,areas,starter,world,actor}){
  if(!/^[A-Z]{3}-\d{2,3}$/.test(id)||ids.has(id)||!entry||!title||!theme||!group)throw Error('Missing or duplicate page '+id)
  ids.add(id)
  const {sha,thumb,w,h,bytes}=entry
  const binary=readFileSync('public/pages/'+id+'.bin')
  const preview=readFileSync('public/pages/'+id+'.webp')
  if(digest(binary)!==sha||digest(preview).slice(0,12)!==thumb||bytes!==binary.length||inflateSync(binary).length!==w*h*3)throw Error('Invalid page '+id)
  const image='pages/'+id+'-'+thumb+'.webp',src='pages/'+id+'-'+sha.slice(0,12)+'.bin'
  const first=!!world||['FLR-01','SUN-02','SKY-03'].includes(id)||!!(guide&&starter)
  write(image,preview,first||id==='EXP-01'||id==='FAV-02')
  write(src,binary,first)
  const collection=world?worldPages:scenes
  collection.push({id,title,theme,group,level,brief,guide,areas,w,h,sha,bytes,src,image,previewBytes:preview.length,starter,world,actor})
}
let theme,group
for(const line of readFileSync('docs/scene-book.md','utf8').split(/\r?\n/)){
  if(line.startsWith('## '))theme=line.slice(3)
  if(line.startsWith('### '))group=line.slice(4)
  const match=/^\| ([A-Z]{3}-\d{2}) \| (Open|Balanced|Intricate) \| (.+) \|$/.exec(line)
  if(!match)continue
  const [,id,level,brief]=match,entry=records[id]
  const starter=theme==='Little Adventures'||(theme==='Animals'?['CUB-20','CAT-01','DOG-01'].includes(id):Number(id.slice(-2))<=3)
  addPage(entry,{id,title:titles[id],theme,group,level,brief,starter})
}
const favorites=load('art/favorites.json')
for(const page of favorites){
  const starter=['FAV-02','FAV-06','FAV-18','FAV-31','FAV-13'].includes(page.id)
  addPage(records[page.id],{...page,title:titles[page.id],theme:'Favorites',starter})
}
for(const page of expert){
  const starter=['EXP-01','EXP-17','EXP-39','EXP-41'].includes(page.id)
  addPage(page,{...page,theme:'Expert',level:'Expert',starter})
}
for(const page of guides){
  const starter=['CLR-001','CLR-022','CLR-031','CLR-096'].includes(page.id)
  addPage(page,{...page,theme:'Paint by Colors',starter})
}
if(guides.length!==100||expert.length!==50||favorites.length!==350||scenes.length!==1033||new Set(scenes.map(s=>s.title.toLowerCase())).size!==scenes.length)throw Error('Incomplete scene book or duplicate title')
// The stage and the studio share the same silhouettes. Keep actor slots
// stable even when the main library is reordered or filtered.
const drawings=load('art/worlds.json')
for(const [world,group,titles] of [
  ['garden','Butterfly Garden',['Painted lady','Swallowtail','Luna moth']],
  ['reef','Coral Cove',['Clownfish','Butterflyfish','Angelfish']],
  ['sky','Balloon Valley',['Diamonds','Lantern','Starburst']]
]){
  for(const [actor,title] of titles.entries()){
    const entry=drawings[worldPages.length]
    if(entry?.id!=='LIV-0'+(worldPages.length+1)||entry.w!==1536||entry.h!==1536)throw Error('Missing world drawing '+title)
    addPage(entry,{id:entry.id,title,theme:'Worlds',world,group,actor})
  }
}
write('catalog.js','export const scenes='+JSON.stringify(scenes)+'\n')
write('world-pages.js','export const worldPages='+JSON.stringify(worldPages)+'\n')
// Older paintings carry their own ink and region maps. Cache just their
// numbered keys so they can be reopened offline without a second download.
write('guide-history.js','export const previousGuides='+JSON.stringify(load('art/guide-v1.json'))+'\n')
const assets=[
  'updates/along.webp','updates/materials.webp','updates/palettes.webp',
  'updates/detail.webp','updates/brushes.webp','updates/swatches.webp',
  'updates/layers.webp','updates/light.webp','updates/linked.webp','updates/ramp.webp',
  'updates/surface.webp','updates/movie.webp','updates/book.webp',
  'updates/garden.webp','updates/living.webp','updates/reef.webp',
  'updates/gallery.webp','updates/presets.webp','updates/speed.webp',
  'apple-touch-icon.png','paints.webmanifest','farm/meadow.svg',
  'fonts/Fraunces-OFL.txt','fonts/Nunito-OFL.txt','fonts/fraunces.woff2','fonts/nunito-750.woff2',
  ...[32,120,152,167,192,512].map(size=>'icons/ocb-'+size+'.png'),
  ...['BCH-02','CUB-20','FLR-01','FRM-09','LAN-01','NAT-01','PLT-02','SKY-03','SUB-02','SUN-02'].map(id=>'covers/'+id+'.webp'),
  ...scenes.filter(s=>s.group==='Farm Friends').map(s=>'farm/'+s.id+'.webp')
]
for(const path of assets)write(path,readFileSync('public/'+path))
for(const file of readdirSync('src').sort()){
  if(!/^(?:[a-z-]+\.(?:css|js|svg)|index.html)$/.test(file))throw Error('Unknown source '+file)
  if(file!=='sw.js'&&file!=='index.html')write(file,readFileSync('src/'+file))
}
const html=readFileSync('src/index.html','utf8')
const worker=readFileSync('src/sw.js','utf8')
const version=digest(JSON.stringify(core)+html+worker).slice(0,16)
write('index.html',html.replace('__VERSION__',version))
write('sw.js',worker.replace('__VERSION__',version).replace('__SHELL__',JSON.stringify(core)),false)
write('robots.txt','User-agent: *\nAllow: /\n',false)
write('licenses.txt',readFileSync('LICENSE','utf8')+'\n'+readFileSync('ARTWORK.md','utf8'),false)
for(const file of previous){
  if(!/^pages\/[A-Z]{3}-\d{2,3}-[a-f0-9]{12}\.(webp|bin)$/.test(file)){
    throw Error('Unexpected file in dist: '+file)
  }
  unlinkSync(join(base,file))
}
console.log(scenes.length+' pages + '+worldPages.length+' world drawings · release '+version+' · '+Object.keys(core).length+' offline resources')
