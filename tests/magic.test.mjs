import test from 'node:test'
import assert from 'node:assert/strict'
import {Paper,TILE} from '../src/paint.js'
import {MagicSelection} from '../src/magic-selection.js'
import {LayerStack} from '../src/layers.js'
import {shapeHistory} from '../src/shape-history.js'

const a={x:10,y:10},b={x:128,y:200},c={x:200,y:14}
function drawing(){
  const labels=new Uint16Array(384*256),ink=new Uint8Array(labels.length)
  for(let i=0;i<labels.length;i++){
    const x=i%384,y=Math.floor(i/384)
    labels[i]=x<95?1:x<190?2:3
    if(x===95||x===189||y===64)ink[i]=255
  }
  return new Paper(384,256,labels,ink)
}

function preview(s,color,solid=false){
  const p=s.p,result=(p.stack?.flatten()||p.data).slice()
  s.preview(color,solid,{data:new Uint8ClampedArray(4*TILE*TILE)},{
    putImageData({data},left,top){
      for(let y=0;y<TILE;y++)result.set(data.subarray(4*y*TILE,4*(y+1)*TILE),4*((top+y)*p.w+left))
    }
  })
  return result
}

test('Taps toggle arbitrarily many labels, ignoring ink, the margin and unlabelled pixels',()=>{
  const labels=new Uint16Array(TILE*TILE)
  for(let i=0;i<TILE;i++)labels[i]=i
  const p=new Paper(TILE,TILE,labels,new Uint8Array(labels.length)),s=new MagicSelection(p)
  p.ink[2]=166
  for(const x of [-1,128,0,2])assert.equal(s.toggle({x,y:0}),0)
  assert.equal(s.areas.size,0)
  p.ink[2]=165
  for(let x=1;x<128;x++)assert.equal(s.toggle({x,y:0}),x)
  assert.equal(s.areas.size,127)
  s.toggle({x:6,y:0})
  assert.deepEqual(s.apply('#eeffee',false),[0])
  for(let x=0;x<128;x++)assert.equal(p.color({x,y:0}),[0,6].includes(x)?'#ffffff':'#eeffee')
  assert.equal(p.color({x:1,y:1}),'#ffffff')
})

test('Selection crosses tile edges but preserves every neighbor, ink byte and undo boundary',()=>{
  const p=drawing(),s=new MagicSelection(p),ink=p.ink.slice(),empty=p.data.slice()
  s.toggle(a);s.toggle(b);s.toggle(c);s.toggle(a)
  const out=preview(s,'#225599')
  assert.deepEqual(p.data,empty)
  assert.equal(p.past.length,0)
  assert.equal(p.dirty,null)
  assert.deepEqual(s.apply('#225599',false).sort(),[0,1,2,3,4,5])
  assert.deepEqual(p.data,out)
  assert.deepEqual(p.ink,ink)
  const px=new Uint32Array(p.data.buffer)
  const target=new Uint32Array(Uint8Array.of(34,85,153,255).buffer)[0]
  for(let i=0;i<px.length;i++)assert.equal(px[i],p.labels[i]===1?0xffffffff:target)
  assert.equal(shapeHistory(p,1).steps,0)
  assert.equal(shapeHistory(p,2).steps,1)
  assert.equal(p.past.length,1)
  assert.equal(p.undo().length,6)
  assert.deepEqual(p.data,empty)
  assert.equal(p.redo().length,6)
  assert.deepEqual(p.data,out)
})

test('Shading retains lights, shadows, white paper and grain while filling blank shapes',()=>{
  const p=drawing()
  for(let i=0;i<p.labels.length;i++){
    if(p.labels[i]!==1||i%384>=90)continue
    const tone=[40,120,200][i%3]
    p.data.set([tone,tone,tone,255],4*i)
  }
  const s=new MagicSelection(p),original=p.data.slice()
  s.toggle(a);s.toggle(b)
  const shaded=preview(s,'#4080f0'),flat=preview(s,'#4080f0',true)
  for(const color of ['#ffffff','#000000','#caff00','#ffe255'])preview(s,color)
  assert.deepEqual(preview(s,'#4080f0'),shaded)
  assert.deepEqual(p.data,original)
  assert.deepEqual([...shaded.subarray(4,8)],[64,128,240,255])
  assert.ok(shaded[0]<shaded[4]&&shaded[4]<shaded[8])
  assert.equal(shaded[4*91],255)
  assert.equal(shaded[4*112],64)
  for(let x=0;x<190;x++)assert.deepEqual([...flat.subarray(4*x,4*x+4)],[64,128,240,255])
  s.apply('#4080f0',false)
  assert.deepEqual(p.data,shaded)
  p.undo()
  assert.deepEqual(p.data,original)
})

test('Layer preview matches Apply, preserves alpha in shaded mode and leaves other planes intact',()=>{
  const p=drawing(),stack=new LayerStack(p)
  stack.add()
  const i=4*p.index(a.x,a.y)
  p.data.set([0,90,153,122],i)
  stack.current.opacity=60
  const old=p.data.slice(),base=stack.items[0].data.slice()
  stack.add()
  p.data.set([12,40,80,91],i)
  const upper=p.data.slice()
  stack.select(1)
  for(const solid of [false,true]){
    const s=new MagicSelection(p)
    s.toggle(a);s.toggle(b)
    const result=preview(s,'#aa4411',solid)
    assert.deepEqual(p.data,old)
    s.apply('#aa4411',solid)
    assert.equal(p.data[i+3],solid?255:122)
    assert.equal(p.data[i+7],solid?255:0)
    assert.equal(p.data[4*p.index(b.x,b.y)+3],255)
    assert.deepEqual(stack.flatten(),result)
    assert.deepEqual(stack.items[2].data,upper)
    assert.deepEqual(stack.items[0].data,base)
    p.undo()
    assert.deepEqual(p.data,old)
  }
  const s=new MagicSelection(p)
  s.toggle(c)
  stack.current.visible=false
  assert.deepEqual(s.apply('#ffffff',true),[])
  stack.select(0)
  assert.deepEqual(s.apply('#ffaa11',true),[])
  assert.deepEqual(p.data,base)
})

test('Clearing, no-op recolors and abandoned previews leave redo available',()=>{
  const p=drawing(),s=new MagicSelection(p)
  s.toggle(a)
  assert.deepEqual(s.apply('#000000',true),[0,3])
  p.undo()
  const next=new MagicSelection(p)
  next.toggle(a)
  preview(next,'#123456')
  assert.deepEqual(next.apply('#ffffff',false),[])
  next.clear()
  assert.equal(next.tiles.size,0)
  assert.deepEqual(next.apply('#ff00ff',true),[])
  assert.equal(p.past.length,0)
  assert.equal(p.future.length,1)
  p.redo()
  assert.equal(p.color(a),'#000000')
})
