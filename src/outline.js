import {TILE} from './paint.js'

const invalid='Choose a still PNG, JPEG or WebP drawing.'
const unsuitable='Use black outlines on a white or transparent background, with space to color in.'
const complex='This drawing has too much detail. Try a simpler or smaller copy.'

// Inspect the actual container before asking the browser to allocate a decoded
// image. File extensions and picker MIME types are only hints, especially on drop.
function dimensions(buffer){
  const view=new DataView(buffer),n=view.byteLength
  const byte=i=>view.getUint8(i)
  const tag=i=>String.fromCharCode(byte(i),byte(i+1),byte(i+2),byte(i+3))
  if(n>=33&&view.getUint32(0)===0x89504e47&&view.getUint32(4)===0x0d0a1a0a&&
     view.getUint32(8)===13&&tag(12)==='IHDR'){
    for(let i=33;i+8<=n;i+=view.getUint32(i)+12){
      if(tag(i+4)==='acTL')break
      if(tag(i+4)==='IDAT')return [view.getUint32(16),view.getUint32(20),'image/png']
    }
  }else if(n>=4&&view.getUint16(0)===0xffd8){
    // Skip EXIF, comments and tables to reach a baseline or progressive frame.
    for(let i=2;i+9<=n&&byte(i)===255;){
      if(byte(i+1)===255){i++;continue}
      const marker=byte(i+1),size=view.getUint16(i+2)
      if(marker>=0xc0&&marker<=0xc2&&size>=8)return [view.getUint16(i+7),view.getUint16(i+5),'image/jpeg']
      if(size<2||marker===0xda||marker===0xd9)break
      i+=size+2
    }
  }else if(n>=30&&tag(0)==='RIFF'&&tag(8)==='WEBP'){
    let width,height
    for(let i=12;i+18<=n;){
      const chunk=tag(i),size=view.getUint32(i+4,true),p=i+8
      if(chunk==='ANIM'||chunk==='ANMF')break
      if(chunk==='VP8X'){
        if(size!==10||(byte(p)&2))break
        width=1+(view.getUint32(p+4,true)&0xffffff)
        height=1+(view.getUint32(p+6,true)>>>8)
      }else if(chunk==='VP8 '||chunk==='VP8L'){
        const bits=view.getUint32(p+1,true)
        const w=chunk==='VP8L'?1+(bits&16383):view.getUint16(p+6,true)&16383
        const h=chunk==='VP8L'?1+((bits>>>14)&16383):view.getUint16(p+8,true)&16383
        if(width&&(width!==w||height!==h))break
        return [w,h,'image/webp']
      }
      i+=8+size+(size&1)
    }
  }
  throw Error(invalid)
}

async function decode(file){
  if(!file?.size)throw Error(invalid)
  if(file.size>20*1024*1024)throw Error('Choose a drawing up to 20 MB.')
  const header=await file.slice(0,1024*1024).arrayBuffer().catch(()=>{throw Error('Could not read this file. Try choosing it again.')})
  const [w,h,type]=dimensions(header)
  if(!w||!h)throw Error(invalid)
  if(w>8192||h>8192||w*h>25e6)throw Error('Resize the drawing to 25 megapixels or less, with each side at most 8192 pixels.')
  let image
  try{image=await createImageBitmap(file.slice(0,file.size,type))}
  catch{throw Error('Could not open this drawing. Try saving it again as a PNG.')}
  // A camera rotation may have swapped width and height.
  if(image.width*image.height!==w*h||Math.max(image.width,image.height)!==Math.max(w,h)){
    image.close()
    throw Error(invalid)
  }
  return image
}

function outlines(data,ink,count,scale){
  // A one-pixel pen stroke from a large scan gets lighter when reduced to
  // the page size. Adjust its contrast while keeping paper noise near white.
  const black=Math.max(80,Math.min(208,Math.round(208*scale)))
  let color=0,dark=0,mid=0
  for(let i=0,j=0;i<ink.length;i++,j+=4){
    const r=data[j],g=data[j+1],b=data[j+2]
    if(Math.max(r,g,b)-Math.min(r,g,b)>28)color++
    const depth=255-(r+g+b)/3
    if(depth>48&&depth<192)mid++
    ink[i]=depth<=32?0:depth>=black?255:Math.round((depth-32)*255/(black-32))
    if(ink[i]>=128)dark++
  }
  if(color>count*.001)throw Error('Choose an uncolored black-and-white drawing. This one contains color.')
  if(dark<count*.0003||dark>count*.7||mid>count*.2)throw Error(unsuitable)
}

