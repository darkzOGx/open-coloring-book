// All the ink, clipped paintings and visitors use the same drawings.
// Coordinates are in a 512-square artboard. The coloring pages render at 3x.
const side=512
const palettes={
  garden:[
    ['#ff9a38','#402641','#fff2b8','#ee5255','#ffca55','#b63154'],
    ['#3f95e9','#242854','#dbf8ff','#76e5ec','#fa8d5f','#7360c2'],
    ['#96daa3','#2f4852','#fff8bc','#54b3a2','#ffb269','#aa506c']
  ],
  reef:[
    ['#fa7737','#70384d','#fff5de','#f74c3a','#ffd06a','#e89b7e'],
    ['#ffd13c','#293259','#fff8c8','#f89d31','#38cbd5','#5565b7'],
    ['#39c8ca','#173562','#e5fbef','#2f78c6','#ffca59','#8f66ca']
  ],
  sky:[
    ['#ed5364','#275582','#fff1c4','#25b7b2','#ffb545','#aa364c'],
    ['#ab70d8','#563779','#fff1dc','#f67ea6','#ffc365','#e35685'],
    ['#39b9ca','#243f73','#fff3bd','#5280c8','#fabd44','#6570c5']
  ]
}

function surface(width,height=width) {
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  return canvas
}

function tools(ctx,colors) {
  const ink=colors?'#252038':'#000'
  ctx.lineCap=ctx.lineJoin='round'
  ctx.strokeStyle=ink
  function paint(shape,fill,width=2.65) {
    if (fill!=null) {
      ctx.fillStyle=fill===-1?ink:fill===-2||!colors?'#fff':colors[fill%colors.length]
      ctx.fill(shape)
    }
    if (width) {
      ctx.lineWidth=width
      ctx.stroke(shape)
    }
  }
  function path(d,fill,width) {
    paint(new Path2D(d),fill,width)
  }
  function dot(x,y,r,fill,width,ry=r,angle=0) {
    const shape=new Path2D()
    shape.ellipse(x,y,r,ry,angle,0,2*Math.PI)
    paint(shape,fill,width)
  }
  function beads(points,fill) {
    for (const [x,y,r] of points) dot(x,y,r,fill,2.1)
  }
  function panel(d,fill,decorate) {
    const shape=new Path2D(d)
    paint(shape,fill,0)
    ctx.save()
    ctx.clip(shape)
    decorate()
    ctx.restore()
    paint(shape,null,3.8)
  }
  return {ctx,path,dot,beads,panel}
}

// The hindwings tuck beneath the forewings. Each pane is an independent
// coloring area, even when the two sides have matching visitor colors.
function lady({path:p,dot,beads}) {
  p('M251 232 C202 203 89 219 76 277 Q54 304 78 321 Q68 352 97 360 Q93 390 125 393 Q128 417 155 413 Q171 436 194 419 C232 424 245 346 251 232Z',1,3.7)
  p('M244 246 C193 230 91 252 96 295 Q101 328 123 352 Q158 388 194 382 Q229 377 244 246Z',3)
  p('M239 252 Q164 248 98 304 Q110 337 131 358 Q150 300 239 252Z',0)
  p('M239 252 Q182 308 163 378 Q185 386 199 380 Q205 320 239 252Z',4)
  p('M239 252 Q145 304 131 358 Q144 372 163 378 Q182 308 239 252Z',3)
  beads([[80,301,5],[91,333,7],[111,367,8],[142,394,8],[176,406,9],[207,395,6]],2)
  dot(190,349,8,5,2.35)
  p('M251 238 C207 127 109 65 47 76 C15 82 18 154 40 200 Q43 228 64 236 Q68 261 96 259 Q113 280 143 267 Q175 281 200 261 Q226 265 251 238Z',1,3.7)
  p('M227 224 Q141 104 63 106 Q124 184 227 224Z',4)
  p('M227 224 Q124 184 63 106 Q61 152 81 194 Q140 173 227 224Z',0)
  p('M227 224 Q140 173 81 194 Q99 229 137 237 Q157 205 227 224Z',3)
  p('M227 224 Q157 205 137 237 Q188 249 227 224Z',4)
  p('M227 224 Q187 163 145 135 Q150 192 227 224Z',5)
  p('M89 136 L81 194 M115 160 Q108 170 112 188 L108 225 M154 193 L160 219 L166 241',null,2.6)
  beads([[39,121,6],[40,149,5],[49,179,6],[62,212,7],[87,239,7],[121,255,5],[57,90,5],[78,91,4]],2)
}

