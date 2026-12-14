// Twelve shared pigment roles keep the drawings readable across colorways.
const colors=[
  'ffebc1 9edee5 147885 f5ba3e ee5b51 6da75d 25385d f28b36 f7a4ab c9bbe7 c7d966 9161a3',
  'ffe5c2 88ddd2 226b8f f8c755 d74463 459663 302652 f47b44 fe9bad bcb5f9 ccdc76 834ba0',
  'fff1cd b7ddfa 3961ab ffc137 e15540 368564 283052 ff9349 f4949e d7bbee b5d963 804996',
  'feeccc 8cdbcb 136b75 e9b331 c23e38 81a44f 3f3048 f08335 f69594 c8b5da cdd56c 985394',
  'ffe7d1 9fdce8 27768d ffca45 ee5770 449371 3b2d5c f68646 fba8cd b3bfee a6d46e 9353a5',
  'fff1ce 97cee9 24558c f8c855 db4f45 4e9c79 292642 f28136 f497a1 c8bce5 bacd5e 955594',
  'ffe4c8 abe0de 175d7b ffb537 df405b 369978 272852 f4763a f998b2 b9b4f8 dbde6b 785296',
  'ffedc0 96d7d5 237999 eeae3e eb504d 629342 2e385e f08033 f6a5b2 cfb7dc b6d85e 974998',
  'ffe5d0 9adcd3 207e8b f4bc44 d64b55 5f9c67 372a49 ef7929 f69fb9 c9bdf6 c4d971 925ca7',
  'fcecc4 a5d5e9 305798 ffc03a d74b45 388977 2d2d5b ff8542 f59ab9 c8bcec c5d567 7a5198'
]
export const levels=['Easy','Medium','Hard','Expert']
export function palette(i){
  return colors[(i*7+Math.floor(i/10)*3)%colors.length].split(' ').slice(0,[5,7,9,12][i%4]).map(v=>'#'+v)
}
export function vector({draw,title},palette,size,mask=false){
  const ink=mask?'#000':'#272628'
  let svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+size+'" height="'+size+'" viewBox="0 0 600 600" stroke="'+ink+'" stroke-linecap="round" stroke-linejoin="round">'
  const fill=n=>{
    if(!Number.isInteger(n)||n<0||n>palette.length)throw Error(title+' uses unavailable pigment '+n)
    if(n===0)return ink
    // Red is paper coverage. Green encodes the intended paint index.
    return mask?'rgb(255,'+n*16+',0)':palette[n-1]
  }
  function shape(tag,props,n,w){
    svg+='<'+tag+' '+props+' fill="'+(n===null?'none':fill(n))+'" stroke-width="'+w+'"/>'
  }
  draw({
    p:(d,n,w=2.4)=>shape('path','d="'+d+'"',n,w),
    l:(d,w=2.4)=>shape('path','d="'+d+'"',null,w),
    c:(x,y,r,n,w=2.4)=>shape('circle',`cx="${x}" cy="${y}" r="${r}"`,n,w),
    e:(x,y,rx,ry,n,a=0,w=2.4)=>shape('ellipse',`cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${a} ${x} ${y})"`,n,w),
    r:(x,y,w,h,rx,n,s=2.4)=>shape('rect',`x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"`,n,s),
    bg:n=>shape('rect','width="600" height="600"',n,0),
    g:(t,fn)=>{svg+='<g transform="'+t+'">';fn();svg+='</g>'}
  })
  if(/NaN|undefined|Infinity/.test(svg))throw Error('Invalid geometry in '+title)
  return Buffer.from(svg+'</svg>')
}
