import test from 'node:test'
import assert from 'node:assert/strict'
import {frameDelay,makeVideo,vp8,webm} from '../src/video.js'

// A black 16×16 keyframe from an opaque canvas.
const key=Buffer.from('3001009d012a1000100001402625a400037000fefd366800','hex')
const header=Buffer.from('RIFF....WEBP','ascii')
function chunk(id,data){
  const length=Buffer.alloc(4)
  length.writeUInt32LE(data.length)
  return Buffer.concat([Buffer.from(id),length,data,Buffer.alloc(data.length%2)])
}

test('Frame extraction skips metadata and validates the lossy WebP keyframe',()=>{
  const bytes=Buffer.concat([header,chunk('XMP ',Buffer.from('odd')),chunk('VP8 ',key)])
  assert.deepEqual(vp8(bytes),key)
  assert.throws(()=>vp8(bytes.subarray(0,-1)))
  assert.throws(()=>vp8(Buffer.concat([header,chunk('VP8L',key)])))
  assert.throws(()=>vp8(Buffer.from('a browser fell back to PNG')))
})
test('A WebM replay contains every sampled keyframe and a full final hold',async()=>{
  const video=webm([key,key,key],16,16)
  assert.equal(video.type,'video/webm')
  const data=Buffer.from(await video.arrayBuffer())
  assert.equal(data.readUInt32BE(0),0x1a45dfa3)
  assert.ok(data.includes('V_VP8'))
  assert.equal(data.readDoubleBE(data.indexOf(Buffer.from([0x44,0x89,0x88]))+3),frameDelay(3)*2+1600)
  assert.equal(data.toString('hex').split(key.toString('hex')).length-1,3)
  assert.equal(data.readUInt16BE(data.length-2),1600)
})
test('Export uses the same timeline as playback and respects the replay limit',async()=>{
  assert.equal(frameDelay(2),800)
  assert.equal(frameDelay(10),550)
  assert.equal(frameDelay(65),120)
  await assert.rejects(makeVideo([key]),/length/)
  await assert.rejects(makeVideo(Array(66).fill(key)),/length/)
})
