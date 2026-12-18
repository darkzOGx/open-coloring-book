import {panel,note,busy,closePanel,deliver} from './ui.js'
import {frameDelay,makeVideo} from './video.js'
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
  const root=panel('Time-lapse',`
    <div class="film">
      <img alt="Your painting in progress">
      <div class="filmBar">
        <button id="playFilm">Play</button>
        <input type="range" aria-label="Time-lapse position" min="0" value="0" step="1">
      </div>
      <small></small>
      <div class="videoActions" hidden>
        <button class="primary" id="saveVideo"><span data-icon="save"></span>Save video</button>
        <button id="shareVideo" hidden><span data-icon="share"></span>Share video</button>
      </div>
      <progress id="videoProgress" aria-label="Preparing video" hidden></progress>
      <small id="videoStatus" role="status"></small>
    </div>`,'cinema')
  const img=root.querySelector('img'),play=root.querySelector('button'),seek=root.querySelector('input'),caption=root.querySelector('small')
  const dialog=root.closest('dialog')
  let interval=0,at=0
  function stop(){
    clearInterval(interval);interval=0;play.textContent='Play'
  }
  const lifetime=new AbortController()
  function dispose(){
    if(dialog.open&&img.isConnected)return
    dialog.removeEventListener('close',dispose)
    stop();lifetime.abort()
    if(img.isConnected)root.replaceChildren()
  }
  dialog.addEventListener('close',dispose)
  try{
    const shots=[...(await s.footage)?.frames||[]]
    if(!img.isConnected||!dialog.open)return
    const now=capture(studio)
    if(now!==shots.at(-1))shots.push(now)
    seek.max=String(shots.length-1)
    function show(idx){
      at=idx;img.src=shots[at];seek.value=String(idx)
      seek.style.setProperty('--progress',idx/Math.max(1,shots.length-1)*100+'%')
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
      },frameDelay(shots.length))
    }
    show(0)
    if(shots.length===1){root.querySelector('.filmBar').hidden=true;return}
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)play.click()
    const save=root.querySelector('#saveVideo'),share=root.querySelector('#shareVideo')
    const status=root.querySelector('#videoStatus'),bar=root.querySelector('#videoProgress')
    const title=s.scene.title
    let file
    root.querySelector('.videoActions').hidden=false
    status.textContent='Includes the saved stages of your painting and the final picture.'
    share.onclick=async()=>{
      try{await navigator.share({files:[file]})}
      catch(error){if(error.name!=='AbortError')status.textContent='Couldn’t share. Tap Save video to download it.'}
    }
    save.onclick=async()=>{
      stop()
      save.disabled=play.disabled=seek.disabled=true
      try{
        if(!file){
          bar.max=shots.length;bar.value=0;bar.hidden=false
          status.textContent='Making your video. Keep this window open.'
          const blob=await makeVideo(shots,lifetime.signal,i=>{bar.value=i+1;show(i)})
          if(!dialog.open||!save.isConnected)return
          const format=blob.type==='video/mp4'?'mp4':'webm'
          file=new File([blob],title+' — Time-lapse.'+format,{type:blob.type})
          if(navigator.share&&navigator.canShare?.({files:[file]}))share.hidden=false
        }
        await deliver(file,file.name)
        const format=file.type==='video/mp4'?'MP4':'WebM'
        status.textContent='Video ready · '+format+' · '+Math.max(1,Math.round(file.size/1024))+' KB'
      }catch{
        status.textContent='Couldn’t save the video. Try again or use a different browser.'
      }finally{
        bar.hidden=true
        save.disabled=play.disabled=seek.disabled=false
      }
    }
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
