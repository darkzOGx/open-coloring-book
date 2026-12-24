import {worldPages} from './world-pages.js'
import {showWorlds} from './motion.js'
import {showGallery} from './gallery.js'
import {scenes} from './catalog.js'
import {icon} from './icons.js'
import {$,$$,on,note,panel,closePanel,pref,remember,row} from './ui.js'
import {listWorks,removeWork,loadSource} from './storage.js'
import * as uploads from './uploads.js'
import {showFarm} from './farm.js'

export const blank={id:'blank',title:'Blank page',w:2048,h:1536}
const featured=['FLR-01','CUB-20','FRM-09','NAT-01','SUN-02','BCH-02','LAN-01','SKY-03','PLT-02','SUB-02']
// Mix subjects on the first shelf so the range is visible before filtering.
const highlights=[1,18,63,32,45,58,23,80,81,94]
const position=s=>{
  const index=highlights.indexOf(Number(s.id.slice(4)))
  return index===-1?highlights.length:index
}
const guided=scenes.filter(s=>s.guide).sort((a,b)=>position(a)-position(b))
// The same offline drawing can be painted in two modes. Separate IDs keep
// favorites, previous paintings and editable backups in the right studio.
const references=guided.map(s=>({...s,id:s.id.replace('CLR-','REF-'),original:s.id}))
export const catalog=[blank,...scenes,...references,...worldPages]
// A restored painting can have its own outlines without a matching library card.
export const findScene=id=>id.startsWith('upload-')?
  uploads.shelf.drawings.find(s=>s.id===id)||works.find(w=>w.scene.id===id)?.scene:catalog.find(s=>s.id===id)
