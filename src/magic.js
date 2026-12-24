import {TILE} from './paint.js'
import {icon} from './icons.js'
import {bindShades,gridToggle,shadeField} from './shades.js'
import {MagicSelection} from './magic-selection.js'
import {$} from './ui.js'

// A temporary surface sits under the paper finish and ink. Autosave, exports
// and time-lapse read only the real paint canvas until Apply.
export function openMagic(studio,seed,done){
  studio.cancel()
  studio.detail.close()
  studio.setPin()
  studio.flush()
  $('#note').hidden=true
  const {p}=studio,selection=new MagicSelection(p)
  const overlay=document.createElement('canvas')
  overlay.className='magicPreview'
  overlay.setAttribute('aria-hidden','true')
  overlay.width=p.w;overlay.height=p.h
  const ctx=overlay.getContext('2d'),image=ctx.createImageData(TILE,TILE)
  studio.color.after(overlay)
  const marks=document.createElement('div')
  marks.className='magicMarks'
  marks.setAttribute('aria-hidden','true')
  studio.sheet.append(marks)

  const panel=$('#magicPanel'),wand=$('#tools [data-tool=magic]')
  panel.innerHTML=`
    <div class="magicHeading"><h2>Magic Selector</h2><i id="magicColor"></i></div>
    <p id="magicHint">Tap shapes to add or remove them.</p>
    <div class="magicSelection">
      <div class="magicSummary"><span id="magicCount" role="status"></span><button id="magicClear" disabled>Clear</button></div>
      ${gridToggle('magicField','Grid')}
    </div>
    <div class="magicModes" role="group" aria-label="Recoloring mode">
      <button id="magicShade" aria-pressed="true">Keep shading</button>
      <button id="magicSolid" aria-pressed="false">Solid color</button>
    </div>
    ${shadeField('magicField')}
    <label class="magicSlider">Hue<output for="magicHue"></output>
      <input id="magicHue" aria-label="Hue" type="range" class="shadeRange shadeHue" min="0" max="360">
    </label>
    <label class="magicSlider">Saturation<output for="magicSaturation"></output>
      <input id="magicSaturation" aria-label="Saturation" type="range" class="shadeRange shadeSaturation" min="0" max="100">
    </label>
    <div class="magicActions"><button id="magicCancel">Cancel</button><button id="magicApply" class="primary" disabled>Apply</button></div>`
  const clear=$('#magicClear'),apply=$('#magicApply'),shade=$('#magicShade'),flat=$('#magicSolid')
  const chip=$('#magicColor'),hue=$('#magicHue'),saturation=$('#magicSaturation')
  let color=seed,solid=false,frame=0
  function preview(){
    if(frame||!selection.areas.size)return
    frame=requestAnimationFrame(()=>{
      frame=0
      selection.preview(color,solid,image,ctx)
    })
  }
  function showColor(value){
    color=value
    chip.style.backgroundColor=color
    chip.title=color.toUpperCase()
    panel.querySelector('[for=magicHue]').value=hue.value+'°'
    panel.querySelector('[for=magicSaturation]').value=saturation.value+'%'
    preview()
  }
  const {setColor,dispose}=bindShades(panel,seed,showColor)
  showColor(seed)
  function mode(next){
    solid=next
    shade.setAttribute('aria-pressed',String(!solid))
    flat.setAttribute('aria-pressed',String(solid))
    preview()
  }
  shade.onclick=()=>mode(false)
  flat.onclick=()=>mode(true)
  function count(){
    const n=selection.areas.size
    $('#magicCount').textContent=n+' selected'
    clear.disabled=apply.disabled=!n
  }
  function toggle(point){
    const id=selection.toggle(point)
    if(!id)return studio.callbacks.boundary()
    if(selection.areas.has(id)){
      const mark=document.createElement('i')
      mark.dataset.region=id
      mark.style.left=point.x/p.w*100+'%'
      mark.style.top=point.y/p.h*100+'%'
      mark.innerHTML=icon('check')
      marks.append(mark)
    }else{
      marks.querySelector('[data-region="'+id+'"]').remove()
      ctx.clearRect(0,0,p.w,p.h)
    }
    count()
    preview()
  }
  clear.onclick=()=>{
    selection.clear()
    ctx.clearRect(0,0,p.w,p.h)
    marks.replaceChildren()
    count()
  }
  function close(keep){
    studio.cancel()
    cancelAnimationFrame(frame)
    dispose()
    const ids=keep?selection.apply(color,solid):[]
    studio.magic=null
    selection.clear()
    overlay.remove()
    overlay.width=overlay.height=1
    marks.remove()
    panel.hidden=true
    panel.replaceChildren()
    $('#editor').classList.remove('selecting')
    studio.layout()
    studio.flush()
    done(keep?color:null)
    if(ids.length)studio.callbacks.commit(ids,{tool:'magic',color})
    wand.focus({preventScroll:true})
  }
  const cancel=()=>close(false)
  $('#magicCancel').onclick=cancel
  apply.onclick=()=>close(true)
  studio.magic={toggle,setColor,cancel}
  studio.el.dataset.tool='magic'
  wand.setAttribute('aria-pressed','true')
  count()
  panel.hidden=false
  $('#editor').classList.add('selecting')
  studio.layout()
  $('#magicField').focus({preventScroll:true})
}
