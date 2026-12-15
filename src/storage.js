import {Paper,TILE,packTile,rgb} from './paint.js'

let db
const storeNames=['art','work','paint']
export async function init(){
  db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('Open Coloring Book',1)
    req.onupgradeneeded=()=>{
      for(const name of storeNames)req.result.createObjectStore(name)
    }
    req.onblocked=()=>reject(Error('Close any other open copies of Open Coloring Book.'))
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>resolve(req.result)
  })
  db.onversionchange=()=>{db.close();db=null}
  return new Set(await read('art','getAllKeys'))
}
function read(name,method,key){
  return new Promise((resolve,reject)=>{
    if(!db){reject(Error('Local storage is unavailable.'));return}
    const q=db.transaction(name).objectStore(name)[method](key)
    q.onsuccess=()=>resolve(q.result)
    q.onerror=()=>reject(q.error)
  })
}
function update(names,body){
  return new Promise((resolve,reject)=>{
    if(!db){reject(Error('Local storage is unavailable.'));return}
    const tx=db.transaction(names,'readwrite')
    tx.oncomplete=()=>resolve()
    tx.onabort=()=>reject(tx.error||Error('Unable to save this picture.'))
    try{body(...names.map(n=>tx.objectStore(n)),tx,reject)}
    catch(e){tx.abort();reject(e)}
  })
}
export const listWorks=()=>read('work','getAll').then(ws=>ws.sort((a,b)=>b.time-a.time))
const range=id=>IDBKeyRange.bound([id,0],[id,65535])
export async function removeWork(id){
  return update(['work','paint'],(work,paint)=>{
    work.delete(id);paint.delete(range(id));paint.delete([id,'replay'])
  })
}

// Tile keys are numeric. A separate string key keeps optional replay data out
// of tile reads, paint checkpoints and editable backups.
export const loadReplay=id=>read('paint','get',[id,'replay'])
export function saveReplay(uid,version,sequence){
  return update(['work','paint'],(works,paint)=>{
    const q=works.get(uid)
    q.onsuccess=()=>{
      if(q.result?.version===version)paint.put(sequence,[uid,'replay'])
    }
  })
}

export async function digest(buffer){
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),x=>x.toString(16).padStart(2,'0')).join('')
}
const waiting=new Map()
export function loadSource(scene,available,allowInMemory=false){
  if(!scene.sha)return Promise.resolve(null)
  if(!waiting.has(scene.sha)){
    const request=(async()=>{
      const stored=await read('art','get',scene.sha).catch(()=>null)
      if(stored&&await digest(stored)===scene.sha){available.add(scene.sha);return stored}
      available.delete(scene.sha)
      const response=await fetch(scene.src)
      if(!response.ok)throw Error('Connect to the internet to download this page.')
      const data=await response.arrayBuffer()
      if(data.byteLength!==scene.bytes||await digest(data)!==scene.sha)throw Error('The page did not download completely. Try again.')
      try{
        await update(['art'],(art)=>art.put(data,scene.sha))
        available.add(scene.sha)
      }catch(e){if(!allowInMemory)throw e}
      return data
    })()
    waiting.set(scene.sha,request.finally(()=>waiting.delete(scene.sha)))
  }
  return waiting.get(scene.sha)
}
function streamOf(data){
  // Pages already exist as byte arrays. Avoid a second Blob-backed I/O pass
  // when reading a book in a browser with networking disabled.
  const bytes=new Uint8Array(data)
  let offset=0
  return new ReadableStream({pull(controller){
    if(offset>=bytes.length){controller.close();return}
    const chunk=bytes.subarray(offset,offset+65536)
    controller.enqueue(chunk);offset+=chunk.length
  }})
}
async function expand(buffer,size){
  // A malformed backup must not be allowed to expand without limit.
  const reader=streamOf(buffer).pipeThrough(new DecompressionStream('deflate')).getReader()
  const out=new Uint8Array(size)
  let n=0
  try{
    while(true){
      const {value,done}=await reader.read()
      if(done)break
      if(n+value.length>size)throw Error('Oversized data')
      out.set(value,n);n+=value.length
    }
    if(n!==size)throw Error('Missing data')
    return out.buffer
  }finally{await reader.cancel().catch(()=>{})}
}
export async function makePaper(scene,source){
  const {w,h}=scene,n=w*h
  if(!source)return new Paper(w,h)
  const raw=await expand(source,3*n)
  const labels=new Uint16Array(raw,n,n),ink=new Uint8Array(raw,0,n)
  if(labels.includes(0))throw Error('Invalid page map')
  const paper=new Paper(w,h,labels,ink)
  if(scene.guide){
    const {colors,cells}=scene.guide
    const accents=colors.map(rgb)
    for(let i=0;i<n;i++){
      if(labels[i]<=cells.length)continue
      const color=accents[labels[i]-cells.length-1]
      paper.data[i*4]=color[0];paper.data[i*4+1]=color[1];paper.data[i*4+2]=color[2]
    }
  }
  return paper
}
export function specOf(page){
  const {id,w,h,sha,bytes,title}=page
  return {id,w,h,sha,bytes,title}
}
export async function loadPainting(work,paper){
  const parts=await read('paint','getAll',range(work.uid))
  for(const {id,pixels} of parts)paper.tile(id,pixels)
  return paper
}
export function fresh(scene){
  return {uid:crypto.randomUUID(),scene:specOf(scene),version:0,time:0,preview:null}
}

