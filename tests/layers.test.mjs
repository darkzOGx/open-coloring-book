import test from 'node:test'
import assert from 'node:assert/strict'
import {Paper} from '../src/paint.js'
import {LayerStack,layerLimit,layerSpec} from '../src/layers.js'
import {makeBackup,unpackBackup} from '../src/storage.js'
import {shapeHistory} from '../src/shape-history.js'

const pt={x:61,y:60},offset=4*(60*128+61)
const read=(bytes)=>[...bytes.slice(offset,offset+4)]
function paint(p,color='#ff0000',extra={}){
  assert.ok(p.begin(pt,{color,size:20,tool:'marker',...extra}))
  p.extend(pt)
  return p.finish()
}
test('Upper-layer paint has straight alpha, erases cleanly, and leaves base history independent',()=>{
  const p=new Paper(128,128)
  paint(p)
  const s=new LayerStack(p)
  s.add()
  assert.equal(p.undo().length,0)
  paint(p,'#0000ff',{opacity:50})
  assert.deepEqual(read(p.data),[0,0,255,128])
  assert.deepEqual(read(s.flatten()),[127,0,128,255])
  assert.equal(p.color(pt),'#7f0080')
  const snapshot=p.data.slice()
  paint(p,null,{tool:'eraser'})
  assert.equal(p.data[offset+3],0)
  assert.deepEqual(read(s.flatten()),[255,0,0,255])
  p.undo()
  assert.deepEqual(p.data,snapshot)
  s.select(0);p.undo()
  assert.deepEqual(read(s.flatten()),[127,127,255,255])
  s.select(1);p.redo()
  assert.equal(p.data[offset+3],0)
  s.select(0);p.redo()
  assert.deepEqual(read(s.flatten()),[255,0,0,255])
})
test('Compositing honors order, visibility, partial updates, and empty replacement slots',()=>{
  const p=new Paper(128,128),s=new LayerStack(p)
  s.add();paint(p)
  s.add();paint(p,'#00ff00',{tool:'fill'})
  s.current.opacity=60
  assert.deepEqual(read(s.flatten()),[102,153,0,255])
  s.move(-1)
  assert.deepEqual(read(s.flatten()),[255,0,0,255])
  s.move(1);s.current.visible=false
  assert.equal(p.begin(pt,{tool:'marker',color:'#222222',size:5}),false)
  const image=s.flatten({left:61,right:62,top:60,bottom:61})
  assert.deepEqual(read(image),[255,0,0,255])
  assert.equal(s.remove(),2)
  s.add()
  assert.equal(s.current.slot,2)
  assert.ok(p.data.every(v=>!v))
  for(let i=0;i<8;i++)s.add()
  assert.equal(s.items.length,layerLimit)
  s.select(0);s.remove()
  assert.equal(s.items.length,layerLimit)
})
test('Region history can preview a clear area and restore the active layer alone',()=>{
  const labels=Uint16Array.from({length:128*128},(_,i)=>i%128<64?1:2)
  const p=new Paper(128,128,labels,new Uint8Array(labels.length))
  paint(p,'#ffaa00',{tool:'fill'})
  const s=new LayerStack(p)
  s.add();paint(p,'#ffffff',{locked:true})
  const h=shapeHistory(p,1)
  assert.equal(h.steps,1)
  const now=s.flatten().slice()
  const patch={out:new Uint8ClampedArray(p.data.length),bytes:new Uint8ClampedArray(p.data.length)}
  assert.deepEqual(read(s.flatten(null,patch)),[255,170,0,255])
  assert.deepEqual(s.composite,now)
  h.restore(0)
  assert.deepEqual(read(s.flatten()),[255,170,0,255])
  p.undo()
  assert.deepEqual(s.flatten(),now)
})
test('Translucent gradients, textured strokes and effects produce pigment on clear sheets',()=>{
  const p=new Paper(128,128),s=new LayerStack(p)
  s.add()
  for(const extra of [{tool:'gradient',gradientMode:'radial',fade:'#405060'},{texture:'linen'},{effect:'neon'},{effect:'stars'},{tool:'wash'}]){
    p.begin(pt,{tool:'marker',color:'#2277ba',size:36,opacity:60,...extra})
    p.extend({x:99,y:80})
    assert.ok(p.finish().length)
    assert.ok(p.data.some((v,i)=>i%4===3&&v>0&&v<255))
    p.undo()
    assert.ok(p.data.every(v=>!v))
  }
})
test('Backup layer metadata is bounded and rejects invalid slots and duplicate planes',()=>{
  const spec=new LayerStack(new Paper(128,128)).metadata()
  assert.throws(()=>layerSpec({...spec,selected:3}))
  assert.throws(()=>layerSpec({...spec,items:[...spec.items,...spec.items]}))
  for(const bad of [{name:'x'.repeat(33)},{visible:'on'},{slot:-1},{slot:1},{opacity:101}]){
    assert.throws(()=>layerSpec({...spec,items:[{...spec.items[0],...bad}]}))
  }
})
test('Single-plane and layered backups open with all hidden paint, alpha and ordering intact',async()=>{
  const scene={id:'blank',title:'Blank',w:2048,h:1536}
  const p=new Paper(scene.w,scene.h)
  paint(p)
  const old=await makeBackup(scene,p,null,{zoom:2})
  const legacy=await unpackBackup(old,[scene])
  assert.deepEqual(legacy.paper.data,p.data)
  assert.equal(legacy.paper.stack,undefined)
  const s=new LayerStack(p)
  s.add();paint(p,'#123456',{opacity:35});s.current.visible=false
  s.add();paint(p,'#abcdef',{opacity:66});s.move(-1)
  s.current.name='Light & shade';s.current.opacity=72
  const file=await makeBackup(scene,p,null,{zoom:3})
  const copy=await unpackBackup(file,[scene])
  assert.deepEqual(copy.view.layers,s.metadata())
  const other=copy.paper.stack
  assert.deepEqual(other.metadata(),s.metadata())
  s.items.forEach((item,i)=>assert.deepEqual(other.items[i].data,item.data))
  assert.deepEqual(other.flatten(),s.flatten())
  await assert.rejects(unpackBackup(file.slice(0,-1),[scene]))
})
