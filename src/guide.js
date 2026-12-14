import {$,note,panel} from './ui.js'
import {icon} from './icons.js'
import {rgb,clamp,TILE} from './paint.js'

const hasPaint=(data,j)=>data[j]+data[j+1]+data[j+2]<762

// Rebuild from saved pixels on open, then recount only changed tiles. Brush
// opacity varies by tool and pressure. Count visible marks, not color density.
export class GuideCoverage{
  constructor(paper,guide){
    this.paper=paper
    this.guide=guide
    this.total=new Uint32Array(guide.cells.length+1)
    this.painted=new Int32Array(this.total.length)
    this.marked=new Uint8Array(paper.labels.length)
    const {ink,labels}=paper
    for(let i=0;i<labels.length;i++){
      if(ink[i]<128&&labels[i]<this.total.length)this.total[labels[i]]++
    }
    this.update(Array.from({length:paper.labels.length/(TILE*TILE)},(_,i)=>i))
  }
  update(tiles){
    const {labels,ink,data,cols,w}=this.paper
    const {marked,painted}=this
    for(const tile of tiles){
      const start=((tile/cols|0)*w+tile%cols)*TILE
      for(let y=0;y<TILE;y++)for(let i=start+y*w,end=i+TILE;i<end;i++){
        const id=labels[i]
        if(ink[i]>=128||id>=painted.length)continue
        const j=4*i
        const value=Number(hasPaint(data,j))
        painted[id]+=value-marked[i]
        marked[i]=value
      }
    }
  }
  score(){
    const {cells,colors}=this.guide
    const remaining=new Array(colors.length+1).fill(0)
    let finished=0,area=0,paint=0
    const todo=cells.map(([number],i)=>{
      const size=this.total[i+1],used=this.painted[i+1]
      area+=size;paint+=used
      // Allow a small margin at the contours. Never fill the remaining paper.
      if(used>=.97*size){finished++;return false}
      remaining[number]++
      return true
    })
    const complete=finished===cells.length
    const percent=complete?100:paint?clamp(Math.round(100*paint/area),1,99):0
    return {remaining,todo,finished,complete,percent}
  }
  // Find a gap on a partly painted shape instead of repeatedly centering
  // the original number. Prefer the widest remaining run of clear paper.
  spot(id){
    const [,x,y,r]=this.guide.cells[id-1]
    if(!this.painted[id])return {x,y,r}
    const {w,labels,ink}=this.paper
    let best=0,at=0,run=0
    for(let i=0;i<labels.length;i++){
      if(labels[i]!==id||ink[i]>=128||this.marked[i]){run=0;continue}
      run=i%w?run+1:1
      if(run>best){best=run;at=i-(run>>1)}
    }
    return {x:at%w,y:Math.floor(at/w),r:Math.min(r,best/2)}
  }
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
  constructor(studio,scene,number,share){
    this.studio=studio
    this.scene=scene
    const {w,h,guide:{cells,colors}}=scene
    this.selected=Number.isInteger(number)&&colors[number-1]?number:0
    this.coverage=new GuideCoverage(studio.p,scene.guide)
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
      const body=panel(scene.title,'<img class="guideSample" alt="Finished illustration"><p>Tap a numbered swatch below the picture, then brush inside a matching shape. Lift to start another shape. Your color stays selected until you pick another. Find zooms to a spot that still needs paint.</p>','guideHelp')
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
    if(this.studio.pointer)return
    this.studio.callbacks.resumeGuide()
    this.selected=n
    $('#note').hidden=true
    this.refresh()
    const strip=$('#guideColors')
    if(strip.scrollWidth>strip.clientWidth)this.buttons[n-1].scrollIntoView({block:'nearest',inline:'nearest'})
  }
  get color(){
    return this.scene.guide.colors[this.selected-1]||'#a8aaa5'
  }
  hint(id){
    const number=this.scene.guide.cells[id-1]?.[0]
    if(number&&number!==this.selected)note('Tap color '+number+' below to paint here.',1700)
  }
  stroke(id,canceled){
    if(this.activeId)this.numbers[this.activeId-1].hidden=!this.state.todo[this.activeId-1]
    this.activeId=id
    if(id)this.numbers[id-1].hidden=true
    if(canceled)this.refresh()
  }
  // Clear stripes only where the brush has just passed. Keep the rest of
  // the picture still between pen-down and lift, without canvas readback.
  reveal({left,top,right,bottom}){
    if(!this.state.remaining[this.selected])return
    const {w,data}=this.studio.p,pixels=this.mask.data
    for(let y=top;y<bottom;y++){
      for(let j=4*(y*w+left),end=4*(y*w+right);j<end;j+=4){
        if(pixels[j+3]&&hasPaint(data,j))pixels[j+3]=0
      }
    }
    this.ctx.putImageData(this.mask,0,0,left,top,right-left,bottom-top)
  }
  find(){
    if(this.studio.pointer)return
    if(this.state.complete){this.share();return}
    if(!this.state.remaining[this.selected])return
    this.studio.callbacks.resumeGuide()
    const {guide:{cells},w,h}=this.scene
    const choices=cells.filter(([n],i)=>n===this.selected&&this.state.todo[i])
    const index=(choices.indexOf(this.found)+1)%choices.length
    this.found=choices[index]
    const {x,y,r}=this.coverage.spot(cells.indexOf(this.found)+1),studio=this.studio
    studio.zoom=clamp(48/(studio.fit*r),1.8,8)
    studio.dx=(w/2-x)*studio.fit*studio.zoom
    studio.dy=(h/2-y)*studio.fit*studio.zoom
    studio.layout()
  }
  refresh(tiles){
    const {guide,w}=this.scene
    const previous=this.state
    if(tiles)this.coverage.update(tiles)
    const {selected}=this
    const {todo,finished,remaining,percent,complete}=this.state=this.coverage.score()
    document.documentElement.style.setProperty('--pigment',this.color)
    const {cells,colors}=guide
    const text=$('.guideProgress')
    text.querySelector('b').textContent=complete?'Finished!':percent+'% painted'
    text.querySelector('small').textContent=complete?'Made by you':finished+' of '+cells.length+' areas'
    const find=$('#findArea')
    find.innerHTML=complete?icon('share')+'Save':icon('search')+'Find'
    find.disabled=!complete&&!remaining[selected]
    find.title=complete?'Save & share':find.disabled?'Pick an unfinished color':'Find an unpainted area'
    if(previous&&!previous.complete&&complete)note('Beautifully done!',2600)
    else if(previous?.remaining[selected]&&!remaining[selected])note('Color '+selected+' complete. Choose your next color.',1800)
    const color=colors[selected-1]
    this.buttons.forEach((button,i)=>{
      const n=i+1,count=remaining[n]
      button.setAttribute('aria-pressed',String(n===selected))
      button.classList.toggle('done',!count)
      button.innerHTML='<span>'+n+'</span>'+(count?'':icon('check'))
      button.ariaLabel=button.title='Color '+n+(count?', '+count+' left':', finished')
    })
    this.numbers.forEach((label,i)=>{
      label.hidden=!todo[i]
      label.classList.toggle('match',selected===cells[i][0])
    })
    if(!remaining[selected]){this.ctx.clearRect(0,0,w,w);return}
    this.labels.style.setProperty('--tone',color)
    this.labels.style.setProperty('--text',foreground(color))
    // A single transient mask, under the immutable ink and outside all
    // preview, replay and PNG rendering. Stripes stay visible on pale colors.
    const {labels}=this.studio.p
    const [r,g,b]=rgb(color)
    const ids=new Uint8Array(cells.length+1)
    cells.forEach(([n],i)=>{ids[i+1]=Number(n===selected&&todo[i])})
    const pixels=this.mask.data,marked=this.coverage.marked
    for(let i=0,j=0;i<labels.length;i++,j+=4){
      if(!ids[labels[i]]||marked[i]){pixels[j+3]=0;continue}
      const stripe=(i%w+Math.floor(i/w))%25<7
      pixels[j]=stripe?r*.72:r
      pixels[j+1]=stripe?g*.72:g
      pixels[j+2]=stripe?b*.72:b
      pixels[j+3]=stripe?120:58
    }
    this.ctx.putImageData(this.mask,0,0)
  }
}
