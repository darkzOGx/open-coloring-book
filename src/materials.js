import {Paper} from './paint.js'
import {textures,isHair} from './textures.js'
import {$,closePanel,panel} from './ui.js'

export function materialSettings(view){
  const {opacity,texture}=view||{}
  return {
    opacity:Number.isInteger(opacity)&&opacity>=0&&opacity<=100?opacity:100,
    texture:typeof texture==='string'&&Object.hasOwn(textures,texture)?texture:'smooth'
  }
}

export function materialButton({opacity,texture}){
  const button=$('#materials')
  const label=textures[texture]
  button.classList.toggle('customized',opacity!==100||texture!=='smooth')
  button.querySelector('.strength').textContent=opacity+'%'
  button.querySelector('.finishName').textContent=texture==='smooth'?'Texture':label
  button.ariaLabel=button.title='Opacity and texture · '+opacity+'% · '+label
}

// Show the actual paint at full strength on each tile. Keep the sample
// separate so even at 0% the six finishes are easy to compare.
function swatch(canvas,color,texture){
  const {width:w,height:h}=canvas,paper=new Paper(w,h)
  if(isHair(texture)){
    for(const y of [38,72,106]){
      paper.begin({x:18,y},{tool:'marker',color,texture,size:44})
      for(let i=1;i<=18;i++)paper.extend({x:18+9*i,y:y-12*Math.sin(i/4)-14*i/18})
      paper.finish()
    }
  }else{
    paper.begin({x:0,y:0},{tool:'fill',color,texture})
    paper.finish()
  }
  canvas.getContext('2d').putImageData(new ImageData(paper.data,w,h),0,0)
}

function preview(canvas,color,material){
  const {width:w,height:h}=canvas,paper=new Paper(w,h)
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.fillStyle='#faf7ef'
  ctx.fillRect(0,0,w,h)
  ctx.fillStyle='#dad6ca'
  for(let y=15;y<h;y+=20)for(let x=16;x<w;x+=20)ctx.fillRect(x,y,2,2)
  paper.data.set(ctx.getImageData(0,0,w,h).data)
  // Crossing two separate strokes makes the effect of layering visible.
  for(const pass of [0,1]){
    const point=t=>({x:46+t*(w-(isHair(material.texture)?124:92)),y:64+(pass?1:-1)*28*Math.sin(t*Math.PI*2+.8)})
    paper.begin(point(0),{tool:'marker',color,size:pass?50:28,...material})
    for(let k=1;k<=56;k++)paper.extend(point(k/56))
    paper.finish()
  }
  ctx.putImageData(new ImageData(paper.data,w,h),0,0)
}

export function chooseMaterial(settings,color,onChange){
  const choices=Object.entries(textures).map(([key,label])=>
    '<button data-texture="'+key+'"><canvas width="256" height="128" aria-hidden="true"></canvas>'+label+'</button>')
  const body=panel('Opacity and texture',
    '<div class="paintSample"><canvas id="sampleBrush" width="512" height="128" aria-label="Two overlapping paint strokes"></canvas>'+
    '<label for="opacity">Opacity <output for="opacity"></output></label>'+
    '<input type="range" id="opacity" min="0" max="100" step="1"></div>'+
    '<div class="surfaces" role="group" aria-label="Texture">'+choices.join('')+'</div>'+
    '<div class="choices"><button id="resetPaint">Reset</button><small id="materialHint"></small><button class="primary" id="donePaint">Done</button></div>','materialMenu')
  const slider=body.querySelector('#opacity'),buttons=body.querySelectorAll('[data-texture]')
  for(const b of buttons)swatch(b.querySelector('canvas'),color,b.dataset.texture)
  function draw(value){
    const percent=value.opacity+'%'
    slider.value=value.opacity
    slider.setAttribute('aria-valuetext',percent)
    slider.style.setProperty('--progress',percent)
    body.querySelector('output').value=percent
    body.querySelector('#materialHint').textContent=!value.opacity?'Paint is invisible at 0%.':isHair(value.texture)?'Brush in the direction the fur grows.':''
    for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.texture===value.texture))
    preview(body.querySelector('#sampleBrush'),color,value)
  }
  function change(value){
    settings=value
    draw(value)
    onChange(value)
  }
  slider.oninput=()=>change({...settings,opacity:Number(slider.value)})
  body.onclick=e=>{
    const button=e.target.closest('button')
    if(!button)return
    if(button.dataset.texture)change({...settings,texture:button.dataset.texture})
    if(button.id==='resetPaint')change(materialSettings())
    if(button.id==='donePaint')closePanel()
  }
  draw(settings)
}
