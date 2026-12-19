import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {Paper} from '../src/paint.js'
import {Studio,makeInkImage} from '../src/studio.js'

const marker={tool:'marker',size:28,color:'#dd2255',locked:true}
const at=(x,y,force=.5)=>({x,y,force})
function stripes(){
  const ids=new Uint16Array(256*128),ink=new Uint8Array(ids.length)
  for(let i=0;i<ids.length;i++){
    const x=i%256
    ids[i]=x<100?1:x<106?2:3
    if(x===99||x===100||x===105||x===106)ink[i]=255
  }
  return new Paper(256,128,ids,ink)
}
// Exercise the real input and brush code with a single page-unit per CSS pixel.
// RequestAnimationFrame is deliberately deferred so a test can inspect a preview.
function surface(style=marker,p=stripes()){
  const actions=[],studio=Object.create(Studio.prototype)
  Object.assign(studio,{
    p,frame:1,left:0,top:0,scale:1,dx:0,dy:0,fit:1,zoom:1,touches:new Map(),
    ring:{style:{}},ctx:{putImageData(){}},sheet:{style:{}},
    el:{clientWidth:p.w,clientHeight:p.h,setPointerCapture(){},getBoundingClientRect:()=>({left:0,top:0})},
    callbacks:{
      style:()=>style,busy:()=>false,zoom(){},pen(){},
      commit:()=>actions.push('commit'),boundary:()=>actions.push('boundary'),
      history:action=>actions.push(action),pin:id=>actions.push('pin '+id)
    }
  })
  return {p,studio,actions}
}
const pen=(x,y,pressure=.5)=>({pointerId:42,pointerType:'pen',button:0,buttons:1,pressure,clientX:x,clientY:y})
const finger=(id,x=20*id,y=40,width=8)=>({...pen(x,y),pointerType:'touch',pointerId:id,width})

test('A numbered brush requires an explicit matching swatch and never skips past the first shape',()=>{
  const guide={colors:['#ad2221','#14ad75'],cells:[[2],[1]]}
  const style={...marker,size:222,locked:false,guide}
  const {p,studio,actions}=surface(style)
  studio.callbacks.guideHint=id=>actions.push('hint '+id)
  studio.callbacks.guideStroke=id=>actions.push('active '+id)
  for(const point of [pen(15,50),finger(2,15,50)]){
    studio.pointerdown(point);studio.pointerup({...point,clientX:16,clientY:51})
  }
  assert.deepEqual(actions,['hint 1','hint 1'])
  studio.pointerdown(pen(45,25));studio.pointerup(pen(135,25))
  style.number=1
  studio.pointerdown(pen(45,25));studio.pointerup(pen(135,25))
  assert.equal(p.past.length,0)
  style.number=2
  // Starting on ink cannot skip an incorrect narrow stripe to reach a match.
  studio.pointerdown(pen(99,18));studio.pointermove(pen(105,18));studio.pointerup(pen(45,18))
  assert.equal(actions.at(-1),'hint 2')
  actions.length=0
  assert.equal(p.past.length,0)
  assert.equal(p.begin(at(10,10),{...style,tool:'fill'}),false)
  style.size=12
  studio.pointerdown(pen(30,60));studio.pointermove(pen(140,60));studio.pointerup(pen(186,60))
  assert.deepEqual(actions,['active 1','active 0','commit'])
  assert.equal(p.color(at(77,60)),guide.colors[1])
  for(const pt of [at(77,68),at(102,60),at(119,60)])assert.equal(p.color(pt),'#ffffff')
  studio.pointerdown(pen(195,90));studio.pointerup(pen(15,90))
  assert.equal(p.past.length,1)
  style.number=1
  studio.pointerdown(pen(100,98));studio.pointerup(pen(212,98))
  assert.equal(p.color(at(102,98)),guide.colors[0])
  assert.equal(p.color(at(123,98)),'#ffffff')
  style.number=2
  studio.pointerdown(pen(12,15));studio.pointermove(pen(75,15));studio.cancel()
  assert.equal(p.color(at(55,15)),'#ffffff')
  assert.equal(actions.at(-1),'active 0')
})