// Each completed gesture creates an atomic checkpoint. Tile copies are captured
// synchronously, before another pen-down can change these pixels.
export function checkpoint(work,tiles,view,source){
  const next={...work,view,time:Date.now(),version:work.version+1}
  return update(storeNames,(art,works,paint,tx,reject)=>{
    const current=works.get(work.uid)
    current.onsuccess=()=>{
      if((current.result?.version??0)!==work.version){
        tx.abort();reject(Error('This picture changed in another window. Save a backup to keep this copy.'))
        return
      }
      if(!work.version&&source)art.put(source,work.scene.sha)
      for(const [id,bytes] of tiles){
        const pixels=packTile(bytes)
        if(pixels.length===2&&pixels[0]===TILE*TILE&&pixels[1]===0xffffffff)paint.delete([work.uid,id])
        else paint.put({id,pixels},[work.uid,id])
      }
      works.put(next,work.uid)
    }
  }).then(()=>Object.assign(work,next))
}
export function savePreview(work,preview,view){
  return update(['work'],works=>{
    const req=works.get(work.uid)
    req.onsuccess=()=>{
      if(req.result&&req.result.version===work.version){
        work.preview=preview
        works.put({...req.result,preview,view},work.uid)
      }
    }
  })
}
const magic='Open Coloring Book 1'
export async function makeBackup(scene,paper,source,view){
  const paint=await new Response(streamOf(paper.data).pipeThrough(new CompressionStream('deflate'))).arrayBuffer()
  const header={format:magic,scene:specOf(scene),source:source?.byteLength||0,checksum:await digest(paint),view}
  const text=new TextEncoder().encode(JSON.stringify(header))
  const len=new Uint8Array(4);new DataView(len.buffer).setUint32(0,text.length)
  return new Blob([len,text,source||new Uint8Array(0),paint],{type:'application/octet-stream'})
}
export async function unpackBackup(file,catalog){
  if(!file||file.size>24*1024*1024||file.size<16)throw Error('Invalid file size')
  const data=await file.arrayBuffer(),end=4+new DataView(data).getUint32(0)
  if(end>3000||end>data.byteLength)throw Error('Invalid file header')
  const header=JSON.parse(new TextDecoder().decode(data.slice(4,end)))
  const {w,h,id,sha}=header.scene
  const item=catalog.find(row=>row.id===id)
  const validSize=item?.theme==='Expert'?w===item.w&&h===item.h:[2048,1536].includes(w)&&h===1536
  if(header.format!==magic||!validSize||!Number.isInteger(header.source)||header.source<0||header.source>3000000)throw Error('Unknown page format')
  if(!item||((id==='blank')!==(!header.source)))throw Error('Unknown drawing')
  const source=header.source?data.slice(end,end+header.source):null
  if(source&&await digest(source)!==sha)throw Error('Damaged outlines')
  const paint=data.slice(end+header.source)
  if(await digest(paint)!==header.checksum)throw Error('Damaged paint')
  const scene={id,title:item.title,w,h,sha:source?sha:undefined,bytes:header.source}
  const paper=await makePaper(scene,source)
  paper.data.set(new Uint8Array(await expand(paint,w*h*4)))
  for(let i=3;i<paper.data.length;i+=4)paper.data[i]=255
  return {scene,paper,source,view:header.view}
}
