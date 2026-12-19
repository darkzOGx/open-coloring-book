import test from 'node:test'
import assert from 'node:assert/strict'
import {recipeStyle,readRecipes,recipeSample} from '../src/recipes.js'

const autumn={tool:'marker',color:'#b74324',texture:'linen',opacity:65,sizeValue:47,
  effect:'leaves',pattern:'dotted',shape:'heart',intensity:30,fade:null}

test('A recipe keeps the selected brush but cannot carry pins, guides or page locks',()=>{
  assert.deepEqual(recipeStyle({...autumn,pinned:3,pinning:true,locked:false,guide:{},number:2}),autumn)
  for(const tool of ['wash','pencil','blend','gradient','fill']){
    const fill=tool==='gradient'||tool==='fill'
    const style=recipeStyle({...autumn,tool,fade:'#ffee00',intensity:0,opacity:0})
    assert.equal(style.shape,'free')
    assert.equal(style.pattern,'solid')
    assert.equal(style.effect,'normal')
    assert.equal(style.fade,fill?'#ffee00':null)
    assert.equal(style.sizeValue,tool==='fill'?null:47)
    assert.equal(style.intensity,0)
    assert.equal(style.opacity,0)
  }
})

test('Invalid or unknown settings never reach the paper',()=>{
  assert.equal(recipeStyle(null),null)
  for(const invalid of [{tool:'pan'},{tool:'dropper'},{tool:'eraser'},{tool:'gradient'},
    {tool:'fill',fade:'#bad'},{color:'red'},{color:['#ffffff']},{texture:'constructor'},
    {shape:'__proto__'},{pattern:'then'},{effect:'future'},{intensity:-1},{opacity:101},
    {sizeValue:0},{sizeValue:101},{sizeValue:'70'},{sizeValue:3.14}]){
    assert.equal(recipeStyle({...autumn,...invalid}),null)
  }
})

test('Stored recipes skip damaged entries and handle inaccessible preferences',()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  let data
  Object.defineProperty(globalThis,'localStorage',{value:{getItem:()=>data},configurable:true})
  try{
    for(data of [null,'not json','{}'])assert.deepEqual(readRecipes(),[])
    data=JSON.stringify([null,{name:' ',style:autumn},{name:'Unknown'},{name:'  Autumn  ',style:autumn}])
    assert.deepEqual(readRecipes(),[{name:'Autumn',style:autumn}])
    Object.defineProperty(globalThis,'localStorage',{get(){throw Error('Blocked')}})
    assert.deepEqual(readRecipes(),[])
  }finally{
    if(original)Object.defineProperty(globalThis,'localStorage',original)
    else delete globalThis.localStorage
  }
})

test('Thumbnails use the selected material, effect, gradient direction and blend strength',()=>{
  const sample=overrides=>recipeSample(recipeStyle({...autumn,...overrides}))
  const plain=sample({opacity:0})
  for(const style of [{},{tool:'wash'},{tool:'pencil',texture:'hair'},{effect:'stars'},{shape:'free'}]){
    assert.notDeepEqual(sample(style).data,plain.data)
  }
  assert.notDeepEqual(sample({texture:'smooth'}).data,sample({}).data)
  assert.notDeepEqual(sample({tool:'blend',intensity:0}).data,sample({tool:'blend',intensity:100}).data)
  const gradient=sample({tool:'gradient',texture:'smooth',opacity:100,fade:'#0000ff'})
  assert.equal(gradient.color({x:0,y:123}),autumn.color)
  assert.equal(gradient.color({x:253,y:5}),'#0000ff')
})
