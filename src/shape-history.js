import {TILE,clamp,packTile,unpackTile} from './paint.js'
import {panel,closePanel} from './ui.js'

const words=bytes=>new Uint32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4)

// The undo stack contains each touched tile as it was BEFORE that edit.
// Compare successive snapshots under the selected label, even when a single
// unlocked stroke crossed several shapes. Only keep indices into that stack.
export function shapeHistory(p,id){
  if(!p?.labels||!id||p.active)return null
  const {labels,w,h,past}=p,tiles=new Map()
  let left=w,top=h,right=0,bottom=0
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    if(labels[i]!==id)continue
    left=Math.min(left,x);top=Math.min(top,y)
    right=Math.max(right,x+1);bottom=y+1
    const tile=(y>>7)*p.cols+(x>>7)
    if(!tiles.has(tile))tiles.set(tile,(y>>7)*TILE*w+(x>>7)*TILE)
  }
  if(!tiles.size)return null
  const latest=past.length,head=past.at(-1)
  const entries=[latest],later=new Map()
  function different(tile,bytes){
    const first=tiles.get(tile)
    const a=words(unpackTile(bytes))
    const b=words(later.has(tile)?unpackTile(later.get(tile)):p.tile(tile))
    for(let y=0,k=0;y<TILE;y++)for(let i=first+y*w,end=i+TILE;i<end;i++,k++){
      if(labels[i]===id&&a[k]!==b[k])return true
    }
    return false
  }
  for(let i=latest-1;i>=0;i--){
    let changed=false
    for(const [tile,bytes] of past[i]){
      if(!tiles.has(tile))continue
      if(!changed)changed=different(tile,bytes)
      later.set(tile,bytes)
    }
    if(changed)entries.push(i)
  }
  entries.reverse()
  // The first subsequent edit to a tile holds its pixels at the requested
  // point in history. Missing tiles already have the right pixels today.
  function at(index){
    const snapshot=new Map()
    for(let i=entries[index];i<latest;i++){
      for(const [tile,bytes] of past[i]){
        if(tiles.has(tile)&&!snapshot.has(tile))snapshot.set(tile,bytes)
      }
    }
    return snapshot
  }
  function restore(index){
    if(p.active||past.length!==latest||past.at(-1)!==head)return []
    const before=new Map(),pixels=words(p.data)
    for(const [tile,bytes] of at(index)){
      const first=tiles.get(tile),old=words(unpackTile(bytes))
      let changed=false
      for(let y=0,k=0;y<TILE;y++)for(let i=first+y*w,end=i+TILE;i<end;i++,k++){
        if(labels[i]!==id||pixels[i]===old[k])continue
        if(!changed){
          before.set(tile,packTile(p.tile(tile)))
          changed=true
        }
        pixels[i]=old[k]
      }
      if(changed){
        const x=first%w,y=Math.floor(first/w)
        p.mark(x,y,x+TILE,y+TILE)
      }
    }
    if(before.size)p.record(before)
    return [...before.keys()]
  }
  return {id,tiles,left,top,right,bottom,steps:entries.length-1,at,restore}
}