function swallowtail({path:p,dot,beads}) {
  p('M246 239 Q132 187 84 257 Q58 289 88 306 Q74 330 106 342 Q97 368 128 377 C142 394 114 437 126 459 C149 456 157 399 170 401 Q189 418 205 392 Q235 388 246 239Z',1,3.8)
  p('M244 250 Q146 215 103 271 Q93 298 122 326 Q145 363 182 368 Q220 374 244 250Z',0)
  p('M241 250 Q149 252 103 296 L122 326 Q172 268 241 250Z',3)
  p('M241 250 Q179 312 155 356 Q172 370 194 365 Q199 299 241 250Z',5)
  p('M155 356 Q147 304 122 285 M122 285 Q127 268 116 261',null,2.3)
  dot(165,327,22,1)
  dot(165,327,14,4,2.3)
  dot(169,323,5,2,2)
  beads([[86,284,6],[98,320,6],[118,353,7],[144,377,7],[189,387,7]],3)
  p('M248 225 C190 123 115 43 33 52 C15 104 28 181 69 229 Q83 256 112 247 Q150 261 188 243 Q226 246 248 225Z',1,3.8)
  p('M233 217 Q146 82 56 78 Q134 184 233 217Z',3)
  p('M233 217 Q134 184 56 78 Q49 125 67 161 Q149 159 233 217Z',0)
  p('M233 217 Q149 159 67 161 Q77 200 93 210 Q121 198 233 217Z',5)
  p('M233 217 Q121 198 93 210 Q141 248 233 217Z',0)
  p('M132 160 L128 103 M157 179 L172 139 M93 210 Q93 188 108 164 M128 205 L134 229 M175 209 L178 230',null,2.45)
  p('M76 124 Q77 146 97 151 Q93 133 76 124Z',2)
  beads([[39,85,5],[39,114,5],[46,143,5],[55,173,5],[67,201,5],[94,227,7],[120,237,5],[145,241,5]],3)
}

function luna({path:p,dot,beads}) {
  p('M249 230 C130 194 59 255 83 312 Q93 343 147 355 C184 369 101 441 68 476 C156 462 224 407 226 339Z',3,3.8)
  p('M246 246 Q102 217 95 292 Q92 333 156 343 C193 352 157 415 113 451 Q210 400 212 339Z',0)
  p('M246 246 Q167 268 156 343 Q92 333 95 292 Q152 250 246 246Z',2)
  p('M246 246 Q182 298 183 367 Q206 333 212 339Z',3)
  dot(151,294,28,5)
  dot(151,294,20,4)
  dot(151,294,12,1,2.4)
  dot(156,290,5,2,0)
  p('M246 217 C177 91 74 57 24 93 Q42 97 46 108 Q139 78 246 217Z',5,3.6)
  p('M246 217 Q139 78 46 108 Q51 117 47 128 Q136 119 246 217Z',0)
  p('M246 217 Q136 119 47 128 Q46 145 39 161 Q141 145 246 217Z',3)
  p('M246 217 Q141 145 39 161 Q34 177 36 195 Q99 163 246 217Z',2)
  p('M246 217 Q99 163 36 195 Q112 252 246 217Z',0)
  p('M246 217 Q112 252 36 195 Q47 241 88 249 Q128 264 197 240 Q228 226 248 230Z',3,3.3)
  p('M104 191 Q112 204 103 225 M154 190 Q143 206 155 230 M65 212 Q67 194 77 184',null,2.5)
  dot(106,159,32,5)
  dot(106,159,24,4)
  dot(106,159,16,1)
  dot(113,154,6,2,0)
  beads([[80,236,4],[104,242,5],[129,243,5],[154,241,4]],2)
}

