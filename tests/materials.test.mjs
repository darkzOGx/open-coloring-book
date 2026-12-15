import test from 'node:test'
import assert from 'node:assert/strict'
import {Paper} from '../src/paint.js'
import {textures,isHair} from '../src/textures.js'

const brush={tool:'marker',color:'#015183',size:64,locked:true}
const origin={x:30.5,y:44.5},end={x:230.5,y:186.5}
const styles=[
  {},{shape:'rect'},{shape:'star',pattern:'dashed'},{effect:'neon',pattern:'dotted'},
  {effect:'highlight'},{tool:'pencil'},{tool:'wash'},{tool:'fill'},{tool:'fill',fade:'#ffa219'}
]
function sheet(split=false){
  if(!split)return new Paper(256,256)
  const labels=new Uint16Array(256*256)
  for(let i=0;i<labels.length;i++)labels[i]=(i%256<132)?1:2
  return new Paper(256,256,labels,new Uint8Array(labels.length))
}
function paint(p,style,preview=[]){
  assert.ok(p.begin(origin,{...brush,...style}))
  for(const point of preview)p.extend(point)
  p.extend(end)
  return p.finish()
}

test('One stroke stays at the selected opacity. A second stroke builds color.',()=>{
  const p=sheet()
  const style={opacity:50}
  paint(p,style,[end,origin,end,origin])
  assert.equal(p.color(origin),'#80a8c1')
  assert.equal(p.color(end),'#80a8c1')
  paint(p,style)
  assert.equal(p.color(end),'#407ca2')
  p.undo()
  assert.equal(p.color(end),'#80a8c1')
  p.redo()
  assert.equal(p.color(end),'#407ca2')
})

test('Brush, fill and effects honor zero opacity, the default and fractional opacity',()=>{
  for(const style of styles){
    const p=sheet()
    assert.deepEqual(paint(p,{...style,opacity:0,texture:'leather'}),[])
    assert.equal(p.past.length,0)
    assert.ok(!p.dirty)
    paint(p,style)
    const opaque=p.data.slice()
    p.undo()
    paint(p,{...style,opacity:100,texture:'smooth'})
    assert.deepEqual(p.data,opaque)
    p.undo()
    paint(p,{...style,opacity:38})
    let marked=0
    for(let i=0;i<p.data.length;i++){
      const expected=255+.38*(opaque[i]-255)
      if(Math.abs(expected-p.data[i])>1)assert.fail('Wrong opacity at '+i+' for '+JSON.stringify(style))
      if(p.data[i]<255)marked++
    }
    assert.ok(marked>100)
  }
})

test('Each fill is distinct. Surface grain stays fixed across brushes and tile boundaries.',()=>{
  const results=new Set()
  for(const texture of Object.keys(textures)){
    const full=sheet()
    paint(full,{texture,tool:'fill'})
    const stamp=sheet()
    paint(stamp,{texture,size:124})
    const colors=new Set()
    for(let i=0;i<stamp.data.length;i+=4){
      if(stamp.data[i+3]!==255)assert.fail('Transparent output')
      colors.add(full.data[i+1])
      // The fully covered middle of a marker stroke matches an opaque fill.
      const x=i/4%256,y=Math.floor(i/1024)
      if(!isHair(texture)&&Math.abs(y-origin.y-(x-origin.x)*.71)<24){
        if(stamp.data[i+1]!==full.data[i+1])assert.fail(texture+' grain shifted at '+[x,y])
      }
    }
    assert.ok(texture==='smooth'?colors.size===1:colors.size>40)
    results.add(full.data.subarray(0,96).join())
    assert.deepEqual(paint(full,{texture,tool:'fill'}),[])
    if(!isHair(texture))assert.deepEqual(paint(full,{texture,size:124}),[])
  }
  assert.equal(results.size,Object.keys(textures).length)
})

