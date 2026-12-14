import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Paper,TILE,packTile,unpackTile} from '../src/paint.js'

const get=name=>JSON.parse(readFileSync(name))
const files=get('art/files.json')
function scene(id){
  const {w,h}=files[id],n=w*h
  const raw=inflateSync(readFileSync('public/pages/'+id+'.bin'))
  return new Paper(w,h,new Uint16Array(raw.buffer,raw.byteOffset+n,n),raw.subarray(0,n))
}
const marker={tool:'marker',locked:true,size:86,color:'#da154b'}
const point=(x,y)=>({x,y})
test('Lossless tile storage recognizes stripes, untouched paper and textured marks',()=>{
  const raw=new Uint8ClampedArray(TILE*TILE*4).fill(255)
  assert.equal(packTile(raw).byteLength,8)
  raw.fill(0,5,7384);raw.fill(22,8600,9000)
  const compressed=packTile(raw)
  assert.ok(compressed.byteLength<80)
  assert.deepEqual(unpackTile(compressed),raw)
  for(let i=0;i<raw.length;i++)raw[i]=(i*7)%251
  assert.equal(packTile(raw),raw)
  assert.throws(()=>unpackTile(new Uint32Array([1,234])))
  assert.throws(()=>unpackTile(new Uint32Array([TILE*TILE+1,234])))
})
test('A hundred whole-page fills undo precisely within the history limit',()=>{
  const paper=new Paper(512,512)
  for(let i=1;i<=115;i++){
    paper.begin(point(0,0),{tool:'fill',color:'#0000'+i.toString(16).padStart(2,'0')})
    paper.finish()
  }
  assert.equal(paper.past.length,100)
  assert.ok(paper.cost<65536)
  for(let i=0;i<100;i++)paper.undo()
  assert.equal(paper.color(point(1,1)),'#00000f')
  for(let i=0;i<100;i++)paper.redo()
  assert.equal(paper.color(point(509,509)),'#000073')
})
function trial(){
  const ids=new Uint16Array(256*256),ink=new Uint8Array(ids.length)
  for(let i=0;i<ids.length;i++){
    const x=i%256,y=i>>8
    ids[i]=x<128?(Math.hypot(60-x,y-170)<22?3:1):2
    if(Math.abs(x-128)<2)ink[i]=255
  }
  return new Paper(256,256,ids,ink)
}
function unchangedOutside(paper,id,before){
  const a=new Uint32Array(before.buffer),b=new Uint32Array(paper.data.buffer)
  let marked=0
  for(let i=0;i<a.length;i++)if(a[i]!==b[i]){
    if(paper.labels[i]!==id)throw Error('Leak at '+[i%paper.w,Math.floor(i/paper.w)])
    marked++
  }
  assert.ok(marked>100)
}
for(const name of ['marker','pencil','wash','fill','gradient','eraser'])test('Clipped '+name+' with a wide stroke, reentry, preview and history',()=>{
  const paper=trial()
  if(name==='eraser'){paper.begin(point(2,5),{...marker,locked:false,size:800});paper.finish()}
  const before=paper.data.slice()
  paper.begin(point(118,30),{...marker,tool:name==='gradient'?'fill':name,fade:name==='gradient'?'#162489':null})
  paper.extend(point(195,65));paper.extend(point(45,173));paper.extend(point(80,225))
  unchangedOutside(paper,1,before)
  assert.ok(paper.finish().length)
  unchangedOutside(paper,1,before)
  const after=paper.data.slice()
  paper.undo();assert.deepEqual(paper.data,before)
  paper.redo();assert.deepEqual(paper.data,after)
})
test('A fresh pen-down changes target. A line or off-page start does nothing.',()=>{
  const p=trial()
  assert.equal(p.begin(point(128,90),marker),false)
  assert.equal(p.begin(point(-2,2),marker),false)
  const before=p.data.slice()
  p.begin(point(120,90),marker);p.extend(point(250,16));p.cancel()
  assert.deepEqual(p.data,before);assert.equal(p.past.length,0)
  p.begin(point(130,70),marker);p.finish()
  unchangedOutside(p,2,before)
})
test('Unrestricted brush crosses the line. Undo followed by fresh paint branches history.',()=>{
  const p=trial()
  p.begin(point(50,99),{...marker,locked:false})
  p.extend(point(240,99));p.finish()
  assert.equal(p.color(point(190,90)),marker.color)
  p.undo()
  p.begin(point(60,170),marker);p.finish()
  assert.equal(p.redo().length,0)
  assert.equal(p.color(point(60,170)),marker.color)
  assert.equal(p.color(point(190,90)),'#ffffff')
  p.begin(point(60,170),marker);assert.deepEqual(p.finish(),[])
})
test('Blank paper supports paint, gradient, full-size erase, undo and exact tile restore',()=>{
  const p=new Paper(256,256)
  p.begin(point(33,4),{...marker,tool:'fill',fade:'#0000ff'})
  assert.equal(p.finish().length,4)
  assert.equal(p.color(point(3,0)),marker.color)
  assert.equal(p.color(point(200,255)),'#0000ff')
  const dup=new Paper(256,256)
  for(let i=0;i<4;i++)dup.tile(i,p.tile(i))
  assert.deepEqual(dup.data,p.data)
  p.undo();assert.ok(p.data.every(b=>b===255))
})
for(const [id,x,y] of [['FLR-01',.19,.4],['SKY-03',.536,.5],['SUN-02',.44,.325],['PLT-02',.315,.278]])test(id+' obeys the region map at full resolution',()=>{
  const p=scene(id),a=point(p.w*x,p.h*y),before=p.data.slice()
  assert.equal(p.begin(a,{...marker,size:208}),true)
  const target=p.labels[p.index(a.x,a.y)]
  p.extend(point(p.w,p.h));p.extend(point(0,p.h/2));p.extend(a)
  unchangedOutside(p,target,before)
  p.finish();p.undo()
  assert.deepEqual(p.data,before)
  p.begin(a,{...marker,tool:'fill'});p.finish()
  unchangedOutside(p,target,before)
})
