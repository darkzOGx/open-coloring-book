import test from 'node:test'
import assert from 'node:assert/strict'
import {loopDuration,makeLoop} from '../src/video.js'

// A real 16×16 VP8 keyframe, wrapped in its WebP container.
const webp=Buffer.from('52494646240000005745425056503820180000003001009d012a1000100001402625a400037000fefd366800','hex')
function canvas(t){
  const ctx={save(){},restore(){}}
  ctx.canvas={getContext:()=>ctx,toBlob:done=>done(new Blob([webp],{type:'image/webp'}))}
  globalThis.document={createElement:()=>ctx.canvas}
  t.after(()=>{delete globalThis.document})
  return ctx.canvas
}

test('Saved speeds accept only the three playback rates',()=>{
  assert.equal(loopDuration(.5),12000)
  assert.equal(loopDuration(1),6000)
  assert.equal(loopDuration(2),3000)
  for(const speed of [undefined,null,0,-1,.00001,1.5,Infinity,NaN,'2'])assert.equal(loopDuration(speed),6000)
})

const timings=[[.5,12],[undefined,6],[2,3]]
for(const [speed,seconds] of timings){
  test('The '+seconds+'-second WebM loop wraps without a duplicate endpoint or time-lapse hold',async t=>{
    const surface=canvas(t),phases=[],progress=[]
    const count=seconds*20
    const blob=await makeLoop(16,16,(_,phase)=>phases.push(phase),new AbortController().signal,v=>progress.push(v),speed)
    assert.equal(blob.type,'video/webm')
    assert.deepEqual(phases,Array.from({length:count},(_,i)=>i/count))
    assert.deepEqual(progress,[...phases,1])
    const bytes=Buffer.from(await blob.arrayBuffer())
    assert.equal(bytes.readDoubleBE(bytes.indexOf(Buffer.from([0x44,0x89,0x88]))+3),seconds*1000)
    assert.equal(bytes.at(-1),50)
    assert.deepEqual([surface.width,surface.height],[1,1])
  })
}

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
  for(const [speed,seconds] of timings){
    closed=false
    const blob=await makeLoop(768,576,()=>{},new AbortController().signal,undefined,speed)
    assert.equal(blob.type,'video/mp4')
    const bytes=Buffer.from(await blob.arrayBuffer())
    const entry=(box,offset)=>bytes.readUInt32BE(bytes.indexOf(box)+offset)
    assert.equal(entry('mvhd',20),seconds*1000)
    assert.equal(entry('stts',12),seconds*20)
    assert.equal(entry('stts',16),50)
    assert.equal(entry('stco',12),bytes.indexOf('mdat')+4)
    assert.equal(entry('stss',8),seconds)
    assert.equal(entry('stss',12),1)
    assert.equal(entry('stss',8+seconds*4),(seconds-1)*20+1)
    assert.equal(frames,0)
    assert.equal(closed,true)
  }
})
