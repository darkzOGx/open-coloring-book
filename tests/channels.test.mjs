import test from 'node:test'
import assert from 'node:assert/strict'
import {inflateSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {Paper} from '../src/paint.js'

// Real continuous stretches of white paper that used to contain invisible splits.
// The neighboring sample is less than one brush radius away across a real line.
const cases = [
  {id:'NAT-22',part:'Roadrunner feather tip',y:636,left:816,right:837,beyond:[813,615]},
  {id:'NAT-30',part:'Wren beak detail',y:550,left:974,right:985,beyond:[965,564]},
  {id:'NAT-40',part:'Mouse arch detail',y:498,left:1404,right:1409,beyond:[1425,503]}
]
for(const {id,part,y,left,right,beyond:[x2,y2]} of cases){
  test(part+' takes one locked stroke from either end',()=>{
    const {w,h}=JSON.parse(readFileSync('art/files.json'))[id]
    const n=w*h,raw=inflateSync(readFileSync('public/pages/'+id+'.bin'))
    const labels=new Uint16Array(raw.buffer,raw.byteOffset+n,n)
    const paper=new Paper(w,h,labels,raw.subarray(0,n))
    const point=(x,y)=>({x:x+.5,y:y+.5,force:.5})
    const neighbor=point(x2,y2),color='#267865',white='#ffffff'
    const style={tool:'marker',locked:true,size:64,color}
    assert.ok(Math.hypot(x2-left,y2-y)<style.size/2)
    assert.equal(paper.ink[y2*w+x2],0)
    for(let x=left;x<=right;x++){
      assert.equal(paper.ink[y*w+x],0)
      assert.equal(labels[y*w+x],labels[y*w+left])
    }
    assert.notEqual(labels[y*w+left],labels[y2*w+x2])
    for(const [from,to] of [[left,right],[right,left]]){
      assert.ok(paper.begin(point(from,y),style))
      paper.extend(point(to,y))
      assert.ok(paper.finish().length)
      for(let x=left;x<=right;x++)assert.equal(paper.color(point(x,y)),color)
      assert.equal(paper.color(neighbor),white)
      paper.undo()
      for(let x=left;x<=right;x++)assert.equal(paper.color(point(x,y)),white)
    }
    // Painting the adjacent shape must leave the entire thin part untouched.
    assert.ok(paper.begin(neighbor,{...style,tool:'fill'}))
    assert.ok(paper.finish().length)
    assert.equal(paper.color(neighbor),color)
    for(let x=left;x<=right;x++)assert.equal(paper.color(point(x,y)),white)
  })
}
