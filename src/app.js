import {$,$$,busy,closePanel,deliver,note,on,panel,pref,remember,renderIcons,row} from './ui.js'
import {icon,toolButtons,toolNames} from './icons.js'
import {palettes} from './palettes.js'
import {Studio} from './studio.js'
import {bindSwatches,shadesOf} from './shades.js'
import {chooseMarker,markerButton,plainMarker} from './effects.js'
import {beginRecording,recordStep,watchPainting,canRefresh,refreshCopy} from './extras.js'
import {init,listWorks,loadSource,makePaper,loadPainting,checkpoint,fresh,savePreview,makeBackup,unpackBackup} from './storage.js'
import {available,catalog,favorite,findScene,hideLibrary,initLibrary,showLibrary,startBook,toggleFavorite} from './library.js'
import {clamp,TILE} from './paint.js'
import {ColorGuide} from './guide.js'
import {previousGuides} from './guide-history.js'
import {Reference} from './pair.js'
import {materialSettings,materialButton,chooseMaterial} from './materials.js'

renderIcons()
$('#tools').innerHTML=toolButtons()
const settings={side:'left',pen:'auto',seenPen:false,palette:0,color:'#e44760',end:'#f7c566',recent:[],
  ...pref('settings',{})}
settings.sizes={marker:38,pencil:22,wash:66,blend:58,eraser:42,...settings.sizes}
const persist=()=>remember('settings',settings)
let tool='marker',previous=tool,locked=true,gradient=false,session=null
let pinning=false,pinned=0,shadeBase=null
let marker=plainMarker
let previewTimer,saveTimer,boundaryTime=-2000
const isBusy=()=>!$('#busy').hidden||$('#panel').open
const brushSize=(id=tool)=>Math.round(2+(settings.sizes[id]**1.43)*.305)
const isPenMode=()=>settings.pen==='pen'||(settings.pen==='auto'&&settings.seenPen)
const studio=new Studio($('#view'),{
  busy:isBusy,
  guideHint:id=>session.guide.hint(id),
  guideStroke:(id,canceled)=>session.guide.stroke(id,canceled),
  guidePaint:rect=>session.guide.reveal(rect),
  resumeGuide:()=>{if(tool==='pan'||tool==='eraser')useTool(['pan','eraser'].includes(previous)?'marker':previous)},
  style:()=>({tool,color:session?.guide?.color||settings.color,size:brushSize(),locked,pinned,pinning,onlyPen:isPenMode(),
    guide:session?.guide?.scene.guide,number:session?.guide?.selected,fade:gradient?settings.end:null,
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
    if(session?.work.version)planPreview()
  },
  boundary:()=>{
    if(performance.now()-boundaryTime>1800){note('Start just inside the outline.',1500);boundaryTime=performance.now()}
  },
  pick:color=>{selectColor(color);useTool(['eraser','dropper','pan'].includes(previous)?'marker':previous)},
  pen:seePen,
  commit:(ids,style)=>{
    if(!session.guide&&!['eraser','blend'].includes(style.tool)){
      settings.recent=[style.color,...settings.recent.filter(c=>c!==style.color)].slice(0,12)
      persist()
    }
    commit(ids)
  }
})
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
  $('#undo').disabled=!studio.p?.past.length
  $('#redo').disabled=!studio.p?.future.length
}
function togglePin(){
  if(studio.pointer||!studio.p?.ink)return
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
  $('#editor').classList.toggle('right',settings.side==='right')
  brushButtons()
  const hasInk=!!studio.p?.ink
  $('#lockPair').hidden=!hasInk
  pinUI()
  const fixed=tool==='fill'||tool==='blend'
  const clipped=locked||fixed
  $('#lock').innerHTML=icon(clipped?'lock':'unlock')+'<span>'+(clipped?'Stay in lines':'Freehand')+'</span>'
  $('#lock').setAttribute('aria-pressed',String(clipped))
  $('#lock').setAttribute('aria-label',clipped?'Stay in lines':'Freehand')
  $('#lock').disabled=fixed
  $('#lock').title=fixed?toolNames[tool]+' always stays inside the lines':locked?'Unlock for freehand drawing':'Stay inside each shape'
  $('#pan').setAttribute('aria-pressed',String(tool==='pan'))
  for(const button of $$('#tools [data-tool]'))button.setAttribute('aria-pressed',String(button.dataset.tool===tool))
  $('.sizeGroup').hidden=!(tool in settings.sizes)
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
  const p=palettes[settings.palette]
  $('#paletteName').textContent=p.name
  const shades=!!shadeBase,tones=shadesOf(shadeBase||settings.color)
  const strip=$('#swatches')
  strip.classList.toggle('toneSet',shades)
  strip.ariaLabel=shades?'Shadows and highlights':'Color swatches'
  strip.innerHTML=(shades?tones:p.colors).map(c=>swatch(c,shades&&c===shadeBase)).join('')
  const chooser=$('#shades')
  chooser.setAttribute('aria-pressed',String(shades))
  chooser.ariaLabel=chooser.title=shades?'Back to palette':'Shades of this color'
  chooser.innerHTML=shades?icon('close')+'<span>Back</span>':'<i style="--shadowTone:'+tones[0]+';--lightTone:'+tones[4]+'"></i><span>Shades</span>'
  $('#custom').classList.toggle('selected',!shades&&!p.colors.includes(settings.color))
  $('#heart').hidden=!hasInk
  $('#heart').setAttribute('aria-pressed',String(favorite(session?.scene.id)))
  historyUI()
}
function swatch(c,original=false){
  return '<button data-color="'+c+'" style="--tone:'+c+'" aria-label="'+(original?'Original color ':'Color ')+c+'" aria-pressed="'+(c===settings.color)+'"><i></i></button>'
}
function showSize(){
  const n=brushSize()
  $('.sizeDot i').style.width=clamp(Math.sqrt(n)*2.15,3,29)+'px'
  $('#widthValue').textContent=n
  $('#size').setAttribute('aria-valuetext',n+' pixels')
  $('#size').style.setProperty('--progress',(Number($('#size').value)-1)*100/99+'%')
}
function selectColor(value,base=null){
  shadeBase=base
  settings.color=value.toLowerCase()
  if(['eraser','pan','blend'].includes(tool))tool='marker'
  persist();redraw()
}
function useTool(id){
  if(studio.pointer)return
  if(tool!==id&&tool!=='dropper'&&tool!=='pan')previous=tool
  tool=id;redraw()
}
function palettePicker(){
  const rows=palettes.map(({name,colors},i)=>'<button class="paletteRow" data-palette="'+i+'" aria-pressed="'+(i===settings.palette)+'"><strong>'+name+'</strong><div>'+colors.map(c=>'<i data-tone="'+c+'" style="background:'+c+'"></i>').join('')+'</div></button>')
  const content=panel('Palettes',rows.slice(8).concat(rows.slice(0,8)).join(''),'palettes')
  content.onclick=e=>{
    const b=e.target.closest('[data-palette]')
    if(!b)return
    settings.palette=Number(b.dataset.palette)
    selectColor(e.target.dataset.tone||palettes[settings.palette].colors[0])
    closePanel()
  }
}
function chooseColor(){
  const color=settings.color
  const content=panel('Choose a color','<div id="chosen"><label><input id="pick" type="color" value="'+color+'" aria-label="Choose a custom color"><span>Custom color</span></label><input id="code" type="text" maxlength="7" aria-label="Hex color" value="'+color+'" spellcheck="false"></div><h3>Recent colors</h3><div class="recent">'+
    (settings.recent.map(swatch).join('')||'<small>Colors you paint with will appear here.</small>')+
    '</div><div class="choices"><button data-close>Cancel</button><button class="primary" id="use">Use color</button></div>')
  $('#pick').oninput=e=>{$('#code').value=e.target.value;$('#use').disabled=false}
  $('#code').oninput=e=>{
    const value=e.target.value.trim()
    $('#use').disabled=!/^#?[0-9a-f]{6}$/i.test(value)
    if(!$('#use').disabled)$('#pick').value='#'+value.replace('#','')
  }
  content.onclick=e=>{
    const b=e.target.closest('[data-color]')
    if(b){selectColor(b.dataset.color);closePanel()}
  }
  on('#use',()=>{selectColor($('#pick').value);closePanel()})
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
  const view={...studio.view(),...session.material,softInk:session.softInk,sizes:{...sizes}}
  if(session.guide)return {...view,swatch:session.guide.selected,progress:session.guide.state.percent}
  return {...view,palette,color,end}
}
function restoreView(view,paper){
  if(!view)return
  if(Number.isInteger(view.palette)&&palettes[view.palette])settings.palette=view.palette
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
  for(const id of ids)s.waiting.set(id,studio.p.tile(id))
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
            for(const [id,pixels] of writing)if(!s.waiting.has(id))s.waiting.set(id,pixels)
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
    closePanel();session.failure=null;commit([...session.waiting.keys()])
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
async function leave(discard=false,to){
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
  }finally{busy('')}
}
async function open(id,work=null,imported=null){
  if(studio.pointer)return
  const current=findScene(id)
  busy('Opening your page…')
  try{
    if(!await readyToLeave())return
    let scene=imported?.scene||current
    if(work?.scene.sha&&work.scene.sha!==current.sha)scene={...work.scene,src:'pages/'+(current.original||id)+'-'+work.scene.sha.slice(0,12)+'.bin'}
    const paired=!!current.original
    if(current.guide){
      const key=scene.sha===current.sha?current:previousGuides.find(g=>g.id===(current.original||id)&&g.sha===scene.sha)
      if(!key||scene.w!==current.w||scene.h!==current.h)throw Error('Unknown numbered page')
      scene={...scene,guide:key.guide}
    }
    const source=imported?.source||await loadSource(scene,available,true)
    // Paint Along starts on white paper, including the little decorative areas
    // which are already printed in color on the numbered version.
    const paper=imported?.paper||await makePaper(paired?{...scene,guide:null}:scene,source)
    if(work)await loadPainting(work,paper)
    const view=work?.view||imported?.view
    session?.guide?.dispose()
    studio.reference?.dispose()
    const guided=!!scene.guide&&!paired
    session={work:work||fresh(scene),source,scene,material:materialSettings(view),waiting:new Map(),saving:false,failure:null,pending:Promise.resolve(),pendingView:false,softInk:!!source&&view?.softInk===true}
    clearTimeout(previewTimer);state('')
    hideLibrary();$('#editor').hidden=false
    $('#title').textContent=scene.title
    $('#editor').classList.toggle('guided',guided)
    $('#editor').classList.toggle('paired',paired)
    $('#reference').hidden=$('#guideBar').hidden=!guided
    tool=previous='marker';gradient=false;locked=!!source
    pinning=false;pinned=0;shadeBase=null
    marker=plainMarker
    studio.attach(paper,restoreView(view,paper))
    studio.setSoftInk(session.softInk)
    // Only restore an explicit choice. Older versions auto-assigned "number".
    if(guided)session.guide=new ColorGuide(studio,scene,view?.swatch,share)
    if(paired)new Reference(studio,scene,color=>{
      if(studio.pointer||isBusy())return
      if(tool==='dropper')tool='marker'
      selectColor(color)
      note('Color picked',900)
    })
    beginRecording(session,studio)
    redraw()
    if(imported){
      commit(Array.from({length:paper.w*paper.h/(TILE*TILE)},(_,i)=>i))
      await session.pending
      return !!session.work.version
    }
    if(!work&&!imported&&id!=='blank'&&!available.has(scene.sha))note('Local storage is unavailable. Export before closing.',5000)
    if(!work&&!source)note('A blank page for anything you imagine.')
    if(!work&&scene.areas&&scene.brief&&available.has(scene.sha))note(scene.brief,3400)
    if(guided&&!session.guide.selected&&!session.guide.state.complete){
      note('Tap a color below, then brush inside its matching numbers.',3500)
    }
    if(!imported&&$('#note').hidden&&canRefresh(session))note('Updated lines are available. Open Options to make a copy.',4500)
  }catch(error){
    console.warn('Page load:',error.message)
    if(!session&&$('#library').hidden)await showLibrary('browse')
    note(navigator.onLine?'Couldn’t open that page. Try again or choose another.':'Reconnect to download this page.',5000)
  }finally{busy('')}
}
function importFile(){
  closePanel();$('#file').click()
}
$('#file').onchange=async e=>{
  const file=e.target.files[0]
  e.target.value=''
  if(!file)return
  busy('Checking your backup…')
  try{
    const restored=await unpackBackup(file,catalog)
    await open(restored.scene.id,null,restored)
  }catch{note('That backup could not be read. Choose an Open Coloring Book backup (.ocb).',6000)}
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
function share(){
  const {w,h}=session.scene
  panel('Save & share',row('png','art','Save image','PNG · '+w+' × '+h+' pixels')+
    (navigator.share?row('send','share','Share image','Send a copy or save to Photos.'):'')+
    row('replay','play','Watch time-lapse')+
    row('backup','file','Save editable backup','Keep the outlines and your colors together in a .ocb file.'))
  on('#replay',()=>watchPainting(session,studio))
  on('#png',()=>exportFile('png'));on('#backup',()=>exportFile('backup'))
  if($('#send'))on('#send',()=>exportFile('share'))
}
function help(){
  panel('Make it yours','<div class="instructions">'+
    '<p>In <b>Paint Along</b>, use the finished picture as a reference. Tap it to pick up a color or choose your own. Zoom or move the drawing to see the same detail in both pictures.</p>'+
    '<p>Tap the <b>texture percentage</b> to layer translucent strokes or add leather, stucco or fur. For animal coats, drag a freehand brush in the direction the hair grows. Each painting remembers its settings.</p>'+
    '<p>Tap the palette to explore <b>Pastels</b>, <b>Watercolors</b> and animal coats. Choose a dot to pick that color, or tap the palette name to start with its first color.</p>'+
    '<p>In <b>Paint by Colors</b>, tap a color below the picture. Brush inside a matching number. Each stroke stays in that shape until you lift. Tap another swatch to change colors. Find zooms to unfinished spots.</p>'+
    '<p><b>Stay in lines</b> holds your brush inside the shape where you touch down. Lift to pick another. Tap the lock to draw freely.</p>'+
    '<p><b>Pin shape</b> lets you shade one area with several strokes. Tap the shape once. Start each pass anywhere on the page, then tap Release when you’re done.</p>'+
    '<p>Hold a swatch for five shades. Choose a shadow on the left or a highlight on the right. Tap × to return to your palette.</p>'+
    '<p><b>Blend</b> softens colors you’ve already painted. Choose <b>Soft outlines</b> in Options to tint the outlines with nearby colors.</p>'+
    '<p><b>Shapes &amp; effects</b> combines shapes, strokes and marker effects. Tap Use marker, then drag to size the shape. Tap <b>Default brush</b> beside the percentage to clear textures and effects while keeping your color and opacity.</p>'+
    '<p>Tap with two fingers to undo or three to redo. Pinch to zoom or move with two fingers. Tap the percentage to fit the page. The corner button hides the controls.</p>'+
    '<p>With an Apple Pencil, Auto keeps fingers for navigation after the first pen contact. For a stylus that acts as a finger, choose Pencil & touch in Options.</p>'+
    '<p>Choose <b>Fill → Gradient</b> and set the second color. Drag in any direction to place the blend, or tap for a top-to-bottom gradient.</p>'+
    '<p>Paintings save on this device. Use Export to save editable backups in Files before changing devices or clearing website data.</p>'+
    '<p>On iPad, open this site in Safari and tap Share, then Add to Home Screen. Turn on Open as Web App when offered. Open it online once from the new icon. Check Offline in the library before a trip.</p></div>')
}
function options(){
  panel('Options','<div class="pref"><label for="inputMode">Draw with</label><select id="inputMode"><option value="auto">Auto</option><option value="pen">Pencil only</option><option value="touch">Pencil & touch</option></select></div>'+
    '<small>Auto reserves fingers for moving and zooming once it detects a pen.</small>'+
    '<div class="pref"><label for="side">Tools on</label><select id="side"><option value="left">Left</option><option value="right">Right</option></select></div>'+
    (session?.source?'<button class="menuRow" id="softInk" role="switch" aria-checked="'+session.softInk+'">'+icon('feather')+'<span>Soft outlines<small>Tint the lines to match the colors in this painting.</small></span><i></i></button>':'')+
    (session&&canRefresh(session)?row('refresh','copy','Make a copy with updated lines','Your original stays here.'):'')+
    (session?row('again','copy','Color again','Keep this painting and open a fresh page.')+row('sketch','pencil','New blank page')+row('offline','cloud','Offline library'):'')+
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
    on('#again',()=>{closePanel();open(session.scene.id)})
    on('#sketch',()=>{closePanel();open('blank')})
    on('#offline',()=>{closePanel();leave(false,'offline')})
  }
  on('#import',importFile);on('#how',help)
}
function historyChange(action){
  if(studio.pointer||!studio.p)return
  const tiles=studio.p[action]()
  studio.draw();commit(tiles)
}
function focus(){
  const hidden=document.body.classList.toggle('focus')
  const b=$('#focus')
  b.innerHTML=icon(hidden?'mini':'full')
  b.ariaLabel=b.title=hidden?'Show controls':'Hide controls'
}
on('#back',()=>leave())
on('#heart',()=>{toggleFavorite(session.scene.id);redraw()})
on('#saveState',unsaved)
on('#lock',()=>{
  if(studio.pointer)return
  pinned=0;pinning=false;locked=!locked
  redraw();note(locked?'Each stroke stays in one shape.':'Freehand · Draw across outlines.',1800)
})
on('#pin',togglePin);on('#focusPin',togglePin)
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
  if(!button||studio.pointer)return
  if(session.guide&&!['marker','pencil','wash','eraser'].includes(button.dataset.tool))return
  if(button.dataset.tool!=='dropper')marker=plainMarker
  useTool(button.dataset.tool)
  if(tool==='blend')note('Blend · Brush over painted colors to soften them.',2000)
  else note(toolNames[tool],900)
})
on('#palette',palettePicker);on('#custom',chooseColor)
bindSwatches($('#swatches'),color=>selectColor(color,shadeBase),color=>selectColor(color,color))
on('#shades',()=>{shadeBase=shadeBase?null:settings.color;redraw()})
on('#flat',()=>{gradient=false;redraw()})
on('#blend',()=>{gradient=true;redraw();note('Drag to place the gradient, or tap for a vertical blend.',2500)})
$('#endColor').oninput=e=>{settings.end=e.target.value;persist()}
$('#size').oninput=e=>{settings.sizes[tool]=Number(e.target.value);showSize();persist()}
on('#panel [data-close]',closePanel)
on('#panel',e=>{
  const b=e.currentTarget.getBoundingClientRect()
  if(e.target===$('#panel')&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))closePanel()
})
window.addEventListener('keydown',e=>{
  if(!session||isBusy())return
  if(e.key==='Escape'){
    if(document.body.classList.contains('focus'))focus()
    else if(pinning||pinned)togglePin()
    else if(shadeBase){shadeBase=null;redraw()}
  }
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();historyChange(e.shiftKey?'redo':'undo')}
})
window.addEventListener('beforeunload',e=>{
  if(session?.failure||session?.saving){e.preventDefault();e.returnValue=''}
})
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){studio.cancel();updatePreview().catch(()=>{})}
})
initLibrary({open,settings:options,importFile})
async function boot(){
  if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>note('Offline installation failed. Reopen online to retry.',5000))
  try{
    for(const sha of await init())available.add(sha)
  }catch{note('Device storage unavailable. Export your picture before closing.',6000)}
  let hasWork=false
  try{hasWork=!!(await listWorks()).length}catch{}
  if(hasWork){await showLibrary('browse');busy('')}
  else await open('FLR-01')
  if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{})
  setTimeout(()=>startBook().catch(()=>{}),800)
}
boot().catch(error=>{console.error(error);busy('Reopen the book to try again.')})
