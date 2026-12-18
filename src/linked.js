import {isShape} from './paint.js'
import {$,panel,closePanel} from './ui.js'

export const linkLimit=48

// Fit a local coordinate frame to the interior pixels of each area. The
// principal axes give orientation and scale, but leave each axis's sign open.
function measure({w,h,labels,ink},ids){
  const areas=[]
  for(const id of ids)if(id)areas[id]={id,n:0,x:0,y:0,xx:0,yy:0,xy:0,bounds:{x0:w,y0:h,x1:0,y1:0}}
  for(let i=0;i<labels.length;i++){
    const s=areas[labels[i]]
    if(!s)continue
    // Fills reach all the way under the ink. Orientation, in contrast,
    // is measured from the visible interior only.
    const col=i%w,row=Math.floor(i/w),b=s.bounds
    b.x0=Math.min(b.x0,col);b.y0=Math.min(b.y0,row)
    b.x1=Math.max(b.x1,col+1);b.y1=Math.max(b.y1,row+1)
    if(ink[i]>165)continue
    const x=col+.5,y=row+.5
    s.n++;s.x+=x;s.y+=y
    s.xx+=x*x;s.yy+=y*y;s.xy+=x*y
  }
  const shapes=areas.filter(s=>s.n)
  for(const s of shapes){
    s.x/=s.n;s.y/=s.n
    const xx=s.xx/s.n-s.x*s.x,yy=s.yy/s.n-s.y*s.y,xy=s.xy/s.n-s.x*s.y
    const delta=Math.hypot(xx-yy,2*xy)
    s.angle=.5*Math.atan2(2*xy,xx-yy)
    s.u=Math.sqrt(Math.max(.25,(xx+yy+delta)/2))
    s.v=Math.sqrt(Math.max(.25,(xx+yy-delta)/2))
    if(s.u/s.v<1.03){
      s.angle=0
      s.u=s.v=(s.u+s.v)/2
    }
  }
  return shapes
}

function frame(s,turn=0,sign=1){
  const x=Math.cos(s.angle),y=Math.sin(s.angle),c=Math.cos(turn),d=Math.sin(turn)
  return {...s,a:x*s.u*c-y*s.v*d,b:y*s.u*c+x*s.v*d,
    c:sign*(-x*s.u*d-y*s.v*c),d:sign*(-y*s.u*d+x*s.v*c)}
}

// Through the same local frame in either direction, so painting in any
// member reaches the others, even after rotating or mirroring a petal.
function transform(from,to){
  const det=from.a*from.d-from.b*from.c
  const a=(to.a*from.d-to.c*from.b)/det,b=(to.b*from.d-to.d*from.b)/det
  const c=(to.c*from.a-to.a*from.c)/det,d=(to.d*from.a-to.b*from.c)/det
  return p=>{
    const x=p.x-from.x,y=p.y-from.y
    return {...p,x:to.x+a*x+c*y,y:to.y+b*x+d*y}
  }
}

function align(p,source,dest,samples){
  const bearing=s=>Math.atan2(s.y-p.h/2,s.x-p.w/2)
  const diff=dest.angle-source.angle
  // Prefer translation for repeated tiles. A radial arrangement breaks
  // ties between equally good clockwise and counterclockwise rotations.
  const ideal=Math.abs(Math.sin(diff))<.05?0:bearing(dest)-bearing(source)
  const angles=[0,Math.PI]
  // A near-round motif has no strong principal direction. Check more
  // rotations in that case, including the exact angle around the page.
  if(source.u/source.v<1.25&&dest.u/dest.v<1.25){
    angles.push(-diff,bearing(dest)-bearing(source)-diff)
    for(let k=1;k<24;k++)if(k!==12)angles.push(k*Math.PI/12)
  }
  let best,score=-Infinity
  for(const turn of angles)for(const sign of [1,-1]){
    const candidate=frame(dest,turn,sign),map=transform(source,candidate)
    let matches=0
    for(const sample of samples)if(p.region(map(sample))===dest.id)matches++
    const value=matches/samples.length+.012*sign+.01*Math.cos(diff+turn-ideal)
    if(value>score){best=candidate;score=value}
  }
  return best
}

