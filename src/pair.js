import {rgb} from './paint.js'
import {icon} from './icons.js'

// Numbered shapes have individual labels. Tiny accents in the same pigment
// share a label in the downloaded map. Both use the same original color key.
export function paintKey({labels},{cells,colors},{data},ink=null){
  const tones=colors.map(rgb)
  const table=[null,...cells.map(([n])=>tones[n-1]),...tones]
  for(let i=0,j=0;i<labels.length;i++,j+=4){
    const color=table[labels[i]]
    // Always print the original #272628 outlines on the model. Soft outlines
    // on a saved painting are tinted with its own neighboring paint.
    const alpha=ink?ink[i]/255:0
    data[j]=color[0]+(39-color[0])*alpha
    data[j+1]=color[1]+(38-color[1])*alpha
    data[j+2]=color[2]+(40-color[2])*alpha
    data[j+3]=255
  }
}

// Give each editable accent its own brush boundary. Match the compiler's
// four-connected interiors and ink threshold, then extend under the outlines.
// Merely splitting neighboring label IDs can bridge two dots under a black line.
export function splitAccents({w,labels,ink},{cells,colors},queue=new Uint32Array(labels.length)){
  const slots=[0,...cells.map(([n])=>n),...colors.map((_,i)=>i+1)]
  const first=slots.length
  let tail=0
  function grow(i,id,source,interior){
    function visit(j){
      if(labels[j]!==source||(interior&&ink[j]>=128))return
      labels[j]=id;queue[tail++]=j
    }
    const x=i%w
    if(x)visit(i-1)
    if(x!==w-1)visit(i+1)
    visit(i-w);visit(i+w)
  }
  for(let i=0;i<labels.length;i++){
    const source=labels[i]
    if(source<=cells.length||source>=first||ink[i]>=128)continue
    const id=slots.length
    if(id>65535)throw Error('Too many shapes')
    slots.push(slots[source])
    labels[i]=id
    let head=tail
    queue[tail++]=i
    while(head<tail)grow(queue[head++],id,source,true)
  }
  // Every ink pixel inherits the ID of an adjacent original region. Expand
  // all interiors together to preserve fine edges between like-colored areas.
  for(let j=0;j<tail;j++){
    const i=queue[j],id=labels[i]
    grow(i,id,cells.length+slots[id],false)
  }
  return slots.map(n=>colors[n-1])
}

function caption(side,glyph,text){
  const label=document.createElement('div')
  label.className='pairCaption '+side
  label.innerHTML=icon(glyph)+text
  return label
}

export class Reference{
  constructor(studio,scene,selectColor){
    this.studio=studio
    const {w,h,guide}=scene
    const paper=studio.p
    const pane=this.pane=document.querySelector('#model')
    const canvas=this.canvas=document.createElement('canvas')
    canvas.width=w;canvas.height=h
    canvas.setAttribute('aria-label','Color reference. Tap to pick a color.')
    const ctx=canvas.getContext('2d',{alpha:false})
    const image=ctx.createImageData(w,h)
    paintKey(paper,guide,image,paper.ink)
    ctx.putImageData(image,0,0)
    // The canvas now owns the image, so reuse the temporary pixel buffer.
    const key=splitAccents(paper,guide,new Uint32Array(image.data.buffer))
    this.titles=[
      caption('sampleSide','palette','Reference <span>Tap to pick a color</span>'),
      caption('paintSide','pencil','Your painting')
    ]
    pane.replaceChildren(canvas)
    pane.parentNode.append(...this.titles)
    pane.hidden=false

    let tap
    const busy=()=>studio.pointer||studio.touches.size||studio.callbacks.busy()
    const moved=e=>Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>8
    canvas.onpointerdown=e=>{
      tap=null
      if(!e.isPrimary||e.button!==0||busy()||e.width>40||e.height>40)return
      canvas.setPointerCapture(e.pointerId)
      tap={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp}
    }
    canvas.onpointermove=e=>{
      if(tap&&(e.pointerId!==tap.id||moved(e)))tap=null
    }
    canvas.onpointercancel=canvas.onlostpointercapture=()=>{tap=null}
    canvas.onpointerup=e=>{
      if(!tap||e.pointerId!==tap.id||moved(e)||busy()||e.timeStamp-tap.time>500)return
      tap=null
      const b=canvas.getBoundingClientRect()
      const id=paper.region({x:(e.clientX-b.left)*w/b.width,y:(e.clientY-b.top)*h/b.height})
      if(id)selectColor(key[id])
    }
    studio.reference=this
    this.layout()
  }
  layout(){
    const {sheet,top,zoom}=this.studio
    const {width,height,transform}=sheet.style
    Object.assign(this.canvas.style,{width,height,transform})
    this.pane.classList.toggle('magnified',zoom>1)
    for(const label of this.titles)label.style.top=Math.max(0,top)+'px'
  }
  dispose(){
    this.studio.reference=null
    this.pane.hidden=true
    this.pane.replaceChildren()
    this.canvas.width=this.canvas.height=1
    for(const label of this.titles)label.remove()
  }
}
