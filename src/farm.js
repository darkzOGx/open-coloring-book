import {panel,closePanel,deliver,note} from './ui.js'
import {icon} from './icons.js'
import {loadPainting,loadSource,makePaper} from './storage.js'
import {makeInkImage} from './studio.js'
import {drawFinish} from './finishes.js'

// Centers and widths on the 1122 × 1402 meadow. Both the interactive page
// and the exported print use this one coordinate system.
const animals=[
  ['Chestnut',330,185,200],['White horse',597,161,194],['Dark horse',902,190,218],
  ['Brown goat',192,375,157],['Emu',905,406,203],['Little terrier',434,762,132],
  ['Ball chaser',515,907,219],['Golden dog',875,816,201],['Little donkey',858,1097,284]
].map(([name,x,y,w],i)=>({name,x,y,w,id:'FRM-0'+(i+1)}))

async function picture(url){
  const image=new Image()
  image.src=url
  await image.decode()
  return image
}
export async function painted(work,scene,available){
  if(!work)return null
  const source=await loadSource({...scene,...work.scene},available,true)
  const p=await makePaper(work.scene,source)
  await loadPainting(work,p)
  const page=document.createElement('canvas'),lines=document.createElement('canvas')
  page.width=lines.width=p.w
  page.height=lines.height=p.h
  const c=page.getContext('2d')
  const data=p.stack?.flatten()||p.data
  c.putImageData(new ImageData(data,p.w,p.h),0,0)
  drawFinish(c,work.view?.finish,p)
  lines.getContext('2d').putImageData(makeInkImage({...p,data},work.view?.softInk),0,0)
  c.drawImage(lines,0,0)
  lines.width=lines.height=1
  return page
}

function sign(board,portraits){
  const box=panel('The Meadow','<div class="postcard"><canvas width="1218" height="1570" aria-label="Your illustrated postcard"></canvas></div><label class="byline">Signature<input maxlength="35" autocomplete="off" placeholder="Optional"></label><div class="choices"><button data-close>Cancel</button><button class="primary" id="saveFarm">Save postcard</button></div>','printFarm')
  const canvas=box.querySelector('canvas'),ctx=canvas.getContext('2d'),input=box.querySelector('input')
  ctx.fillStyle='#fffcf5';ctx.fillRect(0,0,1218,1570)
  ctx.drawImage(board,48,48,1122,1402)
  for(const {x,y,w,id} of animals)ctx.drawImage(portraits.get(id),48+x-w/2,48+y-w/2,w,w)
  ctx.fillStyle='#294940';ctx.font='600 43px Fraunces,Georgia,serif'
  ctx.fillText('The Meadow',48,1527,601)
  function signName(){
    ctx.fillStyle='#fffcf5';ctx.fillRect(668,1451,550,119)
    ctx.fillStyle='#9a4154';ctx.font='italic 44px Georgia,serif';ctx.textAlign='right'
    ctx.fillText(input.value.trim(),1169,1527,481)
  }
  input.oninput=signName
  signName()
  box.querySelector('#saveFarm').onclick=async()=>{
    try{
      const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
      if(!png)throw Error()
      await deliver(png,'The Meadow.png')
      closePanel()
    }catch{note('Couldn’t save the postcard. Check your available space.')}
  }
}

export async function showFarm(root,works,available,find){
  const latest=new Map()
  for(const a of animals){
    const work=works.find(w=>w.scene.id===a.id)
    if(work)latest.set(a.id,work)
  }
  root.innerHTML='<div class="meadow"><img class="backdrop" src="farm/meadow.svg" alt="Meadow with three horses, three dogs, a goat, an emu and a donkey">'+
    animals.map(({name,x,y,w,id})=>'<button class="spot" data-animal="'+id+'" aria-label="Paint '+name+'" style="left:'+((x-w/2)*100/1122)+'%;top:'+((y-w/2)*100/1402)+'%;width:'+(w*100/1122)+'%"><img src="farm/'+id+'.webp" alt=""><canvas hidden width="640" height="640"></canvas></button>').join('')+
    '</div>'+
    '<div class="farmStory"><div class="kicker">Farm Friends</div><h2>The Meadow</h2>'+
    '<p>Choose an animal to paint, then come back to see your colors in the meadow. Save the whole scene as a postcard.</p>'+
    '<div class="rollCall">'+[8,4,3,5,6,7,0,1,2].map(i=>{
      const {name,id}=animals[i]
      return '<button data-animal="'+id+'" class="companion '+(latest.has(id)?'painted':'')+'"><img alt="" src="farm/'+id+'.webp"><span>'+name+'</span></button>'
    }).join('')+'</div><button id="postcard" disabled>'+icon('art')+' Make a postcard</button></div>'
  const board=root.querySelector('.backdrop'),save=root.querySelector('#postcard')
  const portraits=new Map()
  for(const a of animals){
    const el=root.querySelector('.spot[data-animal="'+a.id+'"] canvas')
    portraits.set(a.id,el)
    const ctx=el.getContext('2d')
    const source=root.querySelector('.companion[data-animal="'+a.id+'"] img')
    try{await source.decode();ctx.drawImage(source,0,0,640,640)}
    catch{if(board.isConnected)note('Connect once to load the meadow.');return}
    if(!board.isConnected||board!==root.querySelector('.backdrop'))return
  }
  let complete=true
  // A single full-resolution portrait at a time keeps peak memory bounded.
  for(const [id,work] of latest){
    if(!board.isConnected||board!==root.querySelector('.backdrop'))return
    const el=portraits.get(id),ctx=el.getContext('2d')
    try{
      const page=await painted(work,find(id),available).catch(()=>work.preview?picture(work.preview):null)
      if(!page)throw Error()
      ctx.globalCompositeOperation='source-in'
      ctx.imageSmoothingQuality='high'
      ctx.drawImage(page,0,0,640,640)
      if(page instanceof HTMLCanvasElement)page.width=page.height=1
      if(board.isConnected){
        const thumb=el.toDataURL()
        for(const img of root.querySelectorAll('[data-animal="'+id+'"] img'))img.src=thumb
      }
    }catch{complete=false}
    finally{ctx.globalCompositeOperation='source-over'}
  }
  if(!board.isConnected)return
  try{await board.decode()}catch{complete=false}
  if(!complete){note('Reopen the meadow to finish loading your paintings.');return}
  save.onclick=()=>sign(board,portraits);save.disabled=false
}
