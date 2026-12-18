import test from 'node:test'
import assert from 'node:assert/strict'
import {fromHSV,toHSV} from '../src/shades.js'
import {palettes} from '../src/palettes.js'

test('The hue track matches the six primary and secondary colors and wraps to red',()=>{
  const stops=['#ff0000','#ffff00','#00ff00','#00ffff','#0000ff','#ff00ff','#ff0000']
  for(const [i,color] of stops.entries()){
    assert.equal(fromHSV({h:i*60,s:1,v:1}),color)
    assert.deepEqual(toHSV(color),{h:i%6*60,s:1,v:1})
  }
})

test('Picking without moving preserves the exact color across every palette and gray',()=>{
  for(const palette of palettes)for(const color of palette.colors){
    assert.equal(fromHSV(toHSV(color)),color.toLowerCase())
  }
  for(let i=0;i<256;i++){
    const gray='#'+i.toString(16).padStart(2,'0').repeat(3)
    const value=toHSV(gray,218)
    assert.equal(value.h,218)
    assert.equal(fromHSV(value),gray)
  }
})

test('The shade plane spans white to pure pigment at the top and black across the bottom',()=>{
  for(let h=0;h<=360;h+=15){
    assert.equal(fromHSV({h,s:0,v:1}),'#ffffff')
    assert.equal(fromHSV({h,s:.73,v:0}),'#000000')
  }
  assert.equal(fromHSV({h:240,s:.5,v:.5}),'#404080')
  assert.equal(fromHSV({h:90,s:1,v:1}),'#80ff00')
})
