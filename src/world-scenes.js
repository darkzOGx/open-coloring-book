// The scenery is painted once. Motion is sampled from a six-second cycle,
// so the preview, paused scene and saved movie use the same choreography.
const turn=2*Math.PI
const {sin,cos}=Math

function random(seed){
  return ()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
}
function wash(c,y,h,...colors){
  const g=c.createLinearGradient(0,y,0,h)
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
  return g
}
function glow(c,x,y,r,color){
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00')
  c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
}
function path(c,d,fill,stroke,w){
  const p=new Path2D(d)
  if(fill){c.fillStyle=fill;c.fill(p)}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke(p)}
}
function oval(c,color,x,y,r,h=r,a=0){
  c.fillStyle=color;c.beginPath();c.ellipse(x,y,r,h,a,0,turn);c.fill()
}
function line(c,color,w,x,y,u,v){
  c.strokeStyle=color;c.lineWidth=w
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
}
function grain(c,rand){
  const tile=document.createElement('canvas')
  tile.width=tile.height=171
  const t=tile.getContext('2d'),pixels=t.createImageData(171,171)
  for(let i=0;i<pixels.data.length;i+=4){
    const light=rand()<.5
    pixels.data[i]=light?255:27;pixels.data[i+1]=light?249:21;pixels.data[i+2]=light?199:46
    pixels.data[i+3]=rand()*20
  }
  t.putImageData(pixels,0,0)
  c.fillStyle=c.createPattern(tile,'repeat')
  c.fillRect(0,0,960,600)
  tile.width=tile.height=1
}

// Little domed clouds with a ragged sunlit rim.
function cloud(c,x,y,scale,body,lit){
  c.save();c.translate(x,y);c.scale(scale,scale)
  path(c,'M-148 1Q-143 -7 -98 -9Q-96 -21 -75 -21Q-72 -43 -42 -31C-34 -62 11 -67 23 -32Q54 -48 63 -16Q75 -22 84 -11Q100 -9 102 -5L147 -1Q44 6 -148 1',body)
  path(c,'M-86 -3Q-73 -11 -34 -8C-31 -19 -11 -24 5 -18Q28 -13 38 -2Q59 -10 89 0L108 1Q25 7 -86 -3',lit)
  oval(c,lit,-95,8,23,1.6)
  oval(c,lit,-33,10,19,1)
  c.restore()
}

function leaf(c,x,y,size,angle,color,vein){
  c.save();c.translate(x,y);c.rotate(angle);c.scale(size,size)
  path(c,'M0 0C-.36 -.31 -.22 -.79 .02 -1Q.48 -.31 0 0',color)
  if(vein)path(c,'M0 0Q.046 -.28 0 -.8',null,vein,.025)
  c.restore()
}

function bloom(c,x,y,r,poppy,angle){
  c.save();c.translate(x,y);c.rotate(angle);c.scale(r,r*.9)
  const n=poppy?5:10
  const light=poppy?'#ff9167':'#fffbee',dark=poppy?'#d93d3f':'#f5ce88'
  for(let i=0;i<n;i++){
    c.rotate(turn/n)
    if(poppy){
      path(c,'M0 0Q-.6 -.17 -.61 -.53Q-.73 -1 -.24 -.95Q.08 -1.16 .36 -.9Q.68 -.84 .52 -.46Q.36 -.08 0 0','#f7614c')
      path(c,'M-.61 -.53Q-.73 -1 -.24 -.95Q.08 -1.16 .36 -.9Q.58 -.82 .52 -.66Q.1 -.96 -.61 -.53',light)
      path(c,'M0 0L-.41 -.55L-.11 -.29L-.16 -.69L.18 -.26L.35 -.46L.25 -.05',dark)
    }else{
      oval(c,dark,0,-.58,.19,.49)
      oval(c,light,-.026,-.67,.18,.43)
    }
  }
  oval(c,poppy?'#492d48':'#f09829',0,0,.28)
  oval(c,poppy?'#886044':'#ffda55',0,-.04,.21)
  for(let j=0;j<8;j++)oval(c,poppy?'#f5ac47':'#ffef95',.23*cos(j*turn/8),.23*sin(j*turn/8),.032)
  c.restore()
}

