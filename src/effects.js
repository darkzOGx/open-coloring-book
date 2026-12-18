import {Paper,rgb} from './paint.js'
import {icon} from './icons.js'
import {closePanel,panel} from './ui.js'
import {isWeather} from './weather.js'

export const plainMarker=Object.freeze({shape:'free',pattern:'solid',effect:'normal'})
export const options={
  shape:{free:'Free',line:'Line',ellipse:'Oval',rect:'Box',heart:'Heart',star:'Star'},
  pattern:{solid:'Solid',dotted:'Dotted',dashed:'Dashed'},
  effect:{normal:'Regular',neon:'Neon',highlight:'Highlighter',
    rain:'Rain',snow:'Snow',fireflies:'Fireflies',stars:'Stars',petals:'Petals',leaves:'Leaves'}
}

export function markerButton(button,style){
  const parts=['effect','pattern','shape'].filter(k=>style[k]!==plainMarker[k]).map(k=>options[k][style[k]])
  const active=!!parts.length
  const shape=options.shape[style.shape]
  const compact=style.shape!=='free'?shape:style.pattern!=='solid'?options.pattern[style.pattern]:style.effect==='highlight'?'Tint':options.effect[style.effect]
  const long=parts.length===3?parts[0]+' '+shape:parts.join(' ')
  button.setAttribute('aria-pressed',String(active))
  button.title=active?'Shapes & effects · '+parts.join(' '):'Shapes & effects'
  button.innerHTML=icon(active?style.shape:'shapes')+'<span class="compactName">'+(active?compact:'Shapes')+'</span><span class="fullName">'+(active?long:'Shapes &amp; effects')+'</span>'
  return active
}

function group(field,label){
  let buttons=''
  for(const [key,title] of Object.entries(options[field])){
    const symbol=field==='shape'?icon(key):isWeather(key)?'<canvas width="128" height="54" aria-hidden="true"></canvas>':'<i></i>'
    buttons+='<button data-'+field+'="'+key+'">'+symbol+title+'</button>'
  }
  return '<h3>'+label+'</h3><div role="group" class="'+field+'Choices" aria-label="'+label+'">'+buttons+'</div>'
}

// Small examples use the same brush as the full-size preview below.
function weatherSamples(body){
  const colors={rain:'#246abc',snow:'#087a9f',fireflies:'#ffcd29',stars:'#c06311',petals:'#dc346c',leaves:'#178266'}
  for(const canvas of body.querySelectorAll('.effectChoices canvas')){
    const effect=canvas.parentElement.dataset.effect
    const paper=new Paper(128,128)
    if(effect==='fireflies')new Uint32Array(paper.data.buffer).fill(0xff493820)
    const brush={tool:'marker',effect,pattern:'dotted',color:colors[effect],size:47}
    for(const [x,y] of [[25,30],[64,23],[103,30]]){
      paper.begin({x,y},brush)
      paper.finish()
    }
    canvas.getContext('2d').putImageData(new ImageData(paper.data,128,128),0,0)
  }
}

// Preview the real marker on a small, separate sheet. No edits are made to
// the painting, undo history or time-lapse until the next stroke.
function preview(canvas,style,color,size){
  const {width:w,height:h}=canvas
  const paper=new Paper(w,h)
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  const [r,g,b]=rgb(color)
  const dark=style.effect==='neon'||style.effect==='fireflies'||.21*r+.72*g+.07*b>200
  ctx.fillStyle=dark?'#223138':'#f6f1e6'
  ctx.fillRect(0,0,w,h)
  ctx.fillStyle=dark?'#ffffff19':'#51372121'
  for(let y=15;y<h;y+=25)for(let x=12;x<w;x+=25)ctx.fillRect(x,y,3,3)
  paper.data.set(ctx.getImageData(0,0,w,h).data)
  const width=isWeather(style.effect)?36+2*Math.sqrt(size):7+Math.sqrt(size)
  const brush={...style,tool:'marker',color,size:width}
  if(style.shape==='free'){
    const at=t=>({x:w*(.11+t*.78),y:h*(.5+.23*Math.sin(t*Math.PI*4)-.13*(t-.5))})
    paper.begin(at(0),brush)
    for(let i=1;i<=90;i++)paper.extend(at(i/90))
  }else{
    const span=style.shape==='line'?w*.32:['heart','star'].includes(style.shape)?95:158
    const rise=style.shape==='line'?52:88
    paper.begin({x:w/2-span,y:h/2+rise},brush)
    paper.extend({x:w/2+span,y:h/2-rise})
  }
  paper.finish()
  ctx.putImageData(new ImageData(paper.data,w,h),0,0)
}

export function chooseMarker(style,color,size,locked,apply,material){
  const pick={...style}
  const body=panel('Shapes & effects',
    '<canvas width="1024" height="256" id="sampleMarker" aria-label="Marker preview"></canvas>'+
    group('shape','Shape')+group('pattern','Stroke')+group('effect','Effect')+
    '<small id="markerTip"></small><div class="choices"><button id="resetMarker">Reset</button>'+
    '<button class="primary" id="applyMarker">Use marker</button></div>','markerMenu')
  weatherSamples(body)
  function draw(){
    for(const button of body.querySelectorAll('[role=group] button')){
      const field=Object.keys(button.dataset)[0]
      button.setAttribute('aria-pressed',String(pick[field]===button.dataset[field]))
    }
    const tip=pick.shape!=='free'?'Drag to size your shape.':isWeather(pick.effect)?'Tap once or sweep a trail.':'Draw a stroke.'
    body.querySelector('#markerTip').textContent=tip+(locked?' Stay in lines keeps it within one area.':' Tap Default brush to return to plain strokes.')
    preview(body.querySelector('#sampleMarker'),{...pick,...material},color,size)
  }
  body.onclick=e=>{
    const button=e.target.closest('button')
    if(!button)return
    if(button.id==='applyMarker'){closePanel();apply(pick);return}
    if(button.id==='resetMarker')Object.assign(pick,plainMarker)
    else Object.assign(pick,button.dataset)
    draw()
  }
  draw()
}
