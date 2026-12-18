import {icon} from './icons.js'
export const $=selector=>document.querySelector(selector)
export const $$=selector=>[...document.querySelectorAll(selector)]
export const on=(selector,handler)=>{$(selector).onclick=handler}
export function renderIcons(root=document){
  root.querySelectorAll('[data-icon]').forEach(el=>{
    el.innerHTML=icon(el.dataset.icon)
    if(el.ariaLabel)el.title=el.ariaLabel
  })
}
let hideTimer
export function note(message,delay=3000){
  const n=$('#note')
  clearTimeout(hideTimer)
  n.textContent=message;n.hidden=false
  hideTimer=setTimeout(()=>n.hidden=true,delay)
}
export function busy(msg){
  $('#busy').hidden=!msg
  if(msg)$('#busy span').textContent=msg
}
export function panel(title,content,type=''){
  const dialog=$('#panel')
  $('#panelTitle').textContent=title
  dialog.className=type
  const body=$('#panelContent')
  body.onclick=null
  body.innerHTML=content
  renderIcons(body)
  body.querySelectorAll('[data-close]').forEach(b=>b.onclick=closePanel)
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
  return body
}
export const closePanel=()=>$('#panel').close()
export function row(id,name,label,description=''){
  return '<button id="'+id+'" class="menuRow">'+icon(name)+'<span>'+label+(description?'<small>'+description+'</small>':'')+'</span>'+icon('more')+'</button>'
}
export function pref(key,otherwise){
  try{return JSON.parse(localStorage.getItem('ocb.'+key))??otherwise}catch{return otherwise}
}
export function remember(key,value){
  try{
    const name='ocb.'+key
    if(value===undefined)localStorage.removeItem(name)
    else localStorage.setItem(name,JSON.stringify(value))
  }catch{}
}
export async function deliver(blob,filename,share=false){
  if(share){
    const file=new File([blob],filename,{type:blob.type})
    if(navigator.canShare?.({files:[file]})){
      try{await navigator.share({files:[file]});return}
      catch(e){if(e.name==='AbortError')return}
    }
  }
  const a=document.createElement('a'),url=URL.createObjectURL(blob)
  a.download=filename;a.href=url
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),90000)
}