function garden(c,rand){
  c.fillStyle=wash(c,0,385,'#6fc9d4','#c5f1dc','#fff0b8')
  c.fillRect(0,0,960,600)
  glow(c,634,95,229,'#fff4a6ed')
  oval(c,'#ffffdc',634,95,39)
  cloud(c,144,202,1.6,'#fff9de','#f8e6be')
  cloud(c,318,213,.84,'#fffae4','#fbecc2')
  cloud(c,663,156,.62,'#fffbe2cc','#fff9cb')
  cloud(c,887,152,1.23,'#ffffe6','#fbebbc')
  path(c,'M0 315C133 324 221 216 339 258C413 284 478 313 579 271Q755 213 960 267V600H0','#91cac2')
  path(c,'M0 341C217 328 244 281 392 311S582 296 718 272Q841 245 960 315V600H0','#70afa0')
  path(c,'M0 279C245 271 271 365 477 356S827 261 960 300V600H0',wash(c,285,477,'#afd173','#77ad72'))
  // Two bands of hedges and a little cottage with an ochre tiled roof.
  for(let i=0;i<75;i++){
    const x=rand()*960,y=328+32*cos((x-430)/149)
    oval(c,i%2?'#5d9c6e':'#74af75',x,y,6+rand()*19,9+rand()*21)
  }
  for(const [x,y,w] of [[265,331,13],[388,345,16],[406,347,12]]){
    oval(c,'#337e6c',x,y-w*1.7,w,w*2.55)
    oval(c,'#4e9664',x+w*.32,y-w*2,w*.59,w*1.88)
  }
  path(c,'M286 342V306L307 282L329 305V346Z','#ffe9ab')
  path(c,'M329 305H373V346H329','#f1bf79')
  path(c,'M351 278H359V299H351','#c05d50')
  path(c,'M279 309L305 278H354L379 308H328L306 286L287 309Z','#c85543')
  path(c,'M309 281H354L373 304H330Z','#ea8050')
  path(c,'M300 342V321Q308 311 316 321V342M339 316H348V326H339M354 316H363V326H354','#77504b')
  oval(c,'#cc7039',307,302,4)
  path(c,'M0 365Q251 311 482 349T960 346V600H0',wash(c,343,488,'#ebe689','#86bf6d'))
  path(c,'M320 342C252 367 505 370 485 413L418 428C503 376 222 370 307 342Z','#fff1b3')
  path(c,'M0 352Q377 425 564 377Q797 320 960 348V600H0',wash(c,366,557,'#8ac55c','#418957','#236759'))
  for(let i=0;i<1150;i++){
    const x=rand()*960,p=rand(),y=384+p*p*207-31*cos(x/135)
    oval(c,['#ffcd4c','#fff9be','#ee7562','#b8d96e','#26855b','#ffd989'][i%6],x,y,.7+p*rand()*5,.6+p*rand()*3,-.5+rand())
  }
  // Leaves overlap the frame edges. Keep the open field clear for the wings.
  for(let i=0;i<165;i++){
    const x=rand()*960,h=54+rand()*100+68*(cos(x/161)**4)
    leaf(c,x,618,h,rand()*1.7-.85,['#195d52','#348566','#81b43f','#458f4d','#11675a'][i%5],'#bbdb7677')
  }
  for(const [x,y,r,a] of [[40,379,34,-.19],[126,430,26,.25],[184,518,38,.13],[310,445,31,.25],[405,533,25,-.25],[564,446,39,.28],[686,499,33,-.45],[807,454,31,-.22],[914,382,44,-.3],[947,528,26,.1]]){
    path(c,'M'+x+' '+y+'q'+(-a*150)+' 75 '+(-a*140)+' '+(630-y),null,'#296849',6)
    leaf(c,x-a*99,y+65,r*2.08,a>0?-1.08:1.11,'#84ba55','#dbea83')
    bloom(c,x,y,r,r>33,a)
  }
  for(let i=0;i<32;i++){
    const x=rand()*960,y=535+rand()*70
    leaf(c,x,619,630-y,rand()*1.85-.97,i%2?'#195850':'#378557','#7abd66')
    if(i%3===0)bloom(c,x,y,12+rand()*12,false,x)
  }
  for(const edge of [0,960]){
    c.save();c.translate(edge,0)
    if(edge)c.scale(-1,1)
    path(c,'M-10 112Q54 17 198 -4L140 -9Q62 -4 -10 38','#3f7c60')
    for(let i=0;i<34;i++){
      const x=rand()*198,y=76-92*Math.sqrt(x/195)
      leaf(c,x,y,22+rand()*46,1.8+rand()*2,['#417f4b','#338364','#659f49','#a0c854'][i%4],'#afd764')
    }
    c.restore()
  }
}

