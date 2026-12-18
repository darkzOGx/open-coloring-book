import test from 'node:test'
import assert from 'node:assert/strict'
import {Paper} from '../src/paint.js'

const effects=['rain','snow','fireflies','stars','petals','leaves']
const marker={tool:'marker',color:'#532289',size:52}
const start={x:21.5,y:36.5}

test('Nature motifs stamp on tap and follow path length regardless of event rate',()=>{
  for(const effect of effects)for(const pattern of ['solid','dotted','dashed']){
    const draw=n=>{
      const p=new Paper(256,128)
      p.begin(start,{...marker,effect,pattern})
      assert.ok(p.data.some(v=>v<240),effect)
      for(let i=1;i<=n;i++)p.extend({x:start.x+210*i/n,y:start.y+56*i/n})
      p.finish()
      assert.ok(p.tile(1).some(v=>v<240),effect)
      return p.data
    }
    assert.deepEqual(draw(1),draw(240),effect+' '+pattern)
  }
})

test('Weather brushes respect chosen numbers, region locks and opacity through overlapping sweeps',()=>{
  const labels=Uint16Array.from({length:256*128},(_,i)=>i%256<128?1:2)
  const guide={colors:['#070000','#219780'],cells:[[1],[2]]}
  for(const effect of effects){
    const p=new Paper(256,128,labels,new Uint8Array(labels.length))
    const style={...marker,effect,texture:'paper',opacity:25,guide,number:1}
    assert.equal(p.begin(start,{...style,number:2}),false)
    p.begin(start,style)
    p.extend({x:219,y:55});p.extend(start)
    assert.deepEqual(p.finish(),[0],effect)
    assert.ok(p.data.every(v=>v>=191),effect)
    p.begin(start,{...style,opacity:0})
    p.extend({x:219,y:55})
    assert.deepEqual(p.finish(),[])
  }
})

test('Resizing and cancelling a motif shape preserve exactly one undoable stroke',()=>{
  for(const effect of effects){
    const p=new Paper(256,128),end={x:96,y:104}
    const style={...marker,effect,shape:'heart',pattern:'dashed',texture:'leather',size:27}
    p.begin(start,style)
    p.extend({x:241,y:110});p.extend(end)
    assert.deepEqual(p.finish(),[0],effect)
    const result=p.data.slice()
    p.undo();assert.ok(p.data.every(v=>v===255))
    p.redo();assert.deepEqual(p.data,result)
    p.begin(start,style)
    p.extend({x:250,y:122});p.cancel()
    assert.deepEqual(p.data,result)
    p.undo();p.begin(start,style);p.extend(end);p.finish()
    assert.deepEqual(p.data,result)
  }
})
