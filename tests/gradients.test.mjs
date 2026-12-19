import test from 'node:test'
import assert from 'node:assert/strict'
import {Paper} from '../src/paint.js'
import {gradientCSS,normalizedGradient,reverseStops} from '../src/gradients.js'
import {recipeStyle,recipeSample} from '../src/recipes.js'

const base={tool:'gradient',color:'#000000',fade:'#0000ff',texture:'smooth',opacity:100}
const stops=[{at:.25,color:'#ff0000'},{at:.75,color:'#00ff00'}]
const radial={...base,gradientMode:'radial',stops}
const point=(x,y)=>({x:x+.5,y:y+.5})
function stroke(p,style,a,b,cancel=false){
  assert.ok(p.begin(a,style))
  p.extend(b)
  return p.finish(cancel)
}

test('Linear stops follow horizontal, vertical and reversed strokes, clamping beyond both ends',()=>{
  for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){
    const p=new Paper(128,128),at=n=>point(64+dx*n,64+dy*n)
    stroke(p,{...base,stops},at(0),at(40))
    for(const [n,color] of [[-2,base.color],[10,stops[0].color],[20,'#808000'],[30,stops[1].color],[59,base.fade]]){
      assert.equal(p.color(at(n)),color)
    }
  }
})
test('Radial color follows distance, stays inside the starting shape and undoes in one step',()=>{
  const labels=new Uint16Array(256*128).fill(1)
  for(let y=0;y<128;y++)labels.fill(2,y*256+144,y*256+256)
  const p=new Paper(256,128,labels,new Uint8Array(labels.length))
  const origin=point(120,60),end=point(144,92)
  const before=p.data.slice()
  assert.ok(p.begin(origin,radial))
  p.extend(end)
  assert.deepEqual(p.data,before)
  p.finish()
  assert.equal(p.color(origin),base.color)
  for(const [dx,dy] of [[0,-10],[10,0],[-6,8]])assert.equal(p.color(point(120+dx,60+dy)),stops[0].color)
  assert.equal(p.color(point(90,60)),stops[1].color)
  assert.equal(p.color(point(55,60)),base.fade)
  assert.equal(p.color(end),'#ffffff')
  p.undo()
  assert.deepEqual(p.data,before)
  p.redo()
  assert.equal(p.color(origin),base.color)
})
test('Gradient taps are local, cancel and guides do not paint, opacity applies once',()=>{
  const p=new Paper(128,128,new Uint16Array(128*128).fill(1),new Uint8Array(128*128))
  const a=point(24,24),b=point(24,64)
  assert.deepEqual(stroke(p,{...radial,size:32},a,a),[0])
  assert.equal(p.color(a),base.color)
  assert.equal(p.color(point(28,24)),stops[0].color)
  assert.equal(p.color(b),'#ffffff')
  p.undo()
  assert.deepEqual(stroke(p,radial,a,b,true),[])
  assert.equal(p.begin(a,{...radial,guide:{cells:[[1]],colors:['#123456']},number:1}),false)
  assert.equal(p.color(a),'#ffffff')
  stroke(p,{...radial,opacity:50},a,b)
  assert.equal(p.color(a),'#808080')
  assert.equal(p.color(point(24,34)),'#ff8080')
})
test('Separate taps build up across tile boundaries without replacing earlier gradient dots',()=>{
  const p=new Paper(256,128),a=point(126,30),b=point(170,65)
  const style={...base,size:24,opacity:50,dragThreshold:9}
  stroke(p,style,a,point(132,31))
  const first=p.data.slice()
  assert.equal(p.color(a),'#808080')
  assert.notEqual(p.color(point(130,30)),'#ffffff')
  stroke(p,style,b,b)
  const both=p.data.slice()
  assert.equal(p.color(a),'#808080')
  assert.equal(p.color(b),'#808080')
  assert.equal(p.color(point(144,42)),'#ffffff')
  p.undo();assert.deepEqual(p.data,first)
  p.redo();assert.deepEqual(p.data,both)
  stroke(p,style,point(7,30),point(8,30),true)
  assert.deepEqual(p.data,both)
})
test('The two-color Fill shortcut ignores advanced gradient settings',()=>{
  const a=new Paper(128,128),b=new Paper(128,128)
  for(const [paper,style] of [[a,base],[b,radial]]){
    paper.begin(point(40,40),{...style,tool:'fill'})
    paper.finish()
  }
  assert.deepEqual(a.data,b.data)
  assert.equal(b.color(point(0,0)),base.color)
  assert.equal(b.color(point(0,127)),base.fade)
})
test('Saved stops normalize to four distinct interior positions and reverse without drift',()=>{
  assert.deepEqual(normalizedGradient(null),{gradientMode:'linear',stops:[]})
  const stop=at=>({at,color:'#123456'})
  const dirty={gradientMode:'?',stops:[null,{},stop('0.4'),stop(-1),stop(0),stop(1),stop(.504),
    stop(.5),{at:.4,color:'red'},stop(.19),stop(.99),stop(.07),stop(.28)]}
  const style=normalizedGradient(dirty)
  assert.deepEqual(style,{gradientMode:'linear',stops:[stop(.07),stop(.19),stop(.5),stop(.99)]})
  assert.deepEqual(reverseStops(style.stops),[stop(.01),stop(.5),stop(.81),stop(.93)])
  assert.deepEqual(reverseStops(reverseStops(style.stops)),style.stops)
  assert.match(gradientCSS(radial),/^radial-gradient\(circle .*#ff0000 25%, #00ff00 75%/)
  assert.match(gradientCSS(radial,true),/^linear-gradient\(to right/)
})
test('Recipes preserve the complete radial ramp and still load legacy linear gradients',()=>{
  const restored=recipeStyle(JSON.parse(JSON.stringify(radial)))
  assert.deepEqual(restored.stops,stops)
  assert.equal(restored.gradientMode,'radial')
  const sample=recipeSample(restored)
  assert.equal(sample.color(point(128,64)),base.color)
  assert.equal(sample.color(point(25,64)),base.fade)
  assert.notDeepEqual(sample.data,recipeSample({...restored,stops:[]}).data)
  assert.equal(recipeStyle(base).gradientMode,'linear')
  assert.equal(recipeStyle(base).sizeValue,null)
  assert.equal(recipeStyle({...radial,sizeValue:81}).sizeValue,81)
  assert.equal(recipeStyle({...radial,sizeValue:101}),null)
  assert.deepEqual(recipeStyle(base).stops,[])
  assert.equal(recipeStyle({...radial,tool:'fill'}).stops,undefined)
})
