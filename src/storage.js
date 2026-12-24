import {Paper,TILE,packTile,rgb} from './paint.js'
import {LayerStack,layerSize,layerLimit,layerSpec} from './layers.js'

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
// Paint tiles and replays use array keys. A single string key keeps local
// sections and their thumbnails together without upgrading open databases.
const uploadKey='uploads'
const uploadShelf=value=>value??{sections:[],drawings:[]}
const isUpload=id=>typeof id==='string'&&id.startsWith('upload-')
export async function listUploads(){
  return uploadShelf(await read('paint','get',uploadKey))
}
export async function updateUploads(mutate,source=null){
  let shelf
  // Always read inside the write transaction so concurrent tabs don't lose
  // each other's changes. Publish a new drawing and its outlines together.
  await update(storeNames,(art,works,paint,tx,reject)=>{
    const request=paint.get(uploadKey)
    request.onsuccess=()=>{
      try{
        shelf=uploadShelf(request.result)
        const remove=source?.removeSha
        const listed=()=>shelf.drawings.some(page=>page.sha===remove)
        const removing=remove&&listed()
        mutate(shelf)
        if(source?.buffer)art.put(source.buffer,source.sha)
        paint.put(shelf,uploadKey)
        // Saved paintings (including staged restores) share the same source.
        // A still-open blank copy writes its source at its first checkpoint.
        if(removing&&!listed()){
          const cursor=works.openCursor()
          cursor.onsuccess=()=>{
            const row=cursor.result
            if(!row)art.delete(remove)
            else if(row.value.scene.sha!==remove)row.continue()
          }
        }
      }catch(error){tx.abort();reject(error)}
    }
  })
  return shelf
}
export async function listWorks(){
  const rows=await read('work','getAll')
  // A device can shut down mid-restore. Unpublished copies stay invisible.
  const expired=rows.filter(row=>row.stagedAt&&Date.now()-row.stagedAt>86400000)
  if(expired.length)await settleRestored(expired,false).catch(()=>{})
  return rows.filter(row=>!row.stagedAt).sort((a,b)=>b.time-a.time)
}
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
      if(isUpload(scene.id)||!scene.src)throw Error('Missing saved outlines')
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
  const spec={id,w,h,sha,bytes,title}
  if(isUpload(id))spec.theme='Uploads'
  return spec
}
// Older numbered drawings must keep the color key that matches their outlines.
export function withGuide(scene,current,previous){
  if(!current.guide)return scene
  const key=scene.sha===current.sha?current:previous.find(g=>g.id===(current.original||scene.id)&&g.sha===scene.sha)
  if(!key||scene.w!==current.w||scene.h!==current.h)throw Error('Unknown numbered page')
  return {...scene,guide:key.guide}
}
export async function savedSource(scene){
  if(!scene.sha)return null
  const data=await read('art','get',scene.sha)
  if(!data||await digest(data)!==scene.sha)throw Error('Missing saved outlines')
  return data
}
export async function loadPainting(work,paper){
  if(work.view?.layers)new LayerStack(paper,work.view.layers)
  const parts=await read('paint','getAll',range(work.uid))
  for(const {id,pixels} of parts){
    const slot=Math.floor(id/layerSize)
    const target=paper.stack?paper.stack.items.find(layer=>layer.slot===slot)?.data:!slot&&paper.data
    if(!target)throw Error('Missing layer')
    paper.tile(id%layerSize,pixels,target)
  }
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
      // A removed slot can be reused while another checkpoint is pending.
      // Clear it first, in the same transaction as the replacement pixels.
      for(const [key,bytes] of tiles)if(bytes===null){
        const start=Number(key)*layerSize
        paint.delete(IDBKeyRange.bound([work.uid,start],[work.uid,start+layerSize-1]))
      }
      for(const [id,bytes] of tiles){
        if(bytes===null)continue
        writeTile(paint,work.uid,id,bytes)
      }
      works.put(next,work.uid)
    }
  }).then(()=>Object.assign(work,next))
}
function writeTile(paint,uid,id,bytes,freshCopy=false){
  const pixels=packTile(bytes)
  if(pixels.length===2&&pixels[0]===TILE*TILE&&pixels[1]===(id<layerSize?0xffffffff:0)){
    if(!freshCopy)paint.delete([uid,id])
  }else paint.put({id,pixels},[uid,id])
}

