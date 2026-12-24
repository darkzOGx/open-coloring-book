import test from 'node:test'
import assert from 'node:assert/strict'
import {deflateSync} from 'node:zlib'
import {compileOutline,outlineMap} from '../src/outline.js'
import {makePaper} from '../src/storage.js'

function sheet(){
  const data=new Uint8ClampedArray(128*128*4).fill(255)
  function mark(x,y,gray=0){data.fill(gray,(128*y+x)*4,(128*y+x)*4+3)}
  return {data,width:128,height:128,mark}
}
async function paperFor(image,bounds){
  const {raw,areas}=outlineMap(image,bounds)
  const paper=await makePaper({w:128,h:128},deflateSync(new Uint8Array(raw)))
  assert.equal(paper.labels.includes(0),false)
  assert.equal(new Set(paper.labels).size,areas)
  return paper
}

test('A closed drawing keeps its antialiasing and clips a stylus even across a two-pixel seam',async()=>{
  const page=sheet()
  for(let i=20;i<=108;i++){
    page.mark(i,20);page.mark(i,108)
    page.mark(20,i);page.mark(108,i)
    if(i!==60&&i!==61)page.mark(64,i)
    page.mark(19,i,177)
  }
  const p=await paperFor(page)
  const left={x:50,y:61},right={x:80,y:61},outside={x:10,y:61}
  assert.equal(new Set([p.region(left),p.region(right),p.region(outside)]).size,3)
  assert.equal(p.region({x:64,y:63}),0)
  assert.ok(p.ink[64*128+19]>0&&p.ink[64*128+19]<255)
  assert.equal(p.ink[61*128+64],0)
  p.begin(left,{tool:'marker',locked:true,size:60,color:'#cf083c'})
  p.extend(right)
  p.finish()
  assert.equal(p.color(left),'#cf083c')
  assert.equal(p.color(right),'#ffffff')
  assert.equal(p.color(outside),'#ffffff')
})

test('A reduced scan retains thin outlines and small enlarged drawings still seal a single-pixel gap',async()=>{
  const scan=sheet(),icon=sheet()
  for(let i=0;i<128;i++){
    scan.mark(64,i,188)
    if(i<62||i>65)icon.mark(64,i)
  }
  const first=await paperFor(scan,{scale:.4}),second=await paperFor(icon,{scale:4})
  assert.equal(new Set(first.labels).size,2)
  assert.equal(new Set(second.labels).size,2)
})

test('The white margins do not create a route around a line touching the paper edges',async()=>{
  const page=sheet()
  for(let i=15;i<113;i++)page.mark(64,i)
  const p=await paperFor(page,{x:0,y:15,width:128,height:98})
  assert.notEqual(p.region({x:44,y:50}),p.region({x:79,y:50}))
  assert.equal(p.region({x:44,y:1}),p.region({x:44,y:50}))
})

test('A deliberate gap stays open and a lone speck does not create a tiny paint target',async()=>{
  const page=sheet()
  for(let i=0;i<128;i++)if(i<59||i>68)page.mark(64,i)
  for(let i=16;i<=20;i++){
    page.mark(16,i);page.mark(20,i);page.mark(i,16);page.mark(i,20)
  }
  const p=await paperFor(page)
  assert.equal(new Set(p.labels).size,1)
})

test('Colored, blank and heavily shaded pages fail with a useful explanation',()=>{
  const page=sheet()
  assert.throws(()=>outlineMap(page),/black outlines/)
  page.data.fill(0)
  assert.throws(()=>outlineMap(page),/space to color/)
  page.data.fill(135)
  assert.throws(()=>outlineMap(page),/black outlines/)
  for(let i=0;i<page.data.length;i+=4)page.data[i]=255
  assert.throws(()=>outlineMap(page),/contains color/)
})

test('Do not decode mislabeled SVG, animation, oversized files or large decoded dimensions',async()=>{
  const png=Buffer.from('89504e470d0a1a0a0000000d4948445200002000000020000806000000000000000000000049444154','hex')
  const file=bytes=>new File([bytes],'test.png',{type:'image/png'})
  await assert.rejects(compileOutline(file('<svg></svg>')),/still PNG/)
  await assert.rejects(compileOutline(file(png)),/25 megapixels/)
  png.write('acTL',37)
  await assert.rejects(compileOutline(file(png)),/still PNG/)
  await assert.rejects(compileOutline({size:20*1024*1024+1}),/20 MB/)
})