test('Overlapping marker sweeps cover the duckling head even at light pressure',()=>{
  const {w,h}=JSON.parse(readFileSync('art/files.json'))['NAT-01'],n=w*h
  const raw=inflateSync(readFileSync('public/pages/NAT-01.bin'))
  const ink=raw.subarray(0,n),labels=new Uint16Array(raw.buffer,raw.byteOffset+n,n)
  const paper=new Paper(w,h,labels,ink)
  const style={...marker,size:57}
  const {studio}=surface(style,paper)
  studio.point(pen(0,0,.5))
  const target=paper.region(at(775,810))
  assert.ok(target)
  for(const pressure of [.07,.15,.5,1]){
    for(const y of [810,856]){
      studio.pointerdown(pen(775,y,pressure))
      assert.equal(studio.ring.style.width,'57px')
      studio.pointermove(pen(1040,y,pressure))
      studio.pointerup(pen(1040,y,0))
    }
    for(let x=826;x<=915;x++)for(let y=810;y<=856;y++){
      assert.equal(paper.region(at(x,y)),target)
      assert.equal(paper.color(at(x,y)),style.color)
    }
    const rgba=new Uint32Array(paper.data.buffer)
    for(let i=0;i<n;i++)if(rgba[i]!==0xffffffff&&labels[i]!==target)assert.fail('Paint leaked at '+i)
    paper.undo();paper.undo()
    assert.equal(paper.color(at(850,830)),'#ffffff')
  }
})

test('Pressure still changes colored pencil and watercolor opacity',()=>{
  for(const tool of ['pencil','wash']){
    const p=stripes()
    const sample=force=>{
      p.begin(at(50.5,50.5,force),{...marker,tool,color:'#000000'})
      const level=p.data[4*p.index(50,50)]
      p.cancel()
      return level
    }
    assert.ok(sample(.1)>sample(.85))
  }
})

test('Ink taps do nothing but a moving pen selects the first clear interior even on a fast pass',()=>{
  const {p,studio,actions}=surface()
  studio.pointerdown(pen(100,10));studio.pointerup(pen(100,10))
  assert.deepEqual(actions,['boundary'])
  assert.equal(p.past.length,0)
  studio.pointerdown(pen(100,10))
  studio.pointermove(pen(210,10))
  studio.pointerup(pen(210,10))
  assert.deepEqual(actions,['boundary','commit'])
  assert.equal(p.color(at(102,10)),marker.color)
  assert.equal(p.color(at(95,10)),'#ffffff')
  assert.equal(p.color(at(123,10)),'#ffffff')
  p.undo()
  studio.pointerdown(pen(99,10));studio.pointerup(pen(25,10))
  assert.equal(p.color(at(60,10)),marker.color)
  assert.equal(p.color(at(102,10)),'#ffffff')
})

test('Pinning only selects. New strokes and fill launched elsewhere cannot change another area.',()=>{
  const style={...marker,pinning:true}
  const {p,studio,actions}=surface(style)
  studio.pointerdown(pen(23,10));studio.pointerup(pen(23,10))
  assert.deepEqual(actions,['pin 1'])
  assert.equal(p.past.length,0)
  style.pinning=false;style.pinned=1
  for(const [i,x] of [100,185].entries()){
    const y=30+i*50
    studio.pointerdown(pen(x,y));studio.pointermove(pen(10,y));studio.pointerup(pen(20,y))
    assert.equal(p.color(at(80,y)),marker.color)
    assert.equal(p.color(at(102,y)),'#ffffff')
    assert.equal(p.color(at(130,y)),'#ffffff')
  }
  style.tool='fill'
  studio.pointerdown(pen(220,10));studio.pointerup(pen(220,10))
  assert.equal(p.color(at(70,113)),marker.color)
  assert.equal(p.color(at(220,10)),'#ffffff')
})