// Draw just the selected label in full color over muted, present-day
// neighbors. One scratch tile suffices, even for a page-wide background.
function preview(studio,history,canvas){
  const {p}=studio,{w,h,labels}=p
  const {left,top,right,bottom,tiles,id}=history
  const scale=Math.min(canvas.width/(right-left+6),canvas.height/(bottom-top+6))*.82
  const dx=canvas.width/2-scale*(left+right)/2,dy=canvas.height/2-scale*(top+bottom)/2
  const ctx=canvas.getContext('2d',{alpha:false})
  const patch=document.createElement('canvas')
  patch.width=patch.height=TILE
  const brush=patch.getContext('2d'),image=brush.createImageData(TILE,TILE)
  const mask=words(image.data),now=words(p.stack?.composite||p.data)
  return index=>{
    const snapshot=history.at(index)
    ctx.fillStyle='white'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(studio.color,dx,dy,w*scale,h*scale)
    ctx.fillStyle='#98b7af77'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.imageSmoothingEnabled=false
    for(const [tile,first] of tiles){
      const bytes=snapshot.has(tile)?unpackTile(snapshot.get(tile)):null
      const left=first%w,top=Math.floor(first/w)
      if(bytes&&p.stack)p.stack.flatten({left,top,right:left+TILE,bottom:top+TILE},{bytes,out:image.data})
      const old=bytes&&(p.stack?mask:words(bytes))
      for(let y=0,k=0;y<TILE;y++)for(let i=first+y*w,end=i+TILE;i<end;i++,k++){
        mask[k]=labels[i]===id?(old?old[k]:now[i]):0
      }
      brush.putImageData(image,0,0)
      // Shared integer edges avoid hairline seams on WebKit at fractional zoom.
      const x=dx+first%w*scale,y=dy+Math.floor(first/w)*scale
      const a=Math.round(x),b=Math.round(y)
      ctx.drawImage(patch,a,b,Math.round(x+TILE*scale)-a,Math.round(y+TILE*scale)-b)
    }
    ctx.imageSmoothingEnabled=true
    ctx.drawImage(studio.ink,dx,dy,w*scale,h*scale)
  }
}

export function openShapeHistory(studio,id,commit){
  const p=studio.p,history=shapeHistory(p,id)
  if(!history)return
  studio.flush()
  const {steps}=history
  const body=panel('Undo this shape',`
    <canvas width="864" height="540" id="shapePreview" aria-label="Selected shape in color, surrounding shapes dimmed"></canvas>
    <div class="shapeControls">${steps?`
      <output id="shapeCaption" for="shapeVersion"></output>
      <div class="shapeSeek">
        <button id="shapeOlder" aria-label="Earlier version" data-icon="undo"></button>
        <input id="shapeVersion" type="range" min="0" max="${steps}" aria-label="Shape version">
        <button id="shapeNewer" aria-label="Later version" data-icon="redo"></button>
      </div>
      <small>Other shapes keep their colors. Undo reverses this change.</small>
      <div class="choices"><button data-close>Cancel</button><button id="restoreShape" class="primary">Restore shape</button></div>`:`
      <h3>No earlier version</h3>
      <small>Paint in this shape to see its recent changes here. History lasts until you close the picture.</small>
      <div class="choices"><button data-close class="primary">Done</button></div>`}
    </div>`,'shapeHistory')
  const find=selector=>body.querySelector(selector)
  const canvas=find('#shapePreview'),draw=preview(studio,history,canvas)
  const seek=find('#shapeVersion'),older=find('#shapeOlder'),newer=find('#shapeNewer')
  const caption=find('#shapeCaption'),restore=find('#restoreShape')
  const dialog=body.closest('dialog')
  // A previous close may still be queued when this shared dialog reopens.
  function release(){
    if(dialog.open&&canvas.isConnected)return
    dialog.removeEventListener('close',release)
    canvas.width=canvas.height=1
    if(steps)seek.oninput=older.onclick=newer.onclick=restore.onclick=null
  }
  dialog.addEventListener('close',release)
  if(!steps){draw(0);return}
  function show(value){
    const index=clamp(value,0,steps),delta=steps-index
    const label=!delta?'Current version':delta===1?'One change earlier':delta+' changes earlier'
    seek.value=index
    seek.setAttribute('aria-valuetext',label)
    seek.style.setProperty('--progress',index/steps*100+'%')
    caption.value=label
    older.disabled=!index
    newer.disabled=restore.disabled=!delta
    draw(index)
  }
  seek.oninput=()=>show(Number(seek.value))
  older.onclick=()=>show(Number(seek.value)-1)
  newer.onclick=()=>show(Number(seek.value)+1)
  restore.onclick=()=>{
    closePanel()
    if(studio.p!==p)return
    const changed=history.restore(Number(seek.value))
    if(changed.length){
      studio.draw()
      commit(changed)
    }
  }
  show(steps-1)
}
