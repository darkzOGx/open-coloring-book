import test from 'node:test'
import assert from 'node:assert/strict'
import {Paper} from '../src/paint.js'
import {finishLinked} from '../src/linked.js'

const pen={tool:'marker',locked:true,color:'#7755bb',size:5,links:[1,2,3]}
const at=(x,y)=>({x:x+.5,y:y+.5})
const mirror=p=>({x:112-p.x,y:p.y})
const turn=p=>({x:220-p.y,y:12+p.x})
function motif(){
  // Asymmetric motif, a mirror image on the same tile, a quarter-turn
  // on another tile and an unlinked copy below the first motif.
  const labels=new Uint16Array(256*128).fill(5)
  for(let x=8;x<48;x++)for(let y=8;y<60;y++){
    if(x>=21&&y<44)continue
    labels[y*256+x]=1
    labels[y*256+111-x]=2
    labels[(12+x)*256+219-y]=3
    labels[(64+y)*256+x]=4
  }
  return new Paper(256,128,labels,new Uint8Array(labels.length))
}
function paint(p,custom,...points){
  const style={...pen,...custom}
  assert.ok(p.begin(points[0],style))
  for(const point of points.slice(1))p.extend(point)
  return finishLinked(p,style,points)
}

test('Strokes from any member rotate and mirror without flooding the rest of the motif',()=>{
  for(const move of [a=>a,mirror,turn]){
    const p=motif(),before=p.data.slice(),a=at(12,17),b=at(17,50),c=at(87,51)
    const ids=paint(p,{},move(a),move(b),move(c))
    assert.deepEqual(ids.sort(),[0,1])
    for(const copy of [q=>q,mirror,turn]){
      assert.equal(p.color(copy(a)),pen.color)
      assert.equal(p.color(copy(b)),pen.color)
      assert.equal(p.color(copy(at(40,51))),pen.color)
      assert.equal(p.color(copy(at(12,40))),'#ffffff')
    }
    const after=p.data.slice()
    assert.equal(p.past.length,1)
    p.undo()
    assert.deepEqual(p.data,before)
    p.redo()
    assert.deepEqual(p.data,after)
  }
})

test('Every replay stays in its own label, including shape, texture, pressure and pattern brushes',()=>{
  for(const custom of [{texture:'leather'},{tool:'pencil'},{tool:'wash'},{shape:'heart'},
      {shape:'star',pattern:'dashed'},{pattern:'dotted',effect:'neon'},{tool:'fill'}]){
    const p=motif()
    paint(p,{...custom,size:18,opacity:75},{...at(15,13),force:.3},{...at(70,57),force:.9})
    const changed=new Set(),pixels=new Uint32Array(p.data.buffer)
    for(let i=0;i<pixels.length;i++)if(pixels[i]!==0xffffffff)changed.add(p.labels[i])
    assert.deepEqual(changed,new Set(pen.links))
    p.undo()
    assert.ok(pixels.every(pixel=>pixel===0xffffffff))
  }
})

test('Gradient dots and dragged ramps repeat in linked shapes as a single undo step',()=>{
  for(const gradientMode of ['linear','radial']){
    const p=motif(),start=at(13,12),middle=at(13,30),end=at(13,48)
    const gradient={tool:'gradient',gradientMode,fade:'#000011',stops:[{at:.5,color:'#00ff00'}]}
    assert.deepEqual(paint(p,gradient,start,at(13,14)).sort(),[0,1])
    for(const copy of [q=>q,mirror,turn]){
      assert.equal(p.color(copy(start)),pen.color)
      assert.equal(p.color(copy(middle)),'#ffffff')
    }
    p.undo()
    assert.ok(p.data.every(v=>v===255))
    assert.deepEqual(paint(p,gradient,start,end).sort(),[0,1])
    for(const copy of [q=>q,mirror,turn]){
      assert.equal(p.color(copy(start)),pen.color)
      assert.equal(p.color(copy(middle)),'#00ff00')
      assert.equal(p.color(copy(end)),gradient.fade)
    }
    assert.equal(p.color(at(13,79)),'#ffffff')
    assert.equal(p.past.length,1)
  }
})

test('A scaled-down destination keeps a drag shorter than the input threshold',()=>{
  const labels=new Uint16Array(128*128).fill(3)
  for(let y=0;y<60;y++)labels.fill(1,y*128,y*128+36)
  for(let y=0;y<10;y++)labels.fill(2,y*128+64,y*128+70)
  const p=new Paper(128,128,labels,new Uint8Array(labels.length))
  paint(p,{links:[1,2],tool:'gradient',fade:'#aa0011'},at(12,16),at(12,22))
  assert.equal(p.color(at(66,0)),pen.color)
  assert.equal(p.color(at(66,9)),'#aa0011')
  assert.equal(p.color(at(70,9)),'#ffffff')
})

test('An unlinked region and a numbered guide only change the starting label',()=>{
  const p=motif()
  paint(p,{},at(10,88))
  assert.equal(p.color(at(10,88)),pen.color)
  assert.equal(p.color(at(10,24)),'#ffffff')
  paint(p,{number:1,guide:{cells:[[1],[1],[1]],colors:[pen.color]}},at(10,24))
  assert.equal(p.color(at(10,24)),pen.color)
  assert.equal(p.color(mirror(at(10,24))),'#ffffff')
  assert.equal(p.color(turn(at(10,24))),'#ffffff')
})

test('Linked fill bounds include ink-covered pixels, holes and page edges',()=>{
  const p=motif(),reference=motif()
  for(const sheet of [p,reference]){
    for(const i of [0,255,256*127,256*128-1]){
      sheet.labels[i]=2
      sheet.ink[i]=255
    }
  }
  const style={tool:'fill',fade:'#001234',texture:'leather',opacity:62}
  paint(p,style,at(12,11))
  for(const pt of [at(12,11),mirror(at(12,11)),turn(at(12,11))]){
    paint(reference,{...style,links:[]},pt)
  }
  assert.deepEqual(p.data,reference.data)
})