// Coral grows in irregular forks. Each tip has its own little polyp.
function fan(c,rand,x,y,size,angle,color,lit,depth=5){
  const u=x+sin(angle)*size,v=y-cos(angle)*size
  line(c,color,size*.35,x,y,u,v)
  if(!depth){oval(c,lit,u,v,size*.27);return}
  for(const dir of [-1,1]){
    const a=angle*.84+dir*(.25+rand()*.54)
    fan(c,rand,u,v,size*(.55+rand()*.38),a,color,lit,depth-1)
  }
}
function reef(c,rand){
  c.fillStyle=wash(c,0,560,'#5adfd3','#0ca7b9','#116697','#1d386a')
  c.fillRect(0,0,960,600)
  glow(c,404,-81,488,'#ffffbdea')
  for(let i=0;i<100;i++){
    const x=rand()*960,y=rand()**2*59
    oval(c,'#f7ffdc55',x,y,rand()*82,rand()*4,-.045)
  }
  for(let i=0;i<14;i++){
    const x=rand()*960,w=8+rand()*48,d=(x-404)*.67
    path(c,'M'+x+' 0h'+w+'l'+(d+w)+' 480h-'+(w*2)+'Z',wash(c,0,480,'#e9ffc527','#f6ffe000'))
  }
  path(c,'M0 234C164 191 173 364 331 347S693 422 755 347Q878 212 960 233V600H0','#10588466')
  for(let i=0;i<28;i++){
    const x=rand()*960,y=442-78*cos(x/159)
    fan(c,rand,x,y,18+rand()*20,rand()-.5,'#165884','#216993',4)
    oval(c,'#165884',x,y,68,35)
  }
  path(c,'M0 387Q235 304 387 419T960 392V600H0',wash(c,372,581,'#234477','#172a5c'))
  path(c,'M0 409Q277 455 498 434T960 412V600H0',wash(c,421,568,'#54c7bb','#9ce5c2','#d2dfa6'))
  for(let i=0;i<160;i++){
    const x=rand()*960,y=440+rand()*162
    oval(c,i%3?'#197a9733':'#fffecd88',x,y,rand()*(i%4?6:31),rand()*2)
  }
  for(const edge of [0,960]){
    c.save();c.translate(edge,0);if(edge)c.scale(-1,1)
    for(let i=0;i<26;i++){
      const x=rand()*200,y=433+x*.38,h=rand()*127+83-x*.42
      leaf(c,x,y,h,.55-rand(),['#15989a','#08758a','#0d677c'][i%3],'#61d3bf')
    }
    for(const [x,y,r] of [[34,464,115],[156,504,81],[257,569,86],[338,611,69]]){
      oval(c,'#1a3264',x,y,r*1.4,r)
      oval(c,'#37628c',x-r*.25,y-r*.49,r,r*.66)
      oval(c,'#4295a1',x-r*.24,y-r*.84,r*.78,r*.28)
    }
    const coral=edge?'#ffb03f':'#ff705c'
    fan(c,rand,46,469,67,.19,coral,'#ffda92')
    fan(c,rand,173,517,45,.15,edge?'#ee6383':'#eba943','#ffdaa0')
    fan(c,rand,308,585,30,.31,'#ed5779','#ffac87')
    for(const [x,y,r,a] of [[80,410,23,-.2],[114,433,14,.14],[55,448,18,-.31],[235,473,16,.25],[261,499,13,.56]]){
      c.save();c.translate(x,y);c.rotate(a);c.scale(r,r)
      path(c,'M-1 0Q-.65 1 -.85 4H.72Q.5 1.6 1 0','#9460ae')
      path(c,'M-.84 0L-.46 0L-.39 3.5Z','#ce83be')
      oval(c,'#f7afca',0,0,1,.35)
      oval(c,'#693775',0,0,.8,.23)
      c.restore()
    }
    path(c,'M0 468C167 472 207 547 326 564Q426 570 472 600H0','#152453')
    for(let i=0;i<37;i++){
      const x=rand()*370,y=528+x*.32
      leaf(c,x,y,42+rand()*92,rand()*2-1,['#1b4d70','#188196','#0faba4','#273369'][i%4],'#6cdbb7')
    }
    c.restore()
  }
  for(const [x,y,r] of [[439,513,23],[579,476,18],[533,558,30]]){
    oval(c,'#25839470',x,y+6,r*.96,r*.5)
    c.save();c.translate(x,y);c.scale(r,r*.77);c.rotate(y)
    for(let i=0;i<5;i++){
      c.rotate(turn/5)
      path(c,'M-.35 -.05Q-.23 -.36 -.15 -.83Q0 -1.16 .15 -.83Q.16 -.52 .35 -.05L0 .23','#ed644c')
      for(let j=1;j<5;j++)oval(c,'#ffb869',0,-j*.18,.066)
    }
    c.restore()
  }
}

