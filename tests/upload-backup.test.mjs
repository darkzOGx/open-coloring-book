import test from 'node:test'
import assert from 'node:assert/strict'
import {deflateSync} from 'node:zlib'
import {digest,loadSource,makeBackup,makePaper,unpackBackup} from '../src/storage.js'

const w=256,h=128,n=w*h
const map=new Uint8Array(n*3)
new Uint16Array(map.buffer,n).fill(1).fill(2,n/2)
map.fill(255,n/2-w,n/2)
const source=Uint8Array.from(deflateSync(map)).buffer
const sha=await digest(source)
const drawing={id:'upload-'+sha,w,h,sha,bytes:source.byteLength,title:'City & sky',theme:'Uploads'}

test('Uploaded paint and region boundaries travel without a matching library entry',async()=>{
  const paper=await makePaper(drawing,source)
  paper.data.set([25,55,90])
  const backup=await makeBackup({...drawing,image:'local thumbnail',section:'private'},paper,source,{zoom:2})
  const copy=await unpackBackup(backup,[])
  assert.deepEqual(copy.scene,drawing)
  assert.deepEqual(copy.paper.data,paper.data)
  assert.deepEqual(copy.paper.labels,paper.labels)
  assert.deepEqual(copy.paper.ink,paper.ink)
  assert.equal(copy.view.zoom,2)
})

test('Uploaded backup specs cannot supply markup, malformed dimensions, or unrelated IDs',async()=>{
  const paper=await makePaper(drawing,source)
  for(const edit of [{title:'<img onerror=bad>'},{title:'x'.repeat(73)},{title:' '},{title:null},{title:'a\nb'},
    {w:129},{w:1e8},{h:0},{w:'256'},{id:'upload-'+'a'.repeat(64)},{sha:'a'.repeat(64)},{bytes:1}]){
    const file=await makeBackup({...drawing,...edit},paper,source,{})
    await assert.rejects(unpackBackup(file,[]),/Invalid uploaded drawing/)
  }
  const file=await makeBackup(drawing,paper,source,{})
  const headerEnd=4+new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0)
  const damaged=new Blob([file.slice(0,headerEnd),'!',file.slice(headerEnd+1)])
  await assert.rejects(unpackBackup(damaged,[]),/Damaged outlines/)
})

test('Missing uploads stay local even if a source URL is present',async t=>{
  const calls=t.mock.method(globalThis,'fetch',()=>{throw Error('Unexpected download')})
  await assert.rejects(loadSource({...drawing,src:'pages/invalid.bin'},new Set()),/Missing saved outlines/)
  assert.equal(calls.mock.callCount(),0)
})
