import {$,on,panel,closePanel,busy} from './ui.js'
import {icon} from './icons.js'
import {digest,listUploads,updateUploads} from './storage.js'
import {compileOutline} from './outline.js'

const first={id:'section-uploads',name:'My drawings'}
export let shelf={sections:[],drawings:[]}
export let choosing=false
export const section=id=>shelf.sections.find(s=>s.id===id)
let change,builtIns
const destination=()=>$('#destination').value
const clean=text=>text.replace(/[<>\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim()
const message=error=>error.name==='QuotaExceededError'?'This device is out of space. Free up some storage and try again.':
  error.name==='Error'?error.message:'Could not save here. Check your browser storage and try again.'

function options(select,id){
  const sections=shelf.sections.length?shelf.sections:[first]
  select.replaceChildren(...sections.map(row=>new Option(row.name,row.id)))
  if(section(id))select.value=id
}
function refresh(data,id){
  shelf=data
  options($('#destination'),id)
  // Insert user-provided names as text, including in the horizontally scrolling shelf.
  const strip=$('#books'),anchor=$('#newSection')
  strip.querySelectorAll('.ownSection').forEach(el=>el.remove())
  const buttons=shelf.sections.map(row=>{
    const b=document.createElement('button'),name=document.createElement('span')
    b.dataset.theme=row.id;b.className='ownSection'
    b.title=name.textContent=row.name
    const cover=shelf.drawings.find(d=>d.section===row.id)
    if(cover){
      const img=new Image()
      img.alt='';img.src=cover.image;b.append(img)
    }else b.innerHTML='<i>'+icon('art')+'</i>'
    b.append(name)
    return b
  })
  anchor.after(...buttons)
}
export async function load(){
  refresh(await listUploads(),destination())
  return shelf.sections.length>0
}
export function select(id){
  if(section(id))$('#destination').value=id
  $('#uploadStatus').replaceChildren()
}

function edit(row,drawing=false){
  const key=drawing?'drawing':'section',input=key+'Name',action=drawing?'saveDrawing':'saveSection'
  const body=panel(!row?'New section':drawing?'Edit drawing':'Edit section',
    '<form class="uploadForm"><label for="'+input+'">'+(drawing?'Drawing':'Section')+' name</label>'+
    '<input type="text" autocomplete="off" required id="'+input+'" maxlength="'+(drawing?72:36)+'" placeholder="'+(drawing?'Drawing title':'My sketches')+'">'+
    (drawing?'<label for="moveTo">Section</label><select id="moveTo"></select>':'')+
    '<small role="alert"></small><div class="choices"><button type="button" data-close>Cancel</button>'+
    '<button class="primary" id="'+action+'">'+(row?'Save':'Create section')+'</button></div></form>'+
    (row&&(drawing||!shelf.drawings.some(d=>d.section===row.id))?'<button class="removeUpload">Remove '+key+'</button>':''))
  const field=$('#'+input),form=body.querySelector('form')
  field.value=row?.title||row?.name||''
  if(drawing)options($('#moveTo'),row.section)
  field.focus();field.select()
  form.onsubmit=async event=>{
    event.preventDefault()
    const name=clean(field.value),id=row?.id||'section-'+crypto.randomUUID()
    const target=drawing?$('#moveTo').value:id
    $('#'+action).disabled=true
    try{
      if(!name)throw Error('Enter a '+key+' name.')
      const data=await updateUploads(({sections,drawings})=>{
        const current=(drawing?drawings:sections).find(s=>s.id===id)
        if(row&&!current)throw Error('This '+key+' was removed in another tab.')
        if(drawing){
          if(!sections.some(s=>s.id===target))throw Error('Choose an existing section.')
          current.title=name;current.section=target
        }else{
          if([...builtIns,...sections.filter(s=>s.id!==id).map(s=>s.name)].some(n=>n.toLowerCase()===name.toLowerCase()))
            throw Error('That section name is already in use.')
          if(current)current.name=name
          else sections.unshift({id,name})
        }
      })
      refresh(data,target)
      closePanel();change(target)
    }catch(error){
      form.querySelector('small').textContent=message(error)
      form.querySelector('button.primary').disabled=false
    }
  }
  const remove=body.querySelector('.removeUpload')
  if(remove)remove.onclick=()=>{
    const confirm=panel('Remove '+key+'?',
      '<p></p><small role="alert"></small><div class="choices"><button data-close>Cancel</button><button class="danger" id="removeUpload">Remove</button></div>')
    confirm.querySelector('p').textContent=drawing?'Remove “'+row.title+'” from your library? Your paintings will stay in My work.':'Remove the empty section “'+row.name+'”?'
    on('#removeUpload',async()=>{
      try{
        const data=await updateUploads(s=>{
          if(drawing)s.drawings=s.drawings.filter(d=>d.id!==row.id)
          else{
            if(s.drawings.some(d=>d.section===row.id))throw Error('Move the drawings out of this section first.')
            s.sections=s.sections.filter(v=>v.id!==row.id)
          }
        },drawing?{removeSha:row.sha}:null)
        refresh(data,row.section);closePanel();change(row.section||'')
      }catch(error){confirm.querySelector('small').textContent=message(error)}
    })
  }
}
export function editDrawing(row){edit(row,true)}

async function addFiles(files){
  if(!files.length||!$('#busy').hidden)return
  const target=destination(),status=$('#uploadStatus')
  status.replaceChildren()
  const issues=[]
  let count=0,data
  try{
    // Decode sequentially so the device needs memory for only one full page.
    for(const [i,file] of files.entries()){
      busy(files.length>1?'Preparing drawing '+(i+1)+' of '+files.length+'…':'Preparing your drawing…')
      try{
        const {w,h,source,thumbnail}=await compileOutline(file)
        const sha=await digest(source),id='upload-'+sha
        const title=clean(file.name.replace(/\.[^.]+$/,'').replaceAll('_',' ')).slice(0,72)||'Untitled drawing'
        data=await updateUploads(({sections,drawings})=>{
          const exists=drawings.find(d=>d.id===id)
          if(exists)throw Error('Already in “'+sections.find(s=>s.id===exists.section).name+'”.')
          if(!sections.length&&target===first.id)sections.push(first)
          if(!sections.some(s=>s.id===target))throw Error('Choose an existing section and try again.')
          drawings.unshift({id,title,w,h,sha,bytes:source.byteLength,image:thumbnail,theme:'Uploads',section:target})
        },{sha,buffer:source})
        count++
      }catch(error){
        issues.push((files.length>1?file.name+' — ':'')+message(error))
      }
    }
    if(data){refresh(data,target);change(target)}
    if(count)status.textContent=(count===1?'Drawing ready.':'Drawings ready.')+' Choose a page below to start coloring.'
    for(const issue of issues){
      const el=document.createElement('p')
      el.textContent=issue
      status.append(el)
    }
    const result=issues.length?status:$('#cards .card')
    result?.scrollIntoView({block:'nearest'})
  }finally{busy('')}
}

export function init(names,changed){
  builtIns=names;change=changed
  const zone=$('#dropZone'),input=$('#uploadFiles')
  options($('#destination'))
  on('#newSection',()=>edit())
  on('#addDestination',()=>edit())
  on('#editSection',()=>edit(section(destination())))
  $('#destination').onchange=()=>change(destination())
  zone.onclick=()=>{choosing=true;input.click()}
  input.oncancel=()=>{choosing=false}
  input.onchange=()=>{
    choosing=false
    const files=[...input.files]
    input.value=''
    addFiles(files)
  }
  zone.ondragover=event=>{
    event.preventDefault()
    event.dataTransfer.dropEffect='copy'
    zone.classList.add('dragging')
  }
  zone.ondragleave=event=>{if(!zone.contains(event.relatedTarget))zone.classList.remove('dragging')}
  zone.ondrop=event=>{
    event.preventDefault()
    zone.classList.remove('dragging')
    addFiles([...event.dataTransfer.files])
  }
  // Keep the book open if a file lands just outside the drop target.
  for(const type of ['dragover','drop'])window.addEventListener(type,e=>{
    if(e.dataTransfer?.types.includes('Files'))e.preventDefault()
  })
}
