import test from 'node:test'
import assert from 'node:assert/strict'
import {customPalette,savePaletteChange} from '../src/custom-palettes.js'
import {remember} from '../src/ui.js'

const first={id:'p-'+crypto.randomUUID(),name:'Sea & sky',colors:['#0aaabb','#badcee']}
const second={id:'p-'+crypto.randomUUID(),name:'Flowers',colors:['#dd1b71']}

function preferences(t){
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const values=new Map()
  const storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)}
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage})
  t.after(()=>{
    if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor)
    else delete globalThis.localStorage
  })
  return storage
}

test('Custom palettes have stable ids through creation, edits and deletion',t=>{
  preferences(t)
  assert.equal(savePaletteChange(undefined,first),'')
  assert.equal(savePaletteChange(undefined,second),'')
  const original=customPalette(first.id)
  const edited={...first,name:'Ocean',colors:['#fefefe',...first.colors]}
  assert.equal(savePaletteChange(original,edited),'')
  assert.deepEqual(customPalette(first.id),edited)
  assert.equal(savePaletteChange(second,null),'')
  assert.equal(customPalette(second.id),undefined)
  assert.deepEqual(customPalette(first.id),edited)
  assert.equal(customPalette(0),undefined)
})

test('Malformed and duplicate stored entries never become swatches',t=>{
  preferences(t)
  const invalid=[null,{name:''},{colors:[]},{colors:Array(13).fill('#ffffff')},
    {colors:[123]},{colors:['#123456" title="not a color']},{colors:['#fff']}]
  remember('palettes',invalid.map(item=>item&&{...first,...item}))
  assert.equal(customPalette(first.id),undefined)
  remember('palettes',[{...first,colors:['#AABBCC','#aabbcc']},first,second])
  assert.deepEqual(customPalette(first.id).colors,['#aabbcc'])
  assert.deepEqual(customPalette(second.id),second)
  remember('palettes',{})
  assert.equal(customPalette(first.id),undefined)
})

test('Conflicting edits and unavailable storage retain the last saved palette',t=>{
  const storage=preferences(t)
  remember('palettes',[first])
  const changed={...first,name:'Another window'}
  assert.equal(savePaletteChange(first,changed),'')
  assert.match(savePaletteChange(first,null),/another window/)
  storage.setItem=()=>{throw Error('Full')}
  assert.match(savePaletteChange(changed,null),/storage/)
  assert.match(savePaletteChange(undefined,second),/storage/)
  assert.deepEqual(customPalette(first.id),changed)
  assert.equal(customPalette(second.id),undefined)
})
