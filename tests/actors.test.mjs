import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'

const pages=JSON.parse(readFileSync('art/worlds.json'))
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')

test('Each living actor has its own complete page and thumbnail',()=>{
  assert.equal(pages.length,9)
  for (const key of ['sha','thumb']) assert.equal(new Set(pages.map(p=>p[key])).size,9)
  for (const [i,page] of pages.entries()) {
    assert.equal(page.id,'LIV-0'+(i+1))
    assert.equal(page.w,1536)
    assert.equal(page.h,1536)
    const base='public/pages/'+page.id
    const bytes=readFileSync(base+'.bin')
    assert.equal(bytes.length,page.bytes)
    assert.equal(hash(bytes),page.sha)
    assert.equal(hash(readFileSync(base+'.webp')).slice(0,12),page.thumb)
  }
})

test('Visible connected areas and locked stylus targets correspond one to one',()=>{
  for (const {id,w,h} of pages) {
    const raw=inflateSync(readFileSync('public/pages/'+id+'.bin')),n=w*h
    assert.equal(raw.length,n*3)
    const ink=raw.subarray(0,n),labels=new Uint16Array(raw.buffer,raw.byteOffset+n,n)
    assert.ok(!labels.includes(0),id)
    const seen=new Set(),stack=new Uint32Array(n)
    let top=0
    function visit(k) {
      if (ink[k]<128) {
        ink[k]=255
        stack[top++]=k
      }
    }
    for (let i=0;i<n;i++) {
      if (ink[i]>=128) continue
      const target=labels[i]
      assert.ok(!seen.has(target),id+' links two separate shapes')
      seen.add(target)
      let count=0
      visit(i)
      while (top) {
        const k=stack[--top]
        if (labels[k]!==target) throw Error(id+' splits a single area at '+k)
        count++
        if (k%w) visit(k-1)
        if (k%w<w-1) visit(k+1)
        visit(k-w)
        visit(k+w)
      }
      assert.ok(count>=60,id+' contains a stray fragment')
    }
    assert.ok(seen.size>=19,id)
  }
})