// Area labels never change within a drawing. Only selection changes require
// remeasuring. Cache small frames, never the raster or a completed stroke.
const cache=new WeakMap()
function frames(p,ids){
  const key=ids.join(','),cached=cache.get(p.labels)
  if(cached?.key===key)return cached.shapes
  const shapes=measure(p,ids)
  if(shapes.length>1){
    const source=shapes[0]=frame(shapes[0]),samples=[]
    const step=Math.max(1,source.n/240)
    let n=0,next=step/2
    for(let i=0;i<p.labels.length&&n<source.n;i++){
      if(p.labels[i]!==source.id||p.ink[i]>165||++n<next)continue
      samples.push({x:i%p.w+.5,y:Math.floor(i/p.w)+.5})
      next+=step
    }
    for(let i=1;i<shapes.length;i++)shapes[i]=align(p,source,shapes[i],samples)
  }
  cache.set(p.labels,{key,shapes})
  return shapes
}

export function finishLinked(p,style,points){
  const stroke=p.active,ids=style.links
  if(!p.labels||style.guide||!points.length||!ids?.includes(stroke?.target)||ids.length<2||ids.length>linkLimit)return p.finish()
  const start=points[0],end=points.at(-1)
  const distance=Math.hypot(end.x-start.x,end.y-start.y)
  const dragged=distance>=(stroke.dragThreshold??4)
  if(!stroke.strength||stroke.directional&&!dragged)return p.finish()
  const shapes=frames(p,ids),source=shapes.find(s=>s.id===stroke.target)
  if(!source||shapes.length<2)return p.finish()
  p.beginGroup()
  let changed
  try{
    p.finish()
    for(const dest of shapes){
      if(dest===source)continue
      const map=transform(source,dest),scale=Math.sqrt(dest.u*dest.v/(source.u*source.v))
      // Transform the whole outline, not just the two corners of its box.
      const linkCopy={bounds:dest.bounds,outline:draw=>{
        const path=draw(style.shape,start,end,style.size),mapped=path.map(map)
        if(path.at(-1)===path[0])mapped[mapped.length-1]=mapped[0]
        return mapped
      }}
      const copy={...style,pinned:dest.id,locked:true,linkCopy,size:style.size*scale}
      // Make the drag decision once in input space. Shrinking a long drag
      // must not turn the gradient into a tap in a tiny destination.
      if(stroke.tool==='fill')copy.dragThreshold=dragged?1e-9:Infinity
      if(!p.begin(map(start),copy))continue
      if(stroke.tool==='fill'||isShape(style))p.extend(map(end))
      else for(let i=1;i<points.length;i++)p.extend(map(points[i]))
      p.finish()
    }
  }finally{
    if(p.active)p.cancel()
    changed=p.endGroup()
  }
  return changed
}

