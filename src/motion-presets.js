import {effects} from './living-effects.js'
import {icon} from './icons.js'
import {pref,remember} from './ui.js'

const key='motionPresets'
const cleanName=value=>typeof value==='string'?value.trim().slice(0,40):''

// Region numbers belong to a specific drawing. A preset can travel to any
// page, so it only carries an effect, a relative anchor and the playback rate.
function portableMotion(value){
  const {effect,x,y,speed=1}=value||{}
  if(!effects.some(([id])=>effect===id)||![.5,1,2].includes(speed))return null
  if(![x,y].every(n=>Number.isFinite(n)&&n>=0&&n<=1))return null
  return speed===1?{effect,x,y}:{effect,x,y,speed}
}

export function readPresets(items=pref(key,[])){
  const out=[],names=new Set()
  if(Array.isArray(items))for(const row of items){
    const name=cleanName(row?.name),style=portableMotion(row?.style)
    if(!name||!style||names.has(name.toLowerCase()))continue
    names.add(name.toLowerCase())
    out.push({name,style})
  }
  return out
}

function sample(el,name,style){
  const [,effect,symbol]=effects.find(([id])=>id===style.effect)
  el.innerHTML='<i aria-hidden="true">'+icon(symbol)+'</i><span><b></b><small></small></span>'
  const badge=el.firstElementChild
  badge.dataset.effect=style.effect
  badge.style.setProperty('--x',style.x*100+'%')
  badge.style.setProperty('--y',style.y*100+'%')
  el.querySelector('b').textContent=name
  el.querySelector('small').textContent=effect+' · '+(style.speed||1)+'×'
}

// Keep the canvas mounted while browsing presets. The host dialog owns
// both the movie and its export job, including cancellation on close.
export function bindPresets(button,read,apply,visibility=()=>{}){
  button.setAttribute('aria-expanded','false')
  button.onclick=()=>{
    const current=portableMotion(read()),dialog=button.closest('dialog')
    if(!current||!dialog?.open||dialog.querySelector('#presetPicker'))return
    let presets=readPresets()
    const box=document.createElement('section')
    box.id='presetPicker'
    box.setAttribute('aria-labelledby','presetHeading')
    box.innerHTML=`
      <div class="presetHead">
        <h3 id="presetHeading">Motion presets</h3>
        <button id="presetDone">Done</button>
      </div>
      <div class="presetCurrent">
        <div id="presetPreview"></div>
        <form>
          <input id="presetName" maxlength="40" autocomplete="off" placeholder="Name this motion" aria-label="Preset name">
          <button class="primary" id="savePreset" disabled>Save</button>
        </form>
      </div>
      <small id="presetStatus" role="status"></small>
      <div id="presetList"></div>`
    const get=s=>box.querySelector(s)
    const list=get('#presetList'),status=get('#presetStatus')
    const input=get('#presetName'),save=get('#savePreset')
    sample(get('#presetPreview'),'Current motion',current)
    const offset=dialog.scrollTop
    function dismiss(){
      dialog.removeEventListener('cancel',cancel)
      dialog.removeEventListener('close',closed)
      box.remove()
      button.setAttribute('aria-expanded','false')
      if(button.isConnected&&dialog.open){
        visibility()
        dialog.scrollTop=offset
        button.focus({preventScroll:true})
      }
    }
    function cancel(e){e.preventDefault();dismiss()}
    function closed(){if(!dialog.open||!box.isConnected)dismiss()}
    dialog.addEventListener('cancel',cancel)
    dialog.addEventListener('close',closed)
    get('#presetDone').onclick=dismiss
    function update(next){
      if(JSON.stringify(readPresets())!==JSON.stringify(presets)){
        status.textContent='Presets changed in another window. Reopen this menu to refresh.'
        return false
      }
      remember(key,next)
      if(JSON.stringify(pref(key))!==JSON.stringify(next)){
        status.textContent='Couldn’t save this change. Check storage on this device and try again.'
        return false
      }
      presets=next
      draw()
      return true
    }
    input.oninput=()=>{save.disabled=!cleanName(input.value);status.textContent=''}
    get('form').onsubmit=e=>{
      e.preventDefault()
      const name=cleanName(input.value)
      if(!name)return
      if(presets.some(p=>p.name.toLowerCase()===name.toLowerCase())){
        status.textContent='That name is taken. Choose a different name.'
        input.focus()
        return
      }
      if(update([{name,style:current},...presets])){
        input.value='';save.disabled=true
        status.textContent='Preset saved on this device.'
        list.querySelector('[data-preset]').focus()
      }
    }
    function draw(deleting=-1){
      list.replaceChildren()
      status.textContent=presets.length?'':'Save the effect, position and speed to use on another page. Selected shapes stay with this painting.'
      presets.forEach(({name,style},i)=>{
        const row=document.createElement('div')
        if(deleting===i){
          row.innerHTML='<span></span><button id="deletePreset" class="danger">Delete</button><button>Cancel</button>'
          row.firstElementChild.textContent='Delete “'+name+'”?'
          row.lastElementChild.onclick=()=>{
            draw()
            list.children[i].lastElementChild.focus()
          }
          row.querySelector('#deletePreset').onclick=()=>{
            if(update(presets.filter((_,j)=>j!==i))){
              const next=list.children[Math.min(i,presets.length-1)]
              ;(next?.firstElementChild||get('#presetDone')).focus()
            }
          }
        }else{
          row.innerHTML='<button data-preset></button><button data-remove-preset>'+icon('trash')+'</button>'
          const [choose,remove]=row.children
          sample(choose,name,style)
          choose.onclick=()=>{dismiss();apply(style)}
          remove.setAttribute('aria-label','Delete '+name)
          remove.onclick=()=>{draw(i);list.children[i].lastElementChild.focus()}
        }
        list.append(row)
      })
    }
    draw()
    button.setAttribute('aria-expanded','true')
    dialog.querySelector('#panelContent').append(box)
    visibility()
    dialog.scrollTop=0
    get('#presetDone').focus({preventScroll:true})
  }
}
