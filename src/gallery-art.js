import {loadPainting,makePaper,savedSource,withGuide} from './storage.js'
import {previousGuides} from './guide-history.js'
import {makeInkImage,renderPage} from './studio.js'
import {makePainting} from './living-effects.js'

// A layered Expert drawing can require several full-size buffers. Finish
// the current read before starting another, skipping superseded selections.
let pending=Promise.resolve()
export function galleryArt(work,current,signal){
  const result=pending.then(()=>rebuild(work,current,signal))
  pending=result.then(()=>{},()=>{})
  return result
}

async function rebuild(work,current,signal){
  signal.throwIfAborted()
  const scene=withGuide(work.scene,current,previousGuides)
  const source=await savedSource(scene)
  signal.throwIfAborted()
  const p=await makePaper(current.original?{...scene,guide:null}:scene,source)
  signal.throwIfAborted()
  await loadPainting(work,p)
  signal.throwIfAborted()
  const {w,h,ink,labels}=p,data=p.stack?.flatten()||p.data
  const color=document.createElement('canvas'),lines=document.createElement('canvas')
  try{
    color.width=w;color.height=h
    color.getContext('2d',{alpha:false}).putImageData(new ImageData(data,w,h),0,0)
    if(ink){
      lines.width=w;lines.height=h
      lines.getContext('2d').putImageData(makeInkImage({w,h,ink,data},work.view?.softInk),0,0)
    }
    const page=renderPage(p,color,lines,960,work.view?.finish)
    // Retain only the pixel map needed for shape masks, never the layers.
    return {width:page.width,height:page.height,...makePainting(page,{w,h,ink,labels})}
  }finally{
    color.width=color.height=lines.width=lines.height=1
  }
}
