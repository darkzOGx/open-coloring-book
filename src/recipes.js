import {Paper,isShape,rgb} from './paint.js'
import {options,plainMarker} from './effects.js'
import {textures} from './textures.js'
import {isWeather} from './weather.js'
import {toolNames,icon} from './icons.js'
import {closePanel,panel,pref,remember} from './ui.js'
import {normalizedGradient} from './gradients.js'

const colorCode=value=>typeof value==='string'&&/^#[a-f0-9]{6}$/i.test(value)
const percent=value=>Number.isInteger(value)&&value>=0&&value<=100
const cleanName=value=>typeof value==='string'?value.trim().slice(0,40):''

// Keep only portable brush settings. Locks, pins, guides and input mode
// belong to the painting or device and must never come from a recipe.
export function recipeStyle(value){
  if(!value||!['marker','pencil','wash','blend','gradient','fill'].includes(value.tool))return null
  const {tool,color,opacity,texture,intensity=30}=value
  const fill=tool==='gradient'||tool==='fill'
  const fade=fill?value.fade??null:null
  // Gradient recipes saved before dot sizing leave the current size alone.
  const sizeValue=tool==='fill'?null:value.sizeValue??null
  if(!colorCode(color)||!percent(opacity)||!percent(intensity))return null
  if(typeof texture!=='string'||!Object.hasOwn(textures,texture))return null
  if(!fill&&sizeValue===null)return null
  if(sizeValue!==null&&(!percent(sizeValue)||!sizeValue))return null
  if((tool==='gradient'||fade!==null)&&!colorCode(fade))return null
  const style={tool,color,opacity,texture,sizeValue,intensity,fade,...plainMarker}
  if(tool==='gradient')Object.assign(style,normalizedGradient(value))
  if(tool==='marker'){
    for(const key of Object.keys(plainMarker)){
      if(value[key]===undefined)continue
      if(typeof value[key]!=='string'||!Object.hasOwn(options[key],value[key]))return null
      style[key]=value[key]
    }
  }
  return style
}
export function readRecipes(items=pref('recipes',[])){
  const valid=[]
  if(Array.isArray(items))for(const item of items){
    const name=cleanName(item?.name),style=recipeStyle(item?.style)
    if(name&&style)valid.push({name,style})
  }
  return valid
}

// Sample the real tool at thumbnail scale, on a separate piece of paper.
export function recipeSample(style){
  const p=new Paper(256,128)
  const [r,g,b]=rgb(style.color)
  const dark=style.effect==='neon'||style.effect==='fireflies'||.21*r+.72*g+.07*b>200
  const size=style.sizeValue
  const brush={...style,size:isWeather(style.effect)?26+size*.28:isShape(style)?5+size*.09:9+size*.42}
  const pixels=new Uint32Array(p.data.buffer)
  if(style.tool==='blend'){
    // Two colors meet here so the amount of mixing is visible.
    pixels.fill(0xffb49566)
    for(let i=0;i<pixels.length;i+=p.w)pixels.fill(0xff878ae7,i,i+p.w/2)
    brush.size*=2
  }else pixels.fill(dark?0xff383122:0xffe6f1f6)
  if(style.tool==='fill'||style.tool==='gradient'){
    const radial=style.tool==='gradient'&&style.gradientMode==='radial'
    p.begin(radial?{x:128.5,y:64.5}:{x:18,y:97},brush)
    if(style.tool==='gradient')p.extend(radial?{x:231,y:64.5}:{x:238,y:31})
  }else if(isShape(style)){
    const span=style.shape==='line'?91:['heart','star'].includes(style.shape)?46:67
    p.begin({x:128-span,y:103},brush)
    p.extend({x:128+span,y:25})
  }else{
    const point=t=>({x:32+t*192,y:64+25*Math.sin(t*2*Math.PI),force:.35+t*.5})
    p.begin(point(0),brush)
    for(let i=1;i<=40;i++)p.extend(point(i/40))
  }
  p.finish()
  return p
}