test('Blend carries paint within the original region, independent of event rate and nearby colors',()=>{
  function trial(color,increment){
    const p=stripes()
    for(const [x,shade] of [[10,'#ff0000'],[103,color],[183,color]]){
      p.begin(at(x,20),{tool:'fill',color:shade});p.finish()
    }
    p.begin(at(90,0),{...marker,color:'#0000ff',size:60});p.extend(at(90,120));p.finish()
    const before=p.data.slice()
    p.begin(at(28,70),{tool:'blend',size:56,locked:false})
    for(let x=28+increment;x<=140;x+=increment)p.extend(at(x,70))
    p.extend(at(140,70));p.extend(at(70,70))
    assert.ok(p.finish().length)
    const mixed=p.color(at(71,70))
    assert.notEqual(mixed,'#ff0000');assert.notEqual(mixed,'#0000ff')
    assert.equal(mixed.slice(3,5),'00')
    for(let x=100;x<256;x++)assert.equal(p.color(at(x,70)),color)
    p.undo();assert.deepEqual(p.data,before);p.redo()
    return mixed
  }
  assert.equal(trial('#00ff00',1),trial('#ffff00',112))
})

test('Gradient waits for lift and uses the final axis, even after leaving the shape',()=>{
  const style={tool:'gradient',color:'#ff0000',fade:'#0000ff',locked:false}
  const {p,studio,actions}=surface(style)
  studio.pointerdown(pen(20,65));studio.pointerup(pen(27,65))
  assert.deepEqual(actions,['commit'])
  assert.equal(p.color(at(20,65)),style.color)
  assert.equal(p.color(at(79,65)),'#ffffff')
  p.undo();actions.length=0
  studio.pointerdown(pen(20,65));studio.pointermove(pen(92,65));studio.cancel()
  assert.deepEqual(actions,[])
  studio.pointerdown(pen(20,65));studio.pointermove(pen(50,10))
  assert.equal(p.color(at(20,65)),'#ffffff')
  assert.equal(p.active.base.size,0)
  studio.pointerup(pen(140,65))
  assert.deepEqual(actions,['commit'])
  assert.equal(p.color(at(5,22)),style.color)
  assert.equal(p.color(at(79,12)),'#81007e')
  assert.equal(p.color(at(79,116)),p.color(at(79,12)))
  assert.equal(p.color(at(102,65)),'#ffffff')
  assert.equal(p.past.length,1)
  p.undo()
  assert.equal(p.color(at(79,12)),'#ffffff')
  style.pinned=3
  studio.pointerdown(pen(60,85));studio.pointerup(pen(60,30))
  assert.equal(p.color(at(160,5)),style.fade)
  assert.equal(p.color(at(160,100)),style.color)
  assert.equal(p.color(at(60,85)),'#ffffff')
  assert.equal(p.begin(at(30,10),{...style,guide:{cells:[[1]]},number:1}),false)
})
test('Blend intensity independently scales mixing from no change to the original strength',()=>{
  function mixed(intensity){
    const p=stripes()
    p.begin(at(40,50),{...marker,color:'#000000'});p.finish()
    p.begin(at(54,50),{tool:'blend',size:44,intensity,opacity:0})
    p.extend(at(71,50))
    const changed=p.finish()
    if(intensity===0)assert.equal(changed.length,0)
    return parseInt(p.color(at(55,50)).slice(1,3),16)
  }
  assert.equal(mixed(0),255)
  assert.ok(mixed(30)<255&&mixed(30)>mixed(100))
  assert.equal(mixed(100),mixed(undefined))
})
test('Gradient drag previews can reverse and cancel. A tap keeps the original vertical fill.',()=>{
  const style={tool:'fill',color:'#ff0000',fade:'#0000ff'}
  const {p,studio,actions}=surface(style)
  studio.pointerdown(pen(44.5,64.5));studio.flush()
  assert.equal(p.color(at(20,0)),style.color)
  assert.equal(p.color(at(20,127)),style.fade)
  studio.pointermove(pen(80.5,64.5));studio.flush()
  assert.equal(p.color(at(10,100)),style.color)
  assert.equal(p.color(at(62,2)),'#800080')
  assert.equal(p.color(at(94,2)),style.fade)
  assert.equal(p.color(at(102,2)),'#ffffff')
  studio.pointermove(pen(8.5,64.5));studio.flush()
  assert.equal(p.color(at(80,100)),style.color)
  assert.equal(p.color(at(3,2)),style.fade)
  studio.pointercancel(pen(8.5,64.5))
  assert.equal(p.past.length,0)
  assert.ok(p.data.every(v=>v===255))
  studio.pointerdown(pen(44.5,64.5));studio.pointerup(pen(44.5,64.5))
  assert.deepEqual(actions,['commit'])
  assert.equal(p.color(at(20,0)),style.color)
  assert.equal(p.color(at(20,127)),style.fade)
})