function butterflyBody({path:p,dot}) {
  p('M253 181 Q244 139 206 121 M259 181 Q268 139 306 121',null,3.8)
  for (const x of [206,306]) dot(x,121,5,-1,1)
  p('M243 221 Q240 298 256 355 Q272 298 269 221Z',1,3.4)
  p('M244 270 Q256 278 268 270 M245 291 Q256 299 267 291 M248 312 Q256 318 264 312',null,2.5)
  dot(256,220,17,1,3.3,43)
  dot(256,215,8,3,2.3,25)
  dot(256,176,14,1,3.2)
  dot(252,172,4,2,0)
}

function eye({dot},x,y) {
  dot(x,y,22,2,3.2)
  dot(x+2,y+1,15,1)
  dot(x+3,y+1,10,-1,1)
  dot(x-1,y-5,5,-2,0)
}

function clownTail({path:p}) {
  p('M144 239 C109 241 69 173 35 189 Q23 203 29 227 Q19 247 26 267 Q18 288 30 302 C49 340 98 279 144 280Z',1,3.6)
  p('M138 249 Q77 222 49 204 Q31 250 46 301 Q118 267 138 268Z',0)
  p('M42 228 L131 255 L39 252 M41 277 L136 263',null,2.65)
}

function clownfish(brush) {
  const {path:p,beads}=brush
  p('M122 234 Q112 185 146 157 Q172 136 210 141 C242 143 260 92 297 94 Q349 98 374 161Z',1,3.7)
  p('M137 225 Q125 183 164 158 Q198 142 222 156 Q296 60 351 156Z',0)
  p('M155 210 L164 158 M185 202 L192 151 M222 156 L224 188 M267 169 L254 123 M290 168 L284 109 M313 161 L319 118',null,2.4)
  p('M123 274 Q114 348 176 364 Q206 367 229 340 L246 345 Q293 440 355 357Z',1,3.6)
  p('M139 292 Q132 333 174 349 Q192 354 208 332Z M266 350 Q297 414 336 353Z',3)
  p('M176 296 L166 346 M297 355 L308 381',null,2.4)
  p('M116 228 C188 208 252 108 377 149 C431 165 468 206 482 253 Q493 267 478 277 C442 350 371 381 292 362 C212 348 175 292 116 289Z',0,3.8)
  p('M116 262 C214 267 311 405 478 277 C442 350 371 381 292 362 C212 348 175 292 116 289Z',3)
  p('M140 219 Q126 259 139 294 L170 306 Q160 248 188 190Z',2,5)
  p('M226 168 Q252 212 229 239 Q206 280 217 332 Q246 350 274 357 C263 307 303 284 288 232 Q275 183 303 143 Q261 147 226 168Z',2,5)
  p('M359 144 Q311 195 330 250 Q348 311 333 367 Q364 370 394 355 C427 295 342 239 403 161 Q385 150 359 144Z',2,5)
  p('M335 274 Q235 220 216 258 Q201 280 231 310 Q262 338 335 282Z',1,3.2)
  p('M327 278 Q253 240 233 263 Q224 286 248 305 Q273 316 327 278Z',4)
  p('M232 269 L313 278 L237 293',null,2.4)
  eye(brush,423,231)
  p('M407 202 q14 -10 28 -3 M483 273 Q465 289 442 275 Q442 270 447 267',null,3.7)
  beads([[315,186,6],[312,207,4],[204,215,5],[421,296,6],[415,327,4]],4)
}

