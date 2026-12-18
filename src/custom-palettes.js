import {palettes} from './palettes.js'
import {chooseColor} from './shades.js'
import {closePanel,panel,pref,remember} from './ui.js'
import {icon} from './icons.js'

const HEX=/^#[0-9a-f]{6}$/i
const isColor=value=>typeof value==='string'&&HEX.test(value)

// User palettes have stable ids. Built-in positions are part of saved paintings.
function savedPalettes(){
  const saved=pref('palettes',[])
  if(!Array.isArray(saved))return []
  const ids=new Set(),list=[]
  for(const item of saved){
    const {id,name,colors}=item||{}
    if(typeof id!=='string'||!/^p-[a-f0-9-]{36}$/.test(id)||ids.has(id)||
      typeof name!=='string'||!name.trim()||name.length>40||
      !Array.isArray(colors)||!colors.length||colors.length>12||!colors.every(isColor))continue
    ids.add(id)
    list.push({id,name:name.trim(),colors:[...new Set(colors.map(c=>c.toLowerCase()))]})
  }
  return list
}

export function customPalette(id){
  if(typeof id==='string')return savedPalettes().find(p=>p.id===id)
}

// Read again before saving so an edit in another window won't be lost.
export function savePaletteChange(original,palette){
  const list=savedPalettes()
  const current=list.find(p=>p.id===original?.id)
  if(JSON.stringify(current)!==JSON.stringify(original)){
    return 'This palette changed in another window. Reopen it to continue.'
  }
  const next=list.filter(p=>p.id!==original?.id)
  if(palette)next.unshift(palette)
  remember('palettes',next)
  // Preferences can be denied or full. Keep the draft open in that case.
  if(JSON.stringify(pref('palettes',null))!==JSON.stringify(next)){
    return 'Could not save palettes. Check device storage and try again.'
  }
  return ''
}

function row({name,colors},id,active){
  const button=document.createElement('button')
  button.className='paletteRow'
  button.dataset.palette=id
  button.setAttribute('aria-pressed',String(id===active))
  button.innerHTML='<strong></strong><div>'+colors.map(c=>'<i data-tone="'+c+'" style="background:'+c+'"></i>').join('')+'</div>'
  button.firstChild.textContent=name
  return button
}

