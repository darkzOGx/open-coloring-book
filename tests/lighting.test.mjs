import test from 'node:test'
import assert from 'node:assert/strict'
import {lightingSettings,lightShades} from '../src/lighting.js'
import {rgb} from '../src/paint.js'

const light={sx:.15,sy:.2,x:.5,y:.5,base:'#de4958',pick:'#8c2944'}

test('saved guides accept page edges and reject invalid coordinates or pigments',()=>{
  const valid={...light,sx:0,y:1}
  assert.deepEqual(lightingSettings({...valid,base:'#DE4958',extra:1}),valid)
  for(const value of [null,{},false,{...light,x:Infinity},{...light,sx:-1},{...light,y:1.1},
    {...light,sy:'0.1'},{...light,pick:'#fff'},{...light,base:'red'}]){
    assert.equal(lightingSettings(value),null)
  }
})

test('shading follows the light relative to the subject and page aspect',()=>{
  const above=lightShades(light,1)
  assert.equal(above.from,'upper left')
  assert.equal(above.shade,'lower right')
  assert.equal(lightShades(light,3).from,'left')
  const below=lightShades({...light,y:.1,x:.15},1)
  assert.equal(below.from,'bottom')
  assert.equal(below.shade,'top')
  assert.notEqual(above.highlight,below.highlight)
  assert.notEqual(above.shadow,below.shadow)
  const centered=lightShades({...light,sx:.5,sy:.5},1)
  assert.deepEqual([centered.nx,centered.ny,centered.shade],[0,0,'edges'])
})

test('nearby light increases contrast without exceeding black or white',()=>{
  for(const base of ['#000000','#ffffff','#0102fe','#129a40','#e458af']){
    const far=lightShades({...light,base},4/3)
    const near=lightShades({...light,base,sx:.325,sy:.35},4/3)
    assert.equal(far.base,base)
    const colors=[near.shadow,far.shadow,base,far.highlight,near.highlight]
    for(const c of colors)assert.match(c,/^#[0-9a-f]{6}$/)
    for(const i of [0,1,2]){
      const values=colors.map(c=>rgb(c)[i])
      assert.deepEqual(values,[...values].sort((a,b)=>a-b))
    }
  }
})
