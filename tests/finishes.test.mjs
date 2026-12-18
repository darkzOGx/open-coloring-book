import test from 'node:test'
import assert from 'node:assert/strict'
import {finishId,finishName,finishPixels,finishSurface,drawFinish} from '../src/finishes.js'
import {textureMap} from '../src/textures.js'

test('Plain and unknown finish preferences bypass all rendering and allocation',()=>{
  for(const value of [undefined,null,0,'plain','__proto__','toString',['canvas'],{name:'canvas'}]){
    assert.equal(finishId(value),'plain')
    assert.equal(finishName(value),'Plain')
    assert.equal(finishPixels(value),null)
    assert.equal(finishSurface(value),null)
    assert.doesNotThrow(()=>drawFinish(null,value))
  }
})

test('Paper relief is seamless, reproducible and independent of brush pigments',()=>{
  const original=textureMap('paper').slice()
  const fields=[]
  for(const name of ['watercolor','canvas','cardstock']){
    const pixels=finishPixels(name)
    assert.equal(pixels.length,256*256*4)
    assert.deepEqual(finishPixels(name),pixels)
    let shadows=0,highlights=0,seam=0,inside=0
    for(let i=0;i<pixels.length;i+=4){
      const value=j=>(pixels[j+1]-127)*pixels[j+3]/255
      const v=value(i)
      if(v>1)highlights++
      if(v< -1)shadows++
      assert.ok(pixels[i+3]<=82)
      if(!(i%1024))seam+=Math.abs(v-value(i+1020))
      else inside+=Math.abs(v-value(i-4))
    }
    assert.ok(shadows>4000&&highlights>4000)
    assert.ok(seam/256<inside/(255*256)*1.5)
    fields.push(pixels)
  }
  assert.notDeepEqual(fields[0],fields[1])
  assert.notDeepEqual(fields[0],fields[2])
  assert.notDeepEqual(fields[1],fields[2])
  assert.deepEqual(textureMap('paper'),original)
})
