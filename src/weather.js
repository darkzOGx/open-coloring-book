// All motifs use the selected pigment. Values are signed distances from an
// edge in units of the motif radius, plus a light or dark tint of that pigment.
const motifs={
  rain(x,y,paint){
    // A tapered streak ending in a drop, with a tiny reflection.
    const drop=.19-Math.sqrt(x*x+(y-.42)**2)
    const tail=Math.min(.12+.068*y-Math.abs(x),.44-y,y+.96)
    paint(Math.max(drop,tail),x<-.02 ? .44 : -.07,.73+.27*y)
  },
  snow(x,y,paint){
    // Fold into a 30-degree wedge to draw six identical branching arms.
    let u=Math.abs(x),v=Math.abs(y)
    if(u>.57735*v)[u,v]=[Math.abs(u*.5-v*.8660254),u*.8660254+v*.5]
    const arm=Math.min(.068-u,.94-v)
    const tine=Math.min(.071-.707*Math.abs(v-u-.49),.277-u)
    paint(Math.max(arm,tine,.19-v),v*.22-.12)
  },
  fireflies(x,y,paint){
    const d=Math.sqrt(x*x+y*y)
    if(d>1)return
    // Saturated halo around a luminous center. The halo also reads on paper.
    paint(1-d,Math.min(.98,Math.max(0,1-(d-.13)*12)),Math.exp(-6*d*d))
  },
  stars(x,y,paint){
    const u=Math.abs(x),v=Math.abs(y)
    const ray=.94-u-v-3.4*u*v
    paint(ray/(1+3.4*Math.max(u,v)),.94*Math.max(0,1-4*(u+v)))
  },
  petals(x,y,paint){
    const radius=Math.sqrt(x*x+y*y)
    if(radius<.18){paint(1,-.32);return}
    // cos(5θ) without two trigonometric calls for every preview pixel.
    const c=x/radius,lobe=c*(5+c*c*(16*c*c-20))
    const edge=.72+.22*lobe-radius
    const vein=Math.max(0,1-radius*1.7)
    paint(edge*.72,.36*radius-.34*vein-.16*(1-lobe))
  },
  leaves(x,y,paint){
    const u=x+.14*(1-y*y),width=.47*(1-y*y)
    const midrib=Math.abs(u)<.037
    const veins=Math.abs((y+2.15-.68*Math.abs(u))%.43-.215)<.025
    const shade=midrib ? -.28 : (u<0 ? .18 : -.08)+(veins ? .15 : 0)-y*.13
    paint((width-Math.abs(u))*.8,shade)
  }
}

export const isWeather=name=>Object.hasOwn(motifs,name)

// Advance along the actual path in page units. Reset both phase and seed
// when resizing a shape so its preview doesn't flicker or leave old marks.
export function weatherBrush(style,plot){
  const {effect,pattern,origin}=style
  const motif=motifs[effect],size=Math.max(4,style.size)
  const dotted=pattern==='dotted',dashed=pattern==='dashed'
  const rain=effect==='rain',star=effect==='stars'
  const spacing=size*(dotted ? 1.32 : dashed ? .5 : rain ? .27 : .58)
  let seed,index,next,step,limit
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  function stamp(cx,cy,r,angle,alpha){
    const dx=Math.cos(angle)/r,dy=Math.sin(angle)/r
    const x0=Math.floor(cx-r-.5),x1=Math.ceil(cx+r+.5)
    const y0=Math.floor(cy-r-.5),y1=Math.ceil(cy+r+.5)
    let x,y
    function paint(edge,tone,opacity=1){
      const coverage=edge*r+.5
      if(coverage>0)plot(x,y,Math.min(1,coverage)*opacity*alpha,tone,1)
    }
    for(y=y0;y<y1;y++)for(x=x0;x<x1;x++){
      const u=x+.5-cx,v=y+.5-cy
      motif(u*dx+v*dy,v*dx-u*dy,paint)
    }
  }
  function place(x,y){
    const angle=rain ? .34+random()*.07 : star ? (random()-.5)*.45 : random()*Math.PI*2
    const scatter=!index||dotted ? 0 : size*(rain ? .53 : .34)
    x+=scatter*(random()-.5)
    y+=scatter*(random()-.5)
    const r=Math.max(1.75,size*(dotted ? .43 : index%3 ? .19+random()*.14 : .34))
    stamp(x,y,r,angle,index%3 ? .74+.26*random() : 1)
    index++
  }
  function start(p,length=0){
    seed=(Math.floor(origin.x)*65537+Math.floor(origin.y))>>>0
    index=0
    // Don't place the first motif twice at the seam of a closed shape.
    const cycle=dashed?5:1
    const repeats=Math.max(1,Math.round(length/spacing/cycle))
    limit=length?repeats*(dashed?3:1):Infinity
    step=length?length/(cycle*repeats):spacing
    next=step
    place(p.x,p.y)
  }
  function move(a,b,d){
    if(!d)return
    for(let i=0;next<=d+1e-8&&index<limit&&i<8192;i++){
      const t=next/d
      place(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t)
      next+=step*(dashed&&index%3===0?3:1)
    }
    next=next>d?next-d:step
  }
  function shape(points){
    const segments=points.slice(1).map((p,i)=>Math.hypot(p.x-points[i].x,p.y-points[i].y))
    start(points[0],points[0]===points.at(-1)?segments.reduce((a,b)=>a+b,0):0)
    segments.forEach((d,i)=>move(points[i],points[i+1],d))
  }
  start(origin)
  return {move,shape}
}
