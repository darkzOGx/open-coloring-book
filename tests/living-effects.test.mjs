import test from 'node:test'
import assert from 'node:assert/strict'
import {effects,makePainting,motionSettings} from '../src/living-effects.js'

test('Saved motion accepts known effects and finite anchors only',()=>{
  const valid={effect:'waves',x:.4,y:.5}
  for(const input of [undefined,null,{},'rain',{...valid,effect:'toString'},{...valid,effect:'dust'},
    {...valid,x:null},{...valid,x:'0.4'},{...valid,x:NaN},{...valid,y:Infinity},{effect:'stars',x:1}]){
    assert.equal(motionSettings(input),null)
  }
  assert.deepEqual(motionSettings({...valid,extra:1}),valid)
  assert.deepEqual(motionSettings({...valid,regions:[0,2,-1,2,3,65536,NaN,'4']}),{...valid,regions:[2,3]})
  assert.deepEqual(motionSettings({...valid,effect:'rain',regions:[1]}),{...valid,effect:'rain'})
  assert.equal(motionSettings({...valid,regions:Array.from({length:500},(_,i)=>i+1)}).regions.length,128)
  assert.deepEqual(motionSettings({...valid,x:2,y:-1}),{effect:'waves',x:1,y:0})
  for(const [effect,,,,y] of effects){
    const setting={effect,x:.5,y}
    assert.deepEqual(motionSettings(setting),setting)
  }
})

// Record geometry and opacity, including the transforms applied to cached wings.
// The editor owns the original. The renderer owns only its detached copy.
function recorder(t,pixels=[]){
  const buffers=[],colors=new Set(),sampled=[]
  globalThis.Path2D=class{ellipse(){}}
  globalThis.document={createElement(tag){
    assert.equal(tag,'canvas')
    const brush={
      save(){},restore(){},translate(){},scale(){},stroke(){},
      fill(){colors.add(this.fillStyle)},
      drawImage(source){sampled.push(source)},
      getImageData(){return {data:new Uint8ClampedArray(pixels)}}
    }
    const canvas={getContext:()=>brush}
    buffers.push(canvas)
    return canvas
  }}
  t.after(()=>{delete globalThis.document;delete globalThis.Path2D})

  const snapshot={width:1536,height:1152}
  const painting=makePainting(snapshot)
  function frame(phase,settings){
    const ops=[],images=[]
    let depth=0
    function gradient(...args){
      ops.push(...args)
      return {addColorStop(){}}
    }
    const ctx={
      canvas:{width:768,height:576},
      save(){depth++},restore(){depth--},
      drawImage(image,...args){images.push(image);ops.push(...args)},
      set globalAlpha(n){assert.ok(n>=0&&n<=1);ops.push(n)},
      set lineWidth(n){ops.push(n)},
      createLinearGradient:gradient,createRadialGradient:gradient
    }
    for(const op of ['beginPath','moveTo','lineTo','quadraticCurveTo','ellipse','rect','clip',
      'scale','rotate','translate','transform','fillRect','stroke','fill','arc']){
      ctx[op]=(...args)=>ops.push(...args)
    }
    painting.draw(ctx,phase,settings)
    assert.equal(depth,0)
    assert.equal(images[0],snapshot)
    assert.deepEqual([snapshot.width,snapshot.height],[1536,1152])
    assert.ok(ops.every(Number.isFinite))
    return ops
  }
  function dispose(){
    painting.dispose()
    for(const canvas of [snapshot,...buffers])assert.deepEqual([canvas.width,canvas.height],[1,1])
  }
  return {frame,dispose,snapshot,buffers,colors,sampled}
}

for(const [effect] of effects){
  test('The '+effect+' effect moves, follows the anchor and repeats at the exact loop seam',t=>{
    const {frame,dispose,buffers}=recorder(t)
    const anchor={effect,x:.35,y:.6}
    const first=frame(0,anchor),allocated=buffers.length
    const middle=frame(.625,anchor)
    assert.notDeepEqual(middle,first)
    assert.notDeepEqual(frame(.625,{effect,x:.7,y:.3}),middle)
    assert.deepEqual(frame(1,anchor),first)
    assert.deepEqual(frame(1.625,anchor),middle)
    assert.equal(buffers.length,allocated)
    dispose()
  })
}

test('Butterflies sample saturated pigments once and ignore paper and gray ink',t=>{
  const pixels=[]
  for(const [n,r,g,b] of [[80,255,255,255],[70,85,85,85],[32,212,10,64],[22,11,190,86],[12,7,60,245]]){
    for(let i=0;i<n;i++)pixels.push(r,g,b,255)
  }
  const {frame,dispose,snapshot,sampled,colors}=recorder(t,pixels)
  const settings={effect:'butterflies',x:.4,y:.6}
  frame(0,{...settings,effect:'rain'})
  assert.equal(sampled.length,0)
  frame(0,settings)
  frame(.25,settings)
  assert.deepEqual(sampled,[snapshot])
  for(const pigment of ['#d40a40','#0bbe56','#073cf5'])assert.ok(colors.has(pigment))
  assert.ok(!colors.has('#555555')&&!colors.has('#ffffff'))
  dispose()
})
