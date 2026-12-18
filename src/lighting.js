import {clamp,hex,rgb} from './paint.js'
import {panel,closePanel} from './ui.js'

const pigment=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)
const unit=n=>clamp(n,0,1)

// Save page-relative positions, never screen coordinates or painted pixels.
export function lightingSettings(value){
  if(!value)return null
  const {sx,sy,x,y,base,pick}=value
  if(![sx,sy,x,y].every(n=>Number.isFinite(n)&&n>=0&&n<=1)||!pigment(base)||!pigment(pick))return null
  return {sx,sy,x,y,base:base.toLowerCase(),pick:pick.toLowerCase()}
}

const directions=['right','lower right','bottom','lower left','left','upper left','top','upper right']
export function lightShades({sx,sy,x,y,base},aspect){
  const dx=(sx-x)*aspect,dy=sy-y,d=Math.hypot(dx,dy)
  const direct=d<.015,nx=direct?0:dx/d,ny=direct?0:dy/d
  const i=(Math.round(Math.atan2(dy,dx)*4/Math.PI)+8)%8
  const from=direct?'center':directions[i],shade=direct?'edges':directions[(i+4)%8]
  // Nearby light has stronger contrast. Raking light warms the lit face,
  // with a complementary cool shadow. Light from below reverses the tint.
  const strength=.62-.31*d/Math.hypot(aspect,1)
  const warmth=.24*Math.abs(nx)-.16*ny
  const mix=(target,amount,weights)=>hex(rgb(base).map((v,i)=>Math.round(v+(target-v)*amount*weights[i])))
  const highlight=mix(255,strength,[1+Math.min(0,warmth),.97,1-Math.max(0,warmth)])
  const shadow=mix(0,.36+.43*strength,[.9+Math.min(0,warmth),.92,.93-Math.max(0,warmth)])
  return {highlight,base,shadow,from,shade,nx,ny}
}

function ray(parent){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.classList.add('lightRay')
  svg.setAttribute('aria-hidden','true')
  svg.innerHTML='<path stroke="#fff" stroke-width="3"/><path stroke="#9c6213" stroke-width="1.6" stroke-dasharray="5 4"/>'+
    '<g stroke="#fff" stroke-width="2"><circle r="13" fill="#ffbb30" stroke-width="3"/><circle r="7" fill="#ffef9e"/></g>'+
    '<g fill="none"><circle r="10" stroke="#fff" stroke-width="6"/><circle r="10" stroke="#135d55" stroke-width="3"/></g>'
  parent.append(svg)
  return svg
}

function position(svg,light,w,h,left=0,top=0){
  const a=(left+w*light.sx)+' '+(top+h*light.sy),b=(left+w*light.x)+' '+(top+h*light.y)
  const [line,dashes,source,target]=svg.children
  for(const p of [line,dashes])p.setAttribute('d','M'+a+' L'+b)
  source.setAttribute('transform','translate('+a+')')
  target.setAttribute('transform','translate('+b+')')
}

// A non-interactive guide outside the sheet, excluded from saves and exports.
export function showLighting(studio,light){
  const svg=studio.el.querySelector('.lightRay')
  if(!studio.p||!light){svg?.remove();return}
  position(svg||ray(studio.el),light,studio.p.w*studio.scale,studio.p.h*studio.scale,studio.left,studio.top)
}

// Cache the selected silhouette at preview resolution. Blank pages and
// targets on a line use a small round sample instead of a region mask.
function preview(canvas,paper){
  const {width:w,height:h}=canvas,c=canvas.getContext('2d')
  const mask=c.createImageData(w,h)
  let last,cx,cy,rx,ry
  return (light,tones)=>{
    const {x,y}=light,{highlight,base,shadow,nx,ny}=tones
    const id=paper.region({x:Math.min(paper.w-1,x*paper.w),y:Math.min(paper.h-1,y*paper.h)})
    if(id&&id!==last){
      let l=w,r=0,t=h,b=0
      mask.data.fill(0)
      for(let j=0;j<h;j++){
        const start=Math.floor((j+.5)*paper.h/h)*paper.w
        for(let i=0;i<w;i++){
          const k=start+Math.floor((i+.5)*paper.w/w)
          if(paper.labels[k]!==id)continue
          mask.data[4*(j*w+i)+3]=255-paper.ink[k]
          l=Math.min(l,i);r=Math.max(r,i);t=Math.min(t,j);b=Math.max(b,j)
        }
      }
      cx=(l+r+1)/2;cy=(t+b+1)/2;rx=(r-l+1)/2;ry=(b-t+1)/2
    }
    last=id
    if(id&&rx>0)c.putImageData(mask,0,0)
    else{
      cx=x*w;cy=y*h;rx=ry=Math.min(w,h)*.12
      c.clearRect(0,0,w,h);c.beginPath();c.arc(cx,cy,rx,0,2*Math.PI);c.fill()
    }
    const length=Math.abs(nx)*rx+Math.abs(ny)*ry
    const gradient=length?c.createLinearGradient(cx+nx*length,cy+ny*length,cx-nx*length,cy-ny*length):
      c.createRadialGradient(cx,cy,0,cx,cy,Math.max(rx,ry))
    gradient.addColorStop(0,highlight);gradient.addColorStop(.5,base);gradient.addColorStop(1,shadow)
    c.save();c.globalCompositeOperation='source-in';c.fillStyle=gradient;c.fillRect(0,0,w,h);c.restore()
  }
}

