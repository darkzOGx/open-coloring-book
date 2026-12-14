import {$,note,panel} from './ui.js'
import {icon} from './icons.js'
import {rgb,clamp} from './paint.js'

// Always derive the score from the editable layer. A single fill is atomic,
// so a sample at the number also works after undo, restart and .ocb import.
export function progress(paper,{cells,colors},selected=1){
  const remaining=new Array(colors.length+1).fill(0)
  const todo=cells.map(([number,x,y])=>{
    if(paper.color({x,y})===colors[number-1])return false
    remaining[number]++
    return true
  })
  const filled=cells.length-remaining.reduce((a,b)=>a+b,0)
  if(!remaining[selected]){
    const next=remaining.findIndex((count,i)=>count&&i>selected)
    selected=next>0?next:Math.max(0,remaining.findIndex(Boolean))
  }
  const percent=filled===cells.length?100:filled?clamp(Math.round(100*filled/cells.length),1,99):0
  return {remaining,todo,filled,selected,percent}
}

function foreground(color){
  const [r,g,b]=rgb(color).map(v=>v<=10?v/3294.6:((v/255+.055)/1.055)**2.4)
  return .2126*r+.7152*g+.0722*b>.179?'#14211f':'#fff'
}

// A restored backup can be opened offline without the thumbnail cache.
// Render its key from the same labels as the paint surface, including accents.
function reference(studio,{guide:{cells,colors},w,h},layer,mask){
  const {labels}=studio.p
  const pigments=colors.map(rgb)
  const table=[null,...cells.map(([n])=>pigments[n-1]),...pigments]
  for(let i=0,j=0;i<labels.length;i++,j+=4){
    const color=table[labels[i]]
    mask.data[j]=color[0];mask.data[j+1]=color[1];mask.data[j+2]=color[2];mask.data[j+3]=255
  }
  layer.getContext('2d').putImageData(mask,0,0)
  const preview=document.createElement('canvas')
  preview.width=w/2;preview.height=h/2
  const ctx=preview.getContext('2d')
  ctx.scale(.5,.5)
  ctx.drawImage(layer,0,0);ctx.drawImage(studio.ink,0,0)
  try{return preview.toDataURL('image/jpeg',.93)}
  finally{preview.width=preview.height=1}
}

