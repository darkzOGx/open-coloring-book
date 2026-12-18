import {pref,remember} from './ui.js'
import {palettes as builtIn} from './palettes.js'
import {savedPalettes} from './custom-palettes.js'
import {readRecipes} from './recipes.js'
import {normalizedGradient} from './gradients.js'

const color=c=>typeof c==='string'&&/^#[a-f0-9]{6}$/i.test(c)
const record=v=>v&&typeof v==='object'&&!Array.isArray(v)
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const snapshot=()=>Object.fromEntries(['palettes','recipes','favorites','settings'].map(key=>[key,pref(key)]))
function check(valid){
  if(!valid)throw Error('Invalid sketchbook preferences.')
}

// Only these preference fields may cross devices. Never spread a file's
// settings into the editor, even if its checksum is valid.
function portable(value){
  check(record(value))
  const settings={}
  for(const [key,valid] of Object.entries({
    side:v=>['left','right'].includes(v),pen:v=>['auto','pen','touch'].includes(v),
    seenPen:v=>typeof v==='boolean',color,end:color,
    intensity:v=>Number.isInteger(v)&&v>=0&&v<=100,
    palette:v=>Number.isInteger(v)&&!!builtIn[v]||typeof v==='string'&&/^p-[a-f0-9-]{36}$/.test(v),
    gradientMode:v=>['linear','radial'].includes(v)
  })){
    if(!Object.hasOwn(value,key))continue
    check(valid(value[key]))
    settings[key]=value[key]
  }
  if('recent' in value){
    check(Array.isArray(value.recent)&&value.recent.length<=12&&value.recent.every(color))
    settings.recent=[...value.recent]
  }
  if('stops' in value){
    settings.stops=normalizedGradient(value).stops
    check(Array.isArray(value.stops)&&settings.stops.length===value.stops.length)
  }
  if('sizes' in value){
    check(record(value.sizes))
    settings.sizes={}
    for(const tool of ['marker','wash','pencil','eraser','blend']){
      if(!Object.hasOwn(value.sizes,tool))continue
      const n=value.sizes[tool]
      check(Number.isInteger(n)&&n>=1&&n<=100)
      settings.sizes[tool]=n
    }
  }
  return settings
}

function validated(data){
  check(record(data)&&['favorites','palettes','recipes'].every(k=>Array.isArray(data[k])))
  const {favorites}=data,palettes=savedPalettes(data.palettes),recipes=readRecipes(data.recipes)
  check(palettes.length===data.palettes.length&&recipes.length===data.recipes.length)
  check(favorites.every(id=>typeof id==='string'&&/^[A-Z]{3}-\d{2,3}$/.test(id)))
  return {settings:portable(data.settings),favorites,palettes,recipes}
}
function current({settings={},favorites=[],palettes=[],recipes=[]}){
  return validated({settings,favorites,palettes,recipes})
}
export function bookPreferences(){
  return current(snapshot())
}

export function planPreferences(incoming,catalog){
  const {settings,palettes:colors,recipes:brushes}=validated(incoming)
  const ids=new Set(catalog.map(page=>page.id))
  check(incoming.favorites.every(id=>ids.has(id)))
  const previous=snapshot(),local=current(previous),{palettes,recipes}=local
  const favorites=[...new Set([...local.favorites,...incoming.favorites])]

  // A palette can have diverged on another device. Retain both versions
  // and redirect only the incoming paintings to the imported colors.
  const redirects=new Map(),byId=new Map(palettes.map(p=>[p.id,p]))
  for(const p of colors){
    const old=byId.get(p.id)
    let dest=old
    if(old&&!same(old,p))dest=palettes.find(v=>v.name===p.name&&same(v.colors,p.colors))
    if(!dest){
      dest=old?{...p,id:'p-'+crypto.randomUUID()}:p
      byId.set(dest.id,dest)
      palettes.push(dest)
    }
    redirects.set(p.id,dest.id)
  }
  const paletteId=id=>Number.isInteger(id)&&builtIn[id]?id:redirects.get(id)??0
  if('palette' in settings)settings.palette=paletteId(settings.palette)

  // Recipe names are unique ignoring case. Re-importing a renamed recipe
  // must find the earlier copy instead of adding another one.
  const names=new Map(recipes.map(r=>[r.name.toLowerCase(),r.style]))
  for(const {name,style} of brushes){
    let title=name
    for(let n=2;names.has(title.toLowerCase())&&!same(names.get(title.toLowerCase()),style);n++){
      const suffix=' ('+n+')'
      title=name.slice(0,40-suffix.length)+suffix
    }
    if(names.has(title.toLowerCase()))continue
    recipes.push({name:title,style})
    names.set(title.toLowerCase(),style)
  }

  // IndexedDB publication may still fail. Restore only our own changes,
  // leaving edits made meanwhile in another window alone.
  function apply(useSettings=false){
    const next={palettes,recipes,favorites},written=[]
    if(useSettings&&Object.keys(settings).length){
      next.settings={...local.settings,...settings}
      if(settings.sizes)next.settings.sizes={...local.settings.sizes,...settings.sizes}
    }
    function rollback(){
      for(const key of written.reverse())if(same(pref(key),next[key]))remember(key,previous[key])
      written.length=0
    }
    try{
      for(const [key,value] of Object.entries(next)){
        if(!same(pref(key),previous[key]))throw Error('Preferences changed in another window. Try again.')
        if(same(previous[key]??[],value))continue
        remember(key,value)
        if(!same(pref(key),value))throw Error('Could not restore preferences. Check device storage.')
        written.push(key)
      }
    }catch(error){rollback();throw error}
    return rollback
  }
  return {settings,favorites,palettes,recipes,paletteId,apply}
}