function describe(style){
  if(style.tool==='blend')return 'Blend · '+style.intensity+'% intensity'
  const parts=[toolNames[style.tool]]
  if(style.tool==='gradient')parts.push(style.gradientMode==='radial'?'Radial':'Linear',((style.stops?.length||0)+2)+' colors')
  if(style.tool==='fill'&&style.fade)parts.push('Gradient')
  for(const key of ['effect','pattern','shape']){
    if(style[key]!==plainMarker[key])parts.push(options[key][style[key]])
  }
  if(style.texture!=='smooth')parts.push(textures[style.texture])
  return [...parts,style.opacity+'%'].join(' · ')
}

export function recipePicker(style,apply){
  const current=recipeStyle(style)
  let recipes=readRecipes()
  const body=panel('Brush recipes',
    (current?'<div class="recipeCurrent"><div id="recipePreview"></div>'+
      '<form><input id="recipeName" maxlength="40" autocomplete="off" aria-label="Recipe name" placeholder="Name this brush">'+
      '<button id="saveRecipe" class="primary" disabled>Save</button></form></div>':
      '<p>Choose a brush, Blend, Fill or Gradient to save a new recipe.</p>')+
    '<small id="recipeStatus" role="status"></small><div id="recipeList"></div>','recipeMenu')
  const list=body.querySelector('#recipeList'),status=body.querySelector('#recipeStatus')
  const name=body.querySelector('#recipeName'),save=body.querySelector('#saveRecipe')
  // Render just the visible brushes so a long collection opens quickly.
  const previews=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      if(!isIntersecting)continue
      previews.unobserve(target)
      const p=recipeSample(target.brush)
      target.getContext('2d').putImageData(new ImageData(p.data,p.w,p.h),0,0)
    }
  })
  body.closest('dialog').addEventListener('close',()=>previews.disconnect(),{once:true})
  function sample(el,title,style){
    el.innerHTML='<canvas width="256" height="128" aria-hidden="true"></canvas><span><b></b><small></small></span>'
    el.querySelector('b').textContent=title
    el.querySelector('small').textContent=describe(style)
    const canvas=el.querySelector('canvas')
    canvas.brush=style
    previews.observe(canvas)
  }
  function update(next){
    if(JSON.stringify(readRecipes())!==JSON.stringify(recipes)){
      status.textContent='Your recipes changed elsewhere. Reopen this menu to refresh.'
      return false
    }
    remember('recipes',next)
    if(JSON.stringify(pref('recipes',null))!==JSON.stringify(next)){
      status.textContent='Couldn’t save this change. Check storage on this device and try again.'
      return false
    }
    recipes=next
    draw()
    return true
  }
  if(current){
    sample(body.querySelector('#recipePreview'),'Current brush',current)
    name.oninput=()=>{save.disabled=!cleanName(name.value);status.textContent=''}
    body.querySelector('form').onsubmit=e=>{
      e.preventDefault()
      const title=cleanName(name.value)
      if(!title)return
      if(recipes.some(r=>r.name.toLowerCase()===title.toLowerCase())){
        status.textContent='That name is taken. Choose a different name.'
        return
      }
      if(update([{name:title,style:current},...recipes])){
        name.value='';save.disabled=true
        status.textContent='Recipe saved on this device.'
      }
    }
  }
  function draw(deleting=-1){
    status.textContent=''
    for(const c of list.querySelectorAll('canvas'))previews.unobserve(c)
    list.replaceChildren()
    if(!recipes.length){
      status.textContent='Save your favorite brushes here to use them again with one tap.'
      return
    }
    recipes.forEach(({name,style},i)=>{
      const row=document.createElement('div')
      row.className='recipeRow'
      if(deleting===i){
        row.innerHTML='<span></span><button id="deleteRecipe" class="danger">Delete</button><button>Cancel</button>'
        row.querySelector('span').textContent='Delete “'+name+'”?'
        row.lastElementChild.onclick=()=>draw()
        row.querySelector('#deleteRecipe').onclick=()=>update(recipes.filter((_,j)=>i!==j))
      }else{
        row.innerHTML='<button data-recipe></button><button data-remove-recipe>'+icon('trash')+'</button>'
        const [choose,remove]=row.children
        sample(choose,name,style)
        choose.onclick=()=>{closePanel();apply(style)}
        remove.setAttribute('aria-label','Delete '+name)
        remove.onclick=()=>draw(i)
      }
      list.append(row)
    })
  }
  draw()
}
