import test from 'node:test'
import assert from 'node:assert/strict'
import {Paper} from '../src/paint.js'
import {Studio} from '../src/studio.js'

const styles={tool:'marker',color:'#da144b',size:12,locked:true}
const point=(x,y)=>({x,y})
const shapes=['line','ellipse','rect','heart','star']
const effects=['normal','neon','highlight']
const at=(p,x,y)=>p.color(point(x,y))
const white='#ffffff'
function divided(){
  const labels=new Uint16Array(256*256),ink=new Uint8Array(labels.length)
  for(let i=0;i<labels.length;i++){
    const x=i%256
    labels[i]=x<128?1:2
    if(x===127||x===128)ink[i]=255
  }
  return new Paper(256,256,labels,ink)
}

test('All marker shapes preview and resize without ghost marks, then undo in one step',()=>{
  for(const shape of shapes){
    const p=new Paper(256,256),origin=point(31.5,31.5),end=point(211.5,211.5)
    p.begin(origin,{...styles,shape})
    p.extend(point(238,24));p.extend(point(28,245));p.extend(end)
    assert.equal(p.past.length,0)
    assert.equal(at(p,237,24),white)
    assert.equal(at(p,28,244),white)
    assert.equal(at(p,121,121),shape==='line'?styles.color:white,shape)
    if(shape==='line'||shape==='rect')assert.equal(at(p,31,31),styles.color,shape)
    else assert.equal(at(p,31,31),white,shape)
    if(['rect','ellipse','star'].includes(shape))assert.equal(at(p,121,31),styles.color,shape)
    if(shape==='heart')assert.equal(at(p,121,211),styles.color)
    const expected=p.data.slice()
    assert.ok(p.finish().length)
    assert.equal(p.past.length,1)
    p.undo();assert.ok(p.data.every(v=>v===255))
    p.redo();assert.deepEqual(p.data,expected)
    p.begin(point(231,214),{...styles,color:'#ffff44',shape,effect:'neon'})
    p.extend(point(55,66));p.cancel()
    assert.deepEqual(p.data,expected)
    assert.ok(p.coverage.every(v=>v===0))
  }
})

test('All 54 combinations obey the original or pinned region, including the entire glow',()=>{
  for(const shape of ['free',...shapes])for(const effect of effects)for(const pattern of ['solid','dotted','dashed']){
    for(const pinned of [0,2]){
      const p=divided()
      assert.ok(p.begin(point(25,29),{...styles,shape,effect,pattern,pinned}))
      p.extend(point(192,33));p.extend(point(230,218));p.finish()
      let marks=0
      const values=new Uint32Array(p.data.buffer)
      for(let i=0;i<values.length;i++)if(values[i]!==0xffffffff){
        if(p.labels[i]!== (pinned||1))assert.fail('Clipping failed for '+[shape,effect,pattern,pinned])
        marks++
      }
      assert.ok(marks>10,[shape,effect,pattern,pinned].join(' '))
      p.undo();assert.ok(values.every(v=>v===0xffffffff))
    }
  }
})

test('Freehand dot and dash spacing survives dense sampling and changes of direction',()=>{
  for(const pattern of ['dotted','dashed'])for(const effect of effects){
    function draw(n){
      const p=new Paper(256,256)
      p.begin(point(17.5,20.5),{...styles,pattern,effect})
      for(let i=1;i<=n;i++)p.extend(point(17.5+210*i/n,20.5+140*i/n))
      for(let i=1;i<=n;i++)p.extend(point(227.5-180*i/n,160.5+32*i/n))
      p.finish()
      return p.data
    }
    assert.deepEqual(draw(1),draw(240))
    const p=new Paper(256,128)
    p.begin(point(10.5,9.5),{...styles,pattern,size:10})
    p.extend(point(250,9.5));p.finish()
    const period=pattern==='dotted'?18.5:37
    for(let i=0;i<6;i++){
      const x=10+i*period
      assert.equal(at(p,x,9),styles.color)
      if(pattern==='dotted')assert.equal(at(p,x+period*.5,9),white)
      else{
        assert.equal(at(p,x+period*.25,9),styles.color)
        assert.equal(at(p,x+period*.75,9),white)
      }
    }
  }
})

test('Neon has a bright core, colored rim and fading halo. Highlight builds between gestures only.',()=>{
  const p=new Paper(256,128)
  const sample=y=>p.data[4*(y*256+128)+1]
  p.begin(point(21.5,64.5),{...styles,size:24,effect:'neon',color:'#ff0044'})
  p.extend(point(233.5,64.5));p.finish()
  assert.ok(sample(64)>220)
  assert.ok(sample(70)<50)
  assert.ok(sample(79)>sample(70)&&sample(79)<sample(85)&&sample(85)<255)
  assert.equal(sample(96),255)
  p.undo()
  const highlight={...styles,effect:'highlight',color:'#ff0044'}
  p.begin(point(128.5,64.5),highlight)
  const once=sample(64)
  assert.ok(once>100&&once<190)
  p.extend(point(163,63));p.extend(point(102,63));p.finish()
  assert.equal(sample(64),once)
  p.begin(point(128.5,64.5),highlight);p.finish()
  assert.ok(sample(64)<once)
})

test('Effects never change the normal brushes. A shape tap produces one undoable mark.',()=>{
  for(const tool of ['pencil','wash','eraser','blend']){
    const sample=extra=>{
      const p=new Paper(128,128)
      p.begin(point(14,4),{...styles,size:56});p.extend(point(105,84));p.finish()
      p.begin(point(90,80),{...styles,tool,color:'#ff9914',...extra});p.extend(point(24,97));p.finish()
      return p.data
    }
    assert.deepEqual(sample({}),sample({effect:'neon',shape:'star',pattern:'dotted'}))
  }
  const p=new Paper(128,128)
  p.begin(point(46,53),{...styles,shape:'heart',pattern:'dashed'})
  p.finish()
  assert.equal(at(p,46,53),styles.color)
  p.undo();assert.equal(at(p,46,53),white)
})

test('Studio previews the latest shape on the next frame and commits the final pointer location',()=>{
  const studio=Object.create(Studio.prototype),p=new Paper(256,256)
  let commits=0
  Object.assign(studio,{
    p,frame:1,left:0,top:0,scale:1,ring:{style:{}},touches:new Map(),
    el:{setPointerCapture(){},getBoundingClientRect:()=>({left:0,top:0})},
    ctx:{putImageData(){}},
    callbacks:{
      style:()=>({...styles,shape:'rect'}),busy:()=>false,pen(){},commit(){commits++}
    }
  })
  const pen=(x,y)=>({pointerId:5,pointerType:'pen',pressure:.05,buttons:1,button:0,clientX:x,clientY:y})
  studio.pointerdown(pen(40,40))
  studio.pointermove(pen(90,88));studio.pointermove(pen(210,211))
  studio.flush()
  assert.equal(at(p,90,88),white)
  assert.equal(at(p,210,211),styles.color)
  assert.equal(commits,0)
  studio.pointermove(pen(126,77))
  studio.pointerup(pen(176,143))
  assert.equal(at(p,210,211),white)
  assert.equal(at(p,126,77),white)
  assert.equal(at(p,176,143),styles.color)
  assert.equal(commits,1)
})
