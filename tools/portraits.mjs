// Build the farm cutouts directly from their final, editable coloring pages.
// Keep the whole page in frame so paint and ink align at any display size.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {inflateSync} from 'node:zlib'
import sharp from 'sharp'

process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const check=process.argv.includes('--check'),proof=process.argv.includes('--proof')
const pages=JSON.parse(readFileSync('art/files.json'))
const edge=640
// Sample enclosed air by a position on the 1536px source grid. IDs may
// change if the artist redraws a contour. The seated retriever's belly stays opaque.
const gaps={
  'FRM-01':[[389,653]],                   // tail against the hindquarters
  'FRM-03':[[1272,816],[1281,926]],       // two openings between tail and leg
  'FRM-04':[[1068,158]]                   // between horns
}
// Spot check the final WebP at 640px. Each row covers white interiors and
// transparent passages, including the emu's lower bill and the donkey's far eye.
const probes=[
  [[[294,299],[143,595],[465,470]],[[197,495],[316,524],[434,495],[160,277]]],
  [[[295,269],[479,592],[512,343]],[[206,489],[360,456],[488,377],[163,327]]],
  [[[402,235],[288,578],[544,341]],[[259,482],[347,488],[464,506],[530,340],[533,385]]],
  [[[296,348],[145,587],[402,553]],[[187,541],[283,523],[381,545],[445,66]]],
  [[[255,312],[527,95],[234,535]],[[301,556],[550,82],[451,510]]],
  [[[325,362],[163,444],[447,350]],[[164,478],[260,506],[379,507]]],
  [[[291,344],[538,408],[495,225]],[[116,465],[495,445],[328,478]]],
  [[[251,349],[305,554],[511,541]],[[171,607],[272,600],[426,174]]],
  [[[303,371],[108,208],[115,188]],[[216,554],[331,524],[465,540],[224,70]]]
]

async function portrait(id){
  const {w,h,sha}=pages[id]
  assert.ok(w===1536&&h===1536,id+' needs new gap samples')
  const source=readFileSync('public/pages/'+id+'.bin')
  assert.equal(createHash('sha256').update(source).digest('hex'),sha,id)
  const raw=inflateSync(source),n=w*h
  assert.equal(raw.length,n*3,id)
  const ids=new Uint16Array(raw.buffer,raw.byteOffset+n,n)
  const outside=new Set([ids[0]])
  for(const [x,y] of gaps[id]||[]){
    const i=y*w+x
    assert.equal(raw[i],0,id+' gap sample hits ink')
    outside.add(ids[i])
  }
  const rgba=Buffer.alloc(4*n)
  for(let i=0;i<n;i++){
    const ink=raw[i],j=4*i
    if(outside.has(ids[i])){
      // A dark stroke over transparent air keeps its original edge coverage.
      // Baking the source paper into these pixels would leave a white fringe.
      rgba[j+3]=ink
    }else{
      rgba[j]=rgba[j+1]=rgba[j+2]=255-ink
      rgba[j+3]=255
    }
  }
  return sharp(rgba,{raw:{width:w,height:h,channels:4}}).resize(edge,edge)
    .webp({lossless:true,effort:5}).toBuffer()
}

async function verify(id,bytes,[paper,air]){
  const {data,info}=await sharp(bytes).raw().toBuffer({resolveWithObject:true})
  assert.deepEqual([info.width,info.height,info.channels],[edge,edge,4])
  for(const [x,y] of paper){
    const p=4*(y*edge+x)
    assert.ok(data[p]>=235&&data[p+3]>=245,id+' lost white interior at '+[x,y])
  }
  for(const [x,y] of air)assert.ok(data[4*(y*edge+x)+3]<=12,id+' blocked gap at '+[x,y])
  let x0=edge,y0=edge,x1=0,y1=0
  for(let i=0;i<edge*edge;i++){
    const x=i%edge,y=Math.floor(i/edge)
    if(data[4*i+3]<128)continue
    x0=Math.min(x,x0);x1=Math.max(x+1,x1)
    y0=Math.min(y,y0);y1=Math.max(y+1,y1)
  }
  assert.ok(x0>0&&y0>0&&x1<edge&&y1<edge,id+' touches page edge')
  console.log(id,'x y width height',x0,y0,x1-x0,y1-y0,'bottom',y1)
}

const tiles=[]
if(!check)mkdirSync('public/farm',{recursive:true})
for(const [i,samples] of probes.entries()){
  const id='FRM-0'+(i+1),file='public/farm/'+id+'.webp'
  const bytes=await portrait(id)
  await verify(id,bytes,samples)
  if(check)assert.ok(readFileSync(file).equals(bytes),'Outdated portrait '+id)
  else writeFileSync(file,bytes)
  if(proof)tiles.push({input:bytes,left:(i%3)*edge,top:Math.floor(i/3)*edge})
}
if(proof){
  mkdirSync('work/proof',{recursive:true})
  await sharp({create:{width:edge*3,height:edge*3,channels:3,background:'#289d87'}})
    .composite(tiles).png().toFile('work/proof/farm-portraits.png')
}
