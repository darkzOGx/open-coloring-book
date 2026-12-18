import {clamp,hex,rgb} from './paint.js'
import {chooseColor} from './shades.js'
import {closePanel,panel} from './ui.js'

const maxStops=4
const percent=at=>Math.round(at*100)

// Positions are ordered, unique whole percentages. Keep the two endpoints
// in color and fade so older recipes and the toolbar need no conversion.
export function normalizedGradient(value){
  const gradientMode=value?.gradientMode==='radial'?'radial':'linear'
  const stops=[]
  if(Array.isArray(value?.stops))for(const stop of value.stops){
    if(!Number.isFinite(stop?.at)||typeof stop.color!=='string'||!/^#[a-f0-9]{6}$/i.test(stop.color))continue
    const at=percent(stop.at)/100
    if(at<=0||at>=1||stops.some(s=>s.at===at))continue
    stops.push({at,color:stop.color})
    if(stops.length===maxStops)break
  }
  return {gradientMode,stops:stops.sort((a,b)=>a.at-b.at)}
}

export function reverseStops(stops=[]){
  return stops.map(({at,color})=>({at:(100-percent(at))/100,color})).reverse()
}

export function gradientCSS({gradientMode,color,fade,stops=[]},linearOnly=false){
  const type=gradientMode==='radial'&&!linearOnly?'radial-gradient(circle farthest-side':'linear-gradient(to right'
  const ramp=[color,...stops.map(s=>s.color+' '+percent(s.at)+'%'),fade]
  return type+', '+ramp.join(', ')+')'
}

// Insert halfway through the largest gap and sample the existing ramp,
// so adding a handle doesn't disrupt a blend before the artist edits it.
function insertStop(colors){
  let i=1
  for(let j=2;j<colors.length;j++){
    if(percent(colors[j].at-colors[j-1].at)>percent(colors[i].at-colors[i-1].at))i=j
  }
  const a=colors[i-1],b=colors[i],at=Math.round((percent(a.at)+percent(b.at))/2)/100
  const start=rgb(a.color),end=rgb(b.color),t=(at-a.at)/(b.at-a.at)
  const color=hex(start.map((v,k)=>Math.round(v+(end[k]-v)*t)))
  colors.splice(i,0,{at,color})
  return i
}

export function gradientPicker(style,recent,apply){
  let {gradientMode,stops}=normalizedGradient(style)
  let colors=[{at:0,color:style.color},...stops,{at:1,color:style.fade}],index=0
  const draft=()=>({gradientMode,color:colors[0].color,fade:colors.at(-1).color,stops:colors.slice(1,-1)})
  function show(){
    const body=panel('Gradient',`
      <div class="rampDisplay">
        <div class="rampRow">
          <button data-gradient-mode="linear">Linear</button>
          <button data-gradient-mode="radial">Radial</button>
          <button id="flipRamp" data-icon="swap" aria-label="Reverse gradient"></button>
        </div>
        <div id="rampPreview"></div>
        <small id="rampHint"></small>
      </div>
      <div class="rampControls">
        <div id="rampStops" role="group" aria-label="Gradient colors"></div>
        <label class="rampRow">Position<input type="range" id="stopPosition" min="0" max="100" aria-label="Color position"></label>
        <div class="rampRow">
          <button id="editStop" aria-haspopup="dialog">Edit color</button>
          <button id="addStop"><span data-icon="plus"></span>Add color</button>
          <button id="removeStop" data-icon="trash" aria-label="Remove selected color"></button>
        </div>
        <div class="choices">
          <button data-close>Cancel</button>
          <button class="primary" id="applyGradient">Use gradient</button>
        </div>
      </div>`,'gradientMenu')
    const get=selector=>body.querySelector(selector)
    const strip=get('#rampStops'),slider=get('#stopPosition'),modes=body.querySelectorAll('[data-gradient-mode]')
    let min,max
    function preview(){
      get('#rampPreview').style.background=gradientCSS(draft())
      colors.forEach(({at,color},i)=>{
        const chip=strip.children[i],label=percent(at)+'%'
        chip.lastElementChild.textContent=label
        chip.setAttribute('aria-label','Color '+(i+1)+', '+color+' at '+label)
      })
      const label=percent(colors[index].at)+'%'
      slider.setAttribute('aria-valuetext',label)
      slider.style.setProperty('--progress',label)
    }
    function refresh(){
      for(const button of modes)button.setAttribute('aria-pressed',button.dataset.gradientMode===gradientMode)
      get('#rampHint').textContent=gradientMode==='radial'?'Drag from the center to the outer edge.':'Drag from the first color to the last.'
      const fixed=index===0||index===colors.length-1
      min=fixed?0:percent(colors[index-1].at)+1
      max=fixed?100:percent(colors[index+1].at)-1
      slider.disabled=fixed||min===max
      slider.value=percent(colors[index].at)
      get('#addStop').disabled=colors.length===maxStops+2
      get('#removeStop').disabled=fixed
      colors.forEach((_,i)=>strip.children[i].setAttribute('aria-pressed',i===index))
      preview()
    }
    function chips(){
      strip.replaceChildren(...colors.map(({color},i)=>{
        const chip=document.createElement('button'),dot=document.createElement('i')
        chip.dataset.stop=i
        dot.style.backgroundColor=color
        chip.append(dot,document.createElement('span'))
        return chip
      }))
      refresh()
    }
    strip.onclick=e=>{
      const chip=e.target.closest('[data-stop]')
      if(chip){index=Number(chip.dataset.stop);refresh()}
    }
    for(const button of modes)button.onclick=()=>{gradientMode=button.dataset.gradientMode;refresh()}
    // Bound the selected stop without rescaling the slider between neighbors.
    slider.oninput=()=>{
      slider.value=clamp(Number(slider.value),min,max)
      colors[index].at=Number(slider.value)/100
      preview()
    }
    get('#flipRamp').onclick=()=>{
      colors=reverseStops(colors)
      index=colors.length-1-index
      chips()
    }
    get('#addStop').onclick=()=>{index=insertStop(colors);chips()}
    get('#removeStop').onclick=()=>{colors.splice(index,1);index--;chips()}
    get('#editStop').onclick=()=>{
      const dialog=body.closest('dialog')
      chooseColor(colors[index].color,recent,color=>{colors[index].color=color})
      // Canceling the shade picker also returns to the unsaved gradient.
      dialog.addEventListener('close',()=>{if(!dialog.open)show()},{once:true})
    }
    get('#applyGradient').onclick=()=>{closePanel();apply(draft())}
    chips()
  }
  show()
}
