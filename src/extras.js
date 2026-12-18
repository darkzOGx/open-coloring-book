import {panel,note,busy,closePanel} from './ui.js'
import {LayerStack} from './layers.js'
import {loadReplay,saveReplay,loadSource,makePaper} from './storage.js'
import {findScene,available} from './library.js'

// Record only the painting. No screen capture, pointer data or network uploads.
// As a piece grows, halve the sampling frequency, preserving the first frame.
const LIMIT=64
function capture(studio){
  const canvas=studio.render(512)
  try{return canvas.toDataURL('image/jpeg',.82)}
  finally{canvas.width=canvas.height=1}
}
export function beginRecording(session,studio){
  const work=session.work
  try{
    const base=capture(studio)
    session.footage=(work.version?loadReplay(work.uid).catch(()=>null):Promise.resolve(null))
      .then(prior=>prior||{frames:[base],step:1,total:0})
  }catch{session.footage=null}
}
export function recordStep(s,studio){
  if(!s.footage)return
  try{
    // Save is authoritative. Replay misses must never block recovery or drawing.
    if(s.take && ++s.take.total%s.take.step)return
    const frame=capture(studio)
    s.footage=s.footage.then(take=>{
      s.take=take
      if(frame==null||frame===take.frames.at(-1))return take
      if(take.frames.length>=LIMIT){
        take.frames=take.frames.filter((_,i)=>i%2===0)
        take.step*=2
      }
      take.frames.push(frame)
      return take
    })
    const loaded=s.footage
    queueMicrotask(async()=>{
      try{
        const take=await loaded
        await s.pending
        if(loaded===s.footage&&!s.failure&&s.work.version)await saveReplay(s.work.uid,s.work.version,take)
      }catch{}
    })
  }catch{}
}
export async function watchPainting(s,studio){
  const root=panel('Time-lapse','<div class="film"><img alt="Your painting in progress"><div class="filmBar"><button class="primary" id="playFilm">Play</button><input type="range" aria-label="Time-lapse position" min="0" value="0" step="1"></div><small></small></div>','cinema')
  const img=root.querySelector('img'),play=root.querySelector('button'),seek=root.querySelector('input'),caption=root.querySelector('small')
  const dialog=root.closest('dialog')
  let interval=0,at=0
  function stop(){
    clearInterval(interval);interval=0;play.textContent='Play'
  }
  dialog.addEventListener('close',stop,{once:true})
  try{
    const shots=[...(await s.footage)?.frames||[]]
    if(!img.isConnected||!dialog.open)return
    const now=capture(studio)
    if(now!==shots.at(-1))shots.push(now)
    seek.max=String(shots.length-1)
    function show(idx){
      at=idx;img.src=shots[at];seek.value=String(idx)
      caption.textContent=shots.length===1?'Make a few strokes to see your painting take shape.':'Frame '+(idx+1)+' of '+shots.length
    }
    seek.oninput=()=>{stop();show(Number(seek.value))}
    play.onclick=()=>{
      if(interval){stop();return}
      if(at===shots.length-1)show(0)
      play.textContent='Pause'
      interval=setInterval(()=>{
        if(!dialog.open||!img.isConnected){stop();return}
        show(at+1)
        if(at===shots.length-1){stop();play.textContent='Replay'}
      },Math.min(800,Math.max(120,Math.round(5500/shots.length))))
    }
    show(0)
    if(shots.length===1)root.querySelector('.filmBar').hidden=true
    else if(!matchMedia('(prefers-reduced-motion: reduce)').matches)play.click()
  }catch{stop();closePanel();note('Time-lapse is unavailable for this picture.')}
}
export function canRefresh({scene}){
  const page=findScene(scene.id)
  return !!(!page?.guide&&scene.sha&&page?.sha&&page.sha!==scene.sha&&page.w===scene.w&&page.h===scene.h)
}
export async function refreshCopy(s,studio,view,open){
  closePanel()
  if(!canRefresh(s))return
  busy('Checking the outlines…')
  try{
    await s.pending
    if(s.failure){note('Save your original before making a copy.');return}
    const scene=findScene(s.scene.id)
    const source=await loadSource(scene,available)
    const paper=await makePaper(scene,source)
    const original=studio.p
    if(!paper.ink.every((v,i)=>v===original.ink[i])){
      note('These outlines have changed. Your original is safe.',5000)
      return
    }
    if(original.stack){
      const copy=new LayerStack(paper,original.stack.metadata())
      copy.items.forEach((item,i)=>item.data.set(original.stack.items[i].data))
    }else paper.data.set(original.data)
    // Regions may have new IDs in the updated artwork.
    delete view.links
    const saved=await open(scene.id,null,{scene,source,paper,view})
    if(saved)note('Updated copy opened. Both versions are in My work.',4200)
  }catch{note('Couldn’t make the copy. Check your connection and available space.',5000)}
  finally{busy('')}
}