function fanTail({path:p,beads}) {
  p('M148 237 C109 250 81 158 36 157 Q15 196 28 249 Q13 297 36 356 C87 346 97 277 148 280Z',1,3.8)
  p('M140 244 Q105 240 60 188 Q46 215 52 242 Q60 258 51 279 Q46 300 59 325 Q109 273 140 270Z',4)
  p('M52 213 L131 253 L55 252 M54 268 L131 260 L51 301',null,2.4)
  beads([[38,193,4],[37,218,4],[39,237,4],[39,277,4],[36,297,4],[39,320,4]],2)
}

function butterflyfish(brush) {
  const {path:p,dot,beads}=brush
  p('M122 231 C65 143 128 49 185 62 Q204 44 231 61 Q250 42 281 69 Q304 59 326 99 Q343 87 370 157Z',1,3.8)
  p('M127 220 C87 151 125 70 179 78 Q199 75 217 83 Q279 60 343 151Z',3)
  p('M138 192 Q121 128 161 79 M166 161 Q168 107 190 77 M203 143 Q209 95 222 81 M241 123 L248 78 M270 121 L272 85',null,2.45)
  p('M120 278 Q66 393 139 437 Q201 472 290 397 L371 338Z',1,3.8)
  p('M134 313 Q101 389 148 421 Q208 453 272 393Z',3)
  p('M169 352 L138 411 M201 373 L172 430 M236 382 L221 426',null,2.5)
  brush.panel('M114 228 C186 111 246 76 340 116 C418 153 415 236 479 251 Q499 269 470 276 Q437 287 392 353 C303 470 178 397 114 286Z',0,()=>{
    p('M104 268 Q252 442 411 341 L290 477 L66 278Z',3)
    p('M219 112 Q177 255 231 420 L278 433 Q214 229 273 91Z',2)
    p('M293 86 Q243 246 295 445 L336 439 Q274 234 344 93Z',3)
    p('M335 95 Q382 248 329 419 L400 365 Q413 239 370 126Z',1,3.3)
  })
  dot(177,222,43,2,3)
  dot(177,222,33,1,3)
  dot(177,222,21,4)
  dot(177,222,12,1)
  p('M336 267 Q281 249 235 296 Q224 323 262 337 Q299 340 336 267Z',4,3.2)
  p('M250 285 L325 273 L238 319 M271 337 L325 273',null,2.5)
  eye(brush,377,238)
  p('M483 270 Q457 277 445 263',null,3.2)
  beads([[326,172,6],[325,193,5],[322,213,4],[165,290,6],[180,308,5],[194,323,4]],2)
}

function angelTail({path:p}) {
  p('M148 232 Q92 217 29 119 Q20 176 43 222 Q22 268 42 305 Q23 341 27 386 Q92 298 148 283Z',3,3.8)
  p('M137 242 Q71 207 46 161 Q59 236 100 250 Q46 234 41 262 Q50 286 100 268 Q61 294 45 348 Q91 292 137 275Z',4)
  p('M43 222 L100 250 M42 305 L100 268 M100 250 L100 268 M41 262 L100 258',null,2.3)
}