function villa(c,rand,x,y,w,h){
  c.save();c.translate(x,y)
  c.fillStyle=rand()<.5?'#ffcb8d':'#ec986f'
  c.fillRect(-w/2,-h,w,h)
  c.fillStyle='#a45668'
  c.fillRect(-w/2,-h,w*.29,h)
  c.translate(0,-h)
  c.scale(w,w)
  path(c,'M-.58 0L-.29 -.31H.22L.59 0H-.58','#8c3d59')
  path(c,'M-.28 -.02L-.1 -.28H.22L.56 -.02','#d15957')
  line(c,'#ff9360',.028,-.27,-.31,.23,-.31)
  for(let v=.15;v<h/w-.08;v+=.28){
    for(let u=-.39;u<.5;u+=.23){
      c.fillStyle=rand()<.31?'#fff392':'#643659'
      c.fillRect(u,v,.09,.16)
    }
  }
  c.restore()
}
function sky(c,rand){
  c.fillStyle=wash(c,0,421,'#433d77','#a86796','#ed8b83','#ffb774','#ffdc86')
  c.fillRect(0,0,960,600)
  glow(c,615,337,305,'#ffda5cda')
  for(let i=0;i<92;i++)oval(c,'#ffe6bcbb',rand()*960,rand()**2*167,rand()*1.1)
  cloud(c,59,213,1.45,'#a85c82','#ff946d')
  cloud(c,912,238,1.59,'#b7607e','#ff966c')
  cloud(c,377,281,.73,'#ee8e74','#ffbd6c')
  cloud(c,738,329,.92,'#f3986b','#ffd076')
  oval(c,'#fff9c1',615,337,42)
  for(let i=0;i<62;i++){
    const x=rand()*960,y=247+rand()*117
    oval(c,'#ffe19588',x,y,rand()*73,rand()*1.7)
  }
  path(c,'M0 257L98 273L196 315L247 287L353 349L429 320L457 332L499 328L608 383L757 314L817 312L960 252V450H0','#cc6b69')
  path(c,'M247 287L353 349L304 339L297 326L282 327L288 320M429 320L493 364L468 354L451 352M757 314L712 361L705 354L645 376','#f8996a')
  path(c,'M0 282L148 298L243 353L310 337L486 383L561 369L650 396L737 363L794 361L960 277V448H0','#9b526c')
  path(c,'M0 308Q175 280 394 386L554 414L650 422Q791 384 960 325V440H0','#753e62')
  c.fillStyle=wash(c,419,600,'#ffbd73','#e57b73','#ab587a','#653c6d')
  c.fillRect(0,419,960,181)
  for(let i=0;i<390;i++){
    const s=rand(),y=420+s*180,x=i%3?615+(rand()-.5)*(42+s*218):rand()*960
    oval(c,i%3?'#ffed99aa':'#8a466975',x,y,2+rand()*(12+s*20),.6+rand()*1.1)
  }
  // Arches of the stone bridge frame the sunlit channel.
  path(c,'M317 456H876V488H761A34 24 0 0 0 693 488H674A62 26 0 0 0 550 488H531A34 24 0 0 0 463 488H317','#743859')
  line(c,'#f69d66',3,361,455,855,455)
  for(let x=437;x<779;x+=27)line(c,'#873856',4,x,457,x,448)
  for(const edge of [0,960]){
    c.save();c.translate(edge,0);if(edge)c.scale(-1,1)
    const width=edge?172:388
    for(let row=0;row<3;row++){
      const base=363+row*67,limit=width+row*32
      for(let i=0;i<56;i++){
        const x=rand()*limit,y=base+x*(117-row*37)/limit
        oval(c,row===0?'#793f64':'#4b315a',x,y-18,5+rand()*11,21+rand()*34)
      }
      for(let x=-10;x<limit;){
        const w=20+rand()*26+row*11,y=base+x*(117-row*37)/limit
        villa(c,rand,x,y,w,25+rand()*28+row*13)
        x+=w*.76
      }
      if(!row&&!edge){
        const x=width*.6,y=base+77
        villa(c,rand,x,y,39,102)
        c.save();c.translate(x,y-102)
        path(c,'M-24 0L0 -68L24 0','#4a2f59')
        path(c,'M0 -68L24 0H7','#ad455a')
        oval(c,'#74324c',1,21,12)
        oval(c,'#ffdc8b',1,21,9)
        line(c,'#762b46',2,1,21,1,15);line(c,'#762b46',2,1,21,5,23)
        c.restore()
      }
      if(!row&&edge){
        for(const [x,y,h] of [[114,409,107],[93,417,70],[156,436,63]]){
          oval(c,'#4a2f59',x,y-h/2,13,h/2)
          oval(c,'#764363',x+4,y-h*.6,6,h*.36)
        }
      }
      c.fillStyle=['#904360','#663354','#372856'][row]
      c.beginPath();c.moveTo(0,base-12)
      c.lineTo(limit+26,base+103-row*37)
      c.lineTo(limit+52,base+139-row*37)
      c.lineTo(0,base+136);c.fill()
    }
    for(let i=0;i<74;i++){
      const x=rand()*width*1.24
      oval(c,i%4?'#38254c':'#54284d',x,530+x*.22,18+rand()*35,32+rand()*55)
    }
    for(let i=0;i<27;i++){
      const x=rand()*300
      leaf(c,x,615,35+rand()*123,.74-rand()*1.5,i%2?'#512651':'#271b46','#833556')
      oval(c,'#f57b56',x,523+x*.18+rand()*36,2+rand()*5,3,-.65)
    }
    c.restore()
  }
}

