import {$,$$,busy,closePanel,deliver,note,on,panel,pref,remember,renderIcons,row} from './ui.js'
import {icon,toolButtons,toolNames} from './icons.js'
import {palettes} from './palettes.js'
import {customPalette,palettePicker} from './custom-palettes.js'
import {recipePicker} from './recipes.js'
import {Detail} from './detail.js'
import {openShapeHistory} from './shape-history.js'
import {Studio} from './studio.js'
import {livingPainting} from './motion.js'
import {motionSettings} from './living-effects.js'
import {bookMenu,offerBook} from './book-menu.js'
import {finishName,finishPicker} from './finishes.js'
import {layerPicker,layerSize} from './layers.js'
import {chooseLinks,linkLimit} from './linked.js'
import {openMagic} from './magic.js'
import {load as loadUploads} from './uploads.js'
import {lightingPicker,lightingSettings,showLighting} from './lighting.js'
import {gradientPicker,normalizedGradient,gradientCSS,reverseStops} from './gradients.js'
import {bindSwatches,shadesOf,chooseColor} from './shades.js'
import {chooseMarker,markerButton,plainMarker} from './effects.js'
import {beginRecording,recordStep,watchPainting,canRefresh,refreshCopy} from './extras.js'
import {init,listWorks,loadSource,makePaper,loadPainting,checkpoint,fresh,savePreview,makeBackup,unpackBackup,withGuide} from './storage.js'
import {available,catalog,favorite,findScene,hideLibrary,initLibrary,libraryPosition,showLibrary,worlds,startBook,toggleFavorite,reloadFavorites} from './library.js'
import {watchUpdates} from './updates.js'
import {clamp,TILE} from './paint.js'
import {ColorGuide} from './guide.js'
import {previousGuides} from './guide-history.js'
import {Reference} from './pair.js'
import {materialSettings,materialButton,chooseMaterial} from './materials.js'

renderIcons()
$('#tools').innerHTML=toolButtons()
const settings={side:'left',pen:'auto',seenPen:false,palette:0,color:'#e44760',end:'#f7c566',recent:[],
  ...pref('settings',{})}
