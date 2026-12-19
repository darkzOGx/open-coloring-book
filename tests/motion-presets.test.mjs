import test from 'node:test'
import assert from 'node:assert/strict'
import {pref,remember} from '../src/ui.js'
import {effects} from '../src/living-effects.js'
import {readPresets} from '../src/motion-presets.js'
import {bookPreferences,planPreferences} from '../src/book-preferences.js'

const oldBook={favorites:[],palettes:[],recipes:[],settings:{}}
const style={effect:'stars',x:.13,y:.76,speed:.5}
const preset={name:'Late night',style}
const incoming={...oldBook,motionPresets:[preset],worldLoops:{garden:1,reef:2}}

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

test('Presets retain only the effect, normalized position and speed across drawings',()=>{
  for(const [effect] of effects)for(const speed of [.5,1,2]){
    const current={effect,x:0,y:1,speed,regions:[23,34],artwork:'personal',listed:false}
    const [result]=readPresets([{name:'  Favorite  ',style:current,preview:'pixels'}])
    assert.deepEqual(result,{name:'Favorite',style:{effect,x:0,y:1,...speed===1?{}:{speed}}})
  }
  assert.deepEqual(readPresets([null,preset,{...preset,name:'LATE NIGHT'}]),[preset])
})

test('A 2.0 sketchbook leaves saved presets and world bookmarks unchanged',t=>{
  const {map}=storage(t)
  planPreferences(oldBook,[]).apply()
  assert.equal(map.size,0)
  planPreferences(incoming,[]).apply()
  planPreferences(oldBook,[]).apply(true)
  assert.deepEqual(bookPreferences(),incoming)
})

test('Imported presets keep both speeds on a name collision and reimport once',t=>{
  storage(t)
  const local={name:'Late Night',style:{...style,speed:2}}
  remember('motionPresets',[local])
  remember('worldLoops',{reef:.5,sky:2})
  const expected={...incoming,motionPresets:[local,{...preset,name:'Late night (2)'}],worldLoops:{reef:.5,sky:2,garden:1}}
  for(const source of [incoming,incoming,expected]){
    planPreferences(source,[]).apply(true)
    assert.deepEqual(bookPreferences(),expected)
  }
})

test('Unknown effects, duplicate names and invalid speed or world settings cannot be imported',t=>{
  const {map}=storage(t)
  for(const motionPresets of [null,{},[preset,preset],[null],[{...preset,name:'  '}],
    ...[{effect:'none'},{speed:'1'},{speed:0},{x:NaN},{x:1.01},{y:-1}].map(changes=>[{...preset,style:{...style,...changes}}])]){
    assert.throws(()=>planPreferences({...incoming,motionPresets},[]),/preferences/)
  }
  for(const worldLoops of [null,[],{reef:'1'},{garden:0},{sky:4},{unknown:1},{constructor:.5}]){
    assert.throws(()=>planPreferences({...incoming,worldLoops},[]),/preferences/)
  }
  assert.equal(map.size,0)
})

test('A failed restore rolls back presets and retains newer changes from another window',t=>{
  const {map,store}=storage(t)
  const write=store.setItem
  let writes=0
  store.setItem=(k,v)=>{if(++writes===2)throw Error('Quota');write(k,v)}
  assert.throws(()=>planPreferences(incoming,[]).apply(),/storage/i)
  assert.equal(map.size,0)
  const undo=planPreferences(incoming,[]).apply()
  remember('worldLoops',{sky:1})
  undo()
  assert.deepEqual(pref('worldLoops'),{sky:1})
  assert.equal(pref('motionPresets'),undefined)
})