function star(c,x,y,r){
  c.save();c.translate(x,y);c.scale(r,r)
  path(c,'M0 -1Q.06 -.06 .8 0Q.06 .06 0 1Q-.06 .06 -.8 0Q-.06 -.06 0 -1','#fff8cd')
  c.restore()
}
function bubble(c,x,y,r){
  oval(c,'#cffaff22',x,y,r)
  c.strokeStyle='#adf8f3aa';c.lineWidth=.85;c.stroke()
  oval(c,'#e0ffed',x-r*.28,y-r*.57,r*.29,r*.12,-.49)
}

function breeze(c,t){
  for(let i=0;i<21;i++){
    const a=i*67+t,x=i*53-47+53*sin(a),y=33+(i*317)%485+24*sin(2*a)
    if(i%2)oval(c,'#fff9b2cd',x,y,1.9+sin(a))
    else oval(c,i%3?'#fff8d9':'#ffad82',x,y,6,2.7+.9*sin(2*a),2*a)
  }
}
function current(c,t){
  for(let i=0;i<47;i++){
    const a=i*9+t,x=(i*283)%962+12*sin(a),y=613-626*((t/turn+i*.618)%1)
    bubble(c,x,y,1.6+(i%8)**2*.108)
  }
  for(let i=0;i<13;i++){
    const x=190+(i*71)%197+36*sin(t),y=82+i*3+24*sin(i*9+t)
    const l=5+i%5
    oval(c,'#07628b77',x,y,l,l*.37)
    c.beginPath();c.moveTo(x-l*.5,y);c.lineTo(x-l*1.36,y-l*.53)
    c.lineTo(x-l*1.36,y+l*.53);c.fill()
  }
}
function evening(c,t){
  for(let i=0;i<9;i++){
    const a=t*3+i,x=598+i*13+41*sin(t),y=249+18*sin(i*7)+11*cos(t+i)
    const h=y-5*sin(a)
    c.beginPath();c.moveTo(x-7,h);c.quadraticCurveTo(x-2,h,x,y)
    c.quadraticCurveTo(x+3,h,x+7,h);c.strokeStyle='#63344d';c.lineWidth=1.7;c.stroke()
  }
  for(let i=0;i<17;i++){
    star(c,24+(i*167)%923,(i*89)%122,3+2.9*sin(i+2*t))
    const y=424+(i*37)%159
    if(y<448||y>471)star(c,583+(i*71)%59,y,2+1.8*cos(i+3*t))
  }
}

