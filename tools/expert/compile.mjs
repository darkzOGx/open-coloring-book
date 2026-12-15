// One ink mask for both the visible outline and the individual stylus targets.
import {vector,palette} from '../paintbook/vector.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {deflateSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import sharp from 'sharp'

process.chdir(fileURLToPath(new URL('../../',import.meta.url)))
const collections=[['motifs','Patterns',15],['prisms','Kaleidoscopes',15],['towns','Scenes',10],['wilds','Scenes',10]]
const w=2048,n=w*w
const digest=data=>createHash('sha256').update(data).digest('hex')
function regions(ink){
  const labels=new Uint16Array(n),queue=new Uint32Array(n),dist=new Uint16Array(n)
  // Estimate interior radius in thirds of a pixel. Tiny decorative spaces
  // remain independently paintable but don't count toward the difficulty.
  for(let i=0;i<n;i++){
    if(ink[i]>=128)continue
    dist[i]=i<w||i>=n-w||i%w===0||i%w===w-1?3:
      Math.min(dist[i-1]+3,dist[i-w]+3,dist[i-w-1]+4,dist[i-w+1]+4)
  }
  for(let i=n-w-2;i>w;i--){
    if(dist[i]>3)dist[i]=Math.min(dist[i],dist[i+1]+3,dist[i+w]+3,dist[i+w-1]+4,dist[i+w+1]+4)
  }
  let total=0,areas=0,tail=0
  function visit(k){
    if(dist[k]&&!labels[k]){labels[k]=total;queue[tail++]=k}
  }
  for(let i=0;i<n;i++){
    if(!dist[i]||labels[i])continue
    assert(++total<65536)
    tail=0;visit(i)
    let radius=0
    for(let j=0;j<tail;j++){
      const k=queue[j],x=k%w
      radius=Math.max(radius,dist[k])
      if(x)visit(k-1)
      if(x<w-1)visit(k+1)
      visit(k-w);visit(k+w)
    }
    if(radius>=33)areas++
  }
  // Nearest interior owns each opaque ink pixel. Never combine islands,
  // even when they share a color in the library illustration.
  tail=0
  for(let i=0;i<n;i++){
    if(labels[i]&&(!labels[i-1]||!labels[i+1]||!labels[i-w]||!labels[i+w]))queue[tail++]=i
  }
  function spread(k,id){
    if(labels[k]===0){labels[k]=id;queue[tail++]=k}
  }
  for(let j=0;j<tail;j++){
    const k=queue[j],id=labels[k],x=k%w
    if(x)spread(k-1,id)
    if(x<w-1)spread(k+1,id)
    spread(k-w,id);spread(k+w,id)
  }
  assert(!labels.includes(0))
  return {labels,areas,total}
}

const check=process.argv[2]==='--check',only=process.argv[3]
if(only)assert(check&&collections.some(([name])=>name===only))
const book=[]
let offset=0
for(const [column,[name,group,count]] of collections.entries()){
  if(!only||only===name){
    const {default:items}=await import('./'+name+'.mjs')
    if(!check)assert.equal(items.length,count)
    const sheet=[]
    for(const [j,item] of items.entries()){
      const id='EXP-'+String(1+offset+j).padStart(2,'0')
      const colors=palette(4*(offset+j)+3)
      const ink=await sharp(vector(item,colors,w,true)).removeAlpha().extractChannel(0).negate().raw().toBuffer()
      assert.equal(ink.length,n)
      const {labels,areas,total}=regions(ink)
      const preview=sharp(vector(item,colors,1200)).resize(520)
      console.log(id,item.title,areas,'large of',total)
      if(check){
        const input=await preview.png().toBuffer()
        sheet.push({input,top:Math.floor(j/3)*528,left:j%3*528})
        continue
      }
      assert(areas>=290,'Too few sizeable regions on '+id)
      const binary=deflateSync(Buffer.concat([ink,Buffer.from(labels.buffer)]),{level:9})
      assert(binary.length<3000000)
      const thumb=await preview.webp({quality:91}).toBuffer()
      writeFileSync('public/pages/'+id+'.bin',binary)
      writeFileSync('public/pages/'+id+'.webp',thumb)
      const brief=name==='towns'?'Can you spot the cat? Pinch to zoom in.':
        name==='wilds'?'Can you find the little striped snail? Pinch to zoom in.':undefined
      // Interleave the four series on the shelf, keeping stable drawing IDs.
      book[j*collections.length+column]={id,title:item.title,group,brief,areas,sha:digest(binary),thumb:digest(thumb).slice(0,12),bytes:binary.length,w,h:w}
    }
    if(check&&sheet.length){
      mkdirSync('work',{recursive:true})
      await sharp({create:{width:1584,height:Math.ceil(sheet.length/3)*528,channels:3,background:'white'}})
        .composite(sheet).jpeg({quality:93}).toFile('work/'+name+'-expert.jpg')
    }
  }
  offset+=count
}
if(!check){
  const pages=book.filter(Boolean)
  assert.equal(new Set(pages.map(item=>item.sha)).size,50)
  writeFileSync('art/expert.json','[\n'+pages.map(item=>JSON.stringify(item)).join(',\n')+'\n]\n')
}
