// Encode only the saved artwork. No camera, microphone or display stream.
export const frameDelay=count=>Math.min(800,Math.max(120,Math.round(5500/count)))
const hold=1600

function check(signal){
  if(signal.aborted)throw new DOMException('Export canceled','AbortError')
}
async function paint(canvas,src,signal){
  check(signal)
  if(!src.startsWith('data:image/jpeg;base64,'))throw Error('Invalid frame')
  const img=new Image()
  img.src=src
  await img.decode()
  check(signal)
  if(!canvas.width){
    canvas.width=img.naturalWidth
    canvas.height=img.naturalHeight
  }
  canvas.getContext('2d',{alpha:false}).drawImage(img,0,0,canvas.width,canvas.height)
}
function wait(ms,signal){
  return new Promise(resolve=>{
    const timer=setTimeout(done,ms)
    function done(){
      clearTimeout(timer)
      signal.removeEventListener('abort',done)
      resolve()
    }
    signal.addEventListener('abort',done,{once:true})
  })
}

// Paint the first frame before opening the stream. Redraw the last frame
// after the hold so change-driven encoders include its full duration.
async function record(canvas,shots,mimeType,signal,progress){
  await paint(canvas,shots[0],signal)
  const stream=canvas.captureStream(24),chunks=[]
  let recorder,timeout
  try{
    recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:3000000})
    const stopped=new Promise(resolve=>{
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
      recorder.onstop=()=>resolve(true)
      recorder.onerror=()=>resolve(false)
    })
    recorder.start()
    for(let i=0;i<shots.length;i++){
      await paint(canvas,shots[i],signal)
      progress(i)
      await wait(i===shots.length-1?hold:frameDelay(shots.length),signal)
      check(signal)
      if(recorder.state!=='recording')throw Error('Recording interrupted')
    }
    await paint(canvas,shots.at(-1),signal)
    await wait(90,signal)
    check(signal)
    recorder.stop()
    const ok=await Promise.race([stopped,new Promise(resolve=>{timeout=setTimeout(resolve,4000)})])
    check(signal)
    if(!ok||!chunks.length)throw Error('Empty video')
    return new Blob(chunks,{type:'video/mp4'})
  }finally{
    clearTimeout(timeout)
    if(recorder?.state==='recording')recorder.stop()
    for(const track of stream.getTracks())track.stop()
  }
}

// Some browsers have no canvas recorder. Their lossy WebP encoder emits
// complete VP8 keyframes, which can be packaged as a seekable WebM locally.
export function vp8(bytes){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  if(view.getUint32(0)!==0x52494646||view.getUint32(8)!==0x57454250)throw Error('WebP unavailable')
  for(let i=12;i+8<=bytes.length;){
    const size=view.getUint32(i+4,true),start=i+8,end=start+size
    if(end>bytes.length)break
    if(view.getUint32(i)===0x56503820&&size>=10&&!(bytes[start]&1)&&
      bytes[start+3]===0x9d&&bytes[start+4]===1&&bytes[start+5]===0x2a)return bytes.subarray(start,end)
    i=end+(size&1)
  }
  throw Error('Missing video frame')
}
function uint(n,width=n<256?1:n<65536?2:n<16777216?3:4){
  const bytes=new Uint8Array(width)
  for(let i=width-1;i>=0;i--){bytes[i]=n;n>>>=8}
  return bytes
}
// EBML element IDs include their marker bit. Sizes get a new marker bit,
// reserving all-ones (unknown length) at each width.
function element(id,...parts){
  const payload=new Blob(parts)
  let width=1
  while(payload.size>=2**(7*width)-1)width++
  return new Blob([uint(id),uint(2**(7*width)+payload.size,width),payload])
}
export function webm(frames,width,height){
  const step=frameDelay(frames.length)
  const duration=new DataView(new ArrayBuffer(8))
  duration.setFloat64(0,step*(frames.length-1)+hold)
  const header=element(0x1a45dfa3,element(0x4282,'webm'),element(0x4287,uint(2)),element(0x4285,uint(2)))
  const info=element(0x1549a966,element(0x2ad7b1,uint(1000000)),element(0x4d80,'Canvas'),
    element(0x5741,'Canvas'),element(0x4489,duration))
  const tracks=element(0x1654ae6b,element(0xae,element(0xd7,uint(1)),element(0x73c5,uint(1)),
    element(0x83,uint(1)),element(0x86,'V_VP8'),element(0xe0,element(0xb0,uint(width)),element(0xba,uint(height)))))
  // The entire sampled replay fits one cluster with signed 16-bit millisecond offsets.
  const blocks=frames.map((frame,i)=>element(0xa0,
    element(0xa1,uint(0x81),uint(i*step,2),uint(0),frame),
    element(0x9b,uint(i===frames.length-1?hold:step))))
  const cluster=element(0x1f43b675,element(0xe7,uint(0)),...blocks)
  const cues=offset=>element(0x1c53bb6b,element(0xbb,element(0xb3,uint(0)),
    element(0xb7,element(0xf7,uint(1)),element(0xf1,uint(offset,4)))))
  const index=cues(info.size+tracks.size+cues(0).size)
  return new Blob([header,element(0x18538067,info,tracks,index,cluster)],{type:'video/webm'})
}

export async function makeVideo(shots,signal,progress){
  if(shots.length<2||shots.length>65)throw Error('Invalid replay length')
  const canvas=document.createElement('canvas')
  canvas.width=0
  try{
    if(canvas.captureStream&&window.MediaRecorder?.isTypeSupported){
      const type=['video/mp4;codecs=avc1.42001f','video/mp4'].find(t=>MediaRecorder.isTypeSupported(t))
      if(type){
        try{return await record(canvas,shots,type,signal,progress)}
        catch{check(signal)}
      }
    }
    const frames=[]
    for(const [i,shot] of shots.entries()){
      await paint(canvas,shot,signal)
      progress(i)
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.94))
      if(!blob||blob.type!=='image/webp')throw Error('WebP unavailable')
      frames.push(vp8(new Uint8Array(await blob.arrayBuffer())))
    }
    check(signal)
    return webm(frames,canvas.width,canvas.height)
  }finally{canvas.width=canvas.height=1}
}