// The same layout as a downloaded page: ink alpha followed by uint16 region IDs.
// The caller's RGBA buffer doubles as the flood queue and is consumed here.
export function outlineMap({width:w,height:h,data},{x=0,y=0,width=w,height=h,scale=1}={}){
  const n=w*h,raw=new ArrayBuffer(3*n)
  const ink=new Uint8Array(raw,0,n),labels=new Uint16Array(raw,n,n)
  outlines(data,ink,width*height,scale)

  // Restrict the first pass to the artwork itself. White padding must never
  // connect two areas separated by a line that ends at the edge of the drawing.
  const wall=65535,threshold=96
  labels.fill(wall)
  for(let row=y;row<y+height;row++)labels.fill(0,row*w+x,row*w+x+width)
  // Seal breaks of one or two pixels, accounting for enlarged small images.
  // Expand horizontal runs in the mask only. Visible lines keep their weight.
  const radius=Math.min(4,Math.max(1,Math.ceil(scale/2)))
  for(let i=0;i<n;i++){
    if(ink[i]<threshold)continue
    const row=i-i%w,left=Math.max(row,i-radius)
    while(i+1<row+w&&ink[i+1]>=threshold)i++
    const right=Math.min(row+w,i+1+radius)
    const top=Math.max(-row,-radius*w),bottom=Math.min(n-row-w,radius*w)
    for(let dy=top;dy<=bottom;dy+=w)labels.fill(wall,left+dy,right+dy)
  }
  const queue=new Uint32Array(data.buffer,data.byteOffset,n)
  let tail=0,areas=0
  function visit(i,id){
    if(labels[i]===0){labels[i]=id;queue[tail++]=i}
  }
  function grow(start){
    for(let j=start;j<tail;j++){
      const i=queue[j],id=labels[i],col=i%w
      if(col)visit(i-1,id)
      if(col<w-1)visit(i+1,id)
      visit(i-w,id);visit(i+w,id)
    }
  }
  for(let i=0;i<n;i++){
    if(labels[i])continue
    const start=tail
    visit(i,++areas)
    grow(start)
    // Do not turn isolated specks into their own stylus targets.
    if(tail-start<7){
      while(tail>start)labels[queue[--tail]]=wall
      areas--
    }
    if(areas>32000)throw Error(complex)
  }
  if(!areas)throw Error(unsuitable)
  // Reclaim narrow white tips before spreading beneath the lines. That way a
  // thin outline cannot hand the far end of a petal to the background.
  for(let i=0;i<n;i++)if(labels[i]===wall&&ink[i]<threshold)labels[i]=0
  grow(0)
  for(let i=0;i<n;i++)if(labels[i]===wall)labels[i]=0
  grow(0)
  return {raw,areas}
}

function preview(canvas,ctx,pixels,ink){
  const {data}=pixels
  for(let i=0,j=0;i<ink.length;i++,j+=4){
    data[j]=data[j+1]=data[j+2]=255-ink[i]
    data[j+3]=255
  }
  ctx.putImageData(pixels,0,0)
  const thumb=document.createElement('canvas'),scale=384/Math.max(canvas.width,canvas.height)
  thumb.width=Math.round(canvas.width*scale)
  thumb.height=Math.round(canvas.height*scale)
  const pen=thumb.getContext('2d')
  pen.imageSmoothingQuality='high'
  pen.drawImage(canvas,0,0,thumb.width,thumb.height)
  return thumb.toDataURL('image/webp',.9)
}

export async function compileOutline(file){
  const image=await decode(file)
  const canvas=document.createElement('canvas')
  try{
    const fit=value=>Math.ceil(value/TILE)*TILE
    const edge=Math.max(image.width,image.height)
    const scale=Math.min(2048,Math.max(1024,fit(edge)))/edge
    const width=Math.max(1,Math.round(image.width*scale)),height=Math.max(1,Math.round(image.height*scale))
    const w=canvas.width=fit(width),h=canvas.height=fit(height)
    const x=(w-width)>>1,y=(h-height)>>1
    const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true})
    if(!ctx)throw Error('Could not prepare the page. Try a smaller drawing.')
    ctx.fillStyle='white'
    ctx.fillRect(0,0,w,h)
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(image,x,y,width,height)
    image.close()
    const pixels=ctx.getImageData(0,0,w,h)
    const {raw,areas}=outlineMap(pixels,{x,y,width,height,scale})
    const thumbnail=preview(canvas,ctx,pixels,new Uint8Array(raw,0,w*h))
    const stream=new Response(raw).body.pipeThrough(new CompressionStream('deflate'))
    const source=await new Response(stream).arrayBuffer()
    if(source.byteLength>3000000)throw Error(complex)
    return {w,h,source,thumbnail,areas}
  }finally{
    image.close()
    canvas.width=canvas.height=1
  }
}
