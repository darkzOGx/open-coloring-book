import {makeActor} from './actors.js'

export const effects=[
  ['butterflies','Butterflies','butterfly','Drag to guide the butterflies. Their wings pick up colors from your painting.',.42],
  ['fireflies','Fireflies','glow','Drag to gather the fireflies around a favorite detail.',.62],
  ['waves','Waves','waves','Drag to set the waterline and place the sun’s reflection.',.58],
  ['stars','Stars','star','Drag to the bottom of the sky to place a shooting star.',.42],
  ['rain','Rain','rain','Drag sideways to steer the rain and up or down to place the splashes.',.79]
]
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n))
// Bound the list to leave space for layer and brush settings in the
// editable file's 8 KiB header, even for five-digit region IDs.
export const shapeLimit=128
export const canMask=effect=>effect==='waves'||effect==='stars'
export function motionSettings(value){
  if(!effects.some(([id])=>value?.effect===id)||![value.x,value.y].every(Number.isFinite))return null
  const out={effect:value.effect,x:clamp(value.x,0,1),y:clamp(value.y,0,1)}
  if(value.speed===.5||value.speed===2)out.speed=value.speed
  // 2.0 paintings with a saved effect already belong in the gallery.
  if(value.listed===false)out.listed=false
  if(canMask(value.effect)&&Array.isArray(value.regions)){
    const ids=value.regions.slice(0,shapeLimit).filter(id=>Number.isInteger(id)&&id>0&&id<=65535)
    if(ids.length)out.regions=[...new Set(ids)]
  }
  return out
}
const {sin,cos,PI}=Math,turn=2*PI
// Stable particle paths. Every oscillator completes a whole number of
// cycles per clip, including drops that start above the picture.
const seeds=Array.from({length:230},(_,i)=>{
  const f=n=>((i+.5)*n)%1
  return [f(.618034),f(.414214),f(.754878),f(.56984)]
})
function pigments(page){
  const probe=document.createElement('canvas')
  probe.width=probe.height=80
  const c=probe.getContext('2d')
  c.drawImage(page,0,0,80,80)
  const {data}=c.getImageData(0,0,80,80),bins=new Map()
  probe.width=probe.height=1
  for(let n=0;n<data.length;n+=4){
    const r=data[n],g=data[n+1],b=data[n+2]
    if(Math.max(r,g,b)-Math.min(r,g,b)<40)continue
    const key=(r>>5)*64+(g>>5)*8+(b>>5)
    if(!bins.has(key))bins.set(key,{rgb:[r,g,b],count:0})
    bins.get(key).count++
  }
  const colors=[]
  for(const {rgb} of [...bins.values()].sort((a,b)=>b.count-a.count)){
    if(colors.every(other=>other.some((v,i)=>Math.abs(v-rgb[i])>54)))colors.push(rgb)
    if(colors.length===3)break
  }
  return colors.map(rgb=>{
    const mix=(n,k)=>'#'+rgb.map(v=>Math.round(v*(1-k)+n*k).toString(16).padStart(2,'0')).join('')
    return [mix(0,0),mix(12,.65),mix(255,.83),mix(255,.36),mix(255,.65),mix(32,.28)]
  })
}
function wash(c,h,edge,top,bottom){
  const g=c.createLinearGradient(0,0,0,edge)
  g.addColorStop(0,top);g.addColorStop(1,bottom)
  c.fillStyle=g;c.fillRect(0,0,960,h)
}
function glow(c,x,y,r,star){
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,'#fffff0');g.addColorStop(.16,star?'#fffbd9bb':'#ffed66e0')
  g.addColorStop(.48,star?'#beaaff50':'#ffb93866');g.addColorStop(1,star?'#546cfa00':'#ffa31400')
  c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
  c.fillStyle='#ffffe8';c.beginPath()
  if(star&&r>7){
    c.moveTo(x,y-r)
    for(const [a,b] of [[1,0],[0,1],[-1,0],[0,-1]])c.quadraticCurveTo(x,y,x+a*r*.85,y+b*r)
  }else c.arc(x,y,r*.16,0,turn)
  c.fill()
}
function night(c,t,h,x,y,star){
  const edge=clamp(y,90,h)
  if(star)wash(c,h,edge*1.18,'#11195485','#46408500')
  else wash(c,h,h,'#34145418','#101a5266')
  for(const [i,[u,v,a,b]] of seeds.slice(0,star?94:44).entries()){
    const phase=t*(2+i%3)+turn*a
    const blink=.5+.5*cos(phase),radius=(.33+blink*.67)*(.46+b)
    c.globalAlpha=.22+.78*blink
    if(star)glow(c,u*960,v*edge,radius*(i%5===0?14:5),true)
    else glow(c,x+(u-.5)*680+44*sin(t+a*turn),y+(v-.5)*h*.57+26*cos(t*2+b*turn),20*radius,false)
  }
  if(!star)return
  const f=t/turn
  if(f>.51&&f<.75){
    const p=(f-.51)/.24,px=x+(.5-p)*460,py=(.2+.58*p)*edge
    c.globalAlpha=sin(p*PI)
    const g=c.createLinearGradient(px,py,px+120,py-.15*edge)
    g.addColorStop(0,'#fff7cd');g.addColorStop(1,'#ffffff00')
    c.fillStyle=g;c.beginPath();c.moveTo(px,py-2);c.lineTo(px+120,py-.15*edge);c.lineTo(px,py+2);c.fill()
    glow(c,px,py,11,true)
  }
}
function rain(c,t,h,x,y){
  wash(c,h,h,'#24386252','#386faf0a')
  const wind=(x/960-.5)*.82+.04*sin(t),ground=clamp(y,60,h-8)
  c.lineCap='round'
  for(const [i,[u,v,a,b]] of seeds.entries()){
    const cycle=(a+(6+i%5)*t/turn)%1
    const end=ground+v*(h-ground),py=cycle*(end+46)-25,px=u*1160-100+(py-end)*wind
    const len=8+b*21
    c.lineWidth=.7+b*1.8
    c.strokeStyle=i%3?'#e5faff':'#558ab9'
    c.globalAlpha=.24+.42*b
    if(py<end){
      c.beginPath();c.moveTo(px,py);c.lineTo(px-wind*len,py-len);c.stroke()
    }
    if(i%4===0){
      const age=(v+3*t/turn)%1
      c.globalAlpha=.75*(1-age)
      c.beginPath();c.ellipse(u*960,end,2+age*22,1+age*4,0,0,turn);c.stroke()
    }
  }
}
function waves(c,t,h,x,y){
  const top=clamp(y,0,h-58),depth=h-top
  c.beginPath();c.rect(0,top,960,depth);c.clip()
  const sea=c.createLinearGradient(0,top,0,h)
  sea.addColorStop(0,'#18bca610');sea.addColorStop(1,'#00769744')
  c.fillStyle=sea;c.fillRect(0,top,960,depth)
  // Narrow ripples at the horizon broaden and roll towards the shore.
  for(let i=0;i<11;i++){
    const d=((i+t/PI)%11)/11
    const crest=px=>top+depth*d**1.6+(3+9*d)*sin(px*.013+d*19+t)+4*cos(px*.03-t*2)
    c.globalAlpha=.55*sin(PI*d);c.beginPath();c.moveTo(0,crest(0))
    for(let px=8;px<=960;px+=8)c.lineTo(px,crest(px))
    c.lineWidth=1+d*3;c.strokeStyle='#eefffc';c.stroke()
    for(let px=960;px>=0;px-=8)c.lineTo(px,crest(px)+d*14*(1+sin(px*.02+t)))
    c.fillStyle='#00647965';c.fill()
  }
  c.lineCap='round'
  for(const [i,[u,v,a,b]] of seeds.entries()){
    const phase=t*2+turn*a,dx=(u-.5)*(100+v*380)
    const px=(i%2?x+dx:u*960)+16*sin(phase),py=top+v*v*depth+5*cos(phase)
    c.globalAlpha=.45+.4*sin(phase)
    c.lineWidth=1+3*v*b;c.strokeStyle=i%2?'#fff2ab':'#e0fffc'
    const r=(4+v*23)*b
    c.beginPath();c.moveTo(px-r,py);c.quadraticCurveTo(px,py-3,px+r,py);c.stroke()
  }
}

