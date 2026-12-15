// Surface grain is anchored in page coordinates. The three freehand hair
// brushes instead grow tapered strands in the direction of the stroke.
export const textures=Object.freeze({
  smooth:'Smooth',leather:'Leather',stucco:'Stucco',linen:'Linen',wood:'Wood',paper:'Paper',
  fur:'Short fur',tuft:'Long fur',hair:'Fine hair'
})

const cache=new Map()
const at=(x,y)=>((y&255)<<8)+(x&255)
export const toneAt=(map,x,y)=>map?map[at(x,y)]:0

// Signed value noise on a periodic grid. All cell sizes divide the tile.
function noise(width,height=width,seed=1){
  const cols=256/width,rows=256/height
  const grid=new Float32Array(cols*rows)
  let state=seed
  for(let i=0;i<grid.length;i++){
    state=(Math.imul(state,1664525)+1013904223)>>>0
    grid[i]=state/2147483648-1
  }
  return (x,y)=>{
    x/=width;y/=height
    const col=Math.floor(x),row=Math.floor(y)
    const left=col&(cols-1),right=(col+1)&(cols-1)
    const top=(row&(rows-1))*cols,bottom=((row+1)&(rows-1))*cols
    const u=x-col,v=y-row,a=u*u*(3-2*u),b=v*v*(3-2*v)
    const first=grid[top+left]*(1-a)+grid[top+right]*a
    const last=grid[bottom+left]*(1-a)+grid[bottom+right]*a
    return first*(1-b)+last*b
  }
}

const makeGrid=fn=>{
  const field=new Float32Array(256*256)
  for(let y=0;y<256;y++)for(let x=0;x<256;x++)field[at(x,y)]=fn(x,y)
  return field
}

function leather(){
  // Soften the domes between creases and light their upper left edges.
  const jitter=noise(1,1,34),bend=noise(8),wobble=noise(4),fleck=noise(1)
  const height=makeGrid((x,y)=>{
    const u=(x+2*bend(x,y)+.7*wobble(x,y))/16,v=(y+2*bend(y,x)+.7*wobble(y,x))/8
    let first=10,second=10
    for(let i=Math.floor(u)-1;i<=Math.floor(u)+1;i++)for(let j=Math.floor(v)-1;j<=Math.floor(v)+1;j++){
      const cx=(i&15)*2,cy=j&31
      const d=(i+.5+.45*jitter(cx,cy)-u)**2+(j+.5+.45*jitter(cx+1,cy)-v)**2
      if(d<first){second=first;first=d}
      else if(d<second)second=d
    }
    return 1-Math.exp(-5*(Math.sqrt(second)-Math.sqrt(first)))
  })
  return makeGrid((x,y)=>{
    const h=height[at(x,y)],slope=h-height[at(x-1,y-1)]
    return .35*slope+.28*(h-.78)+.075*fleck(x,y)
  })
}

function stucco(){
  const patch=noise(16),chip=noise(4),grit=noise(2),sand=noise(1)
  const height=makeGrid((x,y)=>{
    const grain=.64*chip(x+1.35*grit(x,y),y+1.35*grit(y,x))+.37*grit(x,y)+.44*patch(x,y)
    return Math.min(1,Math.max(0,grain*2.6+.4))+.23*sand(x,y)
  })
  return makeGrid((x,y)=>{
    const h=height[at(x,y)]
    return .43*(h-height[at(x-1,y-1)])+.19*(h-.48)
  })
}

function linen(){
  const warp=noise(4,64),weft=noise(64,4),fiber=noise(1)
  return makeGrid((x,y)=>{
    const u=x+.8*warp(x,y),v=y+.8*weft(x,y)
    const vertical=((Math.floor(u/8)+Math.floor(v/8))&1)===0
    const a=vertical?u:v,b=vertical?v:u
    const thread=Math.abs(Math.sin(a*Math.PI/8)),depth=Math.abs(Math.sin(b*Math.PI/8))
    return .4*(thread-.62)+.15*(depth-.64)+.07*Math.sin(a*Math.PI)+.05*fiber(x,y)
  })
}

function wood(){
  const bend=noise(128,64),wave=noise(32,16),shade=noise(64,4),grain=noise(16,1)
  return makeGrid((x,y)=>{
    const v=y+10*bend(x,y)+2*wave(x,y)
    const ring=.5+.5*Math.sin(v*Math.PI/8)
    return .18*shade(x,v)+.14*grain(x,v)+.08-.3*ring**5
  })
}

function paper(){
  const wash=noise(16),tooth=noise(4),speck=noise(1)
  const field=makeGrid((x,y)=>.08*wash(x,y)+.08*tooth(x,y)+.1*speck(x,y))
  // A scattering of pressed fibres, wrapping freely through the tile edges.
  for(let i=0;i<640;i++){
    const n=6*(i>>8),x=128*(1+speck(i,n)),y=128*(1+speck(i,n+1))
    const angle=Math.PI*speck(i,n+2),length=11+8*speck(i,n+3)
    const dx=Math.cos(angle),dy=Math.sin(angle),tone=.18*speck(i,n+4)
    for(let t=0;t<length;t++)field[at(Math.round(x+t*dx),Math.round(y+t*dy))]+=tone*Math.sin(t*Math.PI/length)
  }
  return field
}