function angelfish(brush) {
  const {path:p,dot,beads}=brush
  p('M137 229 Q190 141 178 110 Q148 47 73 30 C194 27 292 96 340 174Z',3,3.6)
  p('M153 212 Q211 135 189 89 Q224 112 219 188Z',4)
  p('M244 180 Q230 116 164 43 M273 167 Q246 107 215 63 M299 169 Q285 130 268 93',null,2.5)
  p('M132 288 Q219 368 148 432 Q114 465 76 479 C204 465 275 419 321 330Z',3,3.6)
  p('M151 298 Q219 353 180 422 Q239 373 218 329Z',4)
  p('M236 329 Q234 376 172 459 M258 331 Q269 384 220 437',null,2.5)
  p('M318 328 Q328 429 222 477 Q342 449 354 338Z M355 329 Q357 407 317 438 Q380 412 381 319Z',4,3)
  brush.panel('M118 226 C189 183 246 105 323 143 C387 176 424 239 479 245 Q492 251 481 260 Q444 267 377 342 C295 419 229 346 118 289Z',0,()=>{
    p('M122 195 Q205 264 115 314 L157 334 Q251 240 149 175Z',1)
    p('M182 141 Q288 244 184 358 L227 375 Q305 259 221 116Z',3)
    p('M237 108 Q350 245 245 397 L284 399 Q369 258 298 117Z',1)
    p('M317 119 Q392 251 309 403 L374 359 Q427 246 360 157Z',3)
    p('M355 152 Q422 267 376 356 L404 330 Q438 250 397 185Z',4)
  })
  p('M343 273 Q268 250 217 307 Q222 344 287 337 Q329 335 343 273Z',3,3.2)
  p('M333 278 Q269 267 234 306 Q261 347 333 278Z',4)
  p('M242 315 L318 283 L258 285',null,2.35)
  eye(brush,397,247)
  p('M484 256 Q456 267 445 252',null,3.2)
  beads([[296,170,7],[306,193,6],[312,217,5],[315,239,4],[300,348,6],[179,264,6],[173,282,5],[166,298,4]],2)
  dot(429,279,5,2,2.3)
}

// Split the silk at shared seam coordinates so even the diamonds and
// scallops follow the changing circumference of the envelope.
function balloon({path:p,dot},variant) {
  const [a,b,c,d]=[[173,161,101,45],[153,165,129,45],[186,175,115,45]][variant]
  const ribs=[-1,-.82,-.47,0,.47,.82,1]
  const pt=(r,w,y)=>[256+r*w,y+(1-r*r)*14]
  for (let j=0;j<6;j++) {
    const l=ribs[j],r=ribs[j+1],m=(l+r)/2
    const A=pt(l,a,133),B=pt(r,a,133),C=pt(l,b,230),D=pt(r,b,230)
    const E=pt(l,c,304),F=pt(r,c,304),G=pt(l,d,369),H=pt(r,d,369)
    const top='M256 26 C'+pt(l,a*.52,12)+' '+pt(l,a*.91,63)+' '+A+
      ' L'+B+' C'+pt(r,a*.91,63)+' '+pt(r,a*.52,12)+' 256 26Z'
    const overhang=variant===1?3:10
    const mid='M'+A+' Q'+pt(l,a+overhang,182)+' '+C+' L'+D+
      ' Q'+pt(r,a+overhang,182)+' '+B+'Z'
    const lower='M'+C+' Q'+pt(l,(b+c)/2+6,274)+' '+E+' L'+F+
      ' Q'+pt(r,(b+c)/2+6,274)+' '+D+'Z'
    const base='M'+E+' C'+pt(l,c*.74,331)+' '+pt(l,d+8,347)+' '+G+' L'+H+
      ' C'+pt(r,d+8,347)+' '+pt(r,c*.74,331)+' '+F+'Z'
    const even=j%2===0
    p(top,[even?0:3,even?3:0,even?3:0][variant],3)
    p(mid,[2,even?0:5,1][variant],3)
    p(lower,[even?0:3,even?3:0,even?0:3][variant],3)
    p(base,even?3:0,3)
    if (variant===0) {
      const x=(a+b+2*(a+overhang))/4
      p('M'+pt(m,a,133)+' L'+pt(l,x,181.5)+' '+pt(m,b,230)+' '+pt(r,x,181.5)+'Z',even?4:0)
      if (j>0&&j<5) dot(...pt(m,x,182),j===1||j===4?8:12,even?3:2,2.2)
    }
    if (variant===1) {
      p('M'+A+' Q'+pt(m,a,211)+' '+B+'Z',4)
      p('M'+C+' Q'+pt(m,b-13,304)+' '+D+'Z',2)
      if (j>0&&j<5) {
        const [x,y]=pt(m,b,187)
        p('M'+x+' '+(y-17)+' q-21 23 0 31 q21 -8 0 -31Z',4,2.3)
      }
    }
  }
  if (variant===2) {
    p('M85 156 Q256 184 427 156 Q434 200 423 216 Q256 244 89 216 Q78 199 85 156Z',3)
    for (const x of [126,386]) {
      p('M'+x+' 170 q3 18 20 21 q-17 3 -20 21 q-3 -18 -20 -21 q17 -3 20 -21Z',2)
    }
    dot(256,195,101,1,3.2)
    dot(256,195,90,0,3)
    for (let j=0;j<8;j++) {
      const ray=(a,r)=>[256+Math.sin(a)*r,195-Math.cos(a)*r]
      const a=Math.PI*j/4
      const peak=ray(a,j%2===0?83:71)
      p('M256 195 L'+ray(a-Math.PI/8,37)+' '+peak+' '+ray(a+Math.PI/8,37)+'Z',4)
      p('M256 195 L'+ray(a-Math.PI/8,37)+' '+peak+'Z',2,2.25)
    }
    dot(256,195,24,3,3)
    dot(256,195,14,2)
  }
  p('M211 369 L301 369 L292 393 L220 393Z',1,3.3)
  p('M231 369 L235 393 M281 369 L277 393',null,2.6)
}

