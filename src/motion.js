import {panel,closePanel,deliver} from './ui.js'
import {icon} from './icons.js'
import {effects,makePainting,motionSettings,canMask,shapeLimit} from './living-effects.js'
import {worldPages} from './world-pages.js'
import {makeScene} from './world-scenes.js'
import {makeActor} from './actors.js'
import {painted} from './farm.js'
import {makeLoop} from './video.js'

// Preview and export run the same renderer. No wall time, editor controls
// or temporary touch responses enter a saved video.
function player(title,width,height,choices,world=false){
  const body=panel(title,`
    <div class="motionPicks">${choices}</div>
    <div class="motionStage" style="--ratio:${width/height}">
      <canvas id="motionCanvas" width="${width}" height="${height}"></canvas>
      <span class="stageMessage" role="status">Preparing…</span>
    </div>
    <small id="motionHint"></small>
    <div class="cast" ${world?'':'hidden'}></div>
    <div class="motionBar">
      <button id="playMotion"></button>
      <div class="motionProgress" hidden><progress aria-label="Making animation"></progress><button id="cancelMotion">Cancel</button></div>
      <button id="shareMotion" aria-label="Share animation" hidden>${icon('share')}</button>
      <button id="saveMotion" class="primary">${icon('save')}Save animation</button>
    </div>
    <small id="motionStatus" role="status"></small>`,world?'motion worlds':'motion living')
  const dialog=body.closest('dialog'),get=s=>body.querySelector(s)
  const canvas=get('#motionCanvas'),c=canvas.getContext('2d',{alpha:false})
  const play=get('#playMotion'),save=get('#saveMotion'),share=get('#shareMotion')
  const message=get('.stageMessage'),status=get('#motionStatus'),progress=get('.motionProgress')
  const picks=get('.motionPicks'),cast=get('.cast'),hint=get('#motionHint')
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  let running=!still.matches,frame=0,elapsed=0,last=0,movie,encoding,file,disposed=false
  function live(){return !disposed&&dialog.open&&canvas.isConnected}
  function cleanup(){
    if(live())return
    disposed=true
    dialog.removeEventListener('close',cleanup)
    document.removeEventListener('visibilitychange',visibility)
    cancelAnimationFrame(frame)
    encoding?.abort()
    movie?.dispose()
    file=movie=null
    canvas.width=canvas.height=1
    if(canvas.isConnected)body.replaceChildren()
  }
  dialog.addEventListener('close',cleanup)
  function draw(){
    if(movie&&live())movie.draw(c,elapsed/6000,true)
  }
  function tick(now){
    if(!live())return cleanup()
    if(now-last>=30){
      if(last)elapsed=(elapsed+now-last)%6000
      last=now;draw()
    }
    frame=requestAnimationFrame(tick)
  }
  function visibility(){
    cancelAnimationFrame(frame);last=0
    play.disabled=save.disabled=!movie||!!encoding
    play.title=running?'Pause animation':'Play animation'
    play.innerHTML=running?icon('pause')+'Pause':icon('play')+'Play'
    canvas.style.pointerEvents=play.disabled?'none':''
    if(live()&&running&&!document.hidden&&!play.disabled)frame=requestAnimationFrame(tick)
  }
  document.addEventListener('visibilitychange',visibility)
  play.onclick=()=>{running=!running;visibility()}
  function changed(){
    file=null;share.hidden=true
    status.textContent=''
    draw()
  }
  function select(id){
    for(const b of picks.children)b.setAttribute('aria-pressed',String(b.value===id))
  }
  function show(next,text=''){
    movie?.dispose()
    movie=next
    elapsed=0
    message.hidden=!!movie
    message.textContent=text
    canvas.style.visibility=movie?'visible':'hidden'
    canvas.setAttribute('aria-label',movie?.name||text)
    visibility();changed()
  }
  get('#cancelMotion').onclick=()=>encoding?.abort()
  share.onclick=async()=>{
    try{await navigator.share({files:[file]})}
    catch(e){if(e.name!=='AbortError')status.textContent='Couldn’t share. Tap Save animation to download the video.'}
  }
  save.onclick=async()=>{
    if(!movie||encoding)return
    const job=encoding=new AbortController()
    picks.inert=cast.inert=true
    visibility()
    try{
      if(!file){
        const bar=get('progress')
        bar.value=0;progress.hidden=false
        save.hidden=true
        status.textContent='Making a six-second loop. Keep this window open.'
        const blob=await makeLoop(width,height,movie.draw,job.signal,n=>{bar.value=n})
        if(!live()||job.signal.aborted)return
        const ext=blob.type==='video/mp4'?'mp4':'webm'
        file=new File([blob],movie.name+' — Animation.'+ext,{type:blob.type})
        if(navigator.share&&navigator.canShare?.({files:[file]}))share.hidden=false
      }
      await deliver(file,file.name)
      status.textContent='Video ready · 6 seconds · '+(file.type==='video/mp4'?'MP4':'WebM')
    }catch{
      status.textContent=job.signal.aborted?'Canceled.':'Couldn’t save this animation. Try again or use a different browser.'
    }finally{
      encoding=null
      if(live()){
        picks.inert=cast.inert=false
        progress.hidden=true;save.hidden=false
        visibility()
      }
    }
  }
  return {canvas,hint,cast,show,select,changed,live,choices:picks.children,
    enabled:()=>live()&&!encoding,playing:()=>running}
}