settings.intensity=Number.isInteger(settings.intensity)?clamp(settings.intensity,0,100):30
Object.assign(settings,normalizedGradient(settings))
settings.sizes={marker:38,pencil:22,wash:66,blend:58,eraser:42,...settings.sizes}
// Existing installations used Marker size for gradient dots.
settings.sizes.gradient??=settings.sizes.marker
const persist=()=>remember('settings',settings)
let tool='marker',previous=tool,locked=true,gradient=false,session=null
let pinning=false,pinned=0
let marker=plainMarker
let previewTimer,saveTimer,boundaryTime=-2000
const isBusy=()=>!$('#busy').hidden||$('#panel').open
const brushSize=(id=tool)=>id in settings.sizes?Math.round(2+(settings.sizes[id]**1.43)*.305):0
const isPenMode=()=>settings.pen==='pen'||(settings.pen==='auto'&&settings.seenPen)
const studio=new Studio($('#view'),{
  busy:isBusy,
  hiddenLayer:()=>note('This layer is hidden. Open Layers to show it or choose another.'),
  guideHint:id=>session.guide.hint(id),
  guideStroke:(id,canceled)=>session.guide.stroke(id,canceled),
  guidePaint:rect=>session.guide.reveal(rect),
  resumeGuide:()=>{if(tool==='pan'||tool==='eraser')useTool(['pan','eraser'].includes(previous)?'marker':previous)},
  style:()=>({tool,color:session?.guide?.color||settings.color,size:brushSize(),locked,pinned,pinning,onlyPen:isPenMode(),
    guide:session?.guide?.scene.guide,number:session?.guide?.selected,
    links:session?.links,
    ...(tool==='gradient'?{gradientMode:settings.gradientMode,stops:settings.stops}:null),
    intensity:settings.intensity,fade:tool==='gradient'||(tool==='fill'&&gradient)?settings.end:null,
    ...session?.material,...(tool==='marker'?marker:null)}),
  pin:region=>{
    if(!pinning||!region)return
    pinned=region;pinning=false;locked=true
    redraw()
    note('Pinned. Start your strokes anywhere on the page.',2100)
  },
  history:historyChange,
  zoom:val=>{
    $('#fit').textContent=Math.round(val*100)+'%'
    $('#in').disabled=val>=12
    $('#out').disabled=val<=1
    showLighting(studio,session?.lighting)
    if(session?.work.version)planPreview()
  },
  boundary:()=>{
    if(performance.now()-boundaryTime>1800){note('Start just inside the outline.',1500);boundaryTime=performance.now()}
  },
  pick:color=>{selectColor(color);useTool(['eraser','dropper','pan'].includes(previous)?'marker':previous)},
  pen:seePen,
  commit:(ids,style)=>{
    if(!session.guide&&!['eraser','blend'].includes(style.tool)){
      const used=style.fade?[style.color,...(style.stops||[]).map(stop=>stop.color),style.fade]:[style.color]
      settings.recent=[...new Set([...used,...settings.recent])].slice(0,12)
      persist()
    }
    commit(ids)
  }
})
const detail=new Detail(studio,()=>session?.guide,id=>openShapeHistory(studio,id,commit))
function seePen(){
  if(!settings.seenPen){settings.seenPen=true;persist()}
}
document.addEventListener('pointerdown',e=>{
  if(e.pointerType==='pen')seePen()
  if(studio.penDown()&&e.pointerType==='touch'&&!$('#view').contains(e.target)){
    e.preventDefault();e.stopImmediatePropagation()
  }
},true)
function historyUI(){
  const hidden=studio.p?.stack?.paintable===false
  $('#undo').disabled=hidden||!studio.p?.past.length
  $('#redo').disabled=hidden||!studio.p?.future.length
}
function togglePin(){
  if(studio.pointer||!studio.p?.ink||session.links.length)return
  if(pinned||pinning){
    pinning=false;pinned=0
    $('#note').hidden=true
  }else{
    pinning=true
    note('Tap inside the shape you want to pin.',4000)
  }
  redraw()
}
function pinUI(){
  studio.setPin(pinned)
  const active=pinning||!!pinned
  const label=pinning?'Cancel':pinned?'Release':'Pin shape'
  const pin=$('#pin')
  pin.innerHTML=icon(active?'close':'pin')+'<span>'+label+'</span>'
  pin.ariaLabel=pin.title=pinning?'Cancel pin':pinned?'Release shape':'Pin shape'
  pin.setAttribute('aria-pressed',String(active))
  $('#focusPin').hidden=!active
  $('#focusPin').innerHTML=icon('close')+label
  $('#view').classList.toggle('pinning',pinning)
}
function brushButtons(){
  const styled=markerButton($('#effects'),tool==='marker'?marker:plainMarker)
  if(!session)return
  materialButton(session.material)
  $('#defaultBrush').hidden=!styled&&session.material.texture==='smooth'
}
function redraw(){
  document.documentElement.style.setProperty('--pigment',session?.guide?.color||settings.color)
  document.documentElement.style.setProperty('--gradientEnd',settings.end)
  $('#editor').classList.toggle('right',settings.side==='right')
  brushButtons()
  const hasInk=!!studio.p?.ink
  $('#lockPair').hidden=!hasInk
  pinUI()
  const links=session?.links.length||0,stack=studio.p?.stack
  $('#studioGroup').hidden=!!session?.guide
  $('#links').hidden=!hasInk
  $('#tools [data-tool=magic]').hidden=!studio.p?.labels||!!session?.guide
  $('#links').setAttribute('aria-pressed',String(!!links))
  $('#links').title=links?links+' linked areas':'Linked coloring'
  $('#layers').setAttribute('aria-pressed',String(!!stack?.current.slot))
  $('#layers').title=stack?'Layers · '+stack.current.name:'Layers'
  $('#layers').dataset.level=stack?.items.length>1?stack.items.indexOf(stack.current)+1:''
  $('#lighting').setAttribute('aria-pressed',String(!!session?.lighting))
  showLighting(studio,session?.lighting)
  $('#pin').disabled=!!links
  if(links)$('#pin').title='Clear linked areas to pin one shape'
  const fixed=!!links||['fill','gradient','blend'].includes(tool)
  const clipped=locked||fixed
  $('#lock').innerHTML=icon(clipped?'lock':'unlock')+'<span>'+(clipped?'Stay in lines':'Freehand')+'</span>'
  $('#lock').setAttribute('aria-pressed',String(clipped))
  $('#lock').setAttribute('aria-label',clipped?'Stay in lines':'Freehand')
  $('#lock').disabled=fixed
  $('#lock').title=links?'Linked coloring stays inside the lines':fixed?toolNames[tool]+' always stays inside the lines':locked?'Unlock for freehand drawing':'Stay inside each shape'
  $('#pan').setAttribute('aria-pressed',String(tool==='pan'))
  for(const button of $$('#tools [data-tool]'))button.setAttribute('aria-pressed',String(button.dataset.tool===tool))
  $('.sizeGroup').hidden=!(tool in settings.sizes)
  $('#dotLabel').hidden=tool!=='gradient'
  $('#size').setAttribute('aria-label',tool==='gradient'?'Dot size':'Brush size')
  $('#gradientOptions').hidden=tool!=='gradient'
  if(tool==='gradient'){
    const edit=$('#gradientEdit'),radial=settings.gradientMode==='radial'
    edit.style.setProperty('--ramp',gradientCSS({...settings,fade:settings.end}))
    $('.sizeDot i').style.setProperty('--dotRamp',gradientCSS({...settings,gradientMode:'radial',fade:settings.end}))
    edit.querySelector('span').textContent=radial?'Radial':'Linear'
    edit.title='Edit gradient · '+(settings.stops.length+2)+' colors'
  }
  $('#blendStrength').hidden=tool!=='blend'
  if(tool==='blend')showIntensity()
  $('#fillOptions').hidden=tool!=='fill'
  $('#blend').setAttribute('aria-pressed',String(gradient))
  $('#flat').setAttribute('aria-pressed',String(!gradient))
  $('#stop').hidden=!gradient
  $('#endColor').value=settings.end
  $('#toolHint').hidden=!['pan','dropper'].includes(tool)
  $('#toolHint').textContent=tool==='pan'?'Drag to move the page':'Tap a painted color'
  $('#view').dataset.tool=tool
  if(tool in settings.sizes){
    $('#size').value=settings.sizes[tool]
    showSize()
  }
  $('#recipes').hidden=!!session?.guide
  const p=customPalette(settings.palette)||(Number.isInteger(settings.palette)&&palettes[settings.palette])||palettes[0]
  $('#paletteName').textContent=p.name
  const tones=shadesOf(settings.color)
  $('#swatches').innerHTML=p.colors.map(swatch).join('')
  $('#shades').innerHTML='<i style="--shadowTone:'+tones[0]+';--lightTone:'+tones[4]+'"></i><span>Shades</span>'
  $('#custom').classList.toggle('selected',!p.colors.includes(settings.color))
  $('#heart').hidden=!hasInk||session?.scene.theme==='Uploads'
  $('#heart').setAttribute('aria-pressed',String(favorite(session?.scene.id)))
  historyUI()
}
function swatch(c){
  return '<button data-color="'+c+'" style="--tone:'+c+'" aria-label="Color '+c+'" aria-pressed="'+(c===settings.color)+'"><i></i></button>'
}
function showSize(){
  const n=brushSize()
  $('.sizeDot i').style.width=clamp(Math.sqrt(n)*2.15,3,29)+'px'
  $('#widthValue').textContent=n
  $('#size').setAttribute('aria-valuetext',n+' pixels')
  $('#size').style.setProperty('--progress',(Number($('#size').value)-1)*100/99+'%')
}
function showIntensity(){
  const percent=settings.intensity+'%'
  const slider=$('#intensity')
  slider.value=settings.intensity
  slider.style.setProperty('--progress',percent)
  slider.setAttribute('aria-valuetext',percent)
  $('#blendStrength output').value=percent
}
function selectColor(value){
  settings.color=value.toLowerCase()
  if(['eraser','pan','blend'].includes(tool))tool='marker'
  persist();redraw()
}
function useTool(id){
  if(studio.pointer)return
  if(tool!==id&&tool!=='dropper'&&tool!=='pan')previous=tool
  tool=id;redraw()
}
function pickShade(seed=settings.color){
  chooseColor(settings.color,settings.recent,selectColor,seed)
}