function basket({path:p,dot}) {
  p('M223 391 L231 439 M289 391 L281 439 M243 391 L244 439 M269 391 L268 439',null,3.6)
  p('M218 438 Q256 432 294 438 L286 479 Q256 486 226 479Z',4,3.3)
  p('M225 470 Q256 477 287 470 L286 479 Q256 486 226 479Z',3)
  p('M232 446 L234 472 M249 444 L250 473 M263 444 L262 473 M280 446 L278 472',null,2.45)
  p('M218 432 Q256 437 294 432 Q302 438 294 445 Q256 450 218 445 Q210 438 218 432Z',1,3)
  dot(230,440,5,2,2.1)
  dot(282,440,5,2,2.1)
}

function parts(kind,i) {
  if (kind==='garden') {
    const wing=[lady,swallowtail,luna][i]
    return [
      {draw:wing,hinge:-1,box:[10,40,246,448]},
      {draw:brush=>{
        brush.ctx.save()
        brush.ctx.translate(side,0)
        brush.ctx.scale(-1,1)
        wing(brush)
        brush.ctx.restore()
      },hinge:1,box:[256,40,246,448]},
      {draw:butterflyBody,box:[192,108,128,256]}
    ]
  }
  if (kind==='reef') return [
    {draw:[clownTail,fanTail,angelTail][i],tail:true,box:[10,108,152,288]},
    {draw:[clownfish,butterflyfish,angelfish][i],box:[62,18,438,474]}
  ]
  return [
    {draw:basket,basket:true,box:[204,380,104,116]},
    {draw:brush=>balloon(brush,i),box:[52,12,408,392]}
  ]
}

