import test from 'node:test'
import assert from 'node:assert/strict'
import {makeScene} from '../src/world-scenes.js'

// Stub the canvas only. Sample the same choreography as preview and export.
function surfaces(t){
  const plates=[]
  const gradient=()=>({addColorStop(){}})
  const ctx={
    scale(){},translate(){},rotate(){},beginPath(){},moveTo(){},lineTo(){},quadraticCurveTo(){},
    rect(){},clip(){},ellipse(){},stroke(){},fill(){},fillRect(){},putImageData(){},
    createLinearGradient:gradient,createRadialGradient:gradient,createPattern(){},
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})
  }
  globalThis.Path2D=class{}
  globalThis.document={createElement(tag){
    assert.equal(tag,'canvas')
    const canvas={getContext:()=>({...ctx,save(){},restore(){}})}
    plates.push(canvas)
    return canvas
  }}
  t.after(()=>{delete globalThis.document;delete globalThis.Path2D})
  return {ctx,plates}
}

for(const kind of ['garden','reef','sky']){
  test(kind+' keeps three tap targets apart throughout a seamless loop',t=>{
    const {ctx,plates}=surfaces(t)
    const scene=makeScene(kind),count=plates.length
    let depth=0,fills=0
    const viewport={...ctx,globalAlpha:1,
      drawImage:plate=>assert.equal(plate,plates[0]),
      save(){depth++},restore(){depth--},fill(){fills++}
    }
    function frame(phase,pulse=null){
      const roles=[]
      fills=0
      scene.draw(viewport,phase,(...args)=>roles.push(args),pulse)
      assert.equal(depth,0)
      assert.deepEqual(roles.map(([i])=>i),[0,1,2])
      return roles
    }
    const start=frame(0)
    let previous=start
    for(let n=1;n<=120;n++){
      const roles=frame(n/120)
      for(const [i,x,y,size,rotation,flap,flip] of roles){
        assert.ok(size>=185 && size<=255)
        assert.ok(Math.min(x,y,960-x,600-y)>size/2)
        assert.ok(Number.isFinite(rotation) && flap>=0 && flap<=1)
        assert.equal(typeof flip,'boolean')
        for(const [j,u,v,w] of roles){
          if(j<i)assert.ok(Math.hypot(x-u,y-v)>(size+w)/2)
        }
        assert.ok(Math.hypot(x-previous[i][1],y-previous[i][2])<10)
        if(n===30)assert.notDeepEqual(roles[i].slice(1,3),start[i].slice(1,3))
      }
      previous=roles
    }
    assert.deepEqual(previous,start)
    const idleFills=fills
    assert.deepEqual(frame(0,{x:342,y:147,age:.4}),start)
    assert.ok(fills>idleFills)
    frame(0,{x:342,y:147,age:1})
    assert.equal(fills,idleFills)
    assert.equal(plates.length,count)
    scene.dispose()
    assert.ok(plates.every(surface=>surface.width<=1&&surface.height<=1))
  })
}