export function lightingPicker(studio,color,settings,apply){
  const {w,h}=studio.p,focus=studio.detail?.center||studio.view()
  const light=lightingSettings(settings)||{sx:.18,sy:.18,x:unit(focus.x/w),y:unit(focus.y/h)}
  // Picking a suggested tone shouldn't compound the mix next time.
  if(light.pick!==color.toLowerCase())light.base=light.pick=color.toLowerCase()
  const body=panel('Light guide',
    '<div id="lightMap" tabindex="0" aria-label="Light preview. Use arrow keys to move the selected point."></div>'+
    '<div class="lightControls"><div class="lightMode">'+
      '<button id="lightSource" aria-pressed="true">Light</button><button id="lightTarget" aria-pressed="false">Subject</button></div>'+
    '<small>Drag either point or tap to place it.</small>'+
    '<div id="lightAdvice" aria-live="polite"></div>'+
    '<div class="lightTones"><button data-light-tone="highlight">Highlight</button><button data-light-tone="base">Base</button><button data-light-tone="shadow">Shadow</button></div>'+
    '<small>Tap a shade to paint it by hand.</small>'+
    '<div class="choices">'+(settings?'<button id="lightOff">Turn off</button>':'<button data-close>Cancel</button>')+
      '<button id="lightApply" class="primary">Keep guide</button></div></div>','lightingMenu')
  const map=body.querySelector('#lightMap'),scene=studio.render(Math.round(640*Math.min(1,w/h)))
  const sample=document.createElement('canvas')
  sample.width=scene.width;sample.height=scene.height
  map.style.setProperty('--aspect',w/h)
  map.append(scene,sample)
  const paintSample=preview(sample,studio.p),svg=ray(map)
  const source=body.querySelector('#lightSource'),target=body.querySelector('#lightTarget')
  const advice=body.querySelector('#lightAdvice'),swatches=body.querySelectorAll('[data-light-tone]')
  let movingSource=true,tones,pointer=null
  function select(value){
    movingSource=value
    source.setAttribute('aria-pressed',value);target.setAttribute('aria-pressed',!value)
  }
  function draw(){
    tones=lightShades(light,w/h)
    position(svg,light,map.clientWidth,map.clientHeight)
    paintSample(light,tones)
    const text='Light from '+tones.from+' · Shade '+tones.shade
    if(advice.textContent!==text)advice.textContent=text
    for(const b of swatches){
      const pigment=tones[b.dataset.lightTone]
      b.style.setProperty('--tone',pigment)
      b.setAttribute('aria-label',b.textContent+' '+pigment)
    }
  }
  function move(x,y){
    if(movingSource){light.sx=unit(x);light.sy=unit(y)}
    else{light.x=unit(x);light.y=unit(y)}
    draw()
  }
  source.onclick=()=>select(true);target.onclick=()=>select(false)
  map.onpointerdown=e=>{
    if(pointer!==null||e.button!==0)return
    const r=map.getBoundingClientRect()
    const distance=(x,y)=>Math.hypot(e.clientX-r.left-x*r.width,e.clientY-r.top-y*r.height)
    const a=distance(light.sx,light.sy),b=distance(light.x,light.y)
    if(Math.min(a,b)<20&&Math.abs(a-b)>4)select(a<b)
    pointer=e.pointerId;map.setPointerCapture(pointer);map.onpointermove(e)
  }
  map.onpointermove=e=>{
    if(e.pointerId!==pointer)return
    const r=map.getBoundingClientRect()
    move((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)
  }
  map.onlostpointercapture=()=>{pointer=null}
  map.onkeydown=e=>{
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    if(!delta)return
    e.preventDefault()
    move((movingSource?light.sx:light.x)+delta[0]*.02,(movingSource?light.sy:light.y)+delta[1]*.02)
  }
  const observer=new ResizeObserver(draw)
  observer.observe(map)
  const dialog=body.closest('dialog')
  const cleanup=()=>{
    if(dialog.open&&map.isConnected)return
    dialog.removeEventListener('close',cleanup)
    observer.disconnect()
    scene.width=sample.width=1
    if(map.parentElement===body)body.replaceChildren()
  }
  dialog.addEventListener('close',cleanup)
  for(const b of swatches)b.onclick=()=>{
    light.pick=tones[b.dataset.lightTone]
    closePanel();apply(light,light.pick)
  }
  body.querySelector('#lightApply').onclick=()=>{closePanel();apply(light)}
  if(settings)body.querySelector('#lightOff').onclick=()=>{closePanel();apply(null)}
  draw()
}