// One bounded transaction per picture. Generate all keys locally and publish
// only after every picture has been checked, including hidden layers.
export async function stageRestored({scene,source,paper,view},{preview,time,replay}){
  const uid=crypto.randomUUID(),stagedAt=Date.now()
  await update(storeNames,(art,works,paint)=>{
    works.add({uid,scene:specOf(scene),view,version:1,preview,time,stagedAt},uid)
    if(source)art.put(source,scene.sha)
    if(replay)paint.put(replay,[uid,'replay'])
    const count=paper.w*paper.h/(TILE*TILE)
    for(const {slot,data} of paper.stack?.items||[{slot:0,data:paper.data}]){
      for(let i=0;i<count;i++)writeTile(paint,uid,slot*layerSize+i,paper.tile(i,null,data),true)
    }
  })
  return {uid,stagedAt}
}
export async function settleRestored(rows,publish){
  if(!rows.length)return
  await update(['work','paint'],(works,paint,tx)=>{
    for(const {uid,stagedAt} of rows){
      const q=works.get(uid)
      q.onsuccess=()=>{
        const row=q.result
        if(!row?.stagedAt||row.stagedAt!==stagedAt){if(publish)tx.abort();return}
        if(publish){delete row.stagedAt;works.put(row,uid)}
        else{works.delete(uid);paint.delete(range(uid));paint.delete([uid,'replay'])}
      }
    }
  })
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
export const bookFormat=magic+' sketchbook'
export async function makeBackup(scene,paper,source,view){
  const layers=paper.stack?.metadata(),parts=[]
  for(const {data} of paper.stack?.items||[paper]){
    parts.push(await new Response(streamOf(data).pipeThrough(new CompressionStream('deflate'))).arrayBuffer())
  }
  const paint=layers?await new Blob(parts).arrayBuffer():parts[0]
  const header={format:layers?magic+' layers':magic,scene:specOf(scene),source:source?.byteLength||0,
    checksum:await digest(paint),view:layers?{...view,layers}:view}
  if(layers)header.lengths=parts.map(part=>part.byteLength)
  const text=new TextEncoder().encode(JSON.stringify(header))
  const len=new Uint8Array(4);new DataView(len.buffer).setUint32(0,text.length)
  return new Blob([len,text,source||new Uint8Array(0),paint],{type:'application/octet-stream'})
}
// An upload can travel to a device without the original library entry.
// Validate the bounded paper size before expanding any imported pixels.
function uploadedSpec(page,size){
  const {id,w,h,sha,bytes,title}=page
  const edge=n=>Number.isInteger(n)&&n>0&&n<=2048&&n%TILE===0
  if(!edge(w)||!edge(h)||bytes!==size||typeof sha!=='string'||!/^[a-f0-9]{64}$/.test(sha)||id!=='upload-'+sha||
    typeof title!=='string'||!title.trim()||title.length>72||/[<>\x00-\x1f\x7f]/.test(title))throw Error('Invalid uploaded drawing')
  return specOf(page)
}
export async function unpackBackup(file,catalog){
  if(!file||file.size>(4+17*layerLimit)*1024*1024||file.size<16)throw Error('Invalid file size')
  const data=await file.arrayBuffer(),end=4+new DataView(data).getUint32(0)
  if(end>8192||end>data.byteLength)throw Error('Invalid file header')
  const header=JSON.parse(new TextDecoder().decode(data.slice(4,end)))
  const {w,h,id,sha}=header.scene
  const upload=isUpload(id)?uploadedSpec(header.scene,header.source):null
  const item=upload||catalog.find(row=>row.id===id)
  if(item?.world&&(sha!==item.sha||w!==item.w||h!==item.h))throw Error('Unknown world drawing')
  const validSize=item&&(upload||item.theme==='Expert'||id==='blank'?w===item.w&&h===item.h:[2048,1536].includes(w)&&h===1536)
  const layered=header.format===magic+' layers'
  if((!layered&&header.format!==magic)||!validSize||!Number.isInteger(header.source)||header.source<0||header.source>3000000)throw Error('Unknown page format')
  if(!item||((id==='blank')!==(!header.source)))throw Error('Unknown drawing')
  if(layered&&item.guide&&!item.original)throw Error('Invalid numbered page')
  const layers=layered?layerSpec(header.view?.layers):null
  const lengths=layered?header.lengths:[data.byteLength-end-header.source]
  if(!Array.isArray(lengths)||lengths.length!==(layers?.items.length||1)||
    !lengths.every(n=>Number.isInteger(n)&&n>0&&n<=17*1024*1024)||
    lengths.reduce((a,b)=>a+b,0)!==data.byteLength-end-header.source)throw Error('Invalid paint sizes')
  const source=header.source?data.slice(end,end+header.source):null
  if(source&&await digest(source)!==sha)throw Error('Damaged outlines')
  const paint=new Uint8Array(data,end+header.source)
  if(await digest(paint)!==header.checksum)throw Error('Damaged paint')
  const scene=upload||{id,title:item.title,w,h,sha:source?sha:undefined,bytes:header.source}
  const paper=await makePaper(scene,source)
  if(layers)new LayerStack(paper,layers)
  const planes=paper.stack?.items||[paper]
  let offset=0
  for(const [i,n] of lengths.entries()){
    const bytes=planes[i].data
    bytes.set(new Uint8Array(await expand(paint.subarray(offset,offset+n),w*h*4)))
    if(!i)for(let j=3;j<bytes.length;j+=4)bytes[j]=255
    offset+=n
  }
  const view={...header.view}
  if(layers)view.layers=layers
  else delete view.layers
  return {scene,paper,source,view}
}