// The preview has its own canvas. Tapping it can never paint or change the
// current undo stack. Keep edits local until the artist applies them.
export function chooseLinks(studio,ids,apply){
  const p=studio.p
  if(!p?.labels)return
  const selected=new Set(ids)
  panel('Linked coloring',
    '<small id="linkHint">Tap matching areas to add or remove them. Paint in any linked area to repeat your strokes in the others.</small>'+
    '<div class="linkPage" tabindex="0" aria-label="Select areas to link"></div>'+
    '<div class="linkControls">'+
      '<div class="linkZoom"><button id="linkZoomOut" data-icon="minus" aria-label="Zoom out"></button>'+
      '<button id="linkZoomFit" aria-label="Fit drawing"></button>'+
      '<button id="linkZoomIn" data-icon="plus" aria-label="Zoom in"></button></div>'+
      '<output id="linkCount"></output>'+
      '<div class="linkActions"><button id="linkClear">Clear</button>'+
      '<button class="primary" id="linkApply">Link areas</button></div>'+
    '</div>', 'linkMenu')
  const page=$('.linkPage'),canvas=studio.render(),ctx=canvas.getContext('2d')
  const original=ctx.getImageData(0,0,p.w,p.h)
  const count=$('#linkCount'),clear=$('#linkClear'),save=$('#linkApply')
  const zoomIn=$('#linkZoomIn'),zoomOut=$('#linkZoomOut'),fit=$('#linkZoomFit')
  page.append(canvas)
  const stripe=document.createElement('canvas')
  stripe.width=stripe.height=Math.max(6,Math.round(p.w/85))
  const c=stripe.getContext('2d'),r=stripe.width
  c.fillStyle='#159c8bd9';c.fillRect(0,0,r,r)
  c.strokeStyle='#ddfff89c';c.lineWidth=r/5
  c.beginPath();c.moveTo(-r/2,r);c.lineTo(r/2,0);c.moveTo(r/2,r);c.lineTo(1.5*r,0);c.stroke()
  ctx.fillStyle=ctx.createPattern(stripe,'repeat')
  function preview(){
    count.textContent=selected.size+' selected'
    clear.disabled=!selected.size
    save.disabled=selected.size===1||!selected.size&&!ids.length
    save.textContent=selected.size||!ids.length?'Link areas':'Unlink'
    ctx.putImageData(original,0,0)
    if(!selected.size)return
    const mask=new Uint8Array(65536)
    for(const id of selected)mask[id]=1
    for(let i=0;i<p.labels.length;){
      if(!mask[p.labels[i]]||p.ink[i]>165){i++;continue}
      const start=i,x=i%p.w,stop=i+p.w-x
      while(i<stop&&mask[p.labels[i]]&&p.ink[i]<=165)i++
      ctx.fillRect(x,Math.floor(start/p.w),i-start,1)
    }
  }
  let zoom=1,drag
  function resize(next){
    const w=page.clientWidth,h=page.clientHeight
    const x=(page.scrollLeft+w/2-canvas.offsetLeft)/canvas.offsetWidth
    const y=(page.scrollTop+h/2-canvas.offsetTop)/canvas.offsetHeight
    zoom=next
    const scale=zoom*Math.min(w/p.w,h/p.h)
    canvas.style.width=Math.floor(p.w*scale)+'px'
    canvas.style.height=Math.floor(p.h*scale)+'px'
    page.scrollLeft=x*canvas.offsetWidth-w/2
    page.scrollTop=y*canvas.offsetHeight-h/2
    fit.textContent=zoom+'×'
    zoomOut.disabled=fit.disabled=zoom===1
    zoomIn.disabled=zoom===8
  }
  zoomOut.onclick=()=>resize(zoom/2)
  zoomIn.onclick=()=>resize(zoom*2)
  fit.onclick=()=>resize(1)
  canvas.onpointerdown=e=>{
    drag={x:e.clientX,y:e.clientY,left:page.scrollLeft,top:page.scrollTop}
    if(e.pointerType!=='touch')canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove=e=>{
    if(!drag||e.pointerType==='touch'||!e.buttons)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(Math.hypot(dx,dy)>7)drag.moved=true
    if(drag.moved){page.scrollLeft=drag.left-dx;page.scrollTop=drag.top-dy}
  }
  canvas.onclick=e=>{
    if(drag?.moved)return
    const box=canvas.getBoundingClientRect()
    const id=p.region({x:(e.clientX-box.left)*p.w/box.width,y:(e.clientY-box.top)*p.h/box.height})
    if(!id){count.textContent='Tap inside an area';return}
    if(selected.has(id))selected.delete(id)
    else if(selected.size===linkLimit){count.textContent='Limit of '+linkLimit+' areas';return}
    else selected.add(id)
    preview()
  }
  clear.onclick=()=>{selected.clear();preview()}
  save.onclick=()=>{closePanel();apply([...selected])}
  const observer=new ResizeObserver(()=>resize(zoom))
  observer.observe(page)
  $('#panel').addEventListener('close',()=>{
    observer.disconnect()
    canvas.width=canvas.height=1
    page.remove()
    clear.onclick=save.onclick=zoomIn.onclick=zoomOut.onclick=fit.onclick=null
  },{once:true})
  resize(1)
  preview()
}
