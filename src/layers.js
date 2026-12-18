import {panel} from './ui.js'
import {icon} from './icons.js'
import {drawFinish} from './finishes.js'

// A 2048² page occupies at most 256 tiles. Slot zero preserves every existing
// key. Moving a layer changes only the display order, never its stored pixels.
export const layerSize=256,layerLimit=5
export function layerSpec(value){
  const {items,selected}=value||{}
  if(!Array.isArray(items)||!items.length||items.length>layerLimit||items[0]?.slot!==0)throw Error('Invalid layers')
  const used=new Set()
  const clean=items.map(({slot,name,opacity,visible})=>{
    if(!Number.isInteger(slot)||slot<0||slot>=layerLimit||used.has(slot)||
      typeof name!=='string'||!name.trim()||name.length>32||typeof visible!=='boolean'||
      !Number.isInteger(opacity)||opacity<0||opacity>100)throw Error('Invalid layer')
    used.add(slot)
    return {slot,name,opacity,visible}
  })
  if(!used.has(selected))throw Error('Missing layer')
  return {items:clean,selected}
}
const base=()=>({slot:0,name:'Base',opacity:100,visible:true})
function plane(spec,data){
  return {...spec,data,past:[],future:[],cost:0}
}
export class LayerStack{
  constructor(p,spec={items:[base()],selected:0}){
    const {items,selected}=layerSpec(spec)
    this.p=p
    this.items=items.map(item=>plane(item,item.slot?new Uint8ClampedArray(p.data.length):p.data))
    this.composite=new Uint8ClampedArray(p.data.length)
    this.current=this.items[0]
    this.select(selected)
    p.stack=this
  }
  get paintable(){return this.current.visible&&this.current.opacity>0}
  metadata(){
    const items=this.items.map(({slot,name,visible,opacity})=>({slot,name,visible,opacity}))
    return {items,selected:this.current.slot}
  }
  select(slot){
    const p=this.p,next=this.items.find(item=>item.slot===slot)
    if(!next||p.active)return
    const {past,future,cost}=p
    Object.assign(this.current,{past,future,cost})
    this.current=next
    p.past=next.past;p.future=next.future;p.cost=next.cost
    p.data=next.data;p.transparent=!!slot
  }
  add(){
    if(this.items.length>=layerLimit||this.p.active)return
    let slot=1
    while(this.items.some(layer=>layer.slot===slot))slot++
    this.items.push(plane({...base(),name:'Layer '+slot,slot},new Uint8ClampedArray(this.p.data.length)))
    this.select(slot)
  }
  move(delta){
    const i=this.items.indexOf(this.current),j=i+delta
    if(i>0&&j>0&&j<this.items.length)this.items.splice(j,0,this.items.splice(i,1)[0])
  }
  remove(){
    const i=this.items.indexOf(this.current)
    if(i<=0||this.p.active)return
    this.select(this.items[i-1].slot)
    return this.items.splice(i,1)[0].slot
  }
  // Opaque white backing. Repaint only the dirty rectangle while drawing.
  // A shape history preview may substitute one tile in the selected plane.
  flatten(rect,patch){
    const {w,h}=this.p,{left=0,top=0,right=w,bottom=h}=rect||{}
    const dst=patch?.out||this.composite,stride=patch?right-left:w
    for(let y=top;y<bottom;y++){
      const start=patch?(y-top)*stride:(y*w+left)
      dst.fill(255,4*start,4*(start+right-left))
    }
    for(const layer of this.items){
      if(!layer.visible||!layer.opacity)continue
      const substitute=patch&&layer===this.current
      const src=substitute?patch.bytes:layer.data,factor=layer.opacity/25500
      for(let y=top;y<bottom;y++){
        let i=4*(y*w+left),j=patch?4*(y-top)*stride:i
        if(substitute)i=j
        const end=i+4*(right-left)
        if(!layer.slot&&layer.opacity===100){dst.set(src.subarray(i,end),j);continue}
        for(;i<end;i+=4,j+=4){
          if(!src[i+3])continue
          const a=src[i+3]*factor
          dst[j]+=(src[i]-dst[j])*a
          dst[j+1]+=(src[i+1]-dst[j+1])*a
          dst[j+2]+=(src[i+2]-dst[j+2])*a
        }
      }
    }
    return dst
  }
}