function tap(c,kind,{x,y,age}){
  if(age<0||age>=1)return
  c.save()
  c.globalAlpha*=1-age**2
  for(let i=0;i<18;i++){
    const a=i*turn/18,d=(1-(1-age)**3)*(49+i*4)
    const u=x+cos(a)*d,v=y+sin(a)*d-(kind==='reef'?100*age:96*age*(1-age))
    const r=(i%6+5)*(1-age*.64)
    if(kind==='reef')bubble(c,u,v,r)
    else if(kind==='garden'&&i%3)oval(c,i%2?'#ff9873':'#fffde1',u,v,r,.47*r,a+age*5)
    else star(c,u,v,r)
  }
  c.restore()
}

// Coordinates in 960 × 600 art space. Each actor has its own lane, even
// at the extremes of the orbit, to keep the painted subjects tappable.
function actors(kind,t,sprite){
  for(let i=0;i<3;i++){
    const a=t+i*turn/3,x=183+i*297
    if(kind==='garden'){
      sprite(i,x+36*sin(a),[194,149,226][i]+20*cos(2*a)+8*sin(a),[218,207,241][i],
        .18*cos(a)+.13*sin(2*a),.5+.5*sin(9*a+i),false)
    }else if(kind==='reef'){
      sprite(i,x+39*sin(a),[262,160,244][i]+21*cos(a)+10*sin(2*a),[237,213,247][i],
        .09*sin(a)+.055*cos(2*a),.5+.5*sin(6*a+i),i===2)
    }else{
      sprite(i,x+23*sin(t)+7*cos(a),[149,207,139][i]+13*cos(a),[219,255,201][i],
        .041*sin(a),0,false)
    }
  }
}

const settings={
  garden:[garden,breeze],
  reef:[reef,current],
  sky:[sky,evening]
}

export function makeScene(kind){
  const [paint,animate]=settings[kind]
  const plate=document.createElement('canvas')
  plate.width=1440;plate.height=900
  const c=plate.getContext('2d')
  c.scale(1.5,1.5);c.lineCap=c.lineJoin='round'
  const rand=random(791)
  paint(c,rand)
  grain(c,rand)
  return {
    draw(ctx,phase,sprite,pulse){
      const t=turn*(phase%1)
      ctx.save()
      ctx.drawImage(plate,0,0,960,600)
      ctx.beginPath();ctx.rect(0,0,960,600);ctx.clip()
      ctx.lineCap=ctx.lineJoin='round'
      animate(ctx,t)
      actors(kind,t,(...args)=>{
        ctx.save();sprite(...args);ctx.restore()
      })
      if(pulse)tap(ctx,kind,pulse)
      ctx.restore()
    },
    dispose(){plate.width=plate.height=1}
  }
}