test('Hair follows pen direction with tapered tips independent of sample frequency',()=>{
  for(const texture of ['fur','tuft','hair']){
    const draw=(samples,vertical=false)=>{
      const p=new Paper(384,384)
      const point=t=>vertical?{x:192,y:96+t*140}:{x:96+t*140,y:192}
      p.begin(point(0),{...brush,texture,size:48})
      for(let i=1;i<=samples;i++)p.extend(point(i/samples))
      p.finish()
      return p.data
    }
    for(const vertical of [false,true]){
      const data=draw(1,vertical)
      assert.deepEqual(draw(200,vertical),data)
      const extent=new Uint16Array(384)
      for(let i=0;i<data.length;i+=4){
        if(data[i+1]===255)continue
        const x=i/4%384,y=Math.floor(i/4/384)
        extent[vertical?y:x]++
      }
      const tip=extent.findLastIndex(Boolean)
      assert.ok(tip>236&&extent[tip]<extent[160]/2)
    }
  }
})

test('Fur clips even the tips, honors numbered swatches and caps opacity across overlapping fibres',()=>{
  const guide={colors:['#123456','#abcdef'],cells:[[1],[2]]}
  for(const texture of ['fur','tuft','hair'])for(const tool of ['marker','pencil','wash']){
    const p=sheet(true)
    const style={...brush,texture,tool,guide,number:1,opacity:25,locked:false}
    assert.equal(p.begin(end,style),false)
    assert.deepEqual(paint(p,{...style,opacity:0}),[])
    assert.ok(paint(p,style,[end,origin]).length)
    const painted=p.data.slice()
    for(let i=0;i<p.data.length;i++){
      if(p.data[i]<191)assert.fail('Exceeded 25% opacity')
      if(p.labels[i>>2]===2&&p.data[i]!==255)assert.fail('Hair crossed the outline')
    }
    p.undo();assert.ok(p.data.every(v=>v===255))
    p.redo();assert.deepEqual(p.data,painted)
    p.begin(origin,style);p.extend({x:99,y:244});p.cancel()
    assert.deepEqual(p.data,painted)
  }
})

test('Textures preserve boundaries, undo, redo, and partial-opacity preview cancellation',()=>{
  for(const style of styles){
    const p=sheet(true)
    const material={...style,texture:'stucco',opacity:65}
    assert.ok(paint(p,material).length)
    const after=p.data.slice()
    const plain=sheet(true)
    paint(plain,{...style,opacity:65})
    assert.notDeepEqual(p.data,plain.data)
    const pixels=new Uint32Array(p.data.buffer)
    for(let i=0;i<pixels.length;i++)if(p.labels[i]===2&&pixels[i]!==0xffffffff)assert.fail('Leak at '+i)
    p.undo();assert.ok(p.data.every(c=>c===255))
    p.redo();assert.deepEqual(p.data,after)
    p.begin(origin,{...brush,...material,texture:'wood'})
    p.extend({x:15,y:170});p.cancel()
    assert.deepEqual(p.data,after)
    assert.equal(p.past.length,1)
  }
})

test('Textured translucent shapes and gradients rebuild each preview from the original pixels',()=>{
  for(const style of [{shape:'heart',effect:'highlight'},{tool:'fill',fade:'#f8637a'}]){
    const draw=steps=>{
      const p=sheet()
      paint(p,{tool:'fill',color:'#dbc894'})
      paint(p,{...style,texture:'linen',opacity:61},steps)
      return p.data
    }
    assert.deepEqual(draw([{x:141,y:3},{x:92,y:204},origin]),draw([]))
  }
})

test('Pigment settings respect numbered swatches and leave erasing and blending alone',()=>{
  const p=sheet(true)
  const guide={colors:['#85226a','#ffe8bc'],cells:[[1],[2]]}
  const pen={guide,number:2,locked:false,texture:'paper',opacity:25}
  assert.equal(p.begin(origin,{...brush,...pen}),false)
  paint(p,{...pen,number:1})
  assert.equal(p.color(end),'#ffffff')
  assert.notEqual(p.color(origin),'#ffffff')
  paint(p,{tool:'eraser',texture:'wood',opacity:0})
  assert.equal(p.color(origin),'#ffffff')
  const mix=settings=>{
    const p=sheet()
    paint(p,{size:48})
    p.begin({x:60,y:70},{...brush,tool:'blend',...settings})
    p.extend({x:120,y:45});p.finish()
    return p.data
  }
  assert.deepEqual(mix({texture:'linen',opacity:0}),mix({}))
})
