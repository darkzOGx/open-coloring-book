import {textureMap,toneAt} from './textures.js'
import {panel,closePanel} from './ui.js'

const names={plain:'Plain',watercolor:'Watercolor',canvas:'Canvas',cardstock:'Cardstock'}
export const finishId=id=>typeof id==='string'&&Object.hasOwn(names,id)?id:'plain'
export const finishName=id=>names[finishId(id)]

// A transparent, seamless sheet of lit fibres. The texture belongs to the
// page, independent of zoom, visible layers and the texture of each brush.
const side=256
export function finishPixels(id){
  if(finishId(id)==='plain')return null
  const weave=id==='canvas',card=id==='cardstock'
  const paper=textureMap('paper'),height=weave?textureMap('linen'):paper
  const pixels=new Uint8ClampedArray(side*side*4)
  for(let y=0,i=0;y<side;y++)for(let x=0;x<side;x++,i++){
    const fibre=paper[i],h=height[i]
    const slope=toneAt(height,x+1,y+1)-toneAt(height,x-1,y-1)
    // Woven threads catch light along their edges. Long fibres press into
    // warm card. Larger, softly lit pits give watercolor paper its tooth.
    const light=weave?95*h+86*slope+55*fibre:
      card?120*fibre+34*slope:
      136*h+85*slope+55*(toneAt(paper,x+2,y)-toneAt(paper,x,y-2))
    const a=Math.min(64,Math.abs(light)),j=i*4
    if(light>0){
      pixels[j]=255;pixels[j+1]=253;pixels[j+2]=245
    }else{
      pixels[j]=47;pixels[j+1]=39;pixels[j+2]=31
    }
    pixels[j+3]=a
    if(card){
      // Warm sizing and relief in a single source-over pass.
      const tint=24*(1-a/255)
      pixels[j]=(pixels[j]*a+216*tint)/(a+tint)
      pixels[j+1]=(pixels[j+1]*a+173*tint)/(a+tint)
      pixels[j+2]=(pixels[j+2]*a+111*tint)/(a+tint)
      pixels[j+3]=a+tint
    }
  }
  return pixels
}

const tiles=new Map()
function tile(id){
  if(!tiles.has(id)){
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=side
    canvas.getContext('2d').putImageData(new ImageData(finishPixels(id),side,side),0,0)
    tiles.set(id,{canvas,url:'url('+canvas.toDataURL()+')'})
  }
  return tiles.get(id)
}

// Keep only one small repeating tile per finish, even on a layered Expert page.
export function finishSurface(id,p){
  if(finishId(id)==='plain')return null
  const el=document.createElement('div')
  el.className='paperSurface'
  el.setAttribute('aria-hidden','true')
  el.style.backgroundImage=tile(id).url
  el.style.backgroundSize=side*100/p.w+'% '+side*100/p.h+'%'
  return el
}
export function drawFinish(ctx,id,p){
  if(finishId(id)==='plain')return
  ctx.save()
  ctx.fillStyle=ctx.createPattern(tile(id).canvas,'repeat')
  ctx.fillRect(0,0,p.w,p.h)
  ctx.restore()
}

export function finishPicker(studio,apply){
  studio.flush()
  const {w,h}=studio.p
  const body=panel('Paper finish',`
    <button id="finishZoom" aria-label="Zoom in on the paper" style="--aspect:${w/h}">
      <canvas id="finishPreview"></canvas><span></span>
    </button>
    <div class="finishOptions">
      <div class="finishSamples" role="group" aria-label="Paper finish">
        ${Object.entries(names).map(([id,name])=>`<button data-finish="${id}"><i></i>${name}</button>`).join('')}
      </div>
      <small>Change the paper anytime. Your strokes stay editable.</small>
      <div class="choices"><button data-close>Cancel</button><button class="primary" id="finishApply">Use finish</button></div>
    </div>`,'finishMenu')
  const dialog=body.closest('dialog'),zoom=body.querySelector('#finishZoom')
  const preview=body.querySelector('#finishPreview'),buttons=body.querySelectorAll('[data-finish]')
  preview.width=960;preview.height=Math.round(preview.width*h/w)
  const ctx=preview.getContext('2d',{alpha:false})
  let id=studio.finish,zoomed=false,x=.5,y=.5,drag,frame=0
  function draw(){
    const factor=zoomed?4:1,scale=factor*preview.width/w
    const margin=.5/factor
    x=Math.max(margin,Math.min(1-margin,x))
    y=Math.max(margin,Math.min(1-margin,y))
    ctx.setTransform(scale,0,0,scale,preview.width*(.5-factor*x),preview.height*(.5-factor*y))
    ctx.drawImage(studio.color,0,0)
    drawFinish(ctx,id,studio.p)
    if(studio.p.ink)ctx.drawImage(studio.ink,0,0)
  }
  function choose(next){
    id=next
    for(const b of buttons)b.setAttribute('aria-pressed',b.dataset.finish===id)
    draw()
  }
  for(const b of buttons){
    const name=b.dataset.finish
    if(name!=='plain')b.querySelector('i').style.setProperty('--grain',tile(name).url)
    b.onclick=()=>choose(name)
  }
  function magnify(){
    zoom.setAttribute('aria-pressed',zoomed)
    zoom.querySelector('span').textContent=zoomed?'Fit page':'4×'
    choose(id)
  }
  zoom.onclick=e=>{
    if(e.detail&&drag?.moved)return
    if(!zoomed&&e.detail&&!drag?.badge){
      const box=preview.getBoundingClientRect()
      x=(e.clientX-box.left)/box.width;y=(e.clientY-box.top)/box.height
    }
    zoomed=!zoomed
    magnify()
  }
  zoom.onkeydown=e=>{
    const shift={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    if(!zoomed||!shift)return
    e.preventDefault()
    x+=shift[0]/12;y+=shift[1]/12
    draw()
  }
  zoom.onpointerdown=e=>{
    if(!e.isPrimary)return
    drag={x,y,left:e.clientX,top:e.clientY,badge:e.target.tagName==='SPAN'}
    zoom.setPointerCapture(e.pointerId)
  }
  zoom.onpointermove=e=>{
    if(!zoomed||!drag||!zoom.hasPointerCapture(e.pointerId))return
    const dx=e.clientX-drag.left,dy=e.clientY-drag.top
    if(!drag.moved&&Math.hypot(dx,dy)<4)return
    drag.moved=true
    x=drag.x-dx/(4*zoom.clientWidth);y=drag.y-dy/(4*zoom.clientHeight)
    if(!frame)frame=requestAnimationFrame(()=>{
      frame=0
      if(preview.isConnected&&dialog.open)draw()
    })
  }
  body.querySelector('#finishApply').onclick=()=>{closePanel();apply(id)}
  function release(){
    if(dialog.open&&preview.isConnected)return
    dialog.removeEventListener('close',release)
    cancelAnimationFrame(frame)
    preview.width=preview.height=1
    if(preview.isConnected)body.replaceChildren()
  }
  dialog.addEventListener('close',release)
  magnify()
}
