import {hex,rgb} from './paint.js'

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
// cancels the hold, and the release that opened a row must never pick a shade.
export function bindSwatches(strip,tap,hold){
  let press,timer,held=false
  function reset(){
    clearTimeout(timer)
    press=null
  }
  strip.addEventListener('pointerdown',e=>{
    reset();held=false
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
  strip.addEventListener('click',e=>{
    if(held&&e.detail){held=false;return}
    const button=e.target.closest('[data-color]')
    if(button)tap(button.dataset.color)
  })
}
