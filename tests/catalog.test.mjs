import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {inflateSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {Paper} from '../src/paint.js'

const read=path=>JSON.parse(readFileSync(path))
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const files=read('art/files.json')
const entries=Object.entries(files)
const metrics=read('art/metrics.json')
const rules=read('tools/checks.json')

test('Browse and Favorites have distinct drawings and titles',()=>{
  const themes=['NAT','LAN','SKY','SUB','PLT','FLR','BCH','SUN']
  const target=themes.flatMap(t=>Array.from({length:40},(_,i)=>t+'-'+String(i+1).padStart(2,'0')))
  const counts={CUB:30,DOG:25,CAT:25,WLD:25,SAF:20,HRS:20,SEA:20,BRD:15,ICE:10,VIL:10,TRP:4,FRM:9}
  for(const [t,n] of Object.entries(counts))for(let i=1;i<=n;i++)target.push(t+'-'+String(i).padStart(2,'0'))
  assert.equal(target.length,533)
  const picks=read('art/favorites.json')
  const expected=Array.from({length:350},(_,i)=>'FAV-'+String(i+1).padStart(2,'0'))
  assert.deepEqual(picks.map(p=>p.id).sort(),expected.sort())
  const groups=Object.groupBy(picks,p=>p.group)
  assert.deepEqual(Object.keys(groups),['Cozy moments','A little magic','Big adventures','Better together','Far and away'])
  for(const group of Object.values(groups))assert.equal(group.length,70)
  for(const page of picks){
    assert.ok(['Open','Balanced','Intricate'].includes(page.level)&&page.brief)
    assert.equal(files[page.id].w,1536)
    assert.equal(files[page.id].h,1536)
    target.push(page.id)
  }
  assert.deepEqual(entries.map(([id])=>id).sort(),target.sort())
  for(const key of ['sha','thumb'])assert.equal(new Set(entries.map(([,m])=>m[key])).size,target.length)
  const titles=read('art/titles.json')
  assert.equal(new Set(target.map(id=>titles[id])).size,target.length)
})
test('Home Screen shortcuts launch the scoped, standalone book',()=>{
  const manifest=read('public/paints.webmanifest')
  assert.equal(manifest.name,'Open Coloring Book')
  assert.equal(manifest.start_url,'./')
  assert.equal(manifest.scope,'./')
  // Manifest IDs resolve from the origin. Omit the ID so it follows the
  // launch URL even when the book lives in a project directory.
  assert.equal(manifest.id,undefined)
  assert.equal(manifest.display,'standalone')
  const html=readFileSync('src/index.html','utf8')
  assert.ok(html.includes('<meta name="apple-mobile-web-app-title" content="'+manifest.name+'">'))
  for(const n of [120,152,167,180,192,512]){
    const src=n===180?'apple-touch-icon.png':'icons/ocb-'+n+'.png'
    const png=readFileSync('public/'+src)
    assert.equal(png.readUInt32BE(16),n)
    assert.equal(png.readUInt32BE(20),n)
    assert.equal(png[25],2,'opaque RGB')
    if(n<192)assert.ok(html.includes('rel="apple-touch-icon" sizes="'+n+'x'+n+'" href="'+src+'"'))
    else assert.ok(manifest.icons.some(row=>row.src===src&&row.sizes===n+'x'+n))
  }
})

test('A wide real brush never paints a different region on any compiled drawing',()=>{
  let inspected=0,changed=0
  for(const [id,{w,h,bytes,sha,thumb}] of entries){
    const data=readFileSync('public/pages/'+id+'.bin')
    assert.equal(hash(data),sha,id)
    assert.equal(data.length,bytes)
    assert.equal(hash(readFileSync('public/pages/'+id+'.webp')).slice(0,12),thumb)
    const raw=inflateSync(data),n=w*h
    assert.equal(raw.length,n*3)
    const labels=new Uint16Array(raw.buffer,raw.byteOffset+n,n)
    const paper=new Paper(w,h,labels,raw.subarray(0,n))
    const max=metrics[id].regions
    assert.ok(max>2&&max<32768&&metrics[id].largest<.9,id)
    const seen=new Uint8Array(max+1)
    for(const rule of ['same','different'])for(const pts of rules[id]?.[rule]||[]){
      const ids=pts.map(([x,y])=>{
        const i=Math.round(y*h)*w+Math.round(x*w)
        assert.ok(raw[i]<165,id+' probe starts on ink')
        return labels[i]
      })
      assert.equal(new Set(ids).size,rule==='same'?1:ids.length,id+' '+rule+' probe')
    }
    // Choose a boundary between substantial shapes, then zigzag across the whole page.
    let at=-1
    for(let i=Math.floor(n*.25);i<n*.85;i+=3){
      if(i%w<90||i%w>w-90||raw[i]||raw[i+43])continue
      if(labels[i]!==labels[i+43]&&labels[i]<=25&&labels[i+43]<=25){at=i;break}
    }
    assert.ok(at>=0,id+' has no suitable boundary')
    const start={x:at%w+.5,y:Math.floor(at/w)+.5,force:.65}
    const style={tool:'marker',color:'#3a5372',size:208,locked:true}
    assert.ok(paper.begin(start,style),id)
    paper.extend({x:w-4,y:h-3,force:.99})
    paper.extend({x:12,y:h*.25,force:.85})
    paper.extend(start)
    const rgba=new Uint32Array(paper.data.buffer)
    const target=labels[at]
    let marked=0
    for(let i=0;i<n;i++){
      const region=labels[i]
      if(!region||region>max)throw Error(id+' invalid region at '+i)
      seen[region]=1
      if(rgba[i]!==0xffffffff){
        if(region!==target)throw Error(id+' wrong region at '+i)
        marked++
      }
    }
    assert.equal(seen.indexOf(0,1),-1,id+' region missing from map')
    assert.ok(marked>0,id+' did not paint')
    assert.ok(paper.finish().length)
    assert.equal(rgba[at+43],0xffffffff,id+' reached the neighboring shape')
    paper.undo()
    for(let i=0;i<n;i++)if(rgba[i]!==0xffffffff)throw Error(id+' undo failed at '+i)
    inspected+=n;changed+=marked
  }
  console.log(entries.length+' pages, '+inspected+' pixels checked, '+changed+' colored inside their starting shapes')
})