export function palettePicker(settings,selectColor,redraw){
  const mine=savedPalettes()
  const body=panel('Palettes','<div class="paletteHead"><h3>My palettes</h3><button id="newPalette">'+icon('plus')+'New palette</button></div>','palettes')
  for(const palette of mine){
    const line=document.createElement('div')
    line.className='customPalette'
    const edit=document.createElement('button')
    edit.dataset.editPalette=palette.id
    edit.setAttribute('aria-label','Edit '+palette.name)
    edit.innerHTML=icon('pencil')
    edit.onclick=()=>editor(palette)
    line.append(row(palette,palette.id,settings.palette),edit)
    body.append(line)
  }
  const builtIn=palettes.map((p,i)=>row(p,i,settings.palette))
  body.insertAdjacentHTML('beforeend','<h3 class="paletteHeading">Studio palettes</h3>')
  body.append(...builtIn.slice(8),...builtIn.slice(0,8))
  body.querySelector('#newPalette').onclick=()=>editor()
  body.onclick=e=>{
    const button=e.target.closest('[data-palette]')
    if(!button)return
    const id=button.dataset.palette
    settings.palette=id.startsWith('p-')?id:Number(id)
    selectColor(e.target.dataset.tone||button.querySelector('[data-tone]').dataset.tone)
    closePanel()
  }

  function editor(original){
    const current=isColor(settings.color)?settings.color.toLowerCase():palettes[0].colors[0]
    const previous=Array.isArray(settings.recent)?settings.recent.filter(isColor):[]
    const recent=[...new Set([current,...previous.map(c=>c.toLowerCase())])].slice(0,12)
    const colors=original?[...original.colors]:[current]
    let name=original?.name||''
    function show(message=''){
      const content=panel(original?'Edit palette':'New palette',`
        <label for="paletteTitle">Palette name</label>
        <input id="paletteTitle" maxlength="40" autocomplete="off" placeholder="Summer garden">
        <div class="paletteHead"><h3>Colors <span id="paletteCount"></span></h3>
          <button id="addPaletteColor">${icon('plus')}Add color</button></div>
        <div id="draftColors" class="paletteChips"></div>
        <small>Tap a swatch above to remove it.</small>
        <h3>Current &amp; recent</h3>
        <div id="paletteRecent" class="paletteChips"></div>
        <small id="paletteError" role="alert"></small>
        <div class="choices">
          ${original?'<button id="deletePalette" aria-label="Delete palette">'+icon('trash')+'</button>':''}
          <button id="cancelPalette">Cancel</button>
          <button class="primary" id="savePalette">Save &amp; use</button>
        </div>`,'paletteEditor')
      const get=id=>content.querySelector('#'+id)
      const title=get('paletteTitle'),save=get('savePalette'),error=get('paletteError')
      title.value=name
      error.textContent=message
      function update(){
        save.disabled=!colors.length||!title.value.trim()
      }
      title.oninput=()=>{name=title.value;update()}
      title.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&save.isConnected)save.click()}
      function draw(){
        get('paletteCount').textContent=colors.length+' / 12'
        get('addPaletteColor').disabled=colors.length===12
        get('draftColors').innerHTML=colors.map(c=>`<button data-remove="${c}" aria-label="Remove ${c}"><i style="background:${c}"></i></button>`).join('')+
          '<i aria-hidden="true"></i>'.repeat(12-colors.length)
        get('paletteRecent').innerHTML=recent.map(c=>`<button data-add="${c}" aria-label="Add ${c}" ${colors.includes(c)||colors.length===12?'disabled':''}><i style="background:${c}"></i></button>`).join('')
        update()
      }
      draw()
      get('draftColors').onclick=e=>{
        const remove=e.target.closest('[data-remove]')?.dataset.remove
        if(e.target.matches('#draftColors>i'))return get('addPaletteColor').click()
        if(!remove)return
        colors.splice(colors.indexOf(remove),1)
        if(!recent.includes(remove)){recent.unshift(remove);recent.length=Math.min(recent.length,12)}
        error.textContent=''
        draw()
      }
      get('paletteRecent').onclick=e=>{
        const add=e.target.closest('[data-add]')?.dataset.add
        if(!add||colors.length>=12||colors.includes(add))return
        colors.push(add)
        error.textContent=''
        draw()
      }
      get('addPaletteColor').onclick=()=>{
        // The picker shares this dialog. Return to the draft on Apply or Cancel.
        let picked
        chooseColor(colors.at(-1)||current,recent,c=>{picked=c})
        const dialog=content.closest('dialog')
        dialog.addEventListener('close',()=>{
          if(dialog.open)return
          if(picked&&colors.includes(picked))return show('That color is already in the palette.')
          if(picked)colors.push(picked)
          show()
        },{once:true})
      }
      get('cancelPalette').onclick=()=>palettePicker(settings,selectColor,redraw)
      save.onclick=()=>{
        const palette={id:original?.id||'p-'+crypto.randomUUID(),name:title.value.trim(),colors}
        error.textContent=savePaletteChange(original,palette)
        if(error.textContent)return
        settings.palette=palette.id
        selectColor(colors.includes(current)?current:colors[0])
        closePanel()
      }
      if(original)get('deletePalette').onclick=()=>{
        content.querySelector('.choices').innerHTML='<button id="keepPalette">Keep</button><button class="danger" id="confirmDeletePalette">Delete palette</button>'
        get('keepPalette').onclick=()=>show()
        get('confirmDeletePalette').onclick=()=>{
          error.textContent=savePaletteChange(original,null)
          if(error.textContent)return
          if(settings.palette===original.id){
            settings.palette=0
            remember('settings',settings)
            redraw()
          }
          palettePicker(settings,selectColor,redraw)
        }
      }
    }
    show()
  }
}
