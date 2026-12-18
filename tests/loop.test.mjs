import test from 'node:test'
import assert from 'node:assert/strict'
import {makeLoop} from '../src/video.js'

// A real 16×16 VP8 keyframe, wrapped in its WebP container.
const webp=Buffer.from('52494646240000005745425056503820180000003001009d012a1000100001402625a400037000fefd366800','hex')
function canvas(t){
  const ctx={save(){},restore(){}}
  ctx.canvas={getContext:()=>ctx,toBlob:done=>done(new Blob([webp],{type:'image/webp'}))}
  globalThis.document={createElement:()=>ctx.canvas}
  t.after(()=>{delete globalThis.document})
  return ctx.canvas
}

test('The WebM loop wraps without a duplicate endpoint or time-lapse hold',async t=>{
  const surface=canvas(t),phases=[],progress=[]
  const blob=await makeLoop(16,16,(_,phase)=>phases.push(phase),new AbortController().signal,v=>progress.push(v))
  assert.equal(blob.type,'video/webm')
  assert.deepEqual(phases,Array.from({length:120},(_,i)=>i/120))
  assert.deepEqual(progress,[...phases,1])
  const bytes=Buffer.from(await blob.arrayBuffer())
  assert.equal(bytes.readDoubleBE(bytes.indexOf(Buffer.from([0x44,0x89,0x88]))+3),6000)
  assert.equal(bytes.at(-1),50)
  assert.deepEqual([surface.width,surface.height],[1,1])
})

test('A canceled draw or renderer error stops immediately and releases the canvas',async t=>{
  const surface=canvas(t),controller=new AbortController()
  let calls=0
  await assert.rejects(makeLoop(16,16,()=>{calls++;throw Error('Paint failed')},controller.signal),/Paint failed/)
  await assert.rejects(makeLoop(16,16,()=>{calls++;controller.abort()},controller.signal),{name:'AbortError'})
  assert.equal(calls,2)
  assert.deepEqual([surface.width,surface.height],[1,1])
})

test('WebCodecs packets get a matching MP4 sample table and every raw frame is closed',async t=>{
  canvas(t)
  let frames=0,closed=false
  globalThis.VideoFrame=class{
    constructor(_,options){this.timestamp=options.timestamp;frames++}
    close(){frames--}
  }
  globalThis.VideoEncoder=class{
    static async isConfigSupported(){return {supported:true}}
    constructor({output}){this.output=output}
    configure(){}
    encode({timestamp},{keyFrame}){
      const packet={timestamp,type:keyFrame?'key':'delta',byteLength:4,copyTo:bytes=>bytes.fill(7)}
      this.output(packet,{decoderConfig:{description:new Uint8Array([1,66,0,31])}})
    }
    async flush(){}
    close(){closed=true}
  }
  t.after(()=>{delete globalThis.VideoFrame;delete globalThis.VideoEncoder})
  const blob=await makeLoop(768,576,()=>{},new AbortController().signal)
  assert.equal(blob.type,'video/mp4')
  const bytes=Buffer.from(await blob.arrayBuffer())
  const entry=(box,offset)=>bytes.readUInt32BE(bytes.indexOf(box)+offset)
  assert.equal(entry('mvhd',20),6000)
  assert.equal(entry('stts',12),120)
  assert.equal(entry('stts',16),50)
  assert.equal(entry('stco',12),bytes.indexOf('mdat')+4)
  assert.equal(entry('stss',8),6)
  assert.equal(entry('stss',12),1)
  assert.equal(entry('stss',32),101)
  assert.equal(frames,0)
  assert.equal(closed,true)
})
