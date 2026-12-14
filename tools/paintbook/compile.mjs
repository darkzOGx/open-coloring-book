// Render geometry once. Derive outlines, pixel targets, number locations and
// the finished thumbnail from this same grid so no layer can drift.
import sharp from 'sharp'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {deflateSync} from 'node:zlib'
import {levels,palette,vector} from './vector.mjs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

process.chdir(fileURLToPath(new URL('../../',import.meta.url)))
const w=1536,n=w*w
const digest=data=>createHash('sha256').update(data).digest('hex')
const modules=['wild','garden','journey','patterns']
const output='art/paintbook.json'
const check=process.argv.includes('--check')
const only=process.argv.slice(2).filter(s=>s!=='--check')
const book=only.length&&existsSync(output)?JSON.parse(readFileSync(output)):[]
const released=check?JSON.parse(readFileSync(output)):null
for(const name of only)assert(modules.includes(name),'Unknown collection: '+name)
function segment(raw,colors,level){
  const ink=new Uint8Array(n),labels=new Uint16Array(n),dist=new Uint16Array(n)
  const queue=new Int32Array(n)
  for(let i=0;i<n;i++)ink[i]=255-raw[i*3]

  // A 3:4 chamfer distance from ink and page edges finds each shape's most
  // generous interior, even if its center of mass lands outside the outline.
  for(let y=0,i=0;y<w;y++)for(let x=0;x<w;x++,i++){
    if(ink[i]>=128)continue
    dist[i]=!y||!x||x===w-1||y===w-1?3:
      Math.min(dist[i-1]+3,dist[i-w]+3,dist[i-w-1]+4,dist[i-w+1]+4)
  }
  for(let y=w-2;y>0;y--)for(let i=y*w+w-2;i>y*w;i--){
    if(dist[i]>3)dist[i]=Math.min(dist[i],dist[i+1]+3,dist[i+w]+3,dist[i+w-1]+4,dist[i+w+1]+4)
  }
  const parts=[]
  for(let i=0;i<n;i++){
    if(!dist[i]||labels[i])continue
    const id=parts.length+1
    assert(id<65535)
    queue[0]=i;labels[i]=id
    let peak=i,tail=1
    function visit(k){
      if(dist[k]&&!labels[k]){labels[k]=id;queue[tail++]=k}
    }
    for(let t=0;t<tail;t++){
      const j=queue[t],x=j%w
      if(dist[j]>dist[peak])peak=j
      if(x!==0)visit(j-1)
      if(x!==w-1)visit(j+1)
      visit(j-w);visit(j+w)
    }
    const slot=Math.round(raw[peak*3+1]*255/(16*raw[peak*3]))
    assert(slot>0&&slot<=colors.length,'Invalid pigment '+slot)
    parts.push({id,slot,r:Math.floor(dist[peak]/3),x:peak%w,y:Math.floor(peak/w)})
  }
  const priority=[5,4,3,2,6,8,9,7,10,11,12,1].filter(i=>i<=colors.length)
  const limit=[40,76,132,230][level],radius=[27,22,18,15][level]
  parts.sort((a,b)=>b.r-a.r)
  // Keep one stroke inside one connected shape. Tiny decorative fragments
  // use IDs above the numbered cells and start with their pigment in place.
  const targets=priority.map(i=>parts.find(p=>p.slot===i))
  for(const [i,t] of targets.entries())assert(t&&t.r>=radius,'Missing or too small pigment '+priority[i])
  for(const part of parts){
    if(targets.length>=limit||part.r<radius)break
    if(!targets.includes(part))targets.push(part)
  }
  const cells=targets.map(t=>[priority.indexOf(t.slot)+1,t.x,t.y,t.r])
  const map=new Uint16Array(parts.length+1)
  const slots=new Uint8Array(parts.length+1)
  for(const part of parts)slots[part.id]=part.slot
  for(const part of parts)map[part.id]=targets.length+priority.indexOf(part.slot)+1
  targets.forEach((t,i)=>{map[t.id]=i+1})
  // Expand only beneath opaque linework. Every visible interior keeps its ID.
  let tail=0
  for(let i=0;i<n;i++){
    if(!labels[i])continue
    if(!ink[i]&&Math.abs(raw[i*3+1]-16*slots[labels[i]])>1){
      throw Error('Pigments meet without an outline at '+i%w+', '+Math.floor(i/w))
    }
    labels[i]=map[labels[i]]
    if(!dist[i-1]||!dist[i+1]||!dist[i-w]||!dist[i+w])queue[tail++]=i
  }
  function spread(i,id){
    if(labels[i]===0){labels[i]=id;queue[tail++]=i}
  }
  for(let j=0;j<tail;j++){
    const i=queue[j],x=i%w,id=labels[i]
    if(x!==0)spread(i-1,id)
    if(x!==w-1)spread(i+1,id)
    spread(i-w,id);spread(i+w,id)
  }
  assert(!labels.includes(0))
  return {ink,labels,guide:{colors:priority.map(i=>colors[i-1]),cells}}
}
async function compile(item,index){
  const id='CLR-'+String(index+1).padStart(3,'0'),colors=palette(index)
  const svg=vector(item,colors,w,true)
  const raw=await sharp(svg).removeAlpha().raw().toBuffer()
  const {ink,labels,guide}=segment(raw,colors,index%4)
  const count=guide.cells.length
  assert(count>=[23,46,80,145][index%4],'Too few paintable shapes '+count)
  const binary=deflateSync(Buffer.concat([Buffer.from(ink),Buffer.from(labels.buffer)]),{level:9})
  const proof=await sharp(vector(item,colors,1080)).resize(404).webp({quality:89}).toBuffer()
  const path='public/pages/'+id
  if(!check){
    writeFileSync(path+'.bin',binary)
    writeFileSync(path+'.webp',proof)
  }
  const level=levels[index%4]
  console.log(id,level,guide.cells.length,item.title)
  return {id,title:item.title,group:item.category,level,guide,sha:digest(binary),thumb:digest(proof).slice(0,12),bytes:binary.length,w,h:w}
}
let errors=0
for(const [m,name] of modules.entries()){
  if(only.length&&!only.includes(name))continue
  const {default:items}=await import('./'+name+'.mjs')
  assert.equal(items.length,m===3?10:30)
  for(const [j,item] of items.entries()){
    const index=m*30+j
    try{
      book[index]=await compile(item,index)
      if(check)assert.deepEqual(book[index],released[index],'Rebuild required: '+book[index].id)
    }
    catch(e){console.error('FAILED',index+1,item.title,e.message);errors++}
  }
}
if(errors)process.exitCode=1
else if(!check){
  if(!only.length)assert.equal(book.filter(Boolean).length,100)
  writeFileSync(output,'[\n'+Array.from(book,v=>v?JSON.stringify(v):'null').join(',\n')+'\n]\n')
}
