import test from 'node:test'
import assert from 'node:assert/strict'
import {bookFormat,digest,withGuide} from '../src/storage.js'
import {readBook,replayData} from '../src/sketchbook.js'

async function archive(changes={},tail=[]){
  const manifest=new TextEncoder().encode(JSON.stringify({
    format:bookFormat,created:1234,entries:[],
    preferences:{settings:{},favorites:[],palettes:[],recipes:[]},...changes
  }))
  const size=new DataView(new ArrayBuffer(4))
  size.setUint32(0,manifest.length)
  return new Blob(['SKB1',size,await digest(manifest),manifest,...tail])
}

test('Preference-only books are valid. A single painting falls through to its own importer',async()=>{
  assert.equal((await readBook(await archive(),[])).created,1234)
  assert.equal(await readBook(new Blob(['single artwork']),[]),null)
})
test('Reject unrelated book formats, invalid sizes and changed metadata before staging',async()=>{
  const valid=await archive()
  await assert.rejects(readBook(await archive({format:'A different app'}),[]))
  await assert.rejects(readBook(new Blob([valid,'extra']),[]))
  await assert.rejects(readBook(valid.slice(0,-1),[]))
  await assert.rejects(readBook(new Blob([valid.slice(0,9),'!',valid.slice(10)]),[]))
  for(const paint of [-1,0,1.5,120000000]){
    const entry={paint,extra:3,time:1,hash:'0'.repeat(64)}
    await assert.rejects(readBook(await archive({entries:[entry]},['12345']),[]))
  }
})
test('Only bounded, local replay frames and valid sampling counters are accepted',()=>{
  const src={step:2,total:81,frames:['data:image/jpeg;base64,/9j/2Q==']}
  assert.deepEqual(replayData(src),src)
  assert.equal(replayData(null),null)
  for(const edit of [{step:0},{total:-1},{frames:Array(65).fill(src.frames[0])},
    {frames:['https://example.invalid/frame']},{frames:['data:image/jpeg;base64,/9j/"bad']}]){
    assert.throws(()=>replayData({...src,...edit}))
  }
})
test('Archived Paint Along pages resolve against the matching original numbered map',()=>{
  const current={id:'REF-001',original:'CLR-001',w:1536,h:1536,sha:'today',guide:{colors:['#abc']}}
  const older={id:'CLR-001',sha:'previous',guide:{colors:['#eee']}}
  const saved={id:'REF-001',w:1536,h:1536,sha:older.sha}
  const result=withGuide(saved,current,[older])
  assert.equal(result.id,saved.id)
  assert.equal(result.guide,older.guide)
  assert.throws(()=>withGuide(saved,current,[]))
  assert.throws(()=>withGuide({...saved,w:2048},current,[older]))
})
