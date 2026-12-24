import {clamp,isShape} from './paint.js'
import {gradientCSS} from './gradients.js'
import {finishLinked} from './linked.js'
import {drawFinish,finishId,finishSurface} from './finishes.js'

// Ink and the optional selection overlay never become part of editable paint.
// Tinted lines use nearby pigments, leaving unpainted areas in graphite.
const reach=6
export function makeInkImage({w,h,data,ink},soft=false,rect){
  if(!ink)return null
  const {left,top,right,bottom}=rect||{left:0,top:0,right:w,bottom:h}
  const image=new ImageData(right-left,bottom-top),pixels=image.data
  let j=0
  for(let y=top;y<bottom;y++)for(let x=left,i=y*w+x;x<right;x++,i++,j+=4){
    if(!ink[i])continue
    pixels[j+3]=ink[i]
    if(!soft){
      pixels[j]=39;pixels[j+1]=38;pixels[j+2]=40
      continue
    }
    let r=0,g=0,b=0,mass=0
    for(let v=-reach;v<=reach;v+=reach)for(let u=-reach;u<=reach;u+=reach){
      if(x+u<0||x+u>=w||y+v<0||y+v>=h)continue
      const k=i+v*w+u,p=4*k
      // White paper contributes no hue. Favor nearer, lower-coverage pixels.
      const density=765-data[p]-data[p+1]-data[p+2]
      const weight=density*(300-ink[k])/(30+v*v+u*u)
      mass+=weight
      r+=data[p]*weight;g+=data[p+1]*weight;b+=data[p+2]*weight
    }
    if(!mass){pixels[j]=69;pixels[j+1]=61;pixels[j+2]=65;continue}
    r/=mass;g/=mass;b/=mass
    const warm=r>g+12&&r>b
    pixels[j]=warm?r*.72+9:r*.43+5
    pixels[j+1]=warm?g*.42+7:g*.62+4
    pixels[j+2]=warm?b*.48+20:b*.66+6
  }
  return image
}

// Use the same sampling and paper coordinates for a saved picture as for
// the open studio. Compositing at full size first would change fine ink.
export function renderPage(p,color,ink,width,finish){
  const canvas=document.createElement('canvas')
  canvas.width=width||p.w;canvas.height=Math.round(p.h*canvas.width/p.w)
  const c=canvas.getContext('2d',{alpha:false})
  c.imageSmoothingQuality='high'
  c.drawImage(color,0,0,canvas.width,canvas.height)
  if(finish){
    c.save()
    c.scale(canvas.width/p.w,canvas.height/p.h)
    drawFinish(c,finish,p)
    c.restore()
  }
  if(p.ink)c.drawImage(ink,0,0,canvas.width,canvas.height)
  return canvas
}

