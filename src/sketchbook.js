import {bookFormat,digest,listWorks,loadPainting,loadReplay,makeBackup,makePaper,savedSource,
  settleRestored,stageRestored,unpackBackup,withGuide} from './storage.js'
import {bookPreferences,planPreferences} from './book-preferences.js'
import {materialSettings} from './materials.js'
import {lightingSettings} from './lighting.js'
import {normalizedGradient} from './gradients.js'
import {linkLimit} from './linked.js'
import {motionSettings} from './living-effects.js'
import {finishId} from './finishes.js'

// The file starts with a 4-byte signature, manifest length and SHA-256 in
// hex. Each entry contains a normal editable backup followed by its replay.
// Slice one entry at a time so restoring a book never expands all its layers.
const signature='SKB1',prefixBytes=72,mb=1024*1024
const encode=new TextEncoder(),decode=new TextDecoder('utf-8',{fatal:true})
function check(ok){
  if(!ok)throw Error('Invalid sketchbook')
}
function checkedSize(n,max){
  return Number.isSafeInteger(n)&&n>0&&n<=max
}
const jsonBlob=value=>new Blob([JSON.stringify(value)])
const hash=async blob=>digest(await blob.arrayBuffer())

// Only accept the local canvas encoder's image type. No external image
// references or imported markup can reach gallery cards or the video player.
function jpeg(url){
  check(typeof url==='string'&&url.length<mb&&url.startsWith('data:image/jpeg;base64,/9j/')&&
    !/[^A-Za-z0-9+/=]/.test(url.slice(23))&&url.slice(23).length%4===0)
  return url
}
export function replayData(value){
  if(value==null)return null
  const {frames,step,total}=value
  check(Array.isArray(frames)&&frames.length>0&&frames.length<=64&&Number.isSafeInteger(step)&&step>0&&
    Number.isSafeInteger(total)&&total>=0)
  return {frames:frames.map(jpeg),step,total}
}
function checkEntry(entry){
  check(checkedSize(entry.paint,89*mb)&&checkedSize(entry.extra,66*mb)&&
    checkedSize(entry.time,8640000000000000)&&/^[a-f0-9]{64}$/.test(entry.hash))
}
// Uploaded paintings carry their own checked page spec and local outlines.
const currentPage=(scene,catalog)=>scene.theme==='Uploads'?scene:catalog.find(page=>page.id===scene.id)
export async function packBook(works,catalog,history,progress){
  const preferences=bookPreferences()
  const entries=[],parts=[]
  for(const work of works){
    progress(entries.length+1,works.length)
    const current=currentPage(work.scene,catalog)
    const scene=withGuide(work.scene,current,history)
    const source=await savedSource(scene)
    const paper=await makePaper(current.original?{...scene,guide:null}:scene,source)
    await loadPainting(work,paper)
    const paint=await makeBackup(work.scene,paper,source,work.view)
    const replay=replayData(await loadReplay(work.uid))
    const extra=jsonBlob({preview:work.preview?jpeg(work.preview):null,replay})
    const part=new Blob([paint,extra])
    const entry={paint:paint.size,extra:extra.size,time:work.time,hash:await hash(part)}
    checkEntry(entry)
    entries.push(entry);parts.push(part)
  }
  // Avoid mixing tiles and views from different edits in another window.
  const latest=new Map((await listWorks()).map(w=>[w.uid,w.version]))
  if(latest.size!==works.length||works.some(w=>latest.get(w.uid)!==w.version))throw Error('Book changed')
  const manifest=jsonBlob({format:bookFormat,created:Date.now(),entries,preferences})
  check(checkedSize(manifest.size,12*mb))
  const header=new Uint8Array(prefixBytes)
  header.set(encode.encode(signature))
  new DataView(header.buffer).setUint32(4,manifest.size)
  header.set(encode.encode(await hash(manifest)),8)
  return new Blob([header,manifest,...parts],{type:'application/octet-stream'})
}

// A non-book is handled by the existing single-picture importer.
export async function readBook(file,catalog){
  const head=await file.slice(0,prefixBytes).arrayBuffer()
  if(head.byteLength<4||new DataView(head).getUint32(0)!==0x534b4231)return null
  check(head.byteLength===prefixBytes)
  const size=new DataView(head).getUint32(4)
  check(checkedSize(size,12*mb)&&file.size>=prefixBytes+size)
  const manifest=await file.slice(prefixBytes,prefixBytes+size).arrayBuffer()
  check(await digest(manifest)===decode.decode(head.slice(8)))
  const {format,created,entries,preferences}=JSON.parse(decode.decode(manifest))
  check(format===bookFormat&&checkedSize(created,8640000000000000)&&Array.isArray(entries))
  let end=prefixBytes+size
  for(const entry of entries){
    checkEntry(entry)
    entry.offset=end
    end+=entry.paint+entry.extra
  }
  check(end===file.size)
  const plan=planPreferences(preferences,catalog)
  return {created,entries,plan,preferences,file}
}

function restoreView(view,plan,scene,current){
  const out={...materialSettings(view),softInk:view.softInk===true,sizes:{}}
  out.finish=finishId(view.finish)
  const motion=motionSettings(view.motion)
  if(motion)out.motion=motion
  for(const id of ['marker','pencil','wash','blend','eraser','gradient']){
    const n=view.sizes?.[id]
    if(checkedSize(n,100))out.sizes[id]=n
  }
  if([view.x,view.y,view.zoom].every(Number.isFinite)){
    out.x=view.x;out.y=view.y;out.zoom=view.zoom
  }
  if(current.guide&&!current.original){
    out.swatch=checkedSize(view.swatch,scene.guide.colors.length)?view.swatch:0
    out.progress=checkedSize(view.progress,100)?view.progress:0
    return out
  }
  for(const key of ['color','end']){
    if(typeof view[key]==='string'&&/^#[0-9a-f]{6}$/i.test(view[key]))out[key]=view[key]
  }
  out.palette=plan.paletteId(view.palette)
  out.lighting=lightingSettings(view.lighting)
  if(Array.isArray(view.links))out.links=view.links.slice(0,linkLimit).filter(n=>checkedSize(n,65535))
  if(view.layers)out.layers=view.layers // Already validated by unpackBackup.
  return {...out,...normalizedGradient(view)}
}

async function readEntry(book,entry,catalog,history){
  const {file,plan}=book
  const {offset,paint,extra,time}=entry
  const bytes=file.slice(offset,offset+paint+extra)
  check(await hash(bytes)===entry.hash)
  const picture=await unpackBackup(bytes.slice(0,paint),catalog)
  const current=currentPage(picture.scene,catalog)
  const scene=withGuide(picture.scene,current,history)
  picture.view=restoreView(picture.view,plan,scene,current)
  const {preview,replay}=JSON.parse(decode.decode(await bytes.slice(paint).arrayBuffer()))
  const row=await stageRestored(picture,{time,preview:preview==null?null:jpeg(preview),replay:replayData(replay)})
  return {...row,sha:scene.sha}
}
export async function restoreBook(book,catalog,history,useSettings,progress){
  const rows=[]
  let rollback
  try{
    for(const entry of book.entries){
      progress(rows.length+1,book.entries.length)
      rows.push(await readEntry(book,entry,catalog,history))
    }
    rollback=book.plan.apply(useSettings)
    await settleRestored(rows,true)
    return rows
  }catch(error){
    try{rollback?.()}finally{await settleRestored(rows,false)}
    throw error
  }
}
