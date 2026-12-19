import {panel,closePanel,on} from './ui.js'
import {icon} from './icons.js'
import {player,savedWorlds,stages,worldMovie} from './motion.js'
import {effects,motionSettings} from './living-effects.js'
import {galleryArt} from './gallery-art.js'
import {loopDuration} from './video.js'
import {makeActor} from './actors.js'

// Entries point to the latest editable artwork. No duplicate video or
// painting is stored. This also picks up settings saved in version 2.0.
export function showGallery(works,available,find,edit,worlds){
  const entries=[]
  for(const work of works){
    const settings=motionSettings(work.view?.motion)
    if(!settings||settings.listed===false)continue
    const [,label,symbol]=effects.find(([id])=>id===settings.effect)
    entries.push({work,settings,title:work.scene.title,label,symbol,speed:settings.speed||1})
  }
  const loops=savedWorlds()
  for(const {world,group} of stages){
    if(loops[world])entries.push({world,title:group,label:'Worlds',symbol:'butterfly',speed:loops[world]})
  }
  if(!entries.length){
    panel('Animated gallery',`
      <div class="galleryStart">
        ${icon('butterfly')}
        <h3>Give your paintings a little motion</h3>
        <p>Open a painting and choose <b>Save &amp; share → Living Painting</b>. Tap <b>Save to gallery</b> to keep it here. You can save a world here too.</p>
        <div class="choices"><button id="galleryWorlds">Explore Worlds</button>
          ${works.length?'<button class="primary" id="galleryLatest">Animate latest</button>':''}</div>
      </div>`)
    on('#galleryWorlds',()=>worlds())
    if(works.length)on('#galleryLatest',()=>{closePanel();edit(works[0])})
    return
  }
  const ui=player('Animated gallery',960,720,`
    <button id="prevMotion" aria-label="Previous animation">${icon('more')}</button>
    <div class="galleryHeading" aria-live="polite"><b></b><small></small></div>
    <button id="nextMotion" aria-label="Next animation">${icon('more')}</button>`,'gallery')
  const {get,cast}=ui,prev=get('#prevMotion'),next=get('#nextMotion')
  prev.hidden=next.hidden=cast.hidden=entries.length===1
  cast.setAttribute('aria-label','Saved animations')
  let index=0,loading
  ui.signal.addEventListener('abort',()=>loading?.abort())
  const choose=async i=>{
    if(!ui.enabled())return
    loading?.abort()
    loading=new AbortController()
    const {signal}=loading,current=()=>ui.live()&&!signal.aborted
    index=(i+entries.length)%entries.length
    const {title,work,world,settings,label,speed}=entries[index]
    for(const [j,b] of [...cast.children].entries())b.setAttribute('aria-pressed',String(j===index))
    cast.children[index]?.scrollIntoView({inline:'nearest',block:'nearest'})
    get('.galleryHeading b').textContent=title
    get('.galleryHeading small').textContent=(index+1)+' of '+entries.length+' · '+label+' · '+speed+'× · '+loopDuration(speed)/1000+'s'
    ui.configure(speed)
    ui.show(null,'Opening animation…')
    const button=get('#editMotion')
    button.innerHTML=icon(world?'butterfly':'pencil')+(world?'Open world':'Edit animation')
    button.onclick=()=>{
      if(!ui.enabled())return
      closePanel()
      if(world)worlds(world)
      else edit(work)
    }
    try{
      let movie
      if(world)movie=await worldMovie(world,works,available,current)
      else{
        const page=await galleryArt(work,find(work.scene.id),signal)
        movie={...page,name:title,draw:(c,t)=>page.draw(c,t,settings)}
      }
      if(!current()){movie?.dispose();return}
      ui.show(movie)
    }catch{
      if(current())ui.show(null,'Couldn’t load this animation. Reopen the gallery to try again.')
    }
  }
  prev.onclick=()=>choose(index-1)
  next.onclick=()=>choose(index+1)
  for(const [i,{work,title,symbol,label,world}] of entries.entries()){
    const b=document.createElement('button')
    b.dataset.animation=String(i)
    b.setAttribute('aria-label',title+' · '+label)
    b.innerHTML='<i>'+icon(symbol)+'</i><span></span>'
    b.querySelector('span').textContent=title
    if(world){
      b.dataset.landscape=world
      const mini=document.createElement('canvas'),actor=makeActor(world,0)
      mini.width=144;mini.height=100
      mini.setAttribute('aria-hidden','true')
      const c=mini.getContext('2d')
      c.imageSmoothingQuality='high'
      try{actor.draw(c,72,50,100)}finally{actor.dispose()}
      b.firstElementChild.replaceWith(mini)
    }
    if(work?.preview){
      const img=new Image()
      img.loading='lazy';img.alt='';img.src=work.preview
      b.firstElementChild.replaceWith(img)
    }
    b.onclick=()=>choose(i)
    cast.append(b)
  }
  choose(0)
}