// Cover the moving layer with the original everywhere except selected
// shapes. Sample at pixel centers and preserve ink on antialiased edges.
function cutMask(page,paper,regions){
  const cover=document.createElement('canvas')
  const w=cover.width=page.width,h=cover.height=page.height
  const ctx=cover.getContext('2d')
  ctx.drawImage(page,0,0)
  const pixels=ctx.getImageData(0,0,w,h),selected=new Set(regions)
  let top=h,bottom=0
  for(let y=0;y<h;y++){
    const row=Math.floor((y+.5)*paper.h/h)*paper.w
    for(let x=0;x<w;x++){
      const i=row+Math.floor((x+.5)*paper.w/w)
      if(!selected.has(paper.labels[i]))continue
      pixels.data[(y*w+x)*4+3]=paper.ink[i]
      top=Math.min(y,top);bottom=Math.max(y,bottom)
    }
  }
  ctx.putImageData(pixels,0,0)
  return {cover,top,bottom}
}
export function makePainting(page,paper){
  const h=960*page.height/page.width,visitors=[]
  let mask,selection
  return {
    draw(c,phase,{effect,x,y,regions}){
      const t=turn*(phase%1)
      x*=960;y*=h
      if(selection!==regions){
        if(mask)mask.cover.width=mask.cover.height=1
        selection=regions
        mask=regions&&paper?.labels?cutMask(page,paper,regions):null
      }
      if(mask)y=effect==='waves'?mask.top:mask.bottom
      c.save();c.scale(c.canvas.width/960,c.canvas.height/h)
      c.drawImage(page,0,0,960,h)
      if(effect==='butterflies'){
        if(!visitors.length){
          const colors=pigments(page)
          for(let i=0;i<3;i++)visitors.push(makeActor('garden',i,null,colors[i]))
        }
        c.imageSmoothingQuality='high'
        for(const [i,actor] of visitors.entries()){
          const a=t+i*turn/3,px=clamp(x,276,684)+201*sin(a),py=clamp(y,193,h-193)+108*cos(a)+17*sin(a*3)
          actor.draw(c,px,py,[169,133,152][i],.47*cos(a)+.12*sin(3*a),.5+.5*cos(a*10))
        }
      }else if(effect==='rain')rain(c,t,h,x,y)
      else if(effect==='waves')waves(c,t,h,x,y)
      else night(c,t,h,x,y,effect==='stars')
      c.restore()
      if(mask)c.drawImage(mask.cover,0,0,c.canvas.width,c.canvas.height)
    },
    dispose(){
      for(const actor of visitors)actor.dispose()
      if(mask)mask.cover.width=mask.cover.height=1
      page.width=page.height=1
    }
  }
}