// Region boundaries come directly from the final visible ink, after
// compositing overlapping wings, fins, eyes and other decorative shapes.
function regions(ink,w) {
  const labels=new Uint16Array(ink.length),queue=new Uint32Array(ink.length)
  let total=0,end=0
  function enter(k) {
    if (ink[k]<128&&!labels[k]) {
      labels[k]=total
      queue[end++]=k
    }
  }
  for (let i=0;i<ink.length;i++) {
    if (ink[i]>=128||labels[i]) continue
    total++
    end=0
    enter(i)
    for (let j=0;j<end;j++) {
      const k=queue[j],x=k%w
      if (x) enter(k-1)
      if (x<w-1) enter(k+1)
      enter(k-w)
      enter(k+w)
    }
    // A slight overlap can leave isolated antialias pixels at a junction.
    if (end<60) {
      for (let j=0;j<end;j++) {
        ink[queue[j]]=255
        labels[queue[j]]=0
      }
      total--
    }
  }

  // Grow the nearest interior beneath each stroke, so locked brushes
  // reach the ink without leaving white threads at either edge.
  end=0
  for (let k=0;k<ink.length;k++) {
    if (labels[k]&&(!labels[k-1]||!labels[k+1]||!labels[k-w]||!labels[k+w])) queue[end++]=k
  }
  function spread(k,id) {
    if (labels[k]===0) {
      labels[k]=id
      queue[end++]=k
    }
  }
  for (let j=0;j<end;j++) {
    const k=queue[j],id=labels[k],x=k%w
    if (x) spread(k-1,id)
    if (x<w-1) spread(k+1,id)
    spread(k-w,id)
    spread(k+w,id)
  }
  return labels
}

export function actorMap(kind,i) {
  const w=side*3
  const canvas=surface(w),ctx=canvas.getContext('2d')
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,w,w)
  ctx.scale(3,3)
  const brush=tools(ctx,null)
  for (const part of parts(kind,i)) part.draw(brush)
  const {data}=ctx.getImageData(0,0,w,w),ink=new Uint8Array(w*w)
  canvas.width=canvas.height=1
  for (let k=0;k<ink.length;k++) ink[k]=255-data[k*4]
  return {ink,labels:regions(ink,w)}
}

// Bake each moving part once. A painted actor keeps a clipped copy of
// the user's actual strokes, finishes and ink, never the full paper.
function cutouts(kind,i,page,palette) {
  const colors=palette?.length?palette:palettes[kind][i]
  const scale=page?1.5:1
  const layers=[]
  try {
    for (const {draw,box,hinge,tail,basket} of parts(kind,i)) {
      const [x,y,w,h]=box
      const canvas=surface(w*scale,h*scale),ctx=canvas.getContext('2d')
      layers.push({canvas,hinge,tail,basket,x:x-256,y:y-256,w,h})
      ctx.scale(scale,scale)
      ctx.translate(-x,-y)
      draw(tools(ctx,colors))
      if (page) {
        ctx.globalCompositeOperation='source-in'
        ctx.imageSmoothingQuality='high'
        ctx.drawImage(page,0,0,side,side)
      }
    }
    return layers
  } catch (error) {
    disposeLayers(layers)
    throw error
  }
}

function disposeLayers(layers) {
  for (const {canvas} of layers) canvas.width=canvas.height=1
  layers.length=0
}

export function makeActor(kind,i,page=null,palette) {
  const layers=cutouts(kind,i,page,palette)
  return {
    draw(ctx,x,y,size,rotation=0,flap=0,flip=false) {
      const beat=Math.max(0,Math.min(flap,1))
      ctx.save()
      ctx.translate(x,y)
      ctx.rotate(rotation)
      ctx.scale((flip?-size:size)/side,size/side)
      for (const layer of layers) {
        ctx.save()
        if (layer.hinge) {
          // Each wing folds around the thorax. Project its span and
          // lift the tips as the wing turns towards the viewer.
          const angle=beat*1.13
          ctx.transform(Math.cos(angle),-layer.hinge*.16*Math.sin(angle),0,1,0,0)
        } else if (layer.tail) {
          ctx.translate(-134,0)
          ctx.transform(Math.cos(.69*beat),.1*beat,0,1,0,0)
          ctx.translate(134,0)
        } else if (layer.basket) {
          ctx.translate(0,135)
          ctx.rotate(.075*beat)
          ctx.translate(0,-135)
        }
        ctx.drawImage(layer.canvas,layer.x,layer.y,layer.w,layer.h)
        ctx.restore()
      }
      ctx.restore()
    },
    dispose() {
      disposeLayers(layers)
    }
  }
}
