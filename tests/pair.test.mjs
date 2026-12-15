import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {makePaper} from '../src/storage.js'
import {paintKey,splitAccents} from '../src/pair.js'

test('Reference uses the original ink and ignores all editable paint',()=>{
  const paper={labels:[1,2],ink:[255,0],data:new Uint8ClampedArray(8).fill(128)}
  const image={data:new Uint8ClampedArray(8)}
  paintKey(paper,{cells:[[1]],colors:['#cc2255']},image,paper.ink)
  assert.deepEqual([...image.data],[39,38,40,255,204,34,85,255])
})

test('Two decorations with the same pigment and a shared outline remain independent',()=>{
  const guide={cells:[[1]],colors:['#007766','#cc2255']}
  const paper={
    w:5,
    labels:Uint16Array.of(3,3,3,3,3, 3,1,1,1,1, 1,3,3,1,1),
    ink:Uint8Array.of(0,0,128,0,0, 0,0,0,0,0, 0,0,0,0,0)
  }
  const key=splitAccents(paper,guide)
  const [left,other,edge,right,last,next,,,,,,diagonal,neighbor]=paper.labels
  assert.equal(left,other)
  assert.equal(left,next)
  assert.equal(right,last)
  assert.equal(diagonal,neighbor)
  assert.ok(edge===left||edge===right)
  assert.equal(new Set([left,right,diagonal]).size,3)
  for(const id of [left,right,diagonal])assert.equal(key[id],guide.colors[1])
  assert.equal(paper.labels[6],1)
  assert.equal(key[1],guide.colors[0])
})

test('A reference includes every pigment while the drawing starts as white paper',async()=>{
  const scene=JSON.parse(readFileSync('art/paintbook.json'))[3]
  const {id,guide}=scene
  const paper=await makePaper({...scene,guide:null},readFileSync('public/pages/'+id+'.bin'))
  const image={data:new Uint8ClampedArray(paper.data.length)}
  paintKey(paper,guide,image)
  const original=paper.labels.slice()
  const key=splitAccents(paper,guide)
  assert.ok(key.length>guide.cells.length+guide.colors.length+1)
  const expected=[null,...guide.cells.map(([n])=>guide.colors[n-1]),...guide.colors]
  const tones=expected.map(c=>parseInt(c?.slice(1),16))
  for(let i=0,j=0;i<original.length;i++,j+=4){
    const before=original[i],after=paper.labels[i],d=image.data
    if(before<=guide.cells.length?before!==after:after<expected.length)assert.fail('Wrong shape at '+i)
    if(key[after]!==expected[before])assert.fail('Wrong sampled color at '+i)
    if((d[j]*65536+d[j+1]*256+d[j+2])!==tones[before]||d[j+3]!==255)assert.fail('Wrong reference at '+i)
  }
  assert.ok(paper.data.every(channel=>channel===255))
})