function thumbnail(canvas,p,layer){
  canvas.width=128;canvas.height=Math.round(128*p.h/p.w)
  const c=canvas.getContext('2d'),image=c.createImageData(canvas.width,canvas.height)
  const src=new Uint32Array(layer.data.buffer),dst=new Uint32Array(image.data.buffer)
  for(let y=0,i=0;y<canvas.height;y++){
    const start=Math.floor((y+.5)*p.h/canvas.height)*p.w
    for(let x=0;x<canvas.width;x++)dst[i++]=src[start+Math.floor((x+.5)*p.w/canvas.width)]
  }
  c.putImageData(image,0,0)
}
export function layerPicker(studio,changed){
  const p=studio.p
  // Opening the menu alone should cost neither a full-size bitmap nor a save.
  const original={...base(),data:p.data}
  const stack=()=>p.stack||new LayerStack(p)
  function draw(){
    const items=p.stack?.items||[original],current=p.stack?.current||original
    const index=items.indexOf(current),disabled=condition=>condition?' disabled':''
    const body=panel('Layers',`
      <div class="layerStage"><canvas id="layerPreview" aria-label="Visible painting"></canvas></div>
      <div class="layerActions">
        <button id="addLayer"${disabled(items.length>=layerLimit)}>${icon('plus')}Add layer</button>
        <button id="raiseLayer" aria-label="Move layer up" data-icon="down"${disabled(!index||index===items.length-1)}></button>
        <button id="lowerLayer" aria-label="Move layer down" data-icon="down"${disabled(index<2)}></button>
        <button id="removeLayer" aria-label="Delete layer" data-icon="trash"${disabled(!index)}></button>
      </div>
      <div class="layerList">${items.slice().reverse().map(layer=>`
        <div class="layerRow" data-id="${layer.slot}">
          <button data-layer="${layer.slot}" aria-pressed="${layer===current}"><canvas></canvas><span></span><small>${layer.opacity}%</small></button>
          <button data-visibility="${layer.slot}" aria-pressed="${layer.visible}" data-icon="${layer.visible?'visible':'invisible'}"></button>
        </div>`).join('')}</div>
      <div class="layerControls">
        <label>Layer name<input id="layerName" maxlength="32" autocomplete="off" spellcheck="false"></label>
        <label>Opacity<input type="range" id="layerOpacity" min="0" max="100" value="${current.opacity}"><output for="layerOpacity"></output></label>
      </div>
      <small id="layerHelp"></small>
      <div class="choices"><button id="layerDone" data-close class="primary">Done</button></div>`,'layerMenu')
    const find=s=>body.querySelector(s)
    const preview=find('#layerPreview'),slider=find('#layerOpacity'),name=find('#layerName')
    function refresh(){
      studio.flush()
      preview.width=480;preview.height=Math.round(480*p.h/p.w)
      const ctx=preview.getContext('2d')
      ctx.scale(preview.width/p.w,preview.height/p.h)
      ctx.drawImage(studio.color,0,0)
      drawFinish(ctx,studio.finish,p)
      if(p.ink)ctx.drawImage(studio.ink,0,0)
      const value=slider.value+'%'
      slider.style.setProperty('--progress',value)
      find('output').value=value
      find('[aria-pressed=true][data-layer] small').textContent=value
      find('#layerHelp').textContent=p.stack&&!p.stack.paintable?'Show this layer and raise its opacity, or select another layer to paint.':'Paint, erase and undo on the selected layer. Add up to four layers above the base.'
    }
    function edit(action){
      const removed=action(stack())
      changed(removed);draw()
    }
    refresh()
    for(const item of items){
      const button=find('[data-layer="'+item.slot+'"]'),eye=find('[data-visibility="'+item.slot+'"]')
      thumbnail(button.querySelector('canvas'),p,item)
      button.querySelector('span').textContent=item.name
      button.onclick=()=>{if(current!==item)edit(s=>s.select(item.slot))}
      eye.setAttribute('aria-label',(item.visible?'Hide ':'Show ')+item.name)
      eye.onclick=()=>edit(s=>{s.items.find(row=>row.slot===item.slot).visible=!item.visible})
    }
    name.value=current.name
    name.onchange=()=>{
      const value=name.value.trim()||current.name
      name.value=value
      if(value===current.name)return
      stack().current.name=value
      find('[data-layer][aria-pressed=true] span').textContent=value
      find('[data-visibility="'+current.slot+'"]').setAttribute('aria-label',(current.visible?'Hide ':'Show ')+value)
      changed()
    }
    slider.oninput=()=>{
      stack().current.opacity=Number(slider.value)
      p.mark(0,0,p.w,p.h)
      if(!frame)frame=requestAnimationFrame(()=>{
        frame=0
        if(preview.isConnected&&studio.p===p)refresh()
      })
    }
    slider.onchange=()=>changed()
    find('#addLayer').onclick=()=>edit(s=>s.add())
    find('#raiseLayer').onclick=()=>edit(s=>s.move(1))
    find('#lowerLayer').onclick=()=>edit(s=>s.move(-1))
    find('#removeLayer').onclick=()=>{
      panel('Delete this layer?','<p>All paint on this layer will be lost. This cannot be undone.</p><div class="choices"><button id="keepLayer">Keep layer</button><button id="deleteLayer" class="danger">Delete layer</button></div>')
      find('#keepLayer').onclick=draw
      find('#deleteLayer').onclick=()=>edit(s=>s.remove())
    }
  }
  let frame=0
  draw()
  const dialog=document.querySelector('#panel')
  dialog.addEventListener('close',()=>{
    cancelAnimationFrame(frame)
    if(studio.p===p)studio.draw()
    if(!dialog.open)dialog.querySelector('#panelContent').replaceChildren()
  },{once:true})
}