const coats={
  fur:{count:4,length:.38,limit:32,radius:1.16,spread:.32,curl:.07,density:4},
  tuft:{count:6,length:.95,limit:84,radius:1.38,spread:.14,curl:.12,density:3.5},
  hair:{count:3,length:1.27,limit:110,radius:.71,spread:.065,curl:.075,density:1.25}
}
export const isHair=id=>Object.hasOwn(coats,id)

// Rasterize a single curved fibre along its dominant axis. Cross-sections
// taper to a fine tip with a subpixel fringe on each side.
function strand(write,x,y,dx,dy,bend,radius,tone,pressure){
  const horizontal=Math.abs(dx)>=Math.abs(dy)
  const a=horizontal?x:y,b=horizontal?y:x
  const da=horizontal?dx:dy,db=horizontal?dy:dx
  const arc=bend*(horizontal?1:-1)*Math.sign(da)
  const end=Math.ceil(Math.max(a,a+da)-.5)
  for(let i=Math.ceil(Math.min(a,a+da)-.5);i<end;i++){
    const t=(i+.5-a)/da
    const center=b+db*t+4*arc*t*(1-t)
    const slope=(db+4*arc*(1-2*t))/da
    const width=radius*Math.sqrt((1+slope*slope)*(1-t))*Math.min(1,.2+5*t)
    const shade=tone+.18*t-.10+.065*(1-Math.abs(t-.64)*3)
    for(let j=Math.floor(center-width);j<center+width;j++){
      const alpha=Math.min(1,2*width,width+.5-Math.abs(j+.5-center))
      if(alpha>0)write(horizontal?i:j,horizontal?j:i,alpha,shade,pressure)
    }
  }
}

// A little shared curl and shadow make neighboring strands read as a lock.
// Individual roots splay across the brush and converge toward its tip.
export function hairBrush(style,write){
  const coat=coats[style.texture],size=style.size
  const length=Math.min(coat.limit,Math.max(6,5+size*coat.length))
  const radius=coat.radius*Math.min(1.45,.59+size*.008)
  const step=Math.max(.25,Math.min(4,coat.count*length*radius/(size*coat.density)))
  let state=(Math.round(style.origin.x)*311+Math.round(style.origin.y)*739+97)>>>0
  const jitter=()=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0
    return state/2147483648-1
  }
  function group(x,y,u,v,force){
    const center=size*(.38*jitter()+.1*jitter())
    const curl=length*coat.curl*jitter()
    const drift=length*coat.spread*jitter()+.13*center
    const shade=.17*jitter(),span=length*(1+.23*jitter())
    const pressure=style.tool==='pencil' ? .22+.63*force : style.tool==='wash' ? .17+.45*force : 1
    for(let k=0;k<coat.count;k++){
      const root=Math.min(size*.14,span*.25)*jitter()
      const cross=center+root,lag=span*(.32+.19*jitter())
      const along=span*(1+.23*jitter()),across=drift-root*.72+span*.08*jitter()
      strand(write,x-v*cross-u*lag,y+u*cross-v*lag,
        u*along-v*across,v*along+u*across,curl+span*.035*jitter(),
        radius*(1+.36*jitter()),shade+.17*jitter(),pressure)
    }
  }
  let next=0,started=false
  return {
    // Space clusters by distance, carrying the remainder across pen events.
    // Quantization below a page pixel keeps event coalescing reproducible.
    move(a,b,d){
      if(!d)return
      const u=Math.round((b.x-a.x)/d*65536)/65536,v=Math.round((b.y-a.y)/d*65536)/65536
      const first=a.force??.5,last=b.force??.5
      let t=next
      for(let i=0;t<=d+1e-8&&i<16384;i++,t+=step){
        const x=a.x+(b.x-a.x)*t/d,y=a.y+(b.y-a.y)*t/d
        const count=started?1:Math.ceil(.32*length/step)
        for(let j=0;j<count;j++)group(Math.round(x*256)/256,Math.round(y*256)/256,u,v,first+(last-first)*t/d)
        started=true
      }
      next=t>d?t-d:0
    },
    tap(){
      if(!started){
        const p=style.origin
        group(p.x,p.y,.6,.8,p.force??.5)
      }
    }
  }
}

// Fills and geometric markers have a fixed silhouette, so give them a
// consistent diagonal nap made with the same brush on a wrapping tile.
function nap(texture){
  const field=new Float32Array(256*256)
  const origin={x:0,y:0}
  const brush=hairBrush({texture,size:64,origin},(x,y,alpha,tone)=>{
    const i=at(x,y)
    field[i]+=(tone-field[i])*alpha
  })
  for(let x=0;x<256;x+=32)brush.move({x,y:0},{x:x+96,y:256},Math.hypot(96,256))
  return field
}

const generators={leather,stucco,linen,wood,paper}
export function textureMap(id){
  if(!Object.hasOwn(generators,id)&&!isHair(id))return null
  if(!cache.has(id))cache.set(id,isHair(id)?nap(id):generators[id]())
  return cache.get(id)
}
