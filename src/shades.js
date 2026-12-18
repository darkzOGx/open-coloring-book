import {clamp,hex,rgb} from './paint.js'
import {closePanel,panel} from './ui.js'

// Work in HSV until the user applies the color. Rounding the palette color
// between pointer moves would lose its hue at white and black.
export function toHSV(color,lastHue=0){
  const [r,g,b]=rgb(color)
  const peak=Math.max(r,g,b),span=peak-Math.min(r,g,b)
  if(!span)return {h:lastHue,s:0,v:peak/255}
  const sector=peak===r?(g-b)/span:peak===g?2+(b-r)/span:4+(r-g)/span
  return {h:(sector+6)%6*60,s:span/peak,v:peak/255}
}
export function fromHSV({h,s,v}){
  const channel=offset=>{
    const k=(offset+h/60)%6
    return Math.round(255*v*(1-s*clamp(Math.min(k,4-k),0,1)))
  }
  return hex([channel(5),channel(3),channel(1)])
}

// Keep the original pigment in the row. Give very pale or very dark colors
// more steps on the side where the painter can actually see the difference.
export function shadesOf(color){
  const base=rgb(color)
  const lightness=(Math.max(...base)+Math.min(...base))/2
  const pivot=lightness<24?0:lightness<62?1:lightness>231?4:lightness>193?3:2
  const luma=.2126*base[0]+.7152*base[1]+.0722*base[2]
  const shadow=luma<45?[0,0,9]:[22,15,54]
  const highlight=luma>210?[255,255,250]:[255,246,215]
  return Array.from({length:5},(_,i)=>{
    if(i===pivot)return color
    const end=i<pivot?shadow:highlight
    const distance=i<pivot?(pivot-i)/pivot:(i-pivot)/(4-pivot)
    return hex(base.map((v,j)=>Math.round(v+(end[j]-v)*distance*.65)))
  })
}

// A short tap is still a normal color pick. Native horizontal scrolling
// cancels the hold. Lifting after a hold must not commit the new color.
export function bindSwatches(strip,tap,hold){
  let press,timer,held=false
  function reset(){
    clearTimeout(timer)
    press=null
  }
  window.addEventListener('pointerdown',()=>{held=false},true)
  strip.addEventListener('pointerdown',e=>{
    reset()
    const button=e.target.closest('[data-color]')
    if(!button||e.button!==0||!e.isPrimary)return
    press={id:e.pointerId,x:e.clientX,y:e.clientY}
    timer=setTimeout(()=>{
      held=true
      hold(button.dataset.color)
      reset()
    },440)
  })
  window.addEventListener('pointermove',e=>{
    if(press?.id===e.pointerId&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>9)reset()
  },{passive:true})
  for(const type of ['pointerup','pointercancel','blur'])window.addEventListener(type,reset)
  strip.addEventListener('contextmenu',e=>e.preventDefault())
  // A touch release can synthesize a click on the newly opened dialog or
  // its backdrop. Consume only that click, never the next deliberate tap.
  window.addEventListener('click',e=>{
    if(!held||!e.detail)return
    held=false
    e.preventDefault()
    e.stopImmediatePropagation()
  },true)
  strip.addEventListener('click',e=>{
    const button=e.target.closest('[data-color]')
    if(button)tap(button.dataset.color)
  })
}

const validHex=/^#[0-9a-f]{6}$/i
function chips(colors){
  return colors.map(color=>`<button data-color="${color}" style="--tone:${color}" aria-label="Color ${color}"><i></i></button>`).join('')
}

