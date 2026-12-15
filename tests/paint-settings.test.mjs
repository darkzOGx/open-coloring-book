import test from 'node:test'
import assert from 'node:assert/strict'
import {GuideCoverage} from '../src/guide.js'
import {Paper,TILE} from '../src/paint.js'
import {palettes} from '../src/palettes.js'
import {materialSettings} from '../src/materials.js'

test('Existing palette slots stay stable and each of the 288 swatches is unique',()=>{
  assert.deepEqual(palettes.slice(0,8).map(p=>p.name),
    ['Hibiscus','Golden hour','Sea glass','Herb garden','Macarons','Riviera','Wild berries','Graphite'])
  assert.equal(palettes.length,24)
  const all=new Set()
  for(const {colors} of palettes){
    assert.equal(colors.length,12)
    for(const c of colors){
      assert.match(c,/^#[0-9a-f]{6}$/)
      all.add(c)
    }
  }
  assert.equal(all.size,288)
})
test('Old and malformed backup settings default to normal paint, valid zero opacity survives',()=>{
  const defaults={opacity:100,texture:'smooth'}
  assert.deepEqual(materialSettings(),defaults)
  assert.deepEqual(materialSettings({opacity:101,texture:'constructor'}),defaults)
  assert.deepEqual(materialSettings({opacity:'90',texture:null}),defaults)
  assert.deepEqual(materialSettings({opacity:0,texture:'tuft'}),{opacity:0,texture:'tuft'})
})
test('The palest visible stroke changes guide progress while zero opacity never makes a mark',()=>{
  const p=new Paper(TILE,TILE,new Uint16Array(TILE*TILE).fill(1),new Uint8Array(TILE*TILE))
  const guide={cells:[[1,64,64,64]],colors:['#ffebc1']}
  const progress=new GuideCoverage(p,guide)
  for(const opacity of [0,1]){
    p.begin({x:64,y:64},{tool:'marker',size:223,number:1,guide,opacity})
    progress.update(p.finish())
    assert.equal(progress.score().percent,opacity?100:0)
  }
  progress.update(p.undo())
  assert.equal(progress.score().percent,0)
})