export function livingPainting(studio,title,original,update){
  const snapshot=studio.render(960),picture=makePainting(snapshot,studio.p)
  const buttons=effects.map(([id,label,symbol])=>'<button data-motion="'+id+'" value="'+id+'">'+icon(symbol)+label+'</button>').join('')
  const ui=player('Living Painting',snapshot.width,snapshot.height,buttons)
  const shapes=document.createElement('button')
  shapes.id='motionShapes'
  ui.hint.after(shapes)
  let settings,selecting=!!original?.regions
  function change(value,persist=true){
    if(!ui.enabled())return
    settings=motionSettings(value)
    ui.select(settings.effect)
    const count=settings.regions?.length||0
    shapes.hidden=!studio.p.labels||!canMask(settings.effect)
    shapes.setAttribute('aria-pressed',String(selecting))
    shapes.innerHTML=icon(selecting?'close':'pin')+(selecting?'Use whole page':'Choose shapes')
    ui.hint.textContent=selecting?
      (count?count+' selected. Tap a shape to add or remove it.':'Tap inside the '+(settings.effect==='waves'?'water':'sky')+' to limit the effect.') :
      effects.find(([id])=>id===settings.effect)[3]
    ui.changed()
    if(persist)update(settings)
  }
  shapes.onclick=()=>{
    if(!ui.enabled())return
    selecting=!selecting
    change({...settings,regions:undefined},!selecting)
  }
  for(const [i,b] of [...ui.choices].entries()){
    b.onclick=()=>{
      if(!ui.enabled()||settings.effect===b.value)return
      selecting=false
      change({effect:b.value,x:.5,y:effects[i][4]})
    }
  }
  const canvas=ui.canvas
  canvas.tabIndex=0
  canvas.setAttribute('aria-describedby','motionHint')
  function place(e){
    const r=canvas.getBoundingClientRect()
    const x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height
    if(!selecting)return change({effect:settings.effect,x,y})
    const id=studio.p.region({x:x*studio.p.w,y:y*studio.p.h})
    if(!id){ui.hint.textContent='Tap just inside the outline.';return}
    const ids=new Set(settings.regions)
    if(ids.has(id))ids.delete(id)
    else if(ids.size===shapeLimit){ui.hint.textContent='Remove a shape before adding another.';return}
    else ids.add(id)
    change({...settings,x,regions:[...ids]})
  }
  canvas.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0||!ui.enabled())return
    canvas.setPointerCapture(e.pointerId)
    place(e)
  }
  canvas.onpointermove=e=>{if(!selecting&&canvas.hasPointerCapture(e.pointerId))place(e)}
  canvas.onkeydown=e=>{
    const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    if(!step)return
    e.preventDefault()
    change({...settings,x:settings.x+step[0]*.04,y:settings.y+step[1]*.04})
  }
  change(original||{effect:effects[0][0],x:.5,y:effects[0][4]},false)
  ui.show({name:title,draw:(c,t)=>picture.draw(c,t,settings),dispose:picture.dispose})
}

