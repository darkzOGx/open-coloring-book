import test from 'node:test'
import assert from 'node:assert/strict'
import {pref,remember} from '../src/ui.js'
import {bookPreferences,planPreferences} from '../src/book-preferences.js'

const palette={id:'p-'+crypto.randomUUID(),name:'Garden',colors:['#abcdef','#ffccee']}
const style={tool:'marker',texture:'linen',color:'#cc1155',opacity:75,sizeValue:52}
const recipe={name:'Ink',style}
const catalog=[{id:'FLR-01'},{id:'CLR-001'},{id:'REF-001'},{id:'FAV-350'}]
const settings={pen:'touch',side:'right',seenPen:true,palette:palette.id,color:'#ffeebb',end:'#122334',
  recent:['#ffeebb'],intensity:0,sizes:{wash:32,gradient:57},gradientMode:'radial',stops:[{at:.6,color:'#66ee77'}]}
const incoming={settings,favorites:['REF-001','CLR-001','FAV-350'],palettes:[palette],recipes:[recipe]}

function storage(t){
  const prior=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),map=new Map()
  const store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}
  Object.defineProperty(globalThis,'localStorage',{value:store,configurable:true})
  t.after(()=>{
    if(prior)Object.defineProperty(globalThis,'localStorage',prior)
    else delete globalThis.localStorage
  })
  return {map,store}
}

test('A portable export only carries studio preferences, including both guide modes',t=>{
  storage(t)
  remember('other','unrelated')
  remember('settings',{...settings,unknown:'unrelated',sizes:{...settings.sizes,other:5}})
  remember('palettes',incoming.palettes)
  remember('recipes',[{...recipe,style:{...style,guide:{},pinned:1}}])
  remember('favorites',incoming.favorites)
  const out=bookPreferences()
  assert.deepEqual(out.settings,settings)
  assert.deepEqual(out.favorites,incoming.favorites)
  assert.deepEqual(out.palettes,[palette])
  assert.equal(out.recipes[0].style.pinned,undefined)
  assert.equal(out.recipes[0].style.guide,undefined)
  assert.equal(out.other,undefined)
})

test('Conflicts keep both versions, remap work palettes and remain idempotent on reimport',t=>{
  storage(t)
  const local={...palette,colors:['#ffccaa']}
  remember('palettes',[local])
  remember('recipes',[{...recipe,style:{...style,sizeValue:43}}])
  remember('favorites',['FLR-01','REF-001'])
  remember('settings',{pen:'auto'})
  const plan=planPreferences(incoming,catalog)
  assert.deepEqual(pref('palettes'),[local])
  assert.equal(plan.paletteId(2),2)
  assert.equal(plan.paletteId('missing'),0)
  assert.notEqual(plan.paletteId(palette.id),palette.id)
  assert.equal(plan.settings.palette,plan.paletteId(palette.id))
  plan.apply()
  const first=bookPreferences()
  assert.deepEqual(first.settings,{pen:'auto'})
  assert.deepEqual(first.favorites,['FLR-01','REF-001','CLR-001','FAV-350'])
  assert.deepEqual(first.palettes,[local,{...palette,id:plan.settings.palette}])
  assert.deepEqual(first.recipes.map(r=>r.style.sizeValue),[43,52])
  assert.notEqual(first.recipes[0].name,first.recipes[1].name)
  planPreferences(incoming,catalog).apply(true)
  assert.deepEqual(bookPreferences(),{...first,settings:plan.settings})
})

test('An empty sketchbook leaves no storage footprint and missing fields preserve local defaults',t=>{
  const {map}=storage(t)
  const empty=bookPreferences()
  planPreferences(empty,catalog).apply(true)
  assert.equal(map.size,0)
  remember('settings',{pen:'touch',sizes:{wash:54}})
  planPreferences({...empty,settings:{side:'right',sizes:{marker:24}}},catalog).apply(true)
  assert.deepEqual(pref('settings'),{pen:'touch',side:'right',sizes:{wash:54,marker:24}})
})

test('Malformed preferences cannot write local values or inject unknown favorites',t=>{
  const {map}=storage(t)
  for(const bad of [{favorites:['FLR-02']},{favorites:{}},{palettes:[palette,palette]},
    {recipes:[{...recipe,style:{...style,color:'invalid'}}]}, {settings:null},
    ...[{side:'top'},{pen:5},{seenPen:'yes'},{recent:['red']},{sizes:{wash:0}},{intensity:102},
      {color:['#123456']},{gradientMode:'future'},{stops:[{at:90,color:'#123456'}]}].map(settings=>({settings}))]){
    assert.throws(()=>planPreferences({...incoming,...bad},catalog))
  }
  assert.equal(map.size,0)
})

test('Storage errors and failed artwork publication roll back only unchanged writes',t=>{
  const {map,store}=storage(t)
  remember('other',1)
  const original=new Map(map)
  const save=store.setItem
  let writes=0
  store.setItem=(key,value)=>{if(++writes===3)throw Error('Quota');save(key,value)}
  assert.throws(()=>planPreferences(incoming,catalog).apply(true),/storage/i)
  assert.deepEqual(map,original)
  const pending=planPreferences(incoming,catalog)
  remember('favorites',['FLR-01'])
  assert.throws(()=>pending.apply(),/changed/i)
  assert.deepEqual(pref('favorites'),['FLR-01'])
  assert.equal(map.size,2)
  const undo=planPreferences(incoming,catalog).apply(true)
  remember('settings',{side:'left'})
  undo()
  assert.deepEqual(pref('settings'),{side:'left'})
  assert.deepEqual(pref('favorites'),['FLR-01'])
  assert.equal(pref('other'),1)
  assert.equal(map.size,3)
})
