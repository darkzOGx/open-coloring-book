import test from 'node:test'
import assert from 'node:assert/strict'
import {Paper,TILE} from '../src/paint.js'
import {shapeHistory} from '../src/shape-history.js'

function page(){
  const w=3*TILE,h=2*TILE,labels=new Uint16Array(w*h)
  for(let i=0;i<labels.length;i++){
    const x=i%w,y=Math.floor(i/w)
    labels[i]=x>=256?3:y<96?1:2
  }
  return new Paper(w,h,labels,new Uint8Array(w*h))
}
function stroke(p,x,y,color,to=x,locked=true,tool='marker'){
  assert.ok(p.begin({x,y},{tool,color,size:28,locked}))
  p.extend({x:to,y})
  return p.finish()
}
const red='#ee1133',blue='#061ae6',gold='#eebb00',white='#ffffff'
function expectComposite(p,then,now){
  const data=new Uint32Array(p.data.buffer)
  const earlier=new Uint32Array(then.buffer),current=new Uint32Array(now.buffer)
  for(let i=0;i<data.length;i++){
    const expected=p.labels[i]===1?earlier[i]:current[i]
    if(data[i]!==expected)assert.fail('Wrong pixel at '+i)
  }
}

test('History skips unrelated changes, including edits in the same tile',()=>{
  const p=page()
  stroke(p,20,33,red)
  const first=p.data.slice()
  stroke(p,110,113,blue)
  stroke(p,19,65,gold,236)
  stroke(p,288,41,red)
  stroke(p,54,114,gold)
  const latest=p.data.slice(),cost=p.cost
  const history=shapeHistory(p,1)
  assert.equal(history.steps,2)
  assert.equal(history.at(2).size,0)
  assert.deepEqual([...history.at(1).keys()],[0,1])
  assert.deepEqual(p.data,latest)
  assert.equal(p.cost,cost)
  p.dirty=null
  assert.deepEqual(history.restore(1),[0,1])
  assert.deepEqual(p.dirty,{left:0,top:0,right:256,bottom:128})
  expectComposite(p,first,latest)
  assert.equal(p.past.length,6)
  assert.equal(shapeHistory(p,1).steps,3)
  p.undo();assert.deepEqual(p.data,latest)
  p.redo();expectComposite(p,first,latest)
  assert.deepEqual(history.restore(0),[])
})

test('A freehand stroke through several labels can be rolled back in just one',()=>{
  const p=page()
  stroke(p,27,28,red,27,true,'fill')
  const earlier=p.data.slice()
  stroke(p,35,95,blue,320,false)
  stroke(p,30,158,gold,266,false)
  const latest=p.data.slice()
  const history=shapeHistory(p,1)
  assert.equal(history.steps,2)
  history.restore(1)
  expectComposite(p,earlier,latest)
  assert.equal(p.color({x:50,y:97}),blue)
  assert.equal(p.color({x:269,y:95}),blue)
  p.undo();assert.deepEqual(p.data,latest)
  shapeHistory(p,1).restore(0)
  assert.equal(p.future.length,0)
  assert.equal(p.color({x:5,y:10}),white)
  assert.equal(p.color({x:185,y:155}),gold)
})

test('Exact restore works for raw grainy tiles and retains the current guide colors',()=>{
  const p=page(),point={x:17,y:22}
  const pixels=new Uint32Array(p.data.buffer)
  for(let i=0;i<pixels.length;i++)pixels[i]=0xff000000+i
  const initial=p.data.slice()
  const guide={colors:[red,blue],cells:[[1],[2]]}
  const brush={guide,number:1,tool:'wash',color:gold,size:64}
  assert.ok(p.begin(point,brush));p.finish()
  assert.ok(p.past[0].get(0) instanceof Uint8ClampedArray)
  assert.ok(p.begin({x:40,y:109},{...brush,number:2}));p.finish()
  const latest=p.data.slice()
  const history=shapeHistory(p,1)
  assert.equal(history.steps,1)
  history.restore(0)
  expectComposite(p,initial,latest)
  assert.deepEqual(guide.colors,[red,blue])
  p.undo();assert.deepEqual(p.data,latest)
})

test('No stale, identical, blank-page or interrupted restore can change history',()=>{
  const p=page()
  assert.equal(shapeHistory(new Paper(TILE,TILE),1),null)
  assert.equal(shapeHistory(p,0),null)
  assert.equal(shapeHistory(p,500),null)
  stroke(p,30,110,red)
  const fresh=shapeHistory(p,1)
  assert.equal(fresh.steps,0)
  assert.deepEqual(fresh.restore(0),[])
  stroke(p,30,20,gold)
  const h=shapeHistory(p,1)
  assert.ok(p.begin({x:33,y:22},{tool:'marker',size:10,color:blue}))
  assert.equal(shapeHistory(p,1),null)
  assert.deepEqual(h.restore(0),[])
  p.cancel()
  p.undo()
  stroke(p,30,20,blue)
  assert.deepEqual(h.restore(0),[])
  stroke(p,30,20,gold,30,true,'fill')
  stroke(p,30,20,red,30,true,'fill')
  stroke(p,30,20,gold,30,true,'fill')
  const count=p.past.length
  assert.deepEqual(shapeHistory(p,1).restore(2),[])
  assert.equal(p.past.length,count)
})

test('Retained steps stop at the existing lossless history budget',()=>{
  const p=page()
  for(let i=1;i<=115;i++)stroke(p,10,10,'#0000'+i.toString(16).padStart(2,'0'),10,true,'fill')
  const history=shapeHistory(p,1)
  assert.equal(history.steps,100)
  history.restore(0)
  assert.equal(p.past.length,100)
  assert.equal(p.color({x:78,y:92}),'#00000f')
  p.undo()
  assert.equal(p.color({x:78,y:92}),'#000073')
  assert.equal(p.cost,[...p.past,...p.future].reduce((sum,group)=>
    sum+[...group.values()].reduce((total,tile)=>total+tile.byteLength,0),0))
})