export function chooseColor(color,recent,onSelect,seed=color){
  const swatches=recent.filter(c=>validHex.test(c)).slice(0,12)
  const body=panel('Choose a color',`
    <div class="shadeControls">
      <div id="shadeField" role="slider" tabindex="0" aria-label="Saturation and brightness"
        aria-describedby="shadeKeys" aria-valuemin="0" aria-valuemax="100"><i></i></div>
      <small id="shadeKeys" hidden>Left and right adjust saturation. Up and down adjust brightness. Hold Shift for larger steps.</small>
      <input id="hue" type="range" aria-label="Hue" min="0" max="360">
    </div>
    <div class="shadeOptions">
      <div class="shadeCompare">
        <button id="shadeOriginal" title="Restore the original color"><i></i>Original</button>
        <span id="shadeNew"><i></i>New</span>
        <label for="code">Hex<input id="code" type="text" maxlength="7" aria-label="Hex color" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      </div>
      <div class="shadeTones" role="group" aria-label="Quick shades">${chips(shadesOf(seed))}</div>
      ${swatches.length?'<h3>Recent colors</h3><div class="recent">'+chips(swatches)+'</div>':''}
      <div class="choices"><button data-close>Cancel</button><button class="primary" id="use">Use color</button></div>
    </div>`,'shadeMenu')
  const field=body.querySelector('#shadeField'),hue=body.querySelector('#hue')
  const code=body.querySelector('#code'),use=body.querySelector('#use')
  const next=body.querySelector('#shadeNew i'),dots=body.querySelectorAll('[data-color]')
  const quick=body.querySelectorAll('.shadeTones button')
  body.querySelector('#shadeOriginal i').style.background=color
  let hsv=toHSV(seed)
  function draw({typing=false,retainTones=false}={}){
    const {h,s,v}=hsv,value=fromHSV(hsv)
    field.style.setProperty('--pure',`hsl(${h},100%,50%)`)
    field.style.setProperty('--x',s*100+'%')
    field.style.setProperty('--y',(1-v)*100+'%')
    field.setAttribute('aria-valuenow',Math.round(s*100))
    field.setAttribute('aria-valuetext',Math.round(s*100)+'% saturation, '+Math.round(v*100)+'% brightness')
    hue.value=Math.round(h)
    hue.setAttribute('aria-valuetext',hue.value+' degrees')
    next.style.background=value
    if(!typing)code.value=value
    code.removeAttribute('aria-invalid')
    use.disabled=false
    // A shade tap keeps its neighbors available for comparison. Free mixing
    // or choosing another pigment generates shades of that new color.
    if(!retainTones)shadesOf(value).forEach((tone,i)=>{
      const chip=quick[i]
      if(chip.dataset.color===tone)return
      chip.dataset.color=tone
      chip.style.setProperty('--tone',tone)
      chip.setAttribute('aria-label','Color '+tone)
    })
    for(const button of dots)button.setAttribute('aria-pressed',String(button.dataset.color===value))
  }
  function locate(e){
    const rect=field.getBoundingClientRect()
    hsv.s=clamp((e.clientX-rect.left)/rect.width,0,1)
    hsv.v=clamp((rect.bottom-e.clientY)/rect.height,0,1)
    draw()
  }
  let pointer
  field.onpointerdown=e=>{
    if(pointer!==undefined||!e.isPrimary||e.button!==0)return
    e.preventDefault()
    field.setPointerCapture(e.pointerId)
    pointer=e.pointerId
    locate(e)
  }
  field.onpointermove=e=>{if(pointer===e.pointerId)locate(e)}
  field.onpointerup=e=>{
    if(pointer!==e.pointerId)return
    locate(e)
    pointer=undefined
  }
  field.onlostpointercapture=field.onpointercancel=e=>{if(pointer===e.pointerId)pointer=undefined}
  field.onkeydown=e=>{
    const step=e.shiftKey ? .1 : .01
    switch(e.key){
      case 'ArrowRight':hsv.s=clamp(hsv.s+step,0,1);break
      case 'ArrowLeft':hsv.s=clamp(hsv.s-step,0,1);break
      case 'ArrowUp':hsv.v=clamp(hsv.v+step,0,1);break
      case 'ArrowDown':hsv.v=clamp(hsv.v-step,0,1);break
      case 'Home':hsv.s=0;break
      case 'End':hsv.s=1;break
      default:return
    }
    e.preventDefault()
    draw()
  }
  hue.oninput=()=>{hsv.h=Number(hue.value);draw()}
  code.oninput=()=>{
    const value='#'+code.value.trim().replace(/^#/,'')
    if(!validHex.test(value)){
      use.disabled=true
      code.setAttribute('aria-invalid','true')
      return
    }
    hsv=toHSV(value,hsv.h)
    draw({typing:true})
  }
  code.onkeydown=e=>{if(e.key==='Enter')use.click()}
  body.onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    if(b===use){closePanel();onSelect(fromHSV(hsv));return}
    if(b.id==='shadeOriginal'||b.dataset.color){
      hsv=toHSV(b.dataset.color||color,hsv.h)
      draw({retainTones:!!b.closest('.shadeTones')})
    }
  }
  draw()
}
