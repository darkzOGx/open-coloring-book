// WebCodecs gives the artwork its own clock. Slow renders still produce a
// constant frame rate, including the step from the last frame back to zero.
export async function encodeLoop(canvas,count,step,render,signal){
  const {width,height}=canvas
  const config={codec:'avc1.42001f',avc:{format:'avc'},width,height,
    bitrate:4500000,framerate:1000/step,latencyMode:'quality'}
  if(!globalThis.VideoEncoder||!globalThis.VideoFrame||
     !(await VideoEncoder.isConfigSupported(config)).supported)return
  signal.throwIfAborted()
  const samples=[],keys=[]
  let description,failure
  const encoder=new VideoEncoder({
    output(packet,meta){
      // Baseline AVC has no reordered frames. Reject dropped or reordered
      // samples instead of assigning the wrong timestamps.
      if(packet.timestamp!==samples.length*step*1000)failure=Error('Missing video frame')
      if(meta?.decoderConfig?.description)description=meta.decoderConfig.description
      if(packet.type==='key')keys.push(samples.length+1)
      const bytes=new Uint8Array(packet.byteLength)
      packet.copyTo(bytes)
      samples.push(bytes)
    },
    error(error){failure=error}
  })
  const close=()=>{if(encoder.state!=='closed')encoder.close()}
  signal.addEventListener('abort',close,{once:true})
  try{
    encoder.configure(config)
    for(let i=0;i<count;i++){
      render(i)
      const frame=new VideoFrame(canvas,{timestamp:i*step*1000,duration:step*1000})
      try{encoder.encode(frame,{keyFrame:i%config.framerate===0})}
      finally{frame.close()}
      // Bound the number of live raw frames on memory-constrained tablets.
      if((i+1)%10===0||i===count-1){
        // Closing a stalled encoder rejects its outstanding flush.
        const timeout=setTimeout(close,4000)
        try{await encoder.flush()}finally{clearTimeout(timeout)}
        if(failure)throw failure
      }
    }
    if(!description||samples.length!==count||keys[0]!==1)throw Error('Incomplete video')
    return mp4(samples,keys,description,width,height,step)
  }finally{
    signal.removeEventListener('abort',close)
    close()
  }
}

// The encoder supplies length-prefixed AVC samples and the avcC record.
// Package one silent video track, one chunk and a millisecond time base.
function words(...values){
  const bytes=new DataView(new ArrayBuffer(values.length*4))
  values.forEach((value,i)=>bytes.setUint32(i*4,value))
  return bytes
}
function box(name,...parts){
  const data=new Blob(parts)
  return new Blob([words(8+data.size),name,data])
}
function mp4(samples,keys,description,width,height,step){
  const count=samples.length,duration=count*step
  const ftyp=box('ftyp','isom',words(512),'isomiso2avc1mp41')
  const matrix=words(65536,0,0,0,65536,0,0,0,0x40000000)
  const mvhd=box('mvhd',words(0,0,0,1000,duration,65536,0x01000000,0,0),matrix,new Uint8Array(24),words(2))
  const tkhd=box('tkhd',words(7,0,0,1,0,duration,0,0,0,0),matrix,words(width<<16,height<<16))
  const mdhd=box('mdhd',words(0,0,0,1000,duration,0x55c40000))
  const hdlr=box('hdlr',words(0,0),'vide',words(0,0,0),'Video\0')
  const vmhd=box('vmhd',words(1,0,0))
  const dinf=box('dinf',box('dref',words(0,1),box('url ',words(1))))
  const avc1=box('avc1',words(0,1,0,0,0,0,width<<16|height,0x480000,0x480000,0),
    new Uint8Array([0,1]),new Uint8Array(32),words(0x0018ffff),box('avcC',description))
  const stbl=box('stbl',
    box('stsd',words(0,1),avc1),
    box('stts',words(0,1,count,step)),
    box('stsc',words(0,1,1,count,1)),
    box('stsz',words(0,0,count,...samples.map(s=>s.length))),
    box('stco',words(0,1,ftyp.size+8)),
    box('stss',words(0,keys.length,...keys)))
  const mdia=box('mdia',mdhd,hdlr,box('minf',vmhd,dinf,stbl))
  const moov=box('moov',mvhd,box('trak',tkhd,mdia))
  return new Blob([ftyp,box('mdat',...samples),moov],{type:'video/mp4'})
}
