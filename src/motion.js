import {panel,closePanel,deliver,pref,remember} from './ui.js'
import {icon} from './icons.js'
import {effects,makePainting,motionSettings,canMask,shapeLimit} from './living-effects.js'
import {worldPages} from './world-pages.js'
import {makeScene} from './world-scenes.js'
import {makeActor} from './actors.js'
import {painted} from './farm.js'
import {makeLoop,loopDuration} from './video.js'
import {bindPresets} from './motion-presets.js'

// Preview and export run the same renderer. No wall time, editor controls
// or temporary touch responses enter a saved video.
export function player(title,width,height,choices,mode='living'){
  const gallery=mode==='gallery'
  const body=panel(title,`
    <div class="motionPicks">${choices}</div>
    <div class="motionStage" style="--ratio:${width/height}">
      <canvas id="motionCanvas" width="${width}" height="${height}"></canvas>
      <span class="stageMessage" role="status">Preparing…</span>
    </div>
    <small id="motionHint"></small>
    <div class="cast" ${mode==='living'?'hidden':''}></div>
    <div class="motionTools">
      ${gallery?'<button id="editMotion">'+icon('pencil')+'Edit animation</button>':`
        <label>Speed <select id="motionSpeed" aria-label="Loop speed">
          <option value="0.5">0.5× · 12s</option>
          <option value="1" selected>1× · 6s</option>
          <option value="2">2× · 3s</option>
        </select></label>
        <button id="saveToGallery" aria-pressed="false"></button>
        ${mode==='living'?'<button id="motionPresets">'+icon('recipe')+'Presets</button>':''}`}
    </div>
    <div class="motionBar">
      <button id="playMotion"></button>
      <div class="motionProgress" hidden><progress aria-label="Making animation"></progress><button id="cancelMotion">Cancel</button></div>
      <button id="shareMotion" aria-label="Share animation" hidden>${icon('share')}</button>
      <button id="saveMotion" class="primary">${icon('save')}Save animation</button>
    </div>
    <small id="motionStatus" role="status"></small>`,'motion '+mode)
  const dialog=body.closest('dialog'),get=s=>body.querySelector(s)
  const canvas=get('#motionCanvas'),c=canvas.getContext('2d',{alpha:false})
  const play=get('#playMotion'),save=get('#saveMotion'),share=get('#shareMotion')
  const message=get('.stageMessage'),status=get('#motionStatus'),progress=get('.motionProgress')
  const picks=get('.motionPicks'),cast=get('.cast'),hint=get('#motionHint')
  const tools=get('.motionTools'),speed=get('#motionSpeed'),pin=get('#saveToGallery')
  const lifetime=new AbortController()
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  let running=!still.matches,frame=0,phase=0,last=0,movie,encoding,file,disposed=false
  let rate=1
  function configure(value=1,listed=false){
    rate=value
    if(gallery)return
    speed.value=String(rate)
    if(pin.title&&pin.getAttribute('aria-pressed')===String(listed))return
    pin.setAttribute('aria-pressed',String(listed))
    pin.innerHTML=listed?icon('check')+'In gallery':icon('plus')+'Save to gallery'
    pin.title=listed?'Remove from gallery':'Save to gallery'
  }
  function live(){return !disposed&&dialog.open&&canvas.isConnected}
  function cleanup(){
    if(live())return
    disposed=true
    lifetime.abort()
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
    if(movie&&live())movie.draw(c,phase,true)
  }
  function tick(now){
    if(!live())return cleanup()
    if(now-last>=30){
      if(last)phase=(phase+(now-last)/loopDuration(rate))%1
      last=now;draw()
    }
    frame=requestAnimationFrame(tick)
  }
  function visibility(){
    cancelAnimationFrame(frame);last=0
    play.disabled=save.disabled=!movie||!!encoding
    tools.inert=play.disabled
    play.title=running?'Pause animation':'Play animation'
    play.innerHTML=running?icon('pause')+'Pause':icon('play')+'Play'
    canvas.style.pointerEvents=play.disabled?'none':''
    if(live()&&running&&!document.hidden&&!play.disabled&&!get('#presetPicker'))frame=requestAnimationFrame(tick)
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
    phase=0
    if(next?.width&&(canvas.width!==next.width||canvas.height!==next.height)){
      canvas.width=next.width;canvas.height=next.height
      canvas.parentElement.style.setProperty('--ratio',String(canvas.width/canvas.height))
    }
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
    const seconds=loopDuration(rate)/1000
    picks.inert=cast.inert=true
    visibility()
    try{
      if(!file){
        const bar=get('progress')
        bar.value=0;progress.hidden=false
        save.hidden=true
        status.textContent='Making a '+seconds+'-second loop. Keep this window open.'
        const blob=await makeLoop(canvas.width,canvas.height,movie.draw,job.signal,n=>{bar.value=n},rate)
        if(!live()||job.signal.aborted)return
        const ext=blob.type==='video/mp4'?'mp4':'webm'
        file=new File([blob],movie.name+' — Animation.'+ext,{type:blob.type})
        if(navigator.share&&navigator.canShare?.({files:[file]}))share.hidden=false
      }
      await deliver(file,file.name)
      status.textContent='Video ready · '+seconds+' seconds · '+(file.type==='video/mp4'?'MP4':'WebM')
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
  return {canvas,hint,cast,show,select,changed,live,choices:picks.children,get,tools,speed,pin,status,configure,visibility,signal:lifetime.signal,
    enabled:()=>live()&&!encoding,playing:()=>running}
}

export function livingPainting(studio,title,original,update){
  const snapshot=studio.render(960),picture=makePainting(snapshot,studio.p)
  const buttons=effects.map(([id,label,symbol])=>'<button data-motion="'+id+'" value="'+id+'">'+icon(symbol)+label+'</button>').join('')
  const ui=player('Living Painting',snapshot.width,snapshot.height,buttons)
  const shapes=document.createElement('button')
  shapes.id='motionShapes'
  ui.tools.append(shapes)
  let settings,selecting=!!original?.regions
  function change(value,persist=true){
    if(!ui.enabled())return
    settings=motionSettings(value)
    ui.select(settings.effect)
    ui.configure(settings.speed,settings.listed!==false)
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
  ui.speed.onchange=()=>change({...settings,speed:Number(ui.speed.value)})
  ui.pin.onclick=async()=>{
    if(!ui.enabled())return
    const listed=settings.listed===false
    change({...settings,listed},false)
    const good=await update(settings,true)
    if(ui.live()&&listed===(settings.listed!==false))ui.status.textContent=good?
      (listed?'Saved in My work → Animated gallery.':'Removed from gallery. Your painting is still in My work.') :
      'Couldn’t save the change. Close this window to retry.'
  }
  bindPresets(ui.get('#motionPresets'),()=>settings,value=>{
    if(!ui.enabled())return
    selecting=false
    change({...value,listed:settings.listed})
  },ui.visibility)
  shapes.onclick=()=>{
    if(!ui.enabled())return
    selecting=!selecting
    change({...settings,regions:undefined},!selecting)
  }
  for(const [i,b] of [...ui.choices].entries()){
    b.onclick=()=>{
      if(!ui.enabled()||settings.effect===b.value)return
      selecting=false
      change({effect:b.value,x:.5,y:effects[i][4],speed:settings.speed,listed:settings.listed})
    }
  }
  const canvas=ui.canvas
  canvas.tabIndex=0
  canvas.setAttribute('aria-describedby','motionHint')
  function place(e){
    const r=canvas.getBoundingClientRect()
    const x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height
    if(!selecting)return change({...settings,x,y})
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
  change(original||{effect:effects[0][0],x:.5,y:effects[0][4],listed:false},false)
  ui.show({name:title,draw:(c,t)=>picture.draw(c,t,settings),dispose:picture.dispose})
}

export const stages=worldPages.filter(s=>!s.actor)
export function savedWorlds(){
  const loops=pref('worldLoops',{})
  return Object.fromEntries(stages.filter(p=>[.5,1,2].includes(loops?.[p.world])).map(p=>[p.world,loops[p.world]]))
}

// Gallery playback and Worlds use the same live cast, including the latest
// saved colors. Rebuild one picture at a time, keeping only moving parts.
export async function worldMovie(key,works,available,current){
  const pages=worldPages.filter(p=>p.world===key)
  const saved=pages.map(page=>works.find(work=>work.scene.id===page.id))
  const actors=[],spots=[]
  let stage,touch
  function dispose(){
    stage?.dispose()
    for(const actor of actors)actor.dispose()
  }
  try{
    for(const [i,page] of pages.entries()){
      const source=await painted(saved[i],page,available)
      try{
        if(!current()){dispose();return}
        actors.push(makeActor(key,i,source))
      }finally{if(source)source.width=source.height=1}
    }
    stage=makeScene(key)
  }catch(e){dispose();throw e}
  return {
    name:pages[0].group,width:960,height:600,pages,saved,actors,spots,
    ripple(x,y){touch={x,y,start:performance.now()}},
    draw(c,phase,preview){
      c.imageSmoothingQuality='high'
      const age=touch&&preview?(performance.now()-touch.start)/1000:1
      stage.draw(c,phase,(i,x,y,size,...pose)=>{
        if(preview)spots[i]={x,y,size}
        actors[i].draw(c,x,y,size,...pose)
      },age<1?{x:touch.x,y:touch.y,age}:null)
    },
    dispose
  }
}

export function showWorlds(works,available,open,kind='garden'){
  const choices=stages.map(s=>'<button data-world="'+s.world+'" value="'+s.world+'">'+s.group+'</button>')
  const ui=player('Worlds',960,600,choices.join(''),'worlds')
  const {canvas,cast}=ui
  const speeds=savedWorlds()
  let generation=0
  async function visit(key){
    if(!ui.enabled())return
    const request=++generation
    const current=()=>ui.live()&&generation===request
    ui.select(key)
    ui.show(null,'Opening '+stages.find(s=>s.world===key).group+'…')
    cast.replaceChildren();ui.hint.textContent=''
    canvas.onclick=null
    function storeWorld(listed){
      const all=savedWorlds()
      if(listed)all[key]=speeds[key]
      else delete all[key]
      remember('worldLoops',all)
      const actual=savedWorlds()[key]
      ui.configure(speeds[key],!!actual)
      if(actual!==all[key])ui.status.textContent='Couldn’t save this change. Check device storage.'
      else ui.status.textContent=listed?'Saved in My work → Animated gallery.':'Removed from gallery. Your artwork is unchanged.'
    }
    speeds[key]??=1
    ui.configure(speeds[key],!!savedWorlds()[key])
    ui.speed.onchange=()=>{
      if(!current()||!ui.enabled())return
      speeds[key]=Number(ui.speed.value)
      ui.changed()
      if(savedWorlds()[key])storeWorld(true)
      else ui.configure(speeds[key])
    }
    ui.pin.onclick=()=>{if(current()&&ui.enabled())storeWorld(!savedWorlds()[key])}
    let movie
    try{movie=await worldMovie(key,works,available,current)}
    catch{
      if(current())ui.show(null,'Couldn’t open this world. Tap its name to try again.')
      return
    }
    if(!current()){movie?.dispose();return}
    const {pages,saved,actors,spots}=movie
    function paint(i){
      if(!current()||!ui.enabled())return
      closePanel();open(pages[i],saved[i])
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
    canvas.onclick=e=>{
      const box=canvas.getBoundingClientRect()
      const x=(e.clientX-box.left)*960/box.width,y=(e.clientY-box.top)*600/box.height
      const hit=spots.findIndex(p=>Math.hypot(x-p.x,y-p.y)<p.size*.51)
      if(hit!==-1)return paint(hit)
      if(ui.playing())movie.ripple(x,y)
    }
    ui.show(movie)
  }
  for(const b of ui.choices)b.onclick=()=>visit(b.value)
  visit(kind)
}