function state(message,error=false){
  const el=$('#saveState')
  clearTimeout(saveTimer)
  el.textContent=message;el.hidden=!message;el.disabled=!error
  el.classList.toggle('error',error)
  if(message==='Saved')saveTimer=setTimeout(()=>el.hidden=true,1400)
}
function planPreview(){
  clearTimeout(previewTimer)
  previewTimer=setTimeout(()=>updatePreview().catch(()=>{}),650)
}
function saveView(){
  const {palette,color,end,sizes}=settings
  const view={...studio.view(),...session.material,softInk:session.softInk,finish:studio.finish,sizes:{...sizes}}
  if(session.motion)view.motion=session.motion
  if(session.guide)return {...view,swatch:session.guide.selected,progress:session.guide.state.percent}
  return {...view,palette,color,end,gradientMode:settings.gradientMode,stops:settings.stops,
    layers:studio.p.stack?.metadata(),lighting:session.lighting,links:session.links}
}
function restoreView(view,paper){
  if(!view)return
  if(view.gradientMode)Object.assign(settings,normalizedGradient(view))
  if((Number.isInteger(view.palette)&&palettes[view.palette])||customPalette(view.palette))settings.palette=view.palette
  for(const key of ['color','end']){
    if(typeof view[key]==='string'&&/^#[0-9a-f]{6}$/i.test(view[key]))settings[key]=view[key].toLowerCase()
  }
  for(const tool of Object.keys(settings.sizes)){
    const size=view.sizes?.[tool]
    if(Number.isInteger(size)&&size>=1&&size<=100)settings.sizes[tool]=size
  }
  const {x,y,zoom}=view
  if([x,y,zoom].every(Number.isFinite))return {x:clamp(x,0,paper.w),y:clamp(y,0,paper.h),zoom:clamp(zoom,1,12)}
}
async function updatePreview(){
  const s=session
  if(!s||s.failure)return
  if(studio.pointer){planPreview();return}
  await s.pending
  if(session!==s||!s.work.version||s.failure||studio.pointer)return
  return savePreview(s.work,studio.preview(),saveView())
}
function commit(ids,viewChanged=false){
  const s=session
  if(viewChanged)s.pendingView=true
  if(!ids.length&&!s.pendingView)return
  if(ids.length){
    s.guide?.refresh(ids)
    recordStep(s,studio)
  }
  historyUI()
  const offset=(studio.p.stack?.current.slot||0)*layerSize
  for(const id of ids)s.waiting.set(offset+id,studio.p.tile(id))
  if(s.failure)return
  if(!s.saving){
    s.saving=true
    state('Saving…')
    s.pending=(async()=>{
      try{
        while(s.waiting.size||s.pendingView){
          const writing=s.waiting;s.waiting=new Map()
          const changed=s.pendingView;s.pendingView=false
          try{
            await checkpoint(s.work,writing,saveView(),s.source)
          }catch(e){
            if(changed)s.pendingView=true
            for(const [id,pixels] of writing){
              if(typeof id==='number'&&s.waiting.has(String(Math.floor(id/layerSize))))continue
              if(!s.waiting.has(id))s.waiting.set(id,pixels)
            }
            throw e
          }
          if(s.scene.sha)available.add(s.scene.sha)
        }
        state('Saved')
        planPreview()
      }catch(e){
        s.failure=e
        state('Not saved · Retry',true)
      }finally{s.saving=false}
    })()
  }
}
function unsaved(){
  panel('Changes not saved','<p>This picture is still open. Save an editable backup before leaving, or make room on this device and try again.</p>'+
    row('retry','save','Retry save')+row('safeCopy','file','Download editable backup')+
    row('abandon','trash','Leave without unsaved changes'))
  on('#retry',async()=>{
    closePanel();session.failure=null;commit([],true)
    await session.pending
    if(session?.failure)note('Still unable to save. Download a backup to keep your work.',5000)
  })
  on('#safeCopy',()=>exportFile('backup'))
  on('#abandon',()=>{panel('Leave without saving?','<p>Any changes since the last successful save will be lost.</p><div class="choices"><button data-close>Cancel</button><button class="danger" id="leave">Leave</button></div>')
    on('#leave',()=>{closePanel();leave(true)})})
}
async function readyToLeave(){
  if(!session)return true
  studio.cancel()
  await session.pending
  if(session.failure){unsaved();return false}
  clearTimeout(previewTimer)
  await updatePreview().catch(()=>{})
  return true
}
async function leave(discard=false,to,world){
  if(isBusy()||studio.pointer)return
  busy('Opening your library…')
  try{
    if(!discard&&!await readyToLeave())return
    document.body.classList.remove('focus')
    await showLibrary(to)
    session.guide?.dispose()
    studio.reference?.dispose()
    session=null
    studio.release();state('')
    if(world)worlds(world)
  }finally{busy('')}
}
async function open(id,work=null,imported=null,returnWorld=null,animate=false){
  if(studio.pointer)return
  const current=findScene(id)||imported?.scene||work?.scene||(session?.scene.id===id?session.scene:null)
  busy('Opening your page…')
  try{
    if(!await readyToLeave())return
    let scene=imported?.scene||current
    if(work?.scene.sha&&work.scene.sha!==current.sha)scene={...work.scene,src:'pages/'+(current.original||id)+'-'+work.scene.sha.slice(0,12)+'.bin'}
    const paired=!!current.original
    scene=withGuide(scene,current,previousGuides)
    const source=imported?.source||await loadSource(scene,available,true)
    // Paint Along starts on white paper, including the little decorative areas
    // which are already printed in color on the numbered version.
    const paper=imported?.paper||await makePaper(paired?{...scene,guide:null}:scene,source)
    if(work)await loadPainting(work,paper)
    const view=work?.view||imported?.view
    session?.guide?.dispose()
    studio.reference?.dispose()
    const guided=!!scene.guide&&!paired
    const links=guided||!source||!Array.isArray(view?.links)?[]:
      [...new Set(view.links.slice(0,linkLimit).filter(id=>Number.isInteger(id)&&id>0&&id<=65535&&paper.labels.includes(id)))]
    session={work:work||fresh(scene),source,scene,material:materialSettings(view),waiting:new Map(),saving:false,failure:null,pending:Promise.resolve(),pendingView:false,softInk:!!source&&view?.softInk===true}
    session.motion=motionSettings(view?.motion)
    session.returnWorld=returnWorld
    session.links=links.length>1?links:[]
    session.lighting=guided?null:lightingSettings(view?.lighting)
    clearTimeout(previewTimer);state('')
    hideLibrary();$('#editor').hidden=false
    $('#title').textContent=scene.title
    $('#back').innerHTML=icon(returnWorld?'butterfly':'library')+'<span>'+(returnWorld?'Worlds':'Library')+'</span>'
    $('#back').ariaLabel=returnWorld?'Back to '+current.group:'Library'
    $('#editor').classList.toggle('guided',guided)
    $('#editor').classList.toggle('paired',paired)
    $('#reference').hidden=$('#guideBar').hidden=!guided
    tool=previous='marker';gradient=false;locked=!!source
    pinning=false;pinned=0
    marker=plainMarker
    studio.attach(paper,restoreView(view,paper))
    studio.setFinish(view?.finish)
    studio.setSoftInk(session.softInk)
    // Only restore an explicit choice. Older versions auto-assigned "number".
    if(guided)session.guide=new ColorGuide(studio,scene,view?.swatch,share)
    if(paired)new Reference(studio,scene,color=>{
      if(studio.pointer||isBusy())return
      if(studio.magic)return studio.magic.setColor(color)
      if(tool==='dropper')tool='marker'
      selectColor(color)
      note('Color picked',900)
    })
    beginRecording(session,studio)
    redraw()
    if(animate)animatePage()
    if(imported){
      const ids=Array.from({length:paper.w*paper.h/(TILE*TILE)},(_,i)=>i)
      for(const item of paper.stack?.items||[])if(item!==paper.stack.current){
        for(const id of ids)session.waiting.set(item.slot*layerSize+id,paper.tile(id,null,item.data))
      }
      commit(ids)
      await session.pending
      return !!session.work.version
    }
    if(!work&&!imported&&id!=='blank'&&!available.has(scene.sha))note('Local storage is unavailable. Export before closing.',5000)
    if(!work&&!source)note('A blank page for anything you imagine.')
    if(!work&&current.world)note('Color the '+({garden:'wings',reef:'fish',sky:'balloon'})[current.world]+'. The paper around it stays out of the scene.',3500)
    if(!work&&scene.areas&&scene.brief&&available.has(scene.sha))note(scene.brief,3400)
    if(guided&&!session.guide.selected&&!session.guide.state.complete){
      note('Tap a color below, then brush inside its matching numbers.',3500)
    }
    if(!imported&&$('#note').hidden&&canRefresh(session))note('Updated lines are available. Open Options to make a copy.',4500)
  }catch(error){
    console.warn('Page load:',error.message)
    if(!session&&$('#library').hidden)await showLibrary('browse')
    note(id.startsWith('upload-')?'Couldn’t open this drawing. Try importing the original again.':
      navigator.onLine?'Couldn’t open that page. Try again or choose another.':'Reconnect to download this page.',5000)
  }finally{busy('')}
}
let choosingFile=false
function importFile(){
  closePanel();choosingFile=true;$('#file').click()
}
$('#file').oncancel=()=>{choosingFile=false}
function sketchbook(){
  bookMenu(readyToLeave,importFile)
}
async function restoredBook(preferences){
  if(preferences)Object.assign(settings,preferences,{sizes:{...settings.sizes,...preferences.sizes}})
  reloadFavorites()
  if(session)await leave(true,'work')
  else await showLibrary('work')
}
$('#file').onchange=async e=>{
  choosingFile=false
  const file=e.target.files[0]
  e.target.value=''
  if(!file)return
  busy('Checking your backup…')
  try{
    if(await offerBook(file,readyToLeave,restoredBook))return
    const restored=await unpackBackup(file,catalog)
    await open(restored.scene.id,null,restored)
  }catch{note('That backup could not be read. Choose a painting or sketchbook saved by this app.',6000)}
  finally{busy('')}
}

async function exportFile(type){
  closePanel()
  if(!session)return
  busy('Preparing your picture…')
  try{
    const {scene,source}=session
    const edit=type==='backup'
    const file=edit?await makeBackup(scene,studio.p,source,saveView()):await studio.png()
    await deliver(file,scene.title+(edit?'.ocb':'.png'),type==='share')
  }catch{note('Could not export. Check available storage and try again.',5000)}
  finally{busy('')}
}
function animatePage(){
  const s=session
  livingPainting(studio,s.scene.title,s.motion,async (value,pin)=>{
    s.motion=value
    if(pin){
      commit([],true)
      await s.pending
      return !s.failure
    }
    if(s.work.version||s.saving)planPreview()
  })
}
function share(){
  const {w,h}=session.scene
  const page=findScene(session.scene.id)||session.scene
  panel('Save & share',row('png','art','Save image','PNG · '+w+' × '+h+' pixels')+
    (navigator.share?row('send','share','Share image','Send a copy or save to Photos.'):'')+
    row('finish','texture','Paper finish',finishName(studio.finish))+
    (page.world?row('seeWorld','butterfly','Open '+page.group,'Return to the world with your latest colors.'):'')+
    row('living','butterfly','Living Painting','Add motion and save a looping video.')+
    row('replay','play','Time-lapse','Watch your painting or save a video.')+
    row('book','library','Sketchbook backup','Save or restore all your paintings.')+
    row('backup','file','Save editable backup','Keep the outlines and your colors together in a .ocb file.'))
  if(page.world)on('#seeWorld',()=>{closePanel();leave(false,null,page.world)})
  on('#living',animatePage)
  on('#replay',()=>watchPainting(session,studio))
  on('#finish',()=>finishPicker(studio,value=>{
    if(value!==studio.finish){studio.setFinish(value);commit([],true)}
    share()
  }))
  on('#book',sketchbook)
  on('#png',()=>exportFile('png'));on('#backup',()=>exportFile('backup'))
  if($('#send'))on('#send',()=>exportFile('share'))
}
function help(){
  panel('Make it yours','<div class="instructions">'+
    '<p>In the library, tap <b>Worlds</b> and choose a butterfly, fish or balloon. Paint it, then go back to see the latest saved copy in motion. Tap the scenery for a surprise.</p>'+
    '<p>On any page, tap <b>Save &amp; share</b> and choose <b>Living Painting</b>. Drag on the preview to place the effect. Tap <b>Save animation</b> to make a looping video. Your still picture stays the same.</p>'+
    '<p>Choose a speed and tap <b>Save to gallery</b>. Find your loops in <b>My work → Animated gallery</b>. Tap <b>In gallery</b> to remove one without deleting the painting. <b>Presets</b> saves an effect, its placement and its speed for other drawings. Select shapes separately on each page.</p>'+
    '<p>In <b>Paint Along</b>, use the finished picture as a reference. Tap it to pick up a color or choose your own. Zoom or move the drawing to see the same detail in both pictures.</p>'+
    '<p>Tap the <b>texture percentage</b> to layer translucent strokes or add leather, stucco or fur. For animal coats, drag a freehand brush in the direction the hair grows. Each painting remembers its settings.</p>'+
    '<p>Tap the palette to explore <b>Pastels</b>, <b>Watercolors</b> and animal coats. Choose a dot to pick that color, or tap the palette name to start with its first color.</p>'+
    '<p>In <b>Paint by Colors</b>, tap a color below the picture. Brush inside a matching number. Each stroke stays in that shape until you lift. Tap another swatch to change colors. Find zooms to unfinished spots.</p>'+
    '<p><b>Stay in lines</b> holds your brush inside the shape where you touch down. Lift to pick another. Tap the lock to draw freely.</p>'+
    '<p><b>Pin shape</b> lets you shade one area with several strokes. Tap the shape once. Start each pass anywhere on the page, then tap Release when you’re done.</p>'+
    '<p>Hold still on the page to open the <b>Detail window</b>. Tap the page to move it, draw in the close-up and use <b>Next</b> to visit an unfinished area. Tap the magnification to cycle between 2×, 4× and 8×.</p>'+
    '<p>Hold inside a shape and tap <b>Undo area</b> to preview its earlier versions. Restore just that shape from recent edits in this session. Undo reverses the restoration.</p>'+
    '<p>Tap <b>Recipes</b> to name and save a brush with its current settings. Tap the palette button and choose <b>New palette</b> to save a set of colors. Both stay on this device.</p>'+
    '<p>Tap <b>Shades</b> or hold a swatch. Slide the rainbow for hue, then drag across the square for saturation and up for brightness. Check <b>Show color grid</b> to pick individual tiles. This setting also works in Magic Selector. Tap Use color to keep it.</p>'+
    '<p><b>Blend</b> softens edges between colors. Adjust <b>Intensity</b> independently of brush size. Use a light touch of 10% for delicate work. Choose <b>Soft outlines</b> in Options to tint the outlines with nearby colors.</p>'+
    '<p><b>Shapes &amp; effects</b> combines shapes, stroke patterns and effects. Try a trail of rain, snow, stars, fireflies, petals or leaves. Tap Use marker, then drag to size the shape. Tap <b>Default brush</b> beside the percentage to clear textures and effects while keeping your color and opacity.</p>'+
    '<p>Tap with two fingers to undo or three to redo. Pinch to zoom or move with two fingers. Tap the percentage to fit the page. The corner button hides the controls.</p>'+
    '<p>With an Apple Pencil, Auto keeps fingers for navigation after the first pen contact. For a stylus that acts as a finger, choose Pencil & touch in Options.</p>'+
    '<p>Choose <b>Gradient</b>. Adjust <b>Dot size</b> and tap to add individual dots. Drag a line or radius to shade the whole shape. Tap the ramp to choose Linear or Radial and add colors.</p>'+
    '<p>Use <b>Layers</b> beside the zoom tools to add a clear sheet. Paint, erase and undo on the selected layer. Export an editable backup to keep the layers separate.</p>'+
    '<p>Tap the wand for <b>Magic Selector</b>. Tap shapes to add or remove them. Use the color field, Hue and Saturation to preview them together. Choose <b>Keep shading</b> for painted detail or <b>Solid color</b> for an even fill. Tap Apply to save the group as one edit.</p>'+
    '<p>Tap the chain for <b>Linked coloring</b>. Select matching shapes, then paint in any of them. Your stroke repeats in the others on lift. Clear the group to use Pin shape or Freehand again.</p>'+
    '<p>Tap the sun for the <b>Light guide</b>. Place the light and target, then tap a suggested shade to paint with it. The guide stays out of exported images.</p>'+
    '<p>In <b>Save &amp; share</b>, use <b>Paper finish</b> to try a textured surface. Choose Plain to remove it. Open <b>Time-lapse</b> to save a video of the recorded steps.</p>'+
    '<p>Paintings save on this device. In Options, use <b>Sketchbook backup</b> to save everything in Files before switching devices or clearing website data. Restoring a book adds copies of your paintings.</p>'+
    '<p>On iPad, open this site in Safari and tap Share, then Add to Home Screen. Turn on Open as Web App when offered. Open it online once from the new icon. Check Offline in the library before a trip.</p></div>')
}
function options(){
  panel('Options','<div class="pref"><label for="inputMode">Draw with</label><select id="inputMode"><option value="auto">Auto</option><option value="pen">Pencil only</option><option value="touch">Pencil & touch</option></select></div>'+
    '<small>Auto reserves fingers for moving and zooming once it detects a pen.</small>'+
    '<div class="pref"><label for="side">Tools on</label><select id="side"><option value="left">Left</option><option value="right">Right</option></select></div>'+
    (session?.source?'<button class="menuRow" id="softInk" role="switch" aria-checked="'+session.softInk+'">'+icon('feather')+'<span>Soft outlines<small>Tint the lines to match the colors in this painting.</small></span><i></i></button>':'')+
    (session&&canRefresh(session)?row('refresh','copy','Make a copy with updated lines','Your original stays here.'):'')+
    (session?row('again','copy','Color again','Keep this painting and open a fresh page.')+row('sketch','pencil','New blank page')+row('offline','cloud','Offline library'):'')+
    row('book','library','Sketchbook backup','Save or restore all your paintings.')+
    row('import','import','Import editable backup')+row('how','help','Using Open Coloring Book'))
  $('#inputMode').value=settings.pen
  $('#inputMode').onchange=e=>{settings.pen=e.target.value;persist()}
  $('#side').value=settings.side
  $('#side').onchange=e=>{settings.side=e.target.value;persist();redraw();studio.layout()}
  if(session){
    if($('#softInk'))on('#softInk',()=>{
      session.softInk=!session.softInk
      studio.setSoftInk(session.softInk)
      closePanel()
      commit([],true)
    })
    if($('#refresh'))on('#refresh',()=>refreshCopy(session,studio,saveView(),open))
    on('#again',()=>{closePanel();open(session.scene.id,null,null,session.returnWorld)})
    on('#sketch',()=>{closePanel();open('blank')})
    on('#offline',()=>{closePanel();leave(false,'offline')})
  }
  on('#import',importFile);on('#how',help)
  on('#book',sketchbook)
}
function historyChange(action){
  if(studio.pointer||!studio.p||studio.magic)return
  if(studio.p.stack?.paintable===false)return studio.callbacks.hiddenLayer()
  const tiles=studio.p[action]()
  studio.draw();commit(tiles)
}
function focus(){
  const hidden=document.body.classList.toggle('focus')
  const b=$('#focus')
  b.innerHTML=icon(hidden?'mini':'full')
  b.ariaLabel=b.title=hidden?'Show controls':'Hide controls'
}
on('#back',()=>leave(false,null,session?.returnWorld))
on('#heart',()=>{toggleFavorite(session.scene.id);redraw()})
on('#saveState',unsaved)
on('#lock',()=>{
  if(studio.pointer)return
  pinned=0;pinning=false;locked=!locked
  redraw();note(locked?'Each stroke stays in one shape.':'Freehand · Draw across outlines.',1800)
})
on('#pin',togglePin);on('#focusPin',togglePin)
on('#layers',()=>{
  if(!session||session.guide||studio.pointer)return
  layerPicker(studio,removed=>{
    if(removed){
      for(const key of session.waiting.keys())if(typeof key==='number'&&Math.floor(key/layerSize)===removed)session.waiting.delete(key)
      session.waiting.set(String(removed),null)
    }
    studio.p.mark(0,0,studio.p.w,studio.p.h)
    studio.flush();redraw();commit([],true)
  })
})
on('#links',()=>{
  if(!session||session.guide||studio.pointer)return
  chooseLinks(studio,session.links,ids=>{
    session.links=ids
    if(ids.length){locked=true;pinning=false;pinned=0}
    redraw()
    if(session.work.version)planPreview()
    note(ids.length?'Paint inside any linked area. Lift to repeat your stroke.':'Areas unlinked.')
  })
})
on('#lighting',()=>{
  if(!session||session.guide||studio.pointer)return
  lightingPicker(studio,settings.color,session.lighting,(light,color)=>{
    session.lighting=light
    if(color){if(tool==='dropper')tool='marker';selectColor(color)}
    else redraw()
    if(session.work.version)planPreview()
  })
})
function setMaterial(material){
  session.material=material
  if(session.work.version)planPreview()
}
on('#defaultBrush',()=>{
  if(!session||studio.pointer||isBusy())return
  marker=plainMarker
  if(session.material.texture!=='smooth')setMaterial({...session.material,texture:'smooth'})
  useTool('marker')
})
on('#materials',()=>{
  if(!session||studio.pointer)return
  const color=session.guide?.selected?session.guide.color:settings.color
  chooseMaterial(session.material,color,material=>{
    setMaterial(material)
    brushButtons()
  })
})
on('#effects',()=>{
  if(studio.pointer)return
  chooseMarker(marker,settings.color,brushSize('marker'),locked,pick=>{
    marker=pick
    useTool('marker')
    if(pick.shape!=='free')note('Drag to size the shape.',1800)
  },session.material)
})
on('#more',options);on('#share',share)
on('#undo',()=>historyChange('undo'));on('#redo',()=>historyChange('redo'))
on('#in',()=>studio.setZoom(studio.zoom*1.4));on('#out',()=>studio.setZoom(studio.zoom/1.4))
on('#fit',()=>studio.setZoom(1));on('#focus',focus)
on('#pan',()=>useTool(tool==='pan'?previous:'pan'))
on('#tools',e=>{
  const button=e.target.closest('[data-tool]')
  if(!button||studio.pointer||studio.magic)return
  if(session.guide&&!['marker','pencil','wash','eraser'].includes(button.dataset.tool))return
  if(button.dataset.tool==='magic'){
    if(!studio.p?.labels||isBusy())return
    if(studio.p.stack?.paintable===false)return studio.callbacks.hiddenLayer()
    pinning=false
    openMagic(studio,settings.color,color=>{
      if(color){settings.color=color;persist()}
      redraw()
    })
    return
  }
  if(button.dataset.tool!=='dropper')marker=plainMarker
  useTool(button.dataset.tool)
  if(tool==='blend')note('Blend softly at low intensity, or increase it to mix more color.',2500)
  else if(tool==='gradient')note('Tap for dots. Drag to shade the whole shape.',2500)
  else note(toolNames[tool],900)
})
on('#recipes',()=>{
  if(!session||session.guide||studio.pointer)return
  const current=['eraser','dropper','pan'].includes(tool)?null:{...studio.callbacks.style(),sizeValue:settings.sizes[tool]}
  recipePicker(current,style=>{
    settings.color=style.color
    if(style.fade)settings.end=style.fade
    if(style.tool==='gradient')Object.assign(settings,normalizedGradient(style))
    if(style.sizeValue)settings.sizes[style.tool]=style.sizeValue
    if(style.tool==='blend')settings.intensity=style.intensity
    gradient=style.tool==='fill'&&!!style.fade
    marker={shape:style.shape,pattern:style.pattern,effect:style.effect}
    setMaterial(materialSettings(style))
    persist()
    useTool(style.tool)
  })
})
on('#palette',()=>palettePicker(settings,selectColor,redraw))
on('#custom',()=>pickShade())
on('#shades',()=>pickShade())
bindSwatches($('#swatches'),selectColor,pickShade)
on('#gradientStart',()=>pickShade())
on('#gradientEdit',()=>gradientPicker({...settings,fade:settings.end},settings.recent,style=>{
  Object.assign(settings,normalizedGradient(style),{color:style.color,end:style.fade})
  persist();redraw()
  if(session.work.version)planPreview()
}))
on('#gradientEnd',()=>chooseColor(settings.end,settings.recent,color=>{
  settings.end=color
  persist();redraw()
}))
on('#reverseGradient',()=>{
  const start=settings.color
  settings.color=settings.end
  settings.end=start
  settings.stops=reverseStops(settings.stops)
  persist();redraw()
})
$('#intensity').oninput=e=>{settings.intensity=Number(e.target.value);showIntensity();persist()}
on('#flat',()=>{gradient=false;redraw()})
on('#blend',()=>{gradient=true;redraw();note('Drag to place the gradient, or tap for a vertical blend.',2500)})
$('#endColor').oninput=e=>{
  settings.end=e.target.value
  document.documentElement.style.setProperty('--gradientEnd',settings.end)
  persist()
}
$('#size').oninput=e=>{settings.sizes[tool]=Number(e.target.value);showSize();persist()}
on('#panel [data-close]',closePanel)
on('#panel',e=>{
  const b=e.currentTarget.getBoundingClientRect()
  if(e.target===$('#panel')&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))closePanel()
})
window.addEventListener('keydown',e=>{
  if(!session||isBusy())return
  if(e.key==='Escape'){
    if(studio.magic)studio.magic.cancel()
    else if(detail.center&&!studio.pointer)detail.close()
    else if(document.body.classList.contains('focus'))focus()
    else if(pinning||pinned)togglePin()
  }
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();historyChange(e.shiftKey?'redo':'undo')}
})
window.addEventListener('beforeunload',e=>{
  if(session?.failure||session?.saving){e.preventDefault();e.returnValue=''}
})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){studio.cancel();updatePreview().catch(()=>{})}
})
initLibrary({open,animate:work=>open(work.scene.id,work,null,null,true),settings:options,importFile})
async function boot(){
  const {bookUpdate:view,...rest}=history.state||{}
  if(view)history.replaceState(rest,'')
  // Leave the editor only via its normal save path, including on an update.
  watchUpdates(()=>session||isBusy()||choosingFile?null:libraryPosition(),
    ()=>note('Offline installation failed. Retrying when online.',5000))
  try{
    for(const sha of await init())available.add(sha)
  }catch{note('Device storage unavailable. Export your picture before closing.',6000)}
  let hasWork=false
  try{hasWork=await loadUploads()||!!(await listWorks()).length}catch{}
  if(view||hasWork){
    const tab=$$('[data-tab]').some(b=>b.dataset.tab===view?.tab)?view.tab:'browse'
    await showLibrary(tab,view);busy('')
  }
  else await open('FLR-01')
  if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{})
  setTimeout(()=>startBook().catch(()=>{}),800)
}
boot().catch(error=>{console.error(error);busy('Reopen the book to try again.')})
