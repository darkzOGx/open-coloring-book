import test from 'node:test'
import assert from 'node:assert/strict'
import {nextDetail} from '../src/detail.js'
import {Paper} from '../src/paint.js'

function page(){
  const n=128*128
  const p=new Paper(128,128,new Uint16Array(n),new Uint8Array(n))
  for(let i=0;i<n;i++)p.labels[i]=1+((i%128)>>5)
  return p
}
test('Next looks for white interior pixels, skips ink and cycles distinct areas',()=>{
  const p=page(),seen=new Set(),start={x:2,y:4}
  p.begin({x:81,y:8},{tool:'fill',color:'#443366'});p.finish()
  for(let i=0;i<p.labels.length;i++)if(p.labels[i]===2)p.ink[i]=255
  p.ink[3*128+37]=0
  const a=nextDetail(p,start,seen)
  assert.equal(p.region(a),2)
  assert.equal(a.x,37.5)
  const b=nextDetail(p,a,seen)
  assert.equal(p.region(b),4)
  assert.equal(p.region(nextDetail(p,b,seen)),2)
  assert.equal(p.past.length,1)
  assert.equal(nextDetail(new Paper(128,128),start,seen),undefined)
})
test('Numbered navigation follows the explicitly chosen color and never sets it',()=>{
  const p=page(),center={x:30,y:20}
  const guide={scene:{guide:{cells:[[1,20,20],[2,50,20],[1,78,20],[1,110,20]]}},
    state:{todo:[true,true,false,true]},selected:1,coverage:{spot:id=>({x:(id-1)*32+15,y:20})}}
  assert.equal(p.region(nextDetail(p,center,new Set(),guide)),4)
  guide.state.todo[3]=false
  assert.equal(nextDetail(p,center,new Set(),guide),undefined)
  guide.selected=0
  assert.equal(p.region(nextDetail(p,center,new Set(),guide)),2)
  assert.equal(guide.selected,0)
  assert.equal(p.past.length,0)
})
