// Pixel coordinates are always in the original drawing. No view or DOM dependencies.
import {textureMap,toneAt,hairBrush,isHair} from './textures.js'
import {isWeather,weatherBrush} from './weather.js'

export const TILE=128
export const clamp=(v,min,max)=>Math.min(max,Math.max(min,v))
export const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))
export const hex=bytes=>'#'+Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('')
const memoryBudget=32*1024*1024
export const isShape=s=>s.tool==='marker'&&['line','rect','ellipse','heart','star'].includes(s.shape)

// Anchor and drag point are opposite corners. Normalize the star and heart so
// their actual extremes touch the bounding box, even when dragged in reverse.
function outline(shape,a,b,size){
  const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y),w=Math.abs(a.x-b.x),h=Math.abs(a.y-b.y)
  if(shape==='line'||w<1||h<1)return [a,b]
  if(shape==='rect')return [a,{x:b.x,y:a.y},b,{x:a.x,y:b.y},a]
  const star=shape==='star',heart=shape==='heart'
  const detail=Math.sqrt(Math.max(w,h)/Math.max(.5,size*.025))
  const n=star?10:4*clamp(Math.ceil(detail*(heart?1.3:1)),6,72)
  let xmin=Infinity,ymin=Infinity,xmax=-Infinity,ymax=-Infinity
  const points=[]
  for(let i=0;i<n;i++){
    const t=i*2*Math.PI/n,r=star&&i%2 ? .42 : 1
    const u=heart?16*Math.sin(t)**3:r*Math.sin(t)
    const v=heart?-13*Math.cos(t)+5*Math.cos(2*t)+2*Math.cos(3*t)+Math.cos(4*t):-r*Math.cos(t)
    xmin=Math.min(xmin,u);xmax=Math.max(xmax,u)
    ymin=Math.min(ymin,v);ymax=Math.max(ymax,v)
    points.push({x:u,y:v})
  }
  for(const p of points){
    p.x=x+w*(p.x-xmin)/(xmax-xmin)
    p.y=y+h*(p.y-ymin)/(ymax-ymin)
  }
  points.push(points[0])
  return points
}

function period(s){
  if(s.pattern==='dotted')return Math.max(4,s.size*1.85)
  if(s.pattern==='dashed')return Math.max(8,s.size*3.7)
  return 0
}

// Each of two adjacent segments covers its half of the round join. On gentle
// bends this avoids redrawing an entire brush-width disk for each curve point.
function join(a,b,c){
  const ux=b.x-a.x,uy=b.y-a.y,vx=c.x-b.x,vy=c.y-b.y
  const norm=Math.hypot(ux,uy)*Math.hypot(vx,vy)
  return norm ? Math.sqrt(clamp(.5-.5*(ux*vx+uy*vy)/norm,0,1)) : 1
}

// Keep long runs of a single color compact. Grainy tiles can stay uncompressed.
// The typed array also distinguishes the two formats when read from IndexedDB.
export function packTile(tile){
  const pixels=new Uint32Array(tile.buffer,tile.byteOffset,tile.byteLength/4)
  let runs=1
  for(let i=1;i<pixels.length;i++)if(pixels[i]!==pixels[i-1])runs++
  if(2*runs>=pixels.length)return tile
  const result=new Uint32Array(2*runs)
  let first=0,j=0
  for(let i=1;i<=pixels.length;i++){
    if(i<pixels.length&&pixels[i]===pixels[first])continue
    result[j++]=i-first
    result[j++]=pixels[first]
    first=i
  }
  return result
}
export function unpackTile(bytes){
  if(bytes instanceof Uint8ClampedArray)return bytes
  if(!(bytes instanceof Uint32Array)||bytes.length%2||bytes.length>TILE*TILE)throw Error('Invalid tile data')
  const pixels=new Uint32Array(TILE*TILE)
  let cursor=0
  for(let i=0;i<bytes.length;i+=2){
    const next=cursor+bytes[i]
    if(next<=cursor||next>pixels.length)throw Error('Invalid tile length')
    pixels.fill(bytes[i+1],cursor,next)
    cursor=next
  }
  if(cursor!==pixels.length)throw Error('Tile ended too early')
  return new Uint8ClampedArray(pixels.buffer)
}
function cost(tiles){
  let bytes=0
  for(const item of tiles.values())bytes+=item.byteLength
  return bytes
}