export function showWorlds(works,available,open,kind='garden'){
  const choices=worldPages.filter(s=>!s.actor).map(s=>'<button data-world="'+s.world+'" value="'+s.world+'">'+s.group+'</button>')
  const ui=player('Worlds',960,600,choices.join(''),true)
  const {canvas,cast}=ui
  let generation=0
  async function visit(key){
    if(!ui.enabled())return
    const request=++generation,actors=[],spots=[]
    const pages=worldPages.filter(p=>p.world===key)
    const saved=pages.map(page=>works.find(work=>work.scene.id===page.id))
    const current=()=>ui.live()&&generation===request
    const release=()=>actors.forEach(actor=>actor.dispose())
    ui.select(key)
    ui.show(null,'Opening '+pages[0].group+'…')
    cast.replaceChildren();ui.hint.textContent=''
    canvas.onclick=null
    function paint(i){
      if(!current()||!ui.enabled())return
      closePanel();open(pages[i],saved[i])
    }
    let stage
    try{
      // Rebuild one picture at a time. Only cropped moving parts stay in memory.
      for(const [i,page] of pages.entries()){
        const source=await painted(saved[i],page,available)
        try{
          if(!current()){release();return}
          actors.push(makeActor(key,i,source))
        }finally{if(source)source.width=source.height=1}
      }
      stage=makeScene(key)
    }catch{
      release()
      if(current())ui.show(null,'Couldn’t open this world. Tap its name to try again.')
      return
    }
    ui.hint.textContent='Tap a '+({garden:'butterfly',reef:'fish',sky:'balloon'})[key]+' to color it. Tap the scenery to play.'
    for(const [i,page] of pages.entries()){
      const b=document.createElement('button')
      b.dataset.actor=page.id
      b.innerHTML='<canvas width="100" height="100" aria-hidden="true"></canvas><span>'+page.title+
        '<small>'+(saved[i]?'Continue':'Color in')+'</small></span>'
      const preview=b.querySelector('canvas').getContext('2d')
      preview.imageSmoothingQuality='high'
      actors[i].draw(preview,50,50,103)
      b.onclick=()=>paint(i)
      cast.append(b)
    }
    let touch
    canvas.onclick=e=>{
      const box=canvas.getBoundingClientRect()
      const x=(e.clientX-box.left)*960/box.width,y=(e.clientY-box.top)*600/box.height
      const hit=spots.findIndex(p=>Math.hypot(x-p.x,y-p.y)<p.size*.51)
      if(hit!==-1)return paint(hit)
      if(ui.playing())touch={x,y,start:performance.now()}
    }
    ui.show({
      name:pages[0].group,
      draw(c,phase,preview){
        c.imageSmoothingQuality='high'
        const age=touch&&preview?(performance.now()-touch.start)/1000:1
        stage.draw(c,phase,(i,x,y,size,...pose)=>{
          if(preview)spots[i]={x,y,size}
          actors[i].draw(c,x,y,size,...pose)
        },age<1?{x:touch.x,y:touch.y,age}:null)
      },
      dispose(){stage.dispose();release()}
    })
  }
  for(const b of ui.choices)b.onclick=()=>visit(b.value)
  visit(kind)
}