test('Only quiet two- and three-finger taps invoke history',()=>{
  const {studio,actions,p}=surface({...marker,onlyPen:true})
  const tap=(n,w=8)=>{
    for(let i=1;i<=n;i++)studio.pointerdown(finger(i,20*i,20,w))
    for(let i=n;i>=1;i--){
      studio.pointerup(finger(i,20*i,20,w))
      studio.lostpointercapture(finger(i,20*i,20,w))
    }
  }
  tap(1);tap(2);tap(3);tap(4);tap(2,68)
  assert.deepEqual(actions,['undo','redo'])
  studio.pointerdown(finger(1));studio.pointerdown(finger(2))
  studio.pointermove(finger(2,93))
  studio.pointerup(finger(2,93));studio.pointerup(finger(1))
  assert.ok(studio.zoom>1)
  const zoom=studio.zoom
  studio.pointerdown(finger(1));studio.pointerdown(finger(2))
  studio.pointermove(finger(1,15));studio.pointermove(finger(2,45))
  studio.pointerup(finger(1,15));studio.pointerup(finger(2,45))
  assert.ok(studio.zoom>zoom)
  studio.pointerdown(finger(1));studio.pointerdown(finger(2))
  studio.pointercancel(finger(1));studio.pointerup(finger(2))
  studio.pointerdown(finger(1));studio.pointerdown(finger(2))
  studio.chord.started-=500
  studio.pointerup(finger(2));studio.pointerup(finger(1))
  studio.pointerdown(pen(50,70));tap(2);studio.pointercancel(pen(50,70))
  assert.deepEqual(actions,['undo','redo'])
  assert.ok(p.data.every(v=>v===255))
})

test('Local soft ink refresh matches the full export overlay and preserves every outline alpha',()=>{
  const previous=globalThis.ImageData
  globalThis.ImageData=class {constructor(w,h){this.data=new Uint8ClampedArray(w*h*4)}}
  try{
    const p=stripes()
    p.begin(at(10,15),{tool:'fill',color:'#dd2277'});p.finish()
    const before=p.data.slice()
    const hard=makeInkImage(p),soft=makeInkImage(p,true)
    const area=makeInkImage(p,true,{left:89,top:50,right:112,bottom:51})
    assert.deepEqual(area.data,soft.data.slice((50*256+89)*4,(50*256+112)*4))
    const idx=(50*256+99)*4
    assert.equal(hard.data[idx],39)
    assert.ok(soft.data[idx]>soft.data[idx+1])
    for(let i=0;i<p.ink.length;i++)assert.equal(soft.data[4*i+3],p.ink[i])
    assert.deepEqual(p.data,before)
    assert.equal(makeInkImage(new Paper(128,128),true),null)
  }finally{
    if(previous)globalThis.ImageData=previous
    else delete globalThis.ImageData
  }
})
