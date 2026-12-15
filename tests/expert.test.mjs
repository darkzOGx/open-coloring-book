import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Paper} from '../src/paint.js'

const pages=JSON.parse(readFileSync('art/expert.json'))
test('Expert pages have unique artwork and hundreds of independent brush targets',()=>{
  assert.equal(pages.length,50)
  for(const key of ['sha','thumb','id','title'])assert.equal(new Set(pages.map(s=>s[key])).size,50)
  for(const [group,count] of Object.entries({Patterns:15,Kaleidoscopes:15,Scenes:20})){
    assert.equal(pages.filter(s=>s.group===group).length,count)
  }
  for(const {id,w,h,areas} of pages){
    assert.match(id,/^EXP-\d{2}$/)
    assert.ok(areas>=290,id)
    const n=w*h,raw=inflateSync(readFileSync('public/pages/'+id+'.bin'))
    assert.equal(raw.length,3*n)
    const ink=raw.subarray(0,n),labels=new Uint16Array(raw.buffer,raw.byteOffset+n,n)
    const counts=new Uint32Array(65536)
    let start=-1
    for(let i=0;i<n;i++){
      const k=labels[i]
      if(!k)throw Error(id+' unlabeled pixel')
      if(ink[i]>=128)continue
      counts[k]++
      if((i%w&&ink[i-1]<128&&labels[i-1]!==k)||(i>=w&&ink[i-w]<128&&labels[i-w]!==k)){
        throw Error(id+' splits a connected shape at '+i)
      }
      if(start<0&&i>n/3&&i%w>400&&i%w<w-400&&ink[i]===0&&ink[i+110]===0&&k!==labels[i+110])start=i
    }
    assert.ok(counts.filter(size=>size>=300).length>=areas,id)
    assert.ok(start>=0,id)
    const paper=new Paper(w,h,labels,ink)
    const point={x:start%w+.5,y:Math.floor(start/w)+.5,force:1}
    paper.begin(point,{tool:'marker',locked:true,size:165,color:'#aa0033'})
    paper.extend({...point,x:point.x+400})
    assert.ok(paper.finish().length,id)
    const pixels=new Uint32Array(paper.data.buffer)
    assert.notEqual(pixels[start],0xffffffff,id)
    for(let i=0;i<n;i++){
      if(pixels[i]!==0xffffffff&&labels[i]!==labels[start])throw Error(id+' crossed an outline')
    }
  }
})
