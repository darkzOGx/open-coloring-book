import {TILE,packTile,rgb} from './paint.js'

const light=(data,i)=>(54*data[i]+183*data[i+1]+19*data[i+2])>>8
const words=bytes=>new Uint32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4)

// Give each shape its own midtone. Flat paint takes the chosen color exactly.
// Darker and lighter marks move towards black and white on either side of it.
// Ignore paper and clear pixels when finding that midpoint.
function tones(p,runs){
  let sum=0,count=0
  const {w,data,ink}=p
  for(let a=0;a<runs.length;a+=3){
    const row=runs[a]*w
    for(let k=row+runs[a+1],end=row+runs[a+2];k<end;k++){
      const i=4*k
      if(ink[k]>165||!data[i+3])continue
      const value=light(data,i)
      if(!p.transparent&&value===255)continue
      sum+=value;count++
    }
  }
  if(!count)return null
  const mid=Math.round(sum/count)
  const bytes=new Uint8ClampedArray(256*4),colors=words(bytes)
  return {colors,update(pigment){
    for(let i=0;i<256;i++){
      const t=i===mid?0:i<mid?(mid-i)/mid:(i-mid)/(255-mid)
      const end=i<mid?0:255
      for(let k=0;k<3;k++)bytes[4*i+k]=pigment[k]+(end-pigment[k])*t
      bytes[4*i+3]=255
    }
  }}
}

// Split the existing fill runs at tile edges once per tap. While scrubbing,
// only selected tiles are visited. Each starts from the same untouched bytes.
export class MagicSelection{
  constructor(p){
    this.p=p
    this.source=p.data
    this.areas=new Map()
    this.tiles=new Map()
    this.bytes=new Uint8ClampedArray(TILE*TILE*4)
  }
  toggle(point){
    const p=this.p,id=p.region(point)
    if(!id)return 0
    if(this.areas.has(id)){
      this.areas.delete(id)
      for(const [key,tile] of this.tiles){
        tile.parts.delete(id)
        if(!tile.parts.size)this.tiles.delete(key)
      }
      return id
    }
    const {runs}=p.spans({target:id})
    this.areas.set(id,tones(p,runs))
    for(let i=0;i<runs.length;i+=3){
      const y=runs[i],end=runs[i+2],top=y-y%TILE
      for(let x=runs[i+1];x<end;){
        const left=x-x%TILE,right=left+TILE,key=(top*p.cols+left)/TILE
        let tile=this.tiles.get(key)
        if(!tile){
          tile={rect:{left,top,right,bottom:top+TILE},before:p.tile(key),parts:new Map()}
          this.tiles.set(key,tile)
        }
        if(!tile.parts.has(id))tile.parts.set(id,[])
        const start=(y-top)*TILE+x-left,stop=Math.min(end,right)
        tile.parts.get(id).push(start,start+stop-x)
        x=stop
      }
    }
    return id
  }
  clear(){
    this.areas.clear()
    this.tiles.clear()
  }
  // Reuse one scratch tile for preview and Apply. Never sample a previous
  // preview, which would accumulate rounding errors and lose texture.
  paint(color,solid,visit){
    const {bytes,p}=this,pixels=words(bytes),pigment=rgb(color)
    const flat=words(Uint8ClampedArray.of(...pigment,255))[0]
    if(!solid)for(const area of this.areas.values())area?.update(pigment)
    for(const [key,tile] of this.tiles){
      const {before,parts}=tile
      bytes.set(before)
      for(const [id,spans] of parts){
        const area=this.areas.get(id),colors=area?.colors
        // Luminance of the original strokes is constant across slider moves.
        // Keep one byte per painted pixel and skip this cache for blank fills.
        if(!solid&&area&&!tile.levels){
          tile.levels=new Uint8Array(TILE*TILE)
          for(let i=0;i<tile.levels.length;i++)tile.levels[i]=light(before,4*i)
        }
        const levels=tile.levels
        for(let i=0;i<spans.length;i+=2){
          const start=spans[i],end=spans[i+1]
          if(solid||!area){pixels.fill(flat,start,end);continue}
          if(!p.transparent){
            for(let j=start;j<end;j++)pixels[j]=colors[levels[j]]
            continue
          }
          for(let j=start;j<end;j++){
            const k=4*j
            if(!before[k+3])continue
            pixels[j]=colors[levels[j]]
            bytes[k+3]=before[k+3]
          }
        }
      }
      visit(key,tile,bytes)
    }
  }
  preview(color,solid,image,ctx){
    this.paint(color,solid,(_,tile,bytes)=>{
      if(this.p.stack)this.p.stack.flatten(tile.rect,{bytes,out:image.data})
      else image.data.set(bytes)
      ctx.putImageData(image,tile.rect.left,tile.rect.top)
    })
  }
  apply(color,solid){
    const p=this.p,before=new Map()
    if(p.active||p.stack?.paintable===false||p.data!==this.source)return []
    this.paint(color,solid,(key,tile,bytes)=>{
      const old=words(tile.before),next=words(bytes)
      for(let i=0;i<old.length;i++){
        if(old[i]===next[i])continue
        before.set(key,packTile(tile.before))
        p.tile(key,bytes)
        break
      }
    })
    if(before.size)p.record(before)
    return [...before.keys()]
  }
}
