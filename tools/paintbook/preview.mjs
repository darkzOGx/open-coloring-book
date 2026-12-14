import sharp from 'sharp'
import {vector,palette} from './vector.mjs'
import {mkdirSync} from 'node:fs'
const name=process.argv[2]
const {default:items}=await import('./'+name+'.mjs')
const offset={wild:0,garden:30,journey:60,patterns:90}[name]
const size=+process.argv[3]||245,overlays=[]
mkdirSync('work',{recursive:true})
for(const [i,item] of items.entries()){
  try{
    const svg=vector(item,palette(offset+i),size*2)
    const input=await sharp(svg).resize(size,size).png().toBuffer()
    overlays.push({input,top:Math.floor(i/5)*(size+5),left:i%5*(size+5)})
  }catch(e){console.error(item.title,e.message)}
}
await sharp({create:{width:5*(size+5),height:Math.ceil(items.length/5)*(size+5),channels:3,background:'white'}})
  .composite(overlays).jpeg({quality:95}).toFile('work/'+name+'.jpg')