export class ColorGuide{
  constructor(studio,scene,number,paint,share){
    this.studio=studio
    this.scene=scene
    const {w,h,guide:{cells,colors}}=scene
    this.selected=Number.isInteger(number)&&colors[number-1]?number:1
    this.paint=paint
    this.share=share
    this.layer=document.createElement('canvas')
    this.layer.width=w;this.layer.height=h
    this.layer.className='guideOverlay'
    this.layer.setAttribute('aria-hidden','true')
    studio.sheet.insertBefore(this.layer,studio.ink)
    this.ctx=this.layer.getContext('2d')
    this.mask=this.ctx.createImageData(w,h)
    this.labels=document.createElement('div')
    this.labels.className='guideNumbers'
    this.labels.setAttribute('aria-hidden','true')
    studio.sheet.append(this.labels)
    this.numbers=cells.map(([n,x,y,r])=>{
      const label=document.createElement('span')
      label.style.left=(x+.5)*100/w+'%'
      label.style.top=(y+.5)*100/h+'%'
      label.style.setProperty('--diameter',Math.min(56,r*1.65)*100/w+'cqw')
      label.textContent=n
      this.labels.append(label)
      return label
    })
    const sample=reference(studio,scene,this.layer,this.mask)
    $('#reference img').src=sample
    $('#reference').onclick=()=>{
      const body=panel(scene.title,'<img class="guideSample" alt="Finished illustration"><p>Tap a color, then tap its striped areas to fill them. Tap a different number on the picture to select its color. Use Find to zoom to a remaining area.</p>','guideHelp')
      body.querySelector('img').src=sample
    }
    const root=$('#guideColors')
    root.replaceChildren()
    this.buttons=colors.map((color,i)=>{
      const btn=document.createElement('button')
      btn.dataset.number=i+1
      btn.style.setProperty('--tone',color)
      btn.style.color=foreground(color)
      btn.onclick=()=>this.select(i+1)
      root.append(btn)
      return btn
    })
    $('#findArea').onclick=()=>this.find()
    this.refresh()
  }
  dispose(){
    this.layer.remove();this.labels.remove()
    this.layer.width=this.layer.height=1
    $('#guideColors').replaceChildren()
    $('#reference').onclick=$('#findArea').onclick=null
  }
  select(n){
    if(this.studio.pointer||!this.state.remaining[n])return
    this.studio.callbacks.resumeGuide()
    this.selected=n
    this.refresh()
  }
  tap(point){
    const paper=this.studio.p,id=paper.region(point)
    if(!id||!this.state.todo[id-1])return
    const {cells,colors}=this.scene.guide
    const [n]=cells[id-1]
    if(n!==this.selected){this.select(n);return}
    if(!paper.begin(point,{tool:'fill',color:colors[n-1],locked:true}))return
    const ids=paper.finish()
    this.studio.draw()
    this.paint(ids)
    if(!this.selected)this.studio.setZoom(1)
  }
  find(){
    if(this.studio.pointer)return
    if(!this.selected){this.share();return}
    this.studio.callbacks.resumeGuide()
    const {guide:{cells},w,h}=this.scene
    const choices=cells.filter(([n],i)=>n===this.selected&&this.state.todo[i])
    const index=(choices.indexOf(this.found)+1)%choices.length
    this.found=choices[index]
    const [,x,y,r]=this.found,studio=this.studio
    studio.zoom=clamp(48/(studio.fit*r),1.8,8)
    studio.dx=(w/2-x)*studio.fit*studio.zoom
    studio.dy=(h/2-y)*studio.fit*studio.zoom
    studio.layout()
  }
  refresh(){
    const {guide,w}=this.scene
    const previous=this.state
    const state=this.state=progress(this.studio.p,guide,this.selected)
    const {selected,todo,filled,remaining,percent}=state
    this.selected=selected
    const {cells,colors}=guide
    const text=$('.guideProgress')
    text.querySelector('b').textContent=selected?percent+'% painted':'Finished!'
    text.querySelector('small').textContent=selected?filled+' of '+cells.length+' areas':'Made by you'
    $('#findArea').innerHTML=selected?icon('search')+'Find':icon('share')+'Save'
    $('#findArea').title=selected?'Find an unpainted area':'Save & share'
    if(previous?.selected&&!selected)note('Beautifully done!',2600)
    const color=colors[selected-1]
    this.buttons.forEach((button,i)=>{
      const n=i+1,count=remaining[n]
      button.setAttribute('aria-pressed',String(n===selected))
      button.disabled=!count
      button.innerHTML=count?'<span>'+n+'</span>':icon('check')
      button.ariaLabel=button.title='Color '+n+(count?', '+count+' left':', finished')
    })
    const strip=$('#guideColors')
    if(selected&&previous?.selected!==selected&&strip.scrollWidth>strip.clientWidth){
      this.buttons[selected-1].scrollIntoView({block:'nearest',inline:'nearest'})
    }
    this.numbers.forEach((label,i)=>{
      label.hidden=!todo[i]
      label.classList.toggle('match',selected===cells[i][0])
    })
    if(!selected){this.ctx.clearRect(0,0,w,w);return}
    this.labels.style.setProperty('--tone',color)
    this.labels.style.setProperty('--text',foreground(color))
    // A single transient mask, under the immutable ink and outside all
    // preview, replay and PNG rendering. Stripes stay visible on pale colors.
    const {labels}=this.studio.p
    const [r,g,b]=rgb(color)
    const ids=new Uint8Array(cells.length+1)
    cells.forEach(([n],i)=>{ids[i+1]=Number(n===selected&&todo[i])})
    const pixels=this.mask.data
    for(let i=0,j=0;i<labels.length;i++,j+=4){
      if(!ids[labels[i]]){pixels[j+3]=0;continue}
      const stripe=(i%w+Math.floor(i/w))%25<7
      pixels[j]=stripe?r*.72:r
      pixels[j+1]=stripe?g*.72:g
      pixels[j+2]=stripe?b*.72:b
      pixels[j+3]=stripe?120:58
    }
    this.ctx.putImageData(this.mask,0,0)
  }
}
