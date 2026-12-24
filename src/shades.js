import {clamp,hex,rgb} from './paint.js'
import {closePanel,panel,pref,remember} from './ui.js'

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

export function gridToggle(id,label='Show color grid'){
  return `<label class="shadeGridToggle"><input type="checkbox" aria-label="Show color grid" aria-controls="${id}">${label}</label>`
}

export function shadeField(id='shadeField'){
  return `<div class="shadeField" id="${id}" role="slider" tabindex="0" aria-label="Saturation and brightness"
    aria-describedby="${id}Keys" aria-valuemin="0" aria-valuemax="100"><span class="shadeGrid" aria-hidden="true" hidden></span><i></i></div>
    <small id="${id}Keys" hidden>Left and right adjust saturation. Up and down adjust brightness. Hold Shift for larger steps.</small>`
}

// Both pickers keep full precision in HSV. The grid snaps only field gestures,
// never sliders, typed colors or the act of switching the grid on and off.
export function bindShades(body,seed,changed){
  const field=body.querySelector('.shadeField'),hue=body.querySelector('.shadeHue')
  const saturation=body.querySelector('.shadeSaturation')
  const grid=field.querySelector('.shadeGrid'),toggle=body.querySelector('.shadeGridToggle input')
  toggle.checked=pref('colorGrid',false)===true
  let hsv=toHSV(seed),gridHue,cols=11,rows=9
  function display(){
    const {h,s,v}=hsv,enabled=toggle.checked
    grid.hidden=!enabled
    if(enabled&&gridHue!==h){
      field.style.setProperty('--cols',cols)
      field.style.setProperty('--rows',rows)
      if(grid.childElementCount!==cols*rows)grid.innerHTML='<span></span>'.repeat(cols*rows)
      for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
        grid.children[y*cols+x].style.backgroundColor=fromHSV({h,s:x/(cols-1),v:1-y/(rows-1)})
      }
      gridHue=h
    }
    const position=(n,count)=>enabled?(Math.round(n*(count-1))+.5)/count:n
    field.style.setProperty('--x',position(s,cols)*100+'%')
    field.style.setProperty('--y',position(1-v,rows)*100+'%')
    field.style.setProperty('--current',fromHSV(hsv))
  }
  toggle.onchange=()=>{
    remember('colorGrid',toggle.checked)
    display()
  }
  // Narrow fields use a subset of the same shades, keeping targets large
  // enough for a pencil. Rotation only changes the view of the current color.
  const observer=new ResizeObserver(([{contentRect:{width,height}}])=>{
    const x=width<180?6:11,y=height<120?5:9
    if(x===cols&&y===rows)return
    cols=x;rows=y;gridHue=undefined
    display()
  })
  observer.observe(field)
  function draw(options){
    const {h,s,v}=hsv,value=fromHSV(hsv)
    field.style.setProperty('--pure',`hsl(${h},100%,50%)`)
    display()
    field.setAttribute('aria-valuenow',Math.round(s*100))
    field.setAttribute('aria-valuetext',Math.round(s*100)+'% saturation, '+Math.round(v*100)+'% brightness')
    hue.value=Math.round(h)
    hue.setAttribute('aria-valuetext',hue.value+' degrees')
    if(saturation){
      saturation.value=Math.round(s*100)
      saturation.setAttribute('aria-valuetext',saturation.value+'%')
      saturation.style.setProperty('--gray',fromHSV({h,s:0,v}))
      saturation.style.setProperty('--vivid',fromHSV({h,s:1,v}))
    }
    if(!options?.initial)changed(value,options)
  }
  function locate(e){
    const rect=field.getBoundingClientRect()
    const pick=(n,count)=>toggle.checked?clamp(Math.floor(n*count),0,count-1)/(count-1):clamp(n,0,1)
    hsv.s=pick((e.clientX-rect.left)/rect.width,cols)
    hsv.v=1-pick((e.clientY-rect.top)/rect.height,rows)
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
    const step=(n,count,direction)=>toggle.checked
      ?clamp(Math.round(n*(count-1))+direction*(e.shiftKey?3:1),0,count-1)/(count-1)
      :clamp(n+direction*(e.shiftKey ? .1 : .01),0,1)
    switch(e.key){
      case 'ArrowRight':hsv.s=step(hsv.s,cols,1);break
      case 'ArrowLeft':hsv.s=step(hsv.s,cols,-1);break
      case 'ArrowUp':hsv.v=step(hsv.v,rows,1);break
      case 'ArrowDown':hsv.v=step(hsv.v,rows,-1);break
      case 'Home':hsv.s=0;break
      case 'End':hsv.s=1;break
      default:return
    }
    e.preventDefault()
    draw()
  }
  hue.oninput=()=>{hsv.h=Number(hue.value);draw()}
  if(saturation)saturation.oninput=()=>{hsv.s=Number(saturation.value)/100;draw()}
  draw({initial:true})
  function setColor(color,options){
    hsv=toHSV(color,hsv.h)
    draw(options)
  }
  return {setColor,dispose:()=>observer.disconnect()}
}

export function chooseColor(color,recent,onSelect,seed=color){
  const swatches=recent.filter(c=>validHex.test(c)).slice(0,12)
  const body=panel('Choose a color',`
    <div class="shadeControls">
      ${gridToggle('shadeField')}
      ${shadeField()}
      <input id="hue" class="shadeRange shadeHue" type="range" aria-label="Hue" min="0" max="360">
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
  const code=body.querySelector('#code'),use=body.querySelector('#use')
  const next=body.querySelector('#shadeNew i'),dots=body.querySelectorAll('[data-color]')
  const quick=body.querySelectorAll('.shadeTones button')
  body.querySelector('#shadeOriginal i').style.background=color
  let chosen=seed
  function draw(value,{typing=false,retainTones=false}={}){
    chosen=value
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
  const {setColor,dispose}=bindShades(body,seed,draw)
  body.closest('dialog').addEventListener('close',dispose,{once:true})
  code.oninput=()=>{
    const value='#'+code.value.trim().replace(/^#/,'')
    if(!validHex.test(value)){
      use.disabled=true
      code.setAttribute('aria-invalid','true')
      return
    }
    setColor(value,{typing:true})
  }
  code.onkeydown=e=>{if(e.key==='Enter')use.click()}
  body.onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    if(b===use){closePanel();onSelect(chosen);return}
    if(b.id==='shadeOriginal'||b.dataset.color){
      setColor(b.dataset.color||color,{retainTones:!!b.closest('.shadeTones')})
    }
  }
  draw(seed)
}
