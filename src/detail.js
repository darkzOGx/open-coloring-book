import {clamp} from './paint.js'
import {drawFinish} from './finishes.js'
import {$,note} from './ui.js'

// Choose an interior point on a long unpainted run rather than a centroid
// (which can fall outside a crescent). Only scan when Next is requested.
export function nextDetail(p,center,visited,guide){
  const {w,labels,ink}=p,data=p.stack?.composite||p.data
  if(!labels)return
  const current=p.region(center)
  const spots=new Map()
  if(guide){
    guide.scene.guide.cells.forEach(([n,x,y],i)=>{
      if(guide.state.todo[i]&&(!guide.selected||guide.selected===n))spots.set(i+1,{x,y})
    })
  }else{
    for(let i=0;i<labels.length;){
      const id=labels[i],start=i,stop=i+w-i%w
      while(i<stop&&labels[i]===id&&ink[i]<128&&data[4*i]+data[4*i+1]+data[4*i+2]===765)i++
      const width=i-start
      if(!width){i++;continue}
      if(width>(spots.get(id)?.width||0)){
        spots.set(id,{x:start%w+width/2,y:Math.floor(start/w)+.5,width})
      }
    }
  }
  spots.delete(current)
  if(!spots.size)return
  let best,dist=Infinity
  if([...spots.keys()].every(id=>visited.has(id)))visited.clear()
  visited.add(current)
  for(const [id,pt] of spots){
    if(visited.has(id))continue
    const d=(pt.x-center.x)**2+(pt.y-center.y)**2
    if(d<dist){best=id;dist=d}
  }
  return guide?guide.coverage.spot(best):spots.get(best)
}

// One small composite of the studio's existing layers. Inputs on the inset
// use this exact transform and the same Paper, stroke and undo path.
export class Detail{
  constructor(studio,guide,restore){
    this.studio=studio
    this.guide=guide
    this.root=$('#detail')
    this.pad=$('#detailPad')
    this.canvas=this.pad.querySelector('canvas')
    this.frame=$('#detailFrame')
    this.ring=this.pad.querySelector('.ring')
    this.axis=this.pad.querySelector('.gradientAxis')
    this.factor=4
    this.visited=new Set()
    studio.detail=this
    studio.bindInput(this.pad)
    $('#detailTool').onclick=()=>{
      if(studio.pointer||!studio.p)return
      if(this.center)return this.close()
      this.open(studio.view())
      note('Tap the page to move the window. Paint inside the close-up.',3200)
    }
    $('#detailZoom').onclick=()=>{
      if(studio.pointer)return
      this.factor=this.factor===8?2:this.factor*2
      this.layout()
    }
    $('#detailSide').onclick=()=>{
      if(studio.pointer)return
      this.flip=!this.flip
      this.layout()
    }
    $('#detailClose').onclick=()=>{if(!studio.pointer)this.close()}
    $('#detailUndo').onclick=()=>{
      if(studio.pointer)return
      if(studio.p.stack?.paintable===false)return studio.callbacks.hiddenLayer()
      const id=studio.pin||studio.p.region(this.center)
      if(id)restore(id)
      else note('Tap inside a shape on the full page to select it.')
    }
    $('#detailNext').onclick=()=>{
      if(studio.pointer)return
      if(studio.pin)return note('Release the pinned shape first.')
      const pt=nextDetail(studio.p,this.center,this.visited,guide())
      if(pt)this.open(pt,true)
      else note(guide()?.selected?'No other unfinished areas for this color.':'No other unfinished areas found.')
    }
  }
  open({x,y},keepTrail=false){
    if(!keepTrail)this.visited.clear()
    this.center={x,y}
    this.flip=false
    this.root.hidden=false
    this.studio.ring.hidden=true
    $('#detailTool').setAttribute('aria-pressed','true')
    $('#detailUndo').hidden=$('#detailNext').hidden=!this.studio.p.labels
    this.layout()
  }
  close(){
    this.center=null
    this.visited.clear()
    this.root.hidden=this.frame.hidden=this.ring.hidden=this.axis.hidden=true
    $('#detailTool').setAttribute('aria-pressed','false')
    this.canvas.width=this.canvas.height=1
  }
  layout(){
    const studio=this.studio
    if(!this.center||!studio.p||!studio.scale)return
    const {x,y}=this.center
    const desk=studio.el.parentElement
    const cx=studio.left+x*studio.scale,cy=studio.top+y*studio.scale
    const px=studio.el.offsetLeft+cx,py=studio.el.offsetTop+cy
    // Place the window on the side opposite the selected point. Preserve
    // access to the tool rails and the full-size page in both orientations.
    const a=studio.el,b=studio.reference?$('#model'):a
    const left=Math.min(a.offsetLeft,b.offsetLeft),top=Math.min(a.offsetTop,b.offsetTop)
    const right=Math.max(a.offsetLeft+a.clientWidth,b.offsetLeft+b.clientWidth)
    const bottom=Math.max(a.offsetTop+a.clientHeight,b.offsetTop+b.clientHeight)
    const horizontal=right-left>bottom-top&&right-left>400
    const w=Math.min(382,Math.max(286,(right-left)*(horizontal ? .43 : .84)),desk.clientWidth-10)
    const h=Math.min(352,Math.max(142,(bottom-top)*(horizontal ? .63 : .48)),bottom-top)
    const far=(horizontal?px<(left+right)/2:py<(top+bottom)/2)!==this.flip
    const l=horizontal?(far?right-w:left):(left+right-w)/2
    const t=horizontal?(top+bottom-h)/2:(far?bottom-h:top)
    this.root.classList.toggle('vertical',!horizontal)
    Object.assign(this.root.style,{left:clamp(l,4,desk.clientWidth-w-4)+'px',top:t+'px',width:w+'px',height:h+'px'})
    $('#detailZoom').textContent=this.factor+'×'
    const width=this.pad.clientWidth,height=this.pad.clientHeight,dpr=Math.min(devicePixelRatio,2)
    this.scale=studio.scale*this.factor
    this.left=width/2-x*this.scale
    this.top=height/2-y*this.scale
    const fw=width/this.factor,fh=height/this.factor
    this.frame.hidden=false
    Object.assign(this.frame.style,{left:(cx-fw/2)+'px',top:(cy-fh/2)+'px',width:fw+'px',height:fh+'px'})
    this.canvas.width=Math.round(width*dpr)
    this.canvas.height=Math.round(height*dpr)
    this.ring.hidden=true
    this.draw()
  }
  draw(){
    if(!this.center)return
    const {color,ink,veil,p}=this.studio
    const c=this.canvas.getContext('2d'),guide=this.guide(),dpr=Math.min(devicePixelRatio,2)
    c.resetTransform()
    c.clearRect(0,0,this.canvas.width,this.canvas.height)
    c.setTransform(dpr*this.scale,0,0,dpr*this.scale,dpr*this.left,dpr*this.top)
    c.drawImage(color,0,0)
    drawFinish(c,this.studio.finish,p)
    if(guide)c.drawImage(guide.layer,0,0)
    if(p.ink)c.drawImage(ink,0,0)
    if(veil)c.drawImage(veil,0,0)
    if(!guide)return
    c.textAlign='center';c.textBaseline='middle'
    guide.scene.guide.cells.forEach(([n,x,y,r],i)=>{
      if(guide.numbers[i].hidden)return
      const size=Math.min(20/this.scale,r*1.3)
      c.font='bold '+size+'px system-ui'
      c.strokeStyle='white';c.lineWidth=size*.18
      c.strokeText(n,x,y);c.fillStyle='#143635';c.fillText(n,x,y)
    })
  }
}
