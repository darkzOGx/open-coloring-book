import {panel,closePanel,busy,deliver,note,renderIcons} from './ui.js'
import {listWorks} from './storage.js'
import {packBook,readBook,restoreBook} from './sketchbook.js'
import {bookPreferences} from './book-preferences.js'
import {catalog,available} from './library.js'
import {previousGuides} from './guide-history.js'

const progress=verb=>(n,count)=>busy(verb+' painting '+n+' of '+count+'…')
const count=(n,one,many=one+'s')=>n+' '+(n===1?one:many)
const date=ms=>new Date(ms).toLocaleDateString(undefined,{dateStyle:'medium'})

function summary(n,prefs,previews){
  const strip=document.createElement('div')
  strip.className='bookStrip'
  for(const src of previews){
    const img=document.createElement('img')
    img.alt='';img.src=src
    strip.append(img)
  }
  if(!previews.length){
    strip.innerHTML='<span data-icon="library"></span>'
    renderIcons(strip)
  }
  const info=document.createElement('section')
  info.className='bookSummary'
  info.append(strip)
  const heading=document.createElement('h3'),detail=document.createElement('small')
  heading.textContent=count(n,'painting')
  const parts=[count(prefs.favorites.length,'favorite'),count(prefs.palettes.length,'custom palette'),count(prefs.recipes.length,'recipe')]
  if(prefs.motionPresets?.length)parts.push(count(prefs.motionPresets.length,'motion preset'))
  if(Object.keys(prefs.worldLoops||{}).length)parts.push(count(Object.keys(prefs.worldLoops).length,'world'))
  detail.textContent=parts.join(' · ')
  info.append(heading,detail)
  return info
}

// The dialog is shared. Release file handles and painting previews on cancel.
function release(body){
  const dialog=body.closest('dialog')
  const cleanup=()=>{
    if(dialog.open&&body.firstElementChild===first)return
    dialog.removeEventListener('close',cleanup)
    if(body.firstElementChild===first)body.replaceChildren()
  }
  const first=body.firstElementChild
  dialog.addEventListener('close',cleanup)
}

export async function bookMenu(ready,chooseFile){
  closePanel()
  busy('Gathering your paintings…')
  try{
    if(!await ready())return
    const works=await listWorks(),prefs=bookPreferences()
    const body=panel('Sketchbook backup',
      '<p>Save your paintings, layers, animated gallery, motion presets and time-lapses along with your favorites, palettes, brush recipes and settings.</p>'+
      '<div class="bookButtons"><button class="primary" id="saveBook"><span data-icon="save"></span>Save sketchbook</button>'+
      '<button id="loadBook"><span data-icon="import"></span>Restore from a file</button></div>'+
      '<small>Keep a copy in Files before switching devices or clearing browser data. This file includes your artwork and personal settings.</small>','bookMenu')
    body.prepend(summary(works.length,prefs,works.filter(w=>w.preview).slice(0,3).map(w=>w.preview)))
    release(body)
    body.querySelector('#loadBook').onclick=chooseFile
    body.querySelector('#saveBook').onclick=async()=>{
      closePanel()
      busy('Preparing your sketchbook…')
      try{
        const blob=await packBook(works,catalog,previousGuides,progress('Saving'))
        const extension=document.querySelector('#file').accept.split(',')[0]+'book'
        await deliver(blob,document.title+' '+new Date().toISOString().slice(0,10)+extension)
      }catch(e){
        note(e.message==='Book changed'?'A painting changed in another window. Save the sketchbook again.':
          'Couldn’t save the whole sketchbook. Check device storage and try again.',6000)
      }finally{busy('')}
    }
  }catch{note('Couldn’t read the sketchbook. Check device storage and try again.',5000)}
  finally{busy('')}
}

export async function offerBook(file,ready,opened){
  const book=await readBook(file,catalog)
  if(!book)return false
  if(!await ready())return true
  const body=panel('Restore sketchbook?',
    '<p>This adds a copy of each painting and merges your gallery, motion presets, favorites, palettes and recipes. Existing paintings stay as they are.</p>'+
    '<label class="bookSettings"><input type="checkbox" id="bookSettings">Use the saved brush and device settings</label>'+
    '<div class="choices"><button data-close>Cancel</button><button class="primary" id="restoreBook">Restore</button></div>','bookMenu')
  const info=summary(book.entries.length,book.preferences,[])
  const when=document.createElement('small')
  when.textContent='Saved '+date(book.created)
  info.append(when)
  body.prepend(info)
  const settings=body.querySelector('#bookSettings')
  settings.parentElement.hidden=!Object.keys(book.plan.settings).length
  release(body)
  body.querySelector('#restoreBook').onclick=async()=>{
    const use=settings.checked
    closePanel()
    busy('Restoring your sketchbook…')
    let rows
    try{
      rows=await restoreBook(book,catalog,previousGuides,use,progress('Restoring'))
      for(const row of rows)if(row.sha)available.add(row.sha)
    }catch(e){
      note(e.name==='QuotaExceededError'?'Not enough space. Free up storage and try again.':
        'Couldn’t restore this sketchbook. Check the file and available space. Your paintings are safe.',6500)
      return
    }finally{busy('')}
    await opened(use?book.plan.settings:null)
    note(rows.length?'Restored '+count(rows.length,'painting')+' to My work.':'Sketchbook preferences restored.')
  }
  return true
}