// A single coordinate transform serves ink, paint, hit tests, pen size and pinches.
export class Studio{
  constructor(element,callbacks){
    this.el=element
    this.callbacks=callbacks
    this.sheet=element.querySelector('.sheet')
    this.color=element.querySelector('.paint')
    this.ink=element.querySelector('.ink')
    this.finish='plain'
    this.softInk=false
    this.pin=0
    this.ring=element.querySelector('.ring')
    this.axis=element.querySelector('.gradientAxis')
    this.touches=new Map()
    this.zoom=1;this.dx=0;this.dy=0
    new ResizeObserver(()=>{
      if(this.pointer||this.pinch)this.cancel()
      this.layout()
    }).observe(element)
    this.bindInput(element)
    window.addEventListener('blur',()=>this.cancel())
    window.addEventListener('pagehide',()=>this.cancel())
  }
  bindInput(element){
    for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture','pointerleave','wheel']){
      element.addEventListener(type,e=>this[type](e),{passive:false})
    }
    element.addEventListener('contextmenu',e=>e.preventDefault())
  }
  attach(paper,view){
    this.cancel()
    this.detail?.close()
    this.setPin()
    this.setFinish('plain')
    this.p=paper
    const {w,h,ink,data}=paper
    for(const c of [this.color,this.ink]){c.width=w;c.height=h}
    this.ctx=this.color.getContext('2d',{alpha:false})
    this.image=new ImageData(paper.stack?.flatten()||data,w,h)
    this.ctx.putImageData(this.image,0,0)
    if(ink)this.updateInk()
    this.ink.hidden=!ink
    paper.dirty=null
    this.zoom=view?.zoom||1
    this.dx=0;this.dy=0;this.fit=0;this.layout()
    if(view&&this.scale){
      this.dx=(w/2-view.x)*this.scale;this.dy=(h/2-view.y)*this.scale
      this.layout()
    }
  }
  release(){
    this.cancel()
    this.detail?.close()
    this.setPin()
    this.setFinish('plain')
    this.p=this.ctx=this.image=null
    for(const c of [this.color,this.ink]){c.width=1;c.height=1}
  }
  setFinish(value){
    const id=finishId(value)
    if(this.finish===id)return
    this.finish=id
    this.surface?.remove()
    this.surface=finishSurface(id,this.p)
    if(this.surface)this.color.after(this.surface)
    this.detail?.draw()
  }
  setSoftInk(on){
    if(this.softInk===!!on)return
    this.softInk=!!on
    if(this.p?.ink)this.updateInk()
    this.detail?.draw()
  }
  updateInk(dirty){
    const rect=dirty&&{
      left:Math.max(0,dirty.left-reach),top:Math.max(0,dirty.top-reach),
      right:Math.min(this.p.w,dirty.right+reach),bottom:Math.min(this.p.h,dirty.bottom+reach)
    }
    const image=makeInkImage({w:this.p.w,h:this.p.h,ink:this.p.ink,data:this.image.data},this.softInk,rect)
    this.ink.getContext('2d').putImageData(image,rect?.left||0,rect?.top||0)
  }
  setPin(id=0){
    if(!this.p?.labels)id=0
    if(id===this.pin)return
    this.pin=id
    if(!id){
      if(this.veil){
        this.veil.remove()
        this.veil.width=this.veil.height=1
        this.veil=null
        this.detail?.draw()
      }
      return
    }
    const {w,h,labels}=this.p
    if(!this.veil){
      this.veil=document.createElement('canvas')
      this.veil.setAttribute('aria-hidden','true')
      this.veil.style.pointerEvents='none'
      this.sheet.append(this.veil)
      this.veil.width=w;this.veil.height=h
    }
    const mask=new ImageData(w,h),pixels=mask.data
    for(let i=0,j=0;i<labels.length;i++,j+=4){
      if(labels[i]===id)continue
      pixels[j]=15;pixels[j+1]=52;pixels[j+2]=51;pixels[j+3]=33
    }
    this.veil.getContext('2d').putImageData(mask,0,0)
    this.detail?.draw()
  }
  layout(){
    if(!this.p||!this.el.clientWidth||!this.el.clientHeight)return
    const {w,h}=this.p,vw=this.el.clientWidth,vh=this.el.clientHeight
    const next=Math.min(vw/w,vh/h)
    if(this.fit&&this.fit!==next){
      this.dx*=next/this.fit;this.dy*=next/this.fit
    }
    this.fit=next
    this.scale=this.zoom*this.fit
    const width=w*this.scale,height=h*this.scale
    const maxX=Math.max(0,(width-vw)/2),maxY=Math.max(0,(height-vh)/2)
    this.dx=clamp(this.dx,-maxX,maxX);this.dy=clamp(this.dy,-maxY,maxY)
    this.left=(vw-width)/2+this.dx;this.top=(vh-height)/2+this.dy
    Object.assign(this.sheet.style,{width:width+'px',height:height+'px',transform:'translate3d('+this.left+'px,'+this.top+'px,0)'})
    this.callbacks.zoom(this.zoom)
    this.reference?.layout()
    this.detail?.layout()
  }
  view(){
    return {zoom:this.zoom,x:this.p.w/2-this.dx/this.scale,y:this.p.h/2-this.dy/this.scale}
  }
  setZoom(value,anchor){
    if(this.pointer||!this.p)return
    const x=anchor?.x??this.el.clientWidth/2,y=anchor?.y??this.el.clientHeight/2
    const z=clamp(value,1,12),ratio=z/this.zoom
    this.dx=this.dx*ratio+(x-this.el.clientWidth/2)*(1-ratio)
    this.dy=this.dy*ratio+(y-this.el.clientHeight/2)*(1-ratio)
    this.zoom=z;this.ring.hidden=true;this.layout()
  }
  wheel(e){
    if(!this.p)return
    e.preventDefault()
    if(this.pointer)return
    const b=this.el.getBoundingClientRect()
    this.setZoom(this.zoom*Math.exp(-e.deltaY*.002),{x:e.clientX-b.left,y:e.clientY-b.top})
  }
  local(e){
    const b=this.bounds||this.el.getBoundingClientRect()
    return {x:e.clientX-b.left,y:e.clientY-b.top}
  }
  point(e,surface=this.pointer?.lens||this){
    const pos=this.local(e)
    let force=.5
    if(e.pointerType==='pen'&&e.pressure>0&&e.buttons){
      this.firstPressure??=e.pressure
      if(Math.abs(e.pressure-this.firstPressure)>.035)this.pressureEnabled=true
      if(this.pressureEnabled)force=e.pressure
    }
    return {x:(pos.x-surface.left)/surface.scale,y:(pos.y-surface.top)/surface.scale,force}
  }
  penDown(){return this.pointer?.type==='pen'}
  cursor(e){
    const {tool,color,size,pinning}=this.callbacks.style()
    const surface=this.pointer?.lens||this
    const hide=!!this.magic||pinning||this.detail?.center&&surface===this||e.pointerType==='touch'||['fill','gradient','dropper','pan'].includes(tool)||this.p.index(...this.xy(e))<0
    surface.ring.hidden=hide
    if(hide)return
    const {x,y}=this.local(e),r=Math.max(3,surface.scale*size)
    Object.assign(surface.ring.style,{width:r+'px',height:r+'px',transform:'translate3d('+(x-r/2)+'px,'+(y-r/2)+'px,0)',borderColor:['eraser','blend'].includes(tool)?'#46413c':color})
  }
  xy(e){const {x,y}=this.point(e);return [x,y]}
  // Keep the ruler in screen space. It never enters the paint, recording or export.
  gradientAxis(){
    const s=this.p.active
    const {axis,left,top,scale}=this.pointer?.lens||this
    if(!axis||!s)return
    const {origin,last}=s
    const dx=last.x-origin.x,dy=last.y-origin.y,length=Math.hypot(dx,dy)
    axis.hidden=length<s.dragThreshold
    if(axis.hidden)return
    const x=left+origin.x*scale,y=top+origin.y*scale
    axis.style.setProperty('--from',s.color)
    axis.style.setProperty('--to',s.fade)
    axis.style.background=gradientCSS(s,true)
    axis.classList.toggle('radial',s.gradientMode==='radial')
    axis.style.width=length*scale+'px'
    axis.style.transform='translate3d('+x+'px,'+y+'px,0) rotate('+Math.atan2(dy,dx)+'rad)'
  }
  // A chord becomes a history gesture only after every finger is up. As soon
  // as any finger moves, leave the entire interaction to pan and pinch.
  touchStart(e){
    const pos=this.local(e),t=performance.now()
    if(!this.touches.size)this.chord={origins:new Map(),started:t,valid:true}
    const chord=this.chord
    if(t-chord.started>180||chord.releasing||chord.origins.size>=3||e.width>40||e.height>40)chord.valid=false
    chord.origins.set(e.pointerId,pos)
    this.touches.set(e.pointerId,pos)
  }
  touchMoved(e){
    const start=this.chord.origins.get(e.pointerId),pos=this.local(e)
    if(Math.hypot(pos.x-start.x,pos.y-start.y)>8||e.width>40||e.height>40)this.chord.valid=false
    this.touches.set(e.pointerId,pos)
    // Two fingers moving small amounts in opposite directions are a pinch too.
    if(this.chord.valid&&this.pinch&&Math.abs(this.pair().d-this.pinch.d)>8)this.chord.valid=false
  }
  touchEnd(e){
    this.touchMoved(e)
    const chord=this.chord
    chord.releasing=true
    this.forget(e.pointerId)
    if(this.touches.size)return
    this.chord=null
    const count=chord.origins.size
    if(!this.pointer&&count>=2&&count<=3&&chord.valid&&performance.now()-chord.started<320&&!this.callbacks.busy()){
      this.callbacks.history?.(count===2?'undo':'redo')
    }
  }
  pointerdown(e){
    if(!this.p||e.button!==0||this.callbacks.busy())return
    if(e.cancelable)e.preventDefault()
    const id=e.pointerId,type=e.pointerType
    this.ring.hidden=true
    if(type==='pen'){
      if(this.penDown())return
      this.cancel()
      this.callbacks.pen()
    }
    if(this.penDown())return
    if(this.pointer&&(type!=='touch'||this.pointer.type!=='touch'))return
    const lens=this.detail&&e.currentTarget===this.detail.pad?this.detail:null
    const input=lens?.pad||this.el
    this.bounds=input.getBoundingClientRect()
    input.setPointerCapture(id)
    if(type==='touch'){
      this.touchStart(e)
      if(this.touches.size>=2){
        if(this.pointer?.type==='touch')this.abortStroke()
        this.pinch=this.pair()
        return
      }
    }
    if(this.magic){
      // Wait for lift so a second finger can turn this tap into a pinch.
      if(e.width<=40&&e.height<=40)this.pointer={id,type,magic:this.magic,start:this.point(e),screen:this.local(e)}
      return
    }
    const style=this.callbacks.style()
    const locate=!!this.detail?.center&&!lens&&!style.pinning&&style.tool!=='pan'
    if(type==='touch'&&style.onlyPen&&style.tool!=='pan'&&!style.pinning&&!locate)return
    const start=this.point(e,lens||this)
    if(this.p.index(start.x,start.y)<0&&style.tool!=='pan')return
    // A pen can drift slightly on lift. The same screen-space threshold
    // drives both the visible axis and the dot / whole-shape decision.
    const threshold=style.tool==='gradient'?9:5
    const s=this.pointer={id,type,lens,style:{...style,dragThreshold:threshold/(lens||this).scale},start,screen:this.local(e)}
    if(!style.pinning&&style.tool!=='pan'&&this.detail&&!lens){
      if(locate){s.locate=true;return}
      // A hold never writes to the page. Start a stroke on the first
      // movement or on lift so even Fill won't flash beneath the window.
      s.hold=setTimeout(()=>{
        if(this.pointer!==s||this.callbacks.busy())return
        this.abortStroke()
        this.detail.open(start)
      },550)
      this.cursor(e)
      return
    }
    // Delay bare finger paint briefly until it is distinguishable from pinch.
    if(!style.pinning&&!style.guide&&type!=='touch'&&!['pan','dropper'].includes(style.tool)){
      this.startStroke();this.cursor(e)
    }
  }
  startStroke(){
    const s=this.pointer
    if(!s||s.started)return
    s.started=true
    if(this.p.stack&&!this.p.stack.paintable){this.callbacks.hiddenLayer();return}
    if(!this.beginAt(s.start)){
      // Only a start on ink may search for an interior. Starting on a wrong
      // number rejects the whole stroke, even if it later crosses a match.
      if(!s.style.guide||!this.p.region(s.start))s.waiting=s.start
      return
    }
    this.draw()
  }
  beginAt(pt){
    const s=this.pointer
    if(!this.p.begin(pt,s.style)){
      if(s.style.guide&&this.p.region(pt))this.callbacks.guideHint(this.p.region(pt))
      return false
    }
    if(s.style.guide){
      s.region=this.p.active.target
      this.callbacks.guideStroke(s.region)
    }
    if(s.style.links?.includes(this.p.active.target))s.linked=[pt]
    return true
  }
  advance(pt){
    const s=this.pointer
    if(s.waiting){
      // A tap on the contour stays a no-op. For a moving pen find the first
      // interior along the segment, even if one fast event crossed a stripe.
      const a=s.waiting,dx=pt.x-a.x,dy=pt.y-a.y
      const steps=Math.min(16384,Math.ceil(Math.hypot(dx,dy)*2))
      for(let k=1;k<=steps;k++){
        const next={x:a.x+dx*k/steps,y:a.y+dy*k/steps,force:pt.force}
        if(this.p.region(next)){
          s.waiting=null
          if(!this.beginAt(next))return
          break
        }
      }
      if(s.waiting){s.waiting=pt;return}
    }
    s.linked?.push(pt)
    this.p.extend(pt)
  }
  pair(){
    if(this.touches.size<2)return null
    const [a,b]=this.touches.values()
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(2,Math.hypot(a.x-b.x,a.y-b.y))}
  }
  pointermove(e){
    if(!this.p)return
    const id=e.pointerId
    if(this.touches.has(id)){
      this.touchMoved(e)
      if(this.pinch){
        if(this.chord.valid)return
        const prev=this.pinch,next=this.pair()
        this.setZoom(this.zoom*next.d/prev.d,prev)
        this.dx+=next.x-prev.x;this.dy+=next.y-prev.y
        this.layout();this.pinch=next
        return
      }
    }
    const s=this.pointer
    if(!s){if(!e.buttons)this.cursor(e);return}
    if(id!==s.id)return
    if(s.magic){
      const pos=this.local(e),dx=pos.x-s.screen.x,dy=pos.y-s.screen.y
      if(!s.moving&&Math.hypot(dx,dy)<=8&&e.width<=40&&e.height<=40)return
      s.moving=true
      this.dx+=dx;this.dy+=dy;s.screen=pos;this.layout()
      return
    }
    if(s.style.pinning||s.locate)return
    const pos=this.local(e)
    if(s.style.tool==='pan'){
      this.dx+=pos.x-s.screen.x;this.dy+=pos.y-s.screen.y
      s.screen=pos;this.layout();return
    }
    if(s.style.tool==='dropper')return
    if(!s.started&&Math.hypot(pos.x-s.screen.x,pos.y-s.screen.y)<3)return
    clearTimeout(s.hold)
    this.startStroke()
    if(s.style.tool==='gradient'){
      this.advance(this.point(e))
      this.gradientAxis()
      return
    }
    if(s.style.tool==='fill'||isShape(s.style)){
      // Redraw a dragged shape or full-page gradient at most once per frame.
      s.preview=this.point(e)
      const surface=s.lens||this
      surface.ring.hidden=true
      this.draw()
      return
    }
    const group=e.getCoalescedEvents?.()
    if(group?.length)for(const sample of group)this.advance(this.point(sample))
    this.advance(this.point(e))
    this.draw();this.cursor(e)
  }
  pointerup(e){
    if(this.touches.has(e.pointerId))this.touchEnd(e)
    const s=this.pointer
    if(!s||s.id!==e.pointerId)return
    clearTimeout(s.hold)
    const surface=s.lens||this
    if(surface.axis)surface.axis.hidden=true
    if(s.magic){
      const pos=this.local(e)
      if(!s.moving&&Math.hypot(pos.x-s.screen.x,pos.y-s.screen.y)<=8)s.magic.toggle(s.start)
    }else if(s.locate){
      this.detail.open(s.start)
    }else if(s.style.pinning){
      const point=this.point(e),id=this.p.region(point)
      this.pointer=null
      if(id)this.callbacks.pin?.(id,point)
      else this.callbacks.boundary()
    }else if(s.style.guide&&s.style.tool!=='pan'&&!s.started&&
      Math.hypot(this.local(e).x-s.screen.x,this.local(e).y-s.screen.y)<3){
      // A tap on paper can explain a number but never changes paint or swatch.
      this.pointer=null
      if(s.style.tool!=='eraser')this.callbacks.guideHint(this.p.region(s.start))
    }else if(s.style.tool==='dropper'){
      const color=this.p.color(this.point(e))
      this.pointer=null
      if(color)this.callbacks.pick(color)
    }else if(s.style.tool!=='pan'){
      this.startStroke()
      const pt=this.point(e)
      pt.force=this.p.active?.last.force??.5
      s.preview=null
      this.advance(pt)
      if(s.waiting)this.callbacks.boundary()
      const tiles=s.linked?finishLinked(this.p,s.style,s.linked):this.p.finish()
      if(s.region)this.callbacks.guideStroke(0)
      this.draw()
      if(tiles.length)this.callbacks.commit(tiles,s.style)
    }
    this.pointer=null;this.bounds=null
    if(e.pointerType!=='mouse')surface.ring.hidden=true
  }
  forget(id){
    if(this.touches.delete(id)){
      this.pinch=this.pair()
      if(!this.touches.size&&!this.pointer)this.bounds=null
    }
  }
  pointercancel(e){
    if(this.touches.has(e.pointerId)&&this.chord)this.chord.valid=false
    this.forget(e.pointerId)
    if(!this.touches.size)this.chord=null
    if(this.pointer?.id===e.pointerId)this.abortStroke()
  }
  lostpointercapture(e){this.pointercancel(e)}
  pointerleave(){
    this.ring.hidden=true
    if(this.detail)this.detail.ring.hidden=true
  }
  abortStroke(){
    clearTimeout(this.pointer?.hold)
    const surface=this.pointer?.lens||this
    if(surface.axis)surface.axis.hidden=true
    surface.ring.hidden=true
    this.p?.cancel()
    if(this.pointer?.region)this.callbacks.guideStroke(0,true)
    this.pointer=null;this.ring.hidden=true;this.bounds=null
    this.draw()
  }
  cancel(){
    this.abortStroke();this.pinch=null;this.touches.clear();this.chord=null;this.bounds=null
  }
  draw(){
    if(this.frame||(!this.p?.dirty&&!this.pointer?.preview))return
    this.frame=requestAnimationFrame(()=>{
      this.frame=0;this.flush()
    })
  }
  flush(){
    if(this.pointer?.preview){
      this.advance(this.pointer.preview)
      this.pointer.preview=null
    }
    const d=this.p?.dirty
    if(d){
      if(this.p.stack){
        const data=this.p.stack.flatten(d)
        if(this.image.data!==data)this.image=new ImageData(data,this.p.w,this.p.h)
      }
      this.ctx.putImageData(this.image,0,0,d.left,d.top,d.right-d.left,d.bottom-d.top)
      if(this.pointer?.region)this.callbacks.guidePaint(d)
      if(this.softInk&&this.p.ink)this.updateInk(d)
      this.p.dirty=null
      this.detail?.draw()
    }
  }
  render(width,finished=true){
    this.flush()
    return renderPage(this.p,this.color,this.ink,width,finished&&this.surface&&this.finish)
  }
  preview(){
    const canvas=this.render(360)
    const url=canvas.toDataURL('image/jpeg',.88)
    canvas.width=canvas.height=1
    return url
  }
  png(){
    const canvas=this.render()
    return new Promise((resolve,reject)=>canvas.toBlob(blob=>{
      canvas.width=canvas.height=1
      if(blob)resolve(blob);else reject(Error('Could not create the PNG.'))
    },'image/png'))
  }
}