const themes=featured.map(id=>findScene(id).theme)
const expert=scenes.filter(s=>s.theme==='Expert').sort((a,b)=>Number(b.starter)-Number(a.starter))
const favoritePages=scenes.filter(s=>s.theme==='Favorites')
const packs=[...themes,'Paint by Colors','Expert','Favorites']
const cover=i=>featured[i]?'covers/'+featured[i]+'.webp':scenes.find(s=>s.theme===packs[i]&&s.starter).image
const adventures='Little Adventures'
const names={Favorites:'Our Collection','Suburban neighborhoods':'Neighborhoods'}
const label=theme=>names[theme]||theme
const favorites=new Set(pref('favorites',[]))
export function reloadFavorites(){
  favorites.clear()
  for(const id of pref('favorites',[]))favorites.add(id)
}
export const favorite=id=>favorites.has(id)
export function toggleFavorite(id){
  if(favorites.has(id))favorites.delete(id);else favorites.add(id)
  remember('favorites',[...favorites])
  for(const el of document.querySelectorAll('[data-heart="'+id+'"]'))el.setAttribute('aria-pressed',String(favorites.has(id)))
}
const pages=scenes.filter(s=>!s.guide&&s.theme!=='Expert'&&s.theme!=='Favorites').sort((a,b)=>{
  const order=s=>featured.includes(s.id)?featured.indexOf(s.id):100+parseInt(s.id.slice(-2))*themes.length+themes.indexOf(s.theme)
  return order(a)-order(b)
})
const escapeText=t=>t.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const date=time=>new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(time)
const heart=id=>'<button data-heart="'+id+'" class="heart" aria-label="Favorite '+escapeText(findScene(id).title)+'" aria-pressed="'+favorite(id)+'">'+icon('heart')+'</button>'
const status=s=>!!s.world||s.theme==='Uploads'||available.has(s.sha)
export const available=new Set()
let activeDownload=false,tab='browse',theme='',query='',detail='',works=[],callbacks
let family='',level=''
let starterDone=false,readyOnly=false,shelfTop=0,bookOffset=0
const networkMessage='Reconnect to download this page.'
function card(s,work){
  const own=s.theme==='Uploads'
  const title=escapeText(own&&work?work.scene.title:s.title),action=work?'data-work="'+work.uid+'"':'data-scene="'+s.id+'"'
  const mode=s.original?'Paint Along':s.guide?'Paint by Colors':s.areas?'Expert':s.world?s.group:''
  const pick=tab==='hearts'&&!favorite(s.id)
  const subject=s.guide||s.areas||s.theme==='Favorites'||s.theme==='Animals'||s.theme===adventures?s.group:label(s.theme)
  const description=tab==='hearts'&&mode?mode:s.guide&&!s.original?s.guide.colors.length+' colors':''
  const line=work?(mode?mode+' · ':'')+date(work.time):own?escapeText(uploads.section(s.section).name):
    [pick?'':subject,s.areas?s.areas+'+ areas':s.level,description].filter(Boolean).join(' · ')
  const progress=s.guide&&!s.original&&(work||works.find(v=>v.scene.id===s.id))?.view?.progress
  const badge=progress?'<span class="guideBadge">'+(progress===100?icon('check')+'Finished':Number(progress)+'%')+'</span>':''
  const preview=work?.preview||s.image
  const square=s.guide||s.areas||s.world||s.theme==='Favorites'||(own&&(theme||tab==='upload'))
  return '<article class="'+(pick?'favoritePick':'card')+(square?' squareCard':'')+'"><button '+action+'><div class="proof">'+badge+
    (preview?'<img loading="lazy" decoding="async" alt="" src="'+preview+'" data-thumb="'+s.id+'">':'')+
    (!work&&!status(s)?'<span class="need" data-need="'+s.id+'" aria-label="Download">'+icon('save')+'</span>':'')+
    '</div><h3>'+title+'</h3><small>'+line+'</small></button>'+
    (work?'<button class="workMenu" data-details="'+work.uid+'" aria-label="Painting options for '+title+'">'+icon('menu')+'</button>':
      own?'<button class="workMenu" data-drawing="'+s.id+'" aria-label="Edit drawing '+title+'">'+icon('menu')+'</button>':heart(s.id))+'</article>'
}
function favoriteShelf(results){
  // A heart moves a collection page into the personal shelf, never a duplicate.
  const groups=new Map([['Saved by you',[]]])
  for(const s of results){
    const name=favorite(s.id)?'Saved by you':s.group
    if(!groups.has(name))groups.set(name,[])
    groups.get(name).push(card(s))
  }
  return Array.from(groups,([name,items])=>items.length?
    '<h3 class="favoriteHeading">'+escapeText(name)+'</h3>'+items.join(''):'').join('')
}
function keepGoing(){
  const last=works[0],el=$('#continue')
  el.hidden=!(last&&tab==='browse'&&!theme&&!query&&!detail)
  if(el.hidden)return
  el.innerHTML='<button data-work="'+last.uid+'">'+(last.preview?'<img src="'+last.preview+'" alt="">':'')+'<span><small>Continue painting</small><strong>'+escapeText(last.scene.title)+'</strong></span>'+icon('more')+'</button>'
}
function render(){
  if($('#library').hidden)return
  const browse=tab==='browse',work=tab==='work',offline=tab==='offline',paired=tab==='reference',colors=tab==='colors'||paired
  const detailed=tab==='expert',upload=tab==='upload'
  const section=uploads.section(upload?$('#destination').value:theme)
  const local=readyOnly||!navigator.onLine
  keepGoing()
  for(const el of $$('[data-tab]'))el.setAttribute('aria-pressed',String(tab===el.dataset.tab))
  $('#books').hidden=!browse
  const showMeadow=browse&&theme===adventures&&!query&&!detail
  const farm=$('#adventures')
  farm.hidden=!showMeadow
  if(showMeadow)showFarm(farm,works,available,findScene)
  else farm.replaceChildren()
  $('#families').hidden=theme!=='Animals'
  $('#expertKinds').hidden=!detailed&&tab!=='hearts'
  for(const b of $$('[data-kind]'))b.setAttribute('aria-pressed',String(b.dataset.kind===family))
  for(const b of $$('[data-family]'))b.setAttribute('aria-pressed',String(b.dataset.family===family))
  $('#uploadPage').hidden=!upload
  $('#filters').hidden=upload&&!section
  $('#editSection').hidden=!section
  $('#uploadHere').hidden=!section||upload
  $('#searchBox').hidden=work||offline||upload
  $('#levelBox').hidden=work||offline||colors||detailed||upload||!!section
  $('#subject').hidden=$('#difficulties').hidden=!colors
  $('#pairIntro').hidden=!paired
  for(const b of $$('[data-difficulty]'))b.setAttribute('aria-pressed',String(b.dataset.difficulty===level))
  $('#offlineOnly').hidden=!local||work||offline||upload||!!section
    $('#customBook').hidden=!browse||local||!!(theme||query||detail)
  $('#offlineOnly').disabled=!navigator.onLine
  $('#offlineOnly').innerHTML='On this device'+(navigator.onLine?icon('close'):'')
  $('#gallery').hidden=$('[data-import]').hidden=!work
  $('#libraryTitle').textContent=showMeadow?'Around the World':browse?(theme?label(theme):'All scenes'):({expert:'Expert',reference:'Paint Along',colors:'Paint by Colors',hearts:label('Favorites'),work:'My work',offline:'Offline library'})[tab]
  const root=$('#cards')
  if(section)$('#libraryTitle').textContent=section.name
  root.className=offline?'downloads':''
  if(upload&&!section){root.replaceChildren();return}
  if(offline){
    root.innerHTML='<p class="intro">Keep pages on this device for days away from Wi-Fi. Your paintings stay on this device too. Save an editable backup before clearing website data.</p>'+
      '<div class="offlineInfo"></div>'+packs.map((name,i)=>'<div class="pack"><img alt="" src="'+cover(i)+'"><div><h3>'+(name==='Paint by Colors'?'Paint by Colors &amp; Paint Along':label(name))+'</h3><small data-count="'+i+'"></small></div><button data-pack="'+i+'"></button></div>').join('')
    refreshOffline();return
  }
  const own=uploads.shelf.drawings
  const source=section?own:detailed?expert:paired?references:colors?guided:tab==='hearts'?
    [...pages,...expert,...guided,...references,...worldPages,...favoritePages]:[...own,...pages]
  const subject=$('#subject').value
  const results=work?works:source.filter(s=>
    (!level||s.level===level)&&(!subject||s.group===subject)&&
    (!local||status(s))&&(tab!=='hearts'||s.theme==='Favorites'||favorite(s.id))&&
    (section?s.section===section.id:!theme||s.theme===theme)&&(!detail||s.level===detail)&&
    (!family||s.group===family)&&(!showMeadow||!s.id.startsWith('FRM-'))&&
    (!query||[s.title,s.brief,s.theme,s.group,s.section?uploads.section(s.section)?.name:label(s.theme)].join(' ').toLowerCase().includes(query)))
  const filtered=query||detail||level||subject||family
  if(section&&!filtered&&!results.length){
    $('#searchBox').hidden=true
    root.innerHTML=upload?'':'<div class="empty">'+icon('art')+'<h3>Use Upload to add your first drawing here.</h3></div>'
    return
  }
  if(tab==='hearts'&&results.length){root.innerHTML=favoriteShelf(results);return}
  root.innerHTML=results.map(entry=>work?card(findScene(entry.scene.id),entry):card(entry)).join('')||
    '<div class="empty">'+icon(work?'art':tab==='hearts'?'heart':'search')+'<h3>'+
    (work?'Your paintings will appear here':filtered?'No matching scenes':local?'No pages saved here yet':'Tap a heart to save a favorite')+'</h3>'+
    (filtered?'<button data-reset>Clear filters</button>':'<button data-browse>Browse scenes</button>')+'</div>'
}
export function libraryPosition(){
  if(activeDownload||uploads.choosing||$('#library').hidden)return null
  return {tab,theme:tab==='upload'?$('#destination').value:theme,detail,level,family,readyOnly,search:$('#search').value,subject:$('#subject').value,
    top:$('#library').scrollTop,left:$('#books').scrollLeft}
}
function changeTab(name,local=false,view={}){
  tab=name;readyOnly=local
  theme=name==='browse'&&(themes.includes(view.theme)||uploads.section(view.theme))?view.theme:''
  uploads.select(name==='upload'?view.theme:theme)
  family=view.family||''
  level=view.level||''
  if(tab==='expert'||tab==='hearts'){
    const kinds=$('#expertKinds'),groups=new Set((tab==='expert'?expert:favoritePages).map(s=>s.group))
    kinds.innerHTML=['',...groups].map(kind=>'<button data-kind="'+escapeText(kind)+'">'+(escapeText(kind)||'All')+'</button>').join('')
    kinds.scrollLeft=0
  }
  $('#level').value=detail=view.detail||''
  $('#search').value=view.search||''
  query=$('#search').value.trim().toLowerCase()
  $('#subject').value=view.subject||''
  for(const e of $$('[data-theme]'))e.setAttribute('aria-pressed',String(e.dataset.theme===theme))
  render()
  $('#library').scrollTop=view.top||0
  $('#books').scrollLeft=view.left||0
  if(uploads.section(theme)&&!view.left)$('#books [aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'})
}
export function worlds(kind){
  showWorlds(works,available,(page,work)=>callbacks.open(page.id,work,null,page.world),kind)
}
function openGallery(){
  showGallery(works,available,findScene,callbacks.animate,worlds)
}
function whatsNew(title){
  panel(title,`
    <div class="newsLead">
      <div>
        <h3>Animated gallery</h3>
        <p>In a Living Painting or a world, tap <b>Save to gallery</b>. Open <b>My work → Animated gallery</b> to watch it again. Your latest colors appear automatically.</p>
        <button class="primary" id="tryGallery">Open gallery</button>
      </div>
      <img src="updates/gallery.webp" alt="Watching a painting in the animated gallery">
    </div>
    <div class="newsTools">
      <div>
        <h3>Keep a favorite effect</h3>
        <p>Open <b>Presets</b> in a Living Painting. Name the effect, then tap it on another page to use the same placement and speed. Choose shapes separately for each drawing.</p>
        <img src="updates/presets.webp" alt="Named motion presets with effect and speed">
      </div>
      <div>
        <h3>Set the pace</h3>
        <p>Choose half, normal or double speed. The preview and the video share the same timing, from a slow 12-second drift to a quick 3-second loop.</p>
        <img src="updates/speed.webp" alt="A world playing at half speed with a twelve-second loop">
      </div>
    </div>
    <div class="choices"><button id="previous20">See version 2.0</button><button class="primary" data-close>Done</button></div>`,'news')
  on('#tryGallery',()=>{changeTab('work');openGallery()})
  on('#previous20',news20)
}
function news20(){
  panel('New in version 2.0',`
    <div class="newsLead">
      <div>
        <h3>Step into Worlds</h3>
        <p>Tap a butterfly, fish or balloon to color it. Go back to see your own brushstrokes flutter, swim or float through the scene.</p>
        <button class="primary" id="tryWorlds">Explore Worlds</button>
      </div>
      <img src="updates/garden.webp" alt="Three butterflies flying over the flower beds in Butterfly Garden">
    </div>
    <div class="newsTools">
      <div>
        <h3>Living Paintings</h3>
        <p>In <b>Save &amp; share</b>, open <b>Living Painting</b>. Tap to place butterflies, fireflies, waves, stars or rain. Use <b>Choose shapes</b> to keep waves in a lake or stars in the sky.</p>
        <img src="updates/living.webp" alt="Choosing an effect and positioning it on a painting">
      </div>
      <div>
        <h3>Save a moving picture</h3>
        <p>Tap <b>Save animation</b> in a world or a Living Painting to make a video loop. Your original stays editable.</p>
        <img src="updates/reef.webp" alt="The animation controls beneath the fish in Coral Cove">
      </div>
    </div>
    <div class="choices"><button id="previous14">See version 1.4</button><button class="primary" data-close>Done</button></div>`,'news')
  on('#tryWorlds',()=>worlds())
  on('#previous14',news14)
}
function news14(){
  panel('New in version 1.4',`
    <div class="newsLead">
      <div>
        <h3>Choose your paper</h3>
        <p>In Save &amp; share, tap <b>Paper finish</b>. Try Watercolor, Canvas or Cardstock. Tap the preview to zoom in, then drag to inspect the grain.</p>
        <p>Your strokes stay editable. Switch back to Plain at any time.</p>
      </div>
      <img src="updates/surface.webp" width="840" height="468" alt="A blue dewdrop and a painted petal magnified to show the canvas weave">
    </div>
    <div class="newsTools">
      <div>
        <h3>Save a time-lapse</h3>
        <p>Open <b>Time-lapse</b> in Save &amp; share. Watch the recorded stages, then tap <b>Save video</b>. The clip ends on your finished painting.</p>
        <img src="updates/movie.webp" width="720" height="653" alt="The final frame of a hibiscus time-lapse with the Save video button">
      </div>
      <div>
        <h3>Take your sketchbook with you</h3>
        <p>In Options, open <b>Sketchbook backup</b> and save a copy in Files. Restoring adds copies of your paintings and keeps the originals.</p>
        <img src="updates/book.webp" width="450" height="521" alt="Sketchbook backup with three paintings, favorites and saved brushes">
      </div>
    </div>
    <div class="choices"><button id="previous13">See version 1.3</button><button class="primary" data-close>Done</button></div>`,'news')
  on('#previous13',news13)
}
function news13(){
  panel('New in version 1.3',`
    <div class="newsLead">
      <div>
        <h3>Paint a whole pattern</h3>
        <p>Tap the chain beside the zoom tools. Pick matching petals, tiles or wings and tap <b>Link areas</b>. Lift your stylus to repeat a stroke in every linked shape.</p>
        <p>Tap a selected shape to leave it out. Undo takes back the whole stroke.</p>
      </div>
      <img src="updates/linked.webp" width="850" height="724" alt="Four striped hibiscus petals selected for linked coloring">
    </div>
    <div class="newsTools">
      <div>
        <h3>Try shading on a layer</h3>
        <p>Tap the stack beside the chain and choose <b>Add layer</b>. Brush in shadows, then adjust opacity or tap the eye to compare with your original.</p>
        <img src="updates/layers.webp" width="460" height="653" alt="A translucent layer named Petal glow above the original painting">
      </div>
      <div>
        <h3>Make a sunset or a glow</h3>
        <p>Choose <b>Gradient</b> and tap the ramp beside the two colors. Add up to four more. For a radial glow, drag from the center to the edge and lift.</p>
        <img src="updates/ramp.webp" width="452" height="553" alt="A radial gradient with a yellow center, apricot middle and berry edges">
      </div>
    </div>
    <div class="newsLead">
      <div>
        <h3>Follow the light</h3>
        <p>Tap the sun. Drag the light and its subject into place, then tap a suggested highlight or shadow to paint it yourself. The guide stays out of your finished image.</p>
      </div>
      <img src="updates/light.webp" width="830" height="425" alt="Light from the upper left with three suggested shades for a petal">
    </div>
    <div class="choices"><button id="previous12">See version 1.2</button><button class="primary" data-close>Done</button></div>`,'news')
  on('#previous12',news12)
}
function news12(){
  panel('New in version 1.2',`
    <div class="newsLead">
      <div>
        <h3>Paint the tiniest details</h3>
        <p>Hold still on a shape. Paint in the close-up. Tap the page to choose a spot, the arrows to move the window or Next to find an unfinished area.</p>
        <h3>Undo one shape</h3>
        <p>In the close-up, tap Undo area. Slide through recent edits from this session and restore just that shape.</p>
      </div>
      <img src="updates/detail.webp" width="1180" height="679" alt="A magnified dewdrop beside its petal">
    </div>
    <div class="newsTools">
      <div>
        <h3>Save a brush recipe</h3>
        <p>Tap the bookmark beside Shapes &amp; effects. Save a brush by name, then tap its preview to use the same colors and settings again.</p>
        <img src="updates/brushes.webp" width="482" height="462" alt="Saved cherry blossoms, a leaf brush and a sunset gradient">
      </div>
      <div>
        <h3>Make your own palettes</h3>
        <p>Open the palette menu and tap New palette. Pick up to 12 colors from recent strokes or mix new shades. Save the set for your next painting.</p>
        <img src="updates/swatches.webp" width="452" height="503" alt="Creating a palette with five colors from a hibiscus painting">
      </div>
    </div>
    <div class="choices"><button id="previousNews">See version 1.1</button><button class="primary" data-close>Done</button></div>`,'news')
  on('#previousNews',previousNews)
}
function previousNews(){
  panel('New in version 1.1',`
    <div class="newsLead">
      <div>
        <h3>Paint Along</h3>
        <p>Choose from 100 pictures. Tap the finished picture to pick a color. Zoom or pan your drawing and the reference follows.</p>
        <button id="tryAlong" class="primary">Try Paint Along<span data-icon="more"></span></button>
      </div>
      <img src="updates/along.webp" width="1366" height="1024" alt="A finished red fox beside the same drawing in progress with brown fur">
    </div>
    <div class="newsTools">
      <div>
        <h3>Layer color and texture</h3>
        <p>Tap the percentage to adjust opacity or try Leather and Stucco. Choose Short fur, Long fur or Fine hair and brush in the direction the fur grows.</p>
        <img src="updates/materials.webp" width="480" height="678" alt="Long fur selected with the opacity slider at 74%">
      </div>
      <div>
        <h3>Explore 24 palettes</h3>
        <p>Tap the palette name to browse 288 colors. Try a sky in Pastels or Watercolors, then pick a shade from Warm coats or Cool coats for the fox.</p>
        <img src="updates/palettes.webp" width="756" height="918" alt="The palette picker with a row of 12 swatches for each palette">
      </div>
    </div>`,'news')
  on('#tryAlong',()=>{
    closePanel()
    const tab=$('[data-tab="reference"]')
    tab.click()
    tab.focus({preventScroll:true})
  })
}
function details(work){
  panel(work.scene.title,row('openIt','art','Open painting')+row('another','copy','Color again','Start a separate copy of this page.')+
    row('animateIt','butterfly','Living Painting','Edit motion or save to the animated gallery.')+
    row('deleteIt','trash','Delete painting'))
  on('#openIt',()=>{closePanel();callbacks.open(work.scene.id,work)})
  on('#animateIt',()=>{closePanel();callbacks.animate(work)})
  on('#another',()=>{closePanel();callbacks.open(work.scene.id)})
  on('#deleteIt',()=>{
    panel('Delete this painting?','<p>This removes the saved colors from this device. The original page stays in the library.</p><div class="choices"><button data-close>Cancel</button><button id="confirmDelete" class="danger">Delete</button></div>')
    on('#confirmDelete',async()=>{
      try{
        await removeWork(work.uid)
        works=works.filter(w=>w.uid!==work.uid)
        closePanel();render()
      }catch{panel('Could not delete','<p>Try again after reopening the book.</p>')}
    })
  })
}
export function initLibrary(options){
  callbacks=options
  for(const group of [...new Set(guided.map(s=>s.group))].sort())$('#subject').add(new Option(group,group))
  $('#subject').onchange=render
  $('#difficulties').innerHTML=['','Easy','Medium','Hard','Expert'].map(d=>'<button data-difficulty="'+d+'">'+(d||'All levels')+'</button>').join('')
  const groups=[...new Set(scenes.filter(s=>s.theme==='Animals').map(s=>s.group))]
  $('#families').innerHTML=['',...groups].map(name=>'<button data-family="'+name+'">'+(name||'All animals')+'</button>').join('')
  $('#books').innerHTML='<button id="newSection" aria-label="+ New section" aria-haspopup="dialog"><i>'+icon('plus')+'</i><span>+ New</span></button>'+
    themes.map((name,i)=>'<button data-theme="'+name+'" aria-pressed="false"><img src="covers/'+featured[i]+'.webp" alt=""><span>'+label(name)+'</span></button>').join('')
  uploads.init([...themes.map(label),'All scenes','+ New'],id=>{
    changeTab(tab==='upload'?'upload':'browse',false,{theme:id})
  })
  on('#uploadHere',()=>changeTab('upload'))
  // Remember the announcement across deployments, including in other open tabs.
  const news=$('#whatsNew'),title=news.textContent.trim(),seenKey='seen.'+title
  news.hidden=pref(seenKey,false)
  news.onclick=()=>{
    whatsNew(title)
    news.hidden=true
    remember(seenKey,true)
  }
  window.addEventListener('storage',()=>{
    if(!news.hidden&&pref(seenKey,false))news.hidden=true
  })
  on('#worlds',()=>worlds())
  on('#gallery',openGallery)
  on('#librarySettings',callbacks.settings)
  on('#new',()=>callbacks.open('blank'))
  on('[data-import]',callbacks.importFile)
  on('#offlineOnly',()=>{readyOnly=false;render()})
  $('#cards').addEventListener('error',async e=>{
    const img=e.target,id=img.dataset.thumb
    if(!id)return
    delete img.dataset.thumb
    const scene=findScene(id),saved=works.find(w=>w.scene.id===id)?.preview
    // A connection drop can cancel an image request before it reaches the worker.
    if(!scene||scene.theme==='Uploads')return
    if(scene.image&&'caches' in window){
      try{
        const cached=await caches.match(scene.image)
        if(cached?.ok){
          // Offline WebKit can reject a FileReader read even for a cached Blob.
          const bytes=new Uint8Array(await cached.arrayBuffer())
          let data=''
          for(let i=0;i<bytes.length;i+=8192)data+=String.fromCharCode(...bytes.subarray(i,i+8192))
          if(img.isConnected)img.src='data:image/webp;base64,'+btoa(data)
          return
        }
      }catch{/* Storage can be unavailable in private browsing. */}
    }
    const i=packs.indexOf(scene.theme)
    if(i>=0)img.src=saved||cover(i)
  },true)
  $('#search').oninput=e=>{query=e.target.value.trim().toLowerCase();render()}
  $('#level').onchange=e=>{detail=e.target.value;render()}
  $('#library').addEventListener('click',e=>{
    const button=e.target.closest('button')
    if(!button)return
    const d=button.dataset
    if('tab' in d)changeTab(d.tab,readyOnly&&['browse','colors','reference','expert','hearts'].includes(d.tab))
    if('kind' in d){family=d.kind;button.scrollIntoView({block:'nearest',inline:'nearest'});render()}
    if('difficulty' in d){level=d.difficulty;render()}
    if('theme' in d){
      theme=theme===d.theme?'':d.theme
      uploads.select(theme)
      if(uploads.section(theme))$('#level').value=detail=''
      family='';$('#families').scrollLeft=0
      query='';$('#search').value=''
      if(theme===adventures){$('#level').value='';detail=''}
      for(const b of $$('[data-theme]'))b.setAttribute('aria-pressed',String(b.dataset.theme===theme))
      button.scrollIntoView({block:'nearest',inline:'nearest'})
      render()
      if(theme===adventures){
        const book=$('#library'),feature=$('#adventures')
        book.scrollTop+=Math.max(0,feature.getBoundingClientRect().top-70)
      }
    }
    if('family' in d){
      family=d.family
      button.scrollIntoView({block:'nearest',inline:'nearest'})
      render()
    }
    if('animal' in d){
      const s=findScene(d.animal),saved=works.find(w=>w.scene.id===s.id)
      if(!saved&&!navigator.onLine&&!status(s)){note(networkMessage);return}
      callbacks.open(s.id,saved)
    }
    if('reset' in d)changeTab(tab,false,{theme})
    if('drawing' in d)uploads.editDrawing(findScene(d.drawing))
    if('browse' in d)changeTab('browse')
    if('scene' in d){
      const s=findScene(d.scene)
      if(!navigator.onLine&&!status(s)){note(networkMessage);return}
      const saved=works.find(w=>w.scene.id===s.id)
      if(saved){
        panel(s.title,row('recent','art','Continue painting','Resume the most recent copy.')+row('another','copy','Color again','Start fresh and keep the original.'))
        on('#recent',()=>{closePanel();callbacks.open(s.id,saved)})
        on('#another',()=>{closePanel();callbacks.open(s.id)})
      }else callbacks.open(s.id)
    }
    if('heart' in d){toggleFavorite(d.heart);if(tab==='hearts')render()}
    if('work' in d||'details' in d){
      const work=works.find(w=>w.uid===(d.work||d.details))
      if(d.details)details(work);else callbacks.open(work.scene.id,work)
    }
    if('pack' in d)download(scenes.filter(s=>s.theme===packs[Number(d.pack)]))
    if('downloadAll' in d)download(scenes)
    if('openReady' in d)changeTab(d.openReady||'browse',true)
    if('stopDownload' in d)stop=true
  })
  window.addEventListener('online',()=>{render();if(!starterDone)startBook()})
  window.addEventListener('offline',render)
  navigator.serviceWorker?.addEventListener('controllerchange',refreshOffline)
}
export function hideLibrary(){
  if(!$('#library').hidden){
    shelfTop=$('#library').scrollTop
    bookOffset=$('#books').scrollLeft
    $('#library').hidden=true
  }
}
export async function showLibrary(to,view){
  try{works=await listWorks()}catch{works=[];note('Device storage unavailable. Export your picture before closing.')}
  $('#editor').hidden=true;$('#library').hidden=false
  if(to)changeTab(to,view?.readyOnly,view)
  else{
    render()
    $('#library').scrollTop=shelfTop
    $('#books').scrollLeft=bookOffset
  }
}
let stop=false
function refreshOffline(){
  if($('#library').hidden)return
  if(tab!=='offline'){
    for(const el of $$('[data-need]'))if(status(findScene(el.dataset.need)))el.remove()
    return
  }
  let total=0
  for(const [i,t] of packs.entries()){
    const pages=scenes.filter(s=>s.theme===t),pending=pages.filter(s=>!status(s)),done=pages.length-pending.length
    total+=done
    $('[data-count="'+i+'"]').textContent=done+' of '+pages.length+' pages'
    const button=$('[data-pack="'+i+'"]')
    button.textContent=pending.length?'Download':'Ready'
    button.disabled=activeDownload||!pending.length||!navigator.onLine
  }
  const mb=Math.ceil(scenes.filter(s=>!status(s)).reduce((n,s)=>n+s.bytes+s.previewBytes,0)/1e6)
  const shell=navigator.serviceWorker?.controller
  const info=$('.offlineInfo')
  if(!info.childElementCount)info.innerHTML='<div><strong></strong><small></small></div>'+
    '<button data-stop-download>Pause</button><button class="primary" data-download-all></button>'+
    '<button data-open-ready>Browse</button><button data-open-ready="hearts">'+label('Favorites')+'</button><button data-open-ready="reference">Paint Along</button><button data-open-ready="colors">Paint by Colors</button><button data-open-ready="expert">Expert</button>'
  $('.offlineInfo strong').textContent=total+' of '+scenes.length+' pages'
  $('.offlineInfo small').textContent=shell?'Offline app installed':location.protocol==='https:'?'Preparing offline app…':'Waiting for offline app'
  $('[data-stop-download]').hidden=!activeDownload
  $('[data-download-all]').hidden=activeDownload||!mb||!navigator.onLine
  $('[data-download-all]').textContent='Get all · '+mb+' MB'
  $('[data-open-ready=""]').hidden=!pages.some(status)
  $('[data-open-ready="expert"]').hidden=!expert.some(status)
  $('[data-open-ready="hearts"]').hidden=!favoritePages.some(status)
  $('[data-open-ready="reference"]').hidden=$('[data-open-ready="colors"]').hidden=!guided.some(status)
}
async function download(items,silent=false){
  if(activeDownload)return
  if(!navigator.onLine){if(!silent)note(networkMessage);return}
  activeDownload=true;stop=false;refreshOffline()
  const missing=items.filter(s=>!status(s))
  let failed=false
  async function next(){
    while(!stop&&missing.length){
      const s=missing.shift()
      try{
        await loadSource(s,available)
        refreshOffline()
        if('caches' in window){
          const cache=await caches.open('ocb-thumbnails-v1')
          const url=new URL(s.image,location.href).href
          if(!await cache.match(url))await cache.add(url)
        }
      }catch{failed=stop=true}
    }
  }
  await Promise.all(Array.from({length:silent?2:4},next))
  starterDone=scenes.filter(s=>s.starter).every(status)
  activeDownload=false
  refreshOffline()
  if((readyOnly||!navigator.onLine)&&tab!=='offline')render()
  if(failed&&!silent)note('Download paused. Check your connection and device storage, then try again.',5000)
  else if(!silent&&!stop)note('Pages saved for offline coloring.')
}
export function startBook(){
  if(navigator.serviceWorker)navigator.serviceWorker.ready.then(()=>refreshOffline()).catch(()=>{})
  return download(scenes.filter(s=>s.starter),true)
}