// Light the pigment first, then glaze over the snapshot taken at pen-down.
// Revisiting a pixel during one stroke never multiplies its opacity.
function glaze(data,dst,base,src,r,g,b,alpha,tone){
  // Straight-alpha source over. A clear sheet stores the pigment itself,
  // so lowering its opacity or changing the layers below it stays lossless.
  if(base[src+3]!==255){
    const out=alpha+(1-alpha)*base[src+3]/255
    data[dst+3]=Math.round(255*out)
    alpha=out?alpha/out:0
  }
  const scale=1-Math.abs(tone),light=Math.max(0,tone)*255
  data[dst]=base[src]+(r*scale+light-base[src])*alpha
  data[dst+1]=base[src+1]+(g*scale+light-base[src+1])*alpha
  data[dst+2]=base[src+2]+(b*scale+light-base[src+2])*alpha
}

// A stroke keeps just the tiles it first touched. The same snapshots make cancel,
// undo and redo exact, with no reliance on future brush implementations.
export class Paper {
  constructor(w,h,labels,ink){
    if(!Number.isInteger(w)||!Number.isInteger(h)||w%TILE||h%TILE||w*h>4194304||w<=0||h<=0)throw Error('Unsupported page dimensions')
    if(labels&&(labels.length!==w*h||ink.length!==w*h))throw Error('Incomplete outlines')
    this.w=w;this.h=h;this.cols=w/TILE
    this.labels=labels;this.ink=ink
    this.data=new Uint8ClampedArray(w*h*4).fill(255)
    this.coverage=new Uint8Array(w*h)
    this.past=[];this.future=[];this.cost=0;this.active=null;this.dirty=null
  }
  index(x,y){
    return x>=0&&y>=0&&x<this.w&&y<this.h?Math.floor(y)*this.w+Math.floor(x):-1
  }
  color({x,y}){
    const i=this.index(x,y)
    return i<0?null:hex((this.stack?.composite||this.data).subarray(4*i,4*i+3))
  }
  region({x,y}){
    const i=this.index(x,y)
    return i>=0&&this.labels&&this.ink[i]<=165?this.labels[i]:0
  }
  mark(left,top,right,bottom){
    const d=this.dirty
    if(!d){this.dirty={left,top,right,bottom};return}
    d.left=Math.min(d.left,left); d.top=Math.min(d.top,top)
    d.right=Math.max(d.right,right); d.bottom=Math.max(d.bottom,bottom)
  }
  // Whole rows of a tile are contiguous, so no individual pixel readback.
  tile(id,put,data=this.data){
    if(!Number.isInteger(id)||id<0||id>=this.data.length/(4*TILE*TILE))throw Error('Unknown tile')
    const x=id%this.cols*TILE,y=Math.floor(id/this.cols)*TILE
    const bytes=put?unpackTile(put):new Uint8ClampedArray(TILE*TILE*4)
    if(bytes.length!==TILE*TILE*4)throw Error('Incomplete tile')
    for(let j=0;j<TILE;j++){
      const start=4*((y+j)*this.w+x),local=4*j*TILE
      if(put)data.set(bytes.subarray(local,local+4*TILE),start)
      else bytes.set(data.subarray(start,start+4*TILE),local)
    }
    if(put)this.mark(x,y,x+TILE,y+TILE)
    return bytes
  }
  begin(p,style){
    if(this.active)return false
    const i=this.index(p.x,p.y)
    if(i<0&&!(style.pinned&&style.linkCopy&&this.labels))return false
    if(this.stack&&!this.stack.paintable)return false
    // Gradient reuses the fill spans, with an explicit axis committed on lift.
    if(style.tool==='gradient'){
      if(!style.fade)return false
      style={...style,tool:'fill',directional:true}
    }
    const locked=this.labels&&(style.locked||style.guide||style.pinned||style.tool==='fill'||style.tool==='blend')
    const target=locked?(!style.guide&&style.pinned)||this.region(p):0
    if(locked&&!target)return false
    // A number is a constraint on the selected swatch, never a color picker.
    if(style.guide){
      const number=style.guide.cells[target-1]?.[0]
      if(!number||!['marker','pencil','wash','eraser'].includes(style.tool))return false
      if(style.tool!=='eraser'&&style.number!==number)return false
      style={...style,color:style.guide.colors[style.number-1]}
    }
    const painting=style.tool!=='blend'&&style.tool!=='eraser'
    const percent=painting?style.opacity:style.tool==='blend'?style.intensity:100
    const strength=Number.isFinite(percent)?clamp(percent/100,0,1):1
    const weather=style.tool==='marker'&&isWeather(style.effect)
    const shaped=style.tool==='marker'&&(isShape(style)||period(style)||style.effect==='neon'||style.effect==='highlight'||weather)
    const hair=painting&&!shaped&&style.tool!=='fill'&&isHair(style.texture)
    const grain=painting&&strength&&!hair?textureMap(style.texture):null
    const s=this.active={...style,target,base:new Map(),last:p,origin:p,strength,grain,
      pigment:style.tool==='blend'?null:rgb(style.tool==='eraser'?'#ffffff':style.color)}
    if(!strength||s.directional)return true
    if(s.tool==='fill')this.fill(s)
    else if(hair)s.hair=this.detailBrush(s,hairBrush)
    else if(shaped){
      s.period=period(s)
      s.travel=0
      if(isShape(s))s.previewTiles=new Set()
      if(s.effect==='neon'){
        // Preserve hue while saturating muted colors so the glow reads on white.
        const min=Math.min(...s.pigment),max=Math.max(...s.pigment)
        if(max-min>18)s.pigment=s.pigment.map(c=>18+(c-min)*237/(max-min))
      }
      if(weather)s.weather=this.detailBrush(s,weatherBrush)
      else this.strokeSegment(p.x,p.y,p.x,p.y)
    }else this.dab(p.x,p.y,p.force??0.5)
    return true
  }
  detailBrush(s,brush){
    const {w,h,labels,data}=this,[r,g,b]=s.pigment
    let tile=-1,base
    return brush(s,(x,y,alpha,tone,pressure)=>{
      if(x<0||y<0||x>=w||y>=h)return
      const i=y*w+x
      if(s.target&&labels[i]!==s.target)return
      const id=(y>>7)*this.cols+(x>>7)
      if(tile!==id){
        tile=id
        base=s.base.get(id)
        if(!base){base=this.tile(id);s.base.set(id,base)}
      }
      s.previewTiles?.add(id)
      if(s.grain)tone=clamp(tone+toneAt(s.grain,x,y),-1,1)
      // Fibres and overlapping motifs share one translucent brush layer.
      const src=4*((y&127)*TILE+(x&127)),j=4*i
      let strength=s.strength*pressure
      if(base[src+3]!==255){
        const coat=strength+(1-strength)*base[src+3]/255
        const out=alpha*coat+(1-alpha)*data[j+3]/255
        data[j+3]=Math.round(out*255)
        strength=coat?strength/coat:0
        alpha=out?alpha*coat/out:0
      }
      const scale=1-Math.abs(tone),light=Math.max(0,tone)*255
      data[j]+=(base[src]+(r*scale+light-base[src])*strength-data[j])*alpha
      data[j+1]+=(base[src+1]+(g*scale+light-base[src+1])*strength-data[j+1])*alpha
      data[j+2]+=(base[src+2]+(b*scale+light-base[src+2])*strength-data[j+2])*alpha
      this.mark(x,y,x+1,y+1)
    })
  }
  // The current preview and the final stroke share original tile snapshots.
  // Rewind only the last preview, without creating any intermediate undo steps.
  shapePreview(s,p){
    for(const id of s.previewTiles){
      this.tile(id,s.base.get(id))
      const x=id%this.cols*TILE,y=Math.floor(id/this.cols)*TILE
      for(let j=0;j<TILE;j++){
        const start=(y+j)*this.w+x
        this.coverage.fill(0,start,start+TILE)
      }
    }
    s.previewTiles.clear()
    const pts=s.linkCopy?.outline?s.linkCopy.outline(outline):outline(s.shape,s.origin,p,s.size)
    if(s.weather)return s.weather.shape(pts)
    s.travel=0
    s.period=period(s)
    const closed=pts[0]===pts.at(-1),corners=closed&&(s.shape==='star'||s.shape==='rect')
    if(s.period&&closed&&!corners){
      // Fit a whole number of repeats around closed shapes so there is no seam.
      let length=0
      for(let i=1;i<pts.length;i++)length+=Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y)
      s.period=length/Math.max(1,Math.round(length/s.period))
    }
    if(s.pattern==='dotted'||(pts[0].x===pts[1].x&&pts[0].y===pts[1].y)){
      this.strokeSegment(pts[0].x,pts[0].y,pts[0].x,pts[0].y)
    }
    if(closed&&s.pattern==='dashed')s.travel=.24*s.period
    let left=closed?join(pts.at(-2),pts[0],pts[1]):1
    for(let i=1;i<pts.length;i++){
      const a=pts[i-1],b=pts[i]
      if(s.period&&corners){
        // Center dots and dashes on the tips of a star and corners of a box.
        const length=Math.hypot(b.x-a.x,b.y-a.y)
        s.period=length/Math.max(1,Math.round(length/period(s)))
        s.travel=s.pattern==='dashed' ? .24*s.period : 0
      }
      const right=closed?join(a,b,pts[i+1]||pts[1]):1
      this.trace(s,a,b,left,right)
      left=right
    }
  }
  trace(s,a,b,left=0,right=1){
    const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)
    if(!d)return
    if(!s.period){this.strokeSegment(a.x,a.y,b.x,b.y,left,right);return}
    const start=s.travel,end=start+d,unit=s.period
    s.travel=end
    // Track phase in page pixels across coalesced samples, corners and gaps
    // outside the active shape. Round caps stay identical at any sample rate.
    const dot=s.pattern==='dotted',solid=dot?0:unit*.48
    const first=dot?Math.floor(start/unit+1e-8)+1:Math.floor(start/unit)
    for(let i=first;i*unit<=end+1e-8&&i-first<8192;i++){
      const t=(Math.max(start,i*unit)-start)/d
      const u=dot?t:(Math.min(end,i*unit+solid)-start)/d
      if(u<t)continue
      this.strokeSegment(a.x+dx*t,a.y+dy*t,a.x+dx*u,a.y+dy*u,
        t===0&&i*unit<start?left:1,u===1&&i*unit+solid>end?right:1)
    }
  }
  strokeSegment(x,y,x2,y2,left=1,right=1){
    const {w,h,active:s,data,coverage,labels}=this
    const dx=x2-x,dy=y2-y,length2=dx*dx+dy*dy
    const neon=s.effect==='neon',highlight=s.effect==='highlight'
    const r=Math.max(.75,s.size*.5),outer=neon?r*2.35:r+.5
    const length=Math.sqrt(length2),ux=length?dx/length:0,uy=length?dy/length:0
    const lo=-left*outer-.01,hi=length+right*outer+.01
    const x0=Math.max(0,Math.floor(Math.min(x,x2)-outer)),y0=Math.max(0,Math.floor(Math.min(y,y2)-outer))
    const x1=Math.min(w,Math.ceil(Math.max(x,x2)+outer)),y1=Math.min(h,Math.ceil(Math.max(y,y2)+outer))
    if(x1<=x0||y1<=y0)return
    this.mark(x0,y0,x1,y1)
    const [red,green,blue]=s.pigment
    for(let v=y0;v<y1;v++){
      const py=v+.5-y
      // Limit each row to the rotated stroke rectangle before testing its caps.
      let begin=x0,end=x1
      if(Math.abs(ux)>1e-8){
        const start=x+(lo-py*uy)/ux,stop=x+(hi-py*uy)/ux
        begin=Math.max(begin,Math.floor(Math.min(start,stop)))
        end=Math.min(end,Math.ceil(Math.max(start,stop)))
      }else if(py*uy<lo||py*uy>hi)continue
      if(Math.abs(uy)>1e-8){
        const mid=x+py*ux/uy,span=outer/Math.abs(uy)
        begin=Math.max(begin,Math.floor(mid-span))
        end=Math.min(end,Math.ceil(mid+span))
      }
      let tile=-1,base
      for(let u=begin,i=v*w+u;u<end;u++,i++){
        if((s.target&&labels[i]!==s.target)||coverage[i]===255)continue
        const px=u+.5-x,t=length2?clamp((px*dx+py*dy)/length2,0,1):0
        const sq=(px-dx*t)**2+(py-dy*t)**2
        if(sq>=outer*outer)continue
        const d=Math.sqrt(sq)
        // Store the closest distance for neon so a glowing fringe is always
        // replaced by a nearer core, independently of stroke order.
        const level=Math.round(255*(neon?1-d/outer:Math.min(1,outer-d)))
        if(level<=coverage[i])continue
        const id=(v>>7)*this.cols+(u>>7)
        if(tile!==id){
          tile=id
          base=s.base.get(id)
          if(!base){base=this.tile(id);s.base.set(id,base)}
          s.previewTiles?.add(id)
        }
        const src=4*((v&127)*TILE+(u&127)),dst=4*i
        const strength=level/255
        const falloff=Math.min(1,strength*1.31)
        const alpha=neon?falloff*falloff*falloff:strength*(highlight ? .42 : 1)
        const white=neon ? .95*clamp((strength-.82)*10,0,1) : 0
        glaze(data,dst,base,src,red+(255-red)*white,green+(255-green)*white,blue+(255-blue)*white,
          alpha*s.strength,toneAt(s.grain,u,v)*(1-white))
        coverage[i]=level
      }
    }
  }
  // Build the run list once per fill so moving a gradient only visits its shape.
  spans(s,bounds=s.linkCopy?.bounds){
    const {w,h,labels}=this,runs=[]
    // Linked copies already know the full pixel bounds of their own label.
    const {x0=0,y0=0,x1=w,y1=h}=bounds||{}
    let left=w,right=0
    for(let y=y0;y<y1;y++){
      const row=y*w
      if(!s.target){runs.push(y,x0,x1);left=x0;right=x1;continue}
      let x=x0
      while(x<x1){
        while(x<x1&&labels[row+x]!==s.target)x++
        if(x===x1)break
        const first=x
        while(x<x1&&labels[row+x]===s.target)x++
        runs.push(y,first,x)
        left=Math.min(left,first);right=Math.max(right,x)
      }
    }
    return {runs,left,right}
  }
  fill(s,p=s.origin){
    const {w,data}=this,end=s.fade?rgb(s.fade):s.pigment
    const dx=p.x-s.origin.x,dy=p.y-s.origin.y,len=dx*dx+dy*dy
    const drag=s.fade&&len>=(s.dragThreshold??4)**2
    if(s.area&&!drag&&!s.drag)return
    s.drag=drag
    // A short Gradient gesture stamps the ramp from center to rim. Limit
    // the scan to this dot, including on a blank page. Fill keeps its
    // original whole-shape shortcut. Never use the jitter as an axis.
    const radius=s.directional&&!drag?Math.max(1,(s.size||56)/2):0
    const cx=Math.floor(s.origin.x)+.5,cy=Math.floor(s.origin.y)+.5
    s.area??=this.spans(s,radius?{
      x0:Math.max(0,Math.floor(cx-radius)),x1:Math.min(w,Math.ceil(cx+radius)),
      y0:Math.max(0,Math.floor(cy-radius)),y1:Math.min(this.h,Math.ceil(cy+radius))
    }:undefined)
    const {runs,left,right}=s.area
    if(!runs.length)return
    const first=runs[0],last=runs[runs.length-3]
    const composite=radius||s.grain||s.strength<1
    const step=drag?dx/len:0,down=drag?dy/len:1/Math.max(1,last-first)
    // Decode the gradient stops once for both dots and dragged gradients.
    const radial=s.directional&&drag&&s.gradientMode==='radial'
    const stops=s.directional&&s.stops?.length?[
      {at:0,pigment:s.pigment},...s.stops.map(({at,color})=>({at,pigment:rgb(color)})),{at:1,pigment:end}
    ]:null
    for(let k=0;k<runs.length;k+=3){
      const y=runs[k],x0=runs[k+1],x1=runs[k+2]
      const start=drag?(x0+.5-s.origin.x)*step+(y+.5-s.origin.y)*down:(y-first)*down
      let tile=-1,base
      for(let x=x0,j=4*(y*w+x);x<x1;x++,j+=4){
        let t,opacity=s.strength
        if(radius){
          const d=Math.hypot(x+.5-cx,y+.5-cy)
          if(d>=radius+.5)continue
          opacity*=Math.min(1,radius+.5-d)
          t=Math.min(1,d/radius)
        }else t=clamp(radial?Math.sqrt(((x+.5-s.origin.x)**2+(y+.5-s.origin.y)**2)/len):start+(x-x0)*step,0,1)
        let a=s.pigment,b=end
        if(stops){
          let n=1
          while(t>stops[n].at)n++
          const lo=stops[n-1],hi=stops[n]
          a=lo.pigment;b=hi.pigment
          t=(t-lo.at)/(hi.at-lo.at)
        }
        const R=Math.round(a[0]+(b[0]-a[0])*t),G=Math.round(a[1]+(b[1]-a[1])*t),B=Math.round(a[2]+(b[2]-a[2])*t)
        if(!composite&&data[j+3]===255&&data[j]===R&&data[j+1]===G&&data[j+2]===B)continue
        const id=(y>>7)*this.cols+(x>>7)
        if(id!==tile){
          tile=id
          base=s.base.get(id)
          if(!base){base=this.tile(id);s.base.set(id,base)}
        }
        if(composite)glaze(data,j,base,4*((y&127)*TILE+(x&127)),R,G,B,opacity,toneAt(s.grain,x,y))
        else{data[j]=R;data[j+1]=G;data[j+2]=B;data[j+3]=255}
      }
    }
    this.mark(left,first,right,last+1)
  }
  extend(p){
    const s=this.active
    if(!s||!s.strength||!Number.isFinite(p.x)||!Number.isFinite(p.y))return
    const a=s.last,dx=p.x-a.x,dy=p.y-a.y,d=Math.hypot(dx,dy)
    if(s.hair){
      s.hair.move(a,p,d)
      s.last=p
      return
    }
    if(s.travel!==undefined){
      if(d){
        if(s.previewTiles)this.shapePreview(s,p)
        else if(s.weather)s.weather.move(a,p,d)
        else this.trace(s,a,p)
      }
      s.last=p
      return
    }
    if(s.tool==='fill'){
      if(s.fade&&d&&!s.directional)this.fill(s,p)
      s.last=p
      return
    }
    if(s.tool==='blend'){
      // Keep paint pickup consistent regardless of how many input samples arrive.
      const step=Math.max(.65,s.size*.08)
      let distance=s.next??step
      for(let i=0;distance<=d&&i<8192;i++,distance+=step){
        this.dab(a.x+dx*distance/d,a.y+dy*distance/d,.5)
      }
      s.next=distance>d?distance-d:step
      s.last=p
      return
    }
    const p0=a.force??0.5,p1=p.force??0.5
    const n=Math.min(8192,Math.ceil(d/Math.max(.65,s.size*.12)))
    for(let k=1;k<=n;k++){
      const t=k/n
      this.dab(a.x+dx*t,a.y+dy*t,p0+(p1-p0)*t)
    }
    s.last=p
  }
  // The blender picks up its pigment from the paint layer, never the printed
  // lines or neighboring regions. Retaining a little paint produces a smudge.
  pickup(cx,cy,radius,x0,y0,x1,y1){
    const {w,data,labels,active:s}=this
    const step=Math.max(1,Math.floor(radius/8))
    let r=0,g=0,b=0,total=0
    for(let y=y0;y<y1;y+=step)for(let x=x0;x<x1;x+=step){
      const i=y*w+x
      if(s.target&&labels[i]!==s.target)continue
      const weight=(1-((x+.5-cx)**2+(y+.5-cy)**2)/(radius*radius))*(data[4*i+3]/255)
      if(weight<=0)continue
      r+=data[4*i]*weight;g+=data[4*i+1]*weight;b+=data[4*i+2]*weight;total+=weight
    }
    if(!total)return false
    const local=[r/total,g/total,b/total]
    if(s.pigment)for(let k=0;k<3;k++)s.pigment[k]+=(local[k]-s.pigment[k])*.2
    else s.pigment=local
    return true
  }
  dab(cx,cy,force){
    const {w,h,active:s,coverage,data,labels}=this
    const pencil=s.tool==='pencil',wash=s.tool==='wash',blend=s.tool==='blend'
    const radius=Math.max(.75,s.size*.5*(pencil||wash?clamp(.63+force*.74,.63,1.37):1))
    const r2=(radius+.5)**2
    const x0=Math.max(0,Math.floor(cx-radius-.5)),y0=Math.max(0,Math.floor(cy-radius-.5))
    const x1=Math.min(w,Math.ceil(cx+radius+.5)),y1=Math.min(h,Math.ceil(cy+radius+.5))
    if(x1<=x0||y1<=y0)return
    if(blend&&!this.pickup(cx,cy,radius,x0,y0,x1,y1))return
    const [red,green,blue]=s.pigment
    this.mark(x0,y0,x1,y1)
    for(let y=y0;y<y1;y++){
      const dy2=(y+.5-cy)**2,dyTile=(y>>7)*this.cols
      let tile=-1,base
      for(let x=x0,i=y*w+x0;x<x1;x++,i++){
        if((s.target&&labels[i]!==s.target)||coverage[i]===255)continue
        const distance=(x+.5-cx)**2+dy2
        if(distance>=r2)continue
        const d=Math.sqrt(distance)
        let weight=Math.min(1,radius+.5-d)
        if(pencil){
          // Consistent tooth in page space, including after undo and across zooms.
          let seed=Math.imul(i+17,0x9e3779b1)
          seed=Math.imul(seed^(seed>>>16),0x85ebca6b)
          weight*=(.22+.63*force)*(.18+.82*((seed>>>24)/255))
        }else if(wash||blend){
          const opacity=blend ? .34*s.strength : .17+.45*force
          weight*=Math.max(0,1-distance/(radius*radius))*opacity
        }
        const level=Math.round(weight*255)
        if(level<=coverage[i])continue
        const id=dyTile+(x>>7)
        if(tile!==id){
          tile=id
          base=s.base.get(id)
          if(!base){base=this.tile(id);s.base.set(id,base)}
        }
        const src=4*((y&127)*TILE+(x&127)),dst=4*i,alpha=level/255
        if(s.tool==='eraser'&&this.transparent){
          data[dst+3]=Math.round(base[src+3]*(1-alpha))
          coverage[i]=level
        }else if(blend){
          if(!data[dst+3])continue
          data[dst]+=(red-data[dst])*alpha
          data[dst+1]+=(green-data[dst+1])*alpha
          data[dst+2]+=(blue-data[dst+2])*alpha
        }else{
          glaze(data,dst,base,src,red,green,blue,alpha*s.strength,toneAt(s.grain,x,y))
          coverage[i]=level
        }
      }
    }
  }
  finish(cancel=false){
    const s=this.active
    if(!s)return []
    if(!cancel&&s.strength&&s.directional){
      this.fill(s,s.last)
    }
    if(!cancel)s.hair?.tap()
    this.active=null
    const changed=[]
    for(const [id,base] of s.base){
      const x=id%this.cols*TILE,y=Math.floor(id/this.cols)*TILE
      let different=false
      for(let j=0;j<TILE;j++){
        const start=(y+j)*this.w+x
        if(s.tool!=='fill')this.coverage.fill(0,start,start+TILE)
        if(!different&&!cancel){
          for(let k=0;k<TILE*4;k++){
            if(this.data[4*start+k]!==base[j*TILE*4+k]){different=true;break}
          }
        }
      }
      if(cancel)this.tile(id,base)
      else if(different){changed.push(id);s.base.set(id,packTile(base))}
      else s.base.delete(id)
    }
    if(changed.length)this.record(s.base)
    return changed
  }
  cancel(){this.finish(true)}
  beginGroup(){this.group=new Map()}
  endGroup(){
    const tiles=this.group
    this.group=null
    if(tiles.size)this.record(tiles)
    return [...tiles.keys()]
  }
  record(tiles){
    if(this.group){
      for(const [id,pixels] of tiles)if(!this.group.has(id))this.group.set(id,pixels)
      return
    }
    for(const group of this.future)this.cost-=cost(group)
    this.future=[]
    this.pushHistory(this.past,tiles)
  }
  pushHistory(to,tiles){
    to.push(tiles)
    this.cost+=cost(tiles)
    const budget=memoryBudget/(this.stack?.items.length||1)
    while((this.cost>budget&&this.past.length+this.future.length>1)||this.past.length+this.future.length>100){
      // Never drop the immediately available redo/undo. Discard the furthest state.
      const older=this.past.length>=this.future.length?this.past:this.future
      this.cost-=cost(older.shift())
    }
  }
  swap(from,to){
    if(this.active||!from.length)return []
    const tiles=from.pop()
    this.cost-=cost(tiles)
    for(const [id,before] of tiles){
      tiles.set(id,packTile(this.tile(id)))
      this.tile(id,before)
    }
    this.pushHistory(to,tiles)
    return [...tiles.keys()]
  }
  undo(){return this.swap(this.past,this.future)}
  redo(){return this.swap(this.future,this.past)}
}
