// Original repeating blocks. Coordinates are in the book's 600-unit square.
// Keep a heavier silhouette than the inner seams of a leaf, wing or tile.
function pattern(title,draw){
  return {title,draw:({bg,g,p,l,c,e})=>draw({
    bg,g,
    p:(d,n,w=1.6)=>p(d,n,w),
    l:(d,w=1.6)=>l(d,w),
    c:(x,y,r,n,w=1.6)=>c(x,y,r,n,w),
    e:(x,y,a,b,n,angle=0,w=1.6)=>e(x,y,a,b,n,angle,w)
  })}
}
function mirror(g,fn){
  fn()
  g('scale(-1 1)',fn)
}
function repeat(g,n,fn){
  for(let i=0;i<n;i++)g('rotate('+360*i/n+')',()=>fn(i))
}
function at(g,x,y,fn,angle=0){
  g('translate('+x+' '+y+') rotate('+angle+')',fn)
}
function star(p,x,y,r,n){
  p(`M${x} ${y-r}q0 ${r} ${r} ${r}q-${r} 0 -${r} ${r}q0 -${r} -${r} -${r}q${r} 0 ${r} -${r}Z`,n)
}
function blossom({g,c,e},x,y,n,petal){
  at(g,x,y,()=>{
    repeat(g,n,()=>e(0,-14,6,10,petal))
    c(0,0,6,4)
  })
}

export default [
  pattern('Glasswing Garden',v=>{
    const {bg,g,p,l,e,c}=v
    bg(7)
    for(let x=0;x<=600;x+=150)for(let y=0;y<=600;y+=150){
      at(g,x,y,()=>repeat(g,4,()=>{
        p('M0 -18 Q-21 -38 0 -55 Q21 -38 0 -18Z',6)
        p('M0 -18 Q-2 -36 0 -55 Q21 -38 0 -18Z',11)
      }))
      blossom(v,x,y,8,1)
    }
    for(let row=0;row<4;row++)for(let col=0;col<4;col++){
      const odd=(row+col)%2,inner=odd?2:4,outer=odd?3:5,trim=odd?10:9
      at(g,75+150*col,75+150*row,()=>{
        mirror(g,()=>{
          p('M3 -5 Q65 -4 45 33 C33 59 9 58 3 13Z',outer,2)
          p('M6 8 Q28 1 41 9 Q50 26 29 38 Q15 38 6 8Z',inner)
          c(30,21,10,trim);c(30,21,4.8,7)
          p('M2 -8 C21 -42 46 -48 61 -46 Q80 26 4 9Z',outer,2)
          p('M5 2 Q28 -40 49 -36 Q34 -6 5 2Z',inner)
          p('M9 6 Q36 0 51 -25 Q60 11 9 6Z',trim)
          e(58,-25,4.5,8,1,-4)
          c(54,-7,5,1)
          l('M1 -18 Q3 -40 16 -46',2.2);c(17,-47,4.8,4)
        })
        e(0,5,6.5,26,7)
        c(0,-17,7,1)
        l('M-6 0H6M-6 12H6')
      },odd?-19:19)
    }
  }),

  // Three oblique coordinate frames meet at the same cube corner.
  pattern('Tumbled Terraces',({bg,g,p})=>{
    bg(1)
    const faces=['matrix(1 -.6 1 .6 -50 -30)','matrix(1 .6 0 1.2 -50 -30)','matrix(1 -.6 0 1.2 0 0)']
    for(let row=0;row<=7;row++)for(let col=0;col<=6;col++){
      const hot=(col+row*2)%3===1
      const colors=hot?[4,5,8]:[2,7,3]
      at(g,col*100+row%2*50,row*90,()=>{
        faces.forEach((matrix,i)=>g(matrix,()=>{
          p('M0 0H50V50H0Z',colors[i])
          p('M9 9H41V41H9Z',colors[(i+1)%3])
          p('M9 9H41L31 19H19V31L9 41Z',colors[(i+2)%3])
          p('M19 19H31V31H19Z',i===0?1:colors[i])
        }))
      })
    }
  }),

  pattern('Peacock Arcade',({bg,g,p,c,e})=>{
    bg(7)
    for(let row=-1;row<9;row++)for(let col=0;col<=5;col++){
      at(g,col*120+row%2*60,row*75+60,()=>{
        const dark=row%2?7:3
        p('M-60 -39 C-60 -81 -14 -89 0 -114 C14 -89 60 -81 60 -39 V49 H-60Z',dark,2)
        mirror(g,()=>{
          p('M17 -82 Q50 -68 49 -31 L38 -22 Q38 -62 17 -82Z',4)
          p('M22 -61 Q38 -49 29 -20 L16 -11 Q24 -35 22 -61Z',2)
        })
        p('M0 -11 C-19 -41 -31 -72 0 -100 C31 -72 19 -41 0 -11Z',6)
        p('M0 -24 Q-30 -59 0 -85 Q30 -59 0 -24Z',11)
        e(0,-55,10,15,3)
        c(0,-51,4.5,1)
        p('M0 -9 L12 -3 L0 4 L-12 -3Z',8)
      })
    }
  }),

  pattern('Catnap Club',({bg,g,p,l,c,e})=>{
    bg(7)
    for(let i=0;i<=4;i++)for(let j=0;j<=4;j++){
      at(g,150*i,150*j,()=>{
        p('M10 -23 A25 25 0 1 0 22 13 Q-10 18 10 -23Z',4)
        star(p,13,-4,10,1)
      })
    }
    for(let j=0;j<4;j++)for(let i=0;i<4;i++){
      const k=(i+j*3)%4,base=[8,10,1,9][k],stripe=[5,12,3,5][k]
      at(g,75+150*i,150*j+77,()=>g(k%2?'scale(-1 1)':'',()=>{
        p('M-48 -3 C-23 -62 60 -53 63 3 Q65 43 5 44 Q-56 45 -48 -3Z',base,2)
        p('M9 -42 Q14 -23 28 -18 Q30 -29 23 -40Z',stripe)
        p('M34 -35 Q31 -23 48 -10 Q45 -22 46 -27Z',stripe)
        p('M30 21 C6 0 -20 18 -21 27 L34 39Z',1)
        p('M61 -9 C65 18 16 29 -27 35 C-44 39 -35 54 -18 54 C54 54 75 28 61 -9Z',stripe,2)
        l('M-11 33 L-7 54 M7 29 L14 51 M25 25 L33 46 M43 19 L50 37')
        e(-31,26,18,11,1)
        e(7,27,15,10,1,-13)
        at(g,-26,-5,()=>{
          p('M-32 -2 L-31 -37 L-13 -22 Q0 -27 13 -22 L31 -37 L32 -2 C40 37 -40 37 -32 -2Z',base,2)
          mirror(g,()=>{
            p('M17 -17 L27 -27 L27 -11Z',9)
            p('M32 -4 L21 1 L32 6Z',stripe)
            l('M8 0 Q14 8 20 0',2.6)
          })
          p('M-6 -23 Q0 -4 6 -23 Q0 -25 -6 -23Z',stripe)
          p('M-5 7 Q0 4 5 7 L0 12Z',7)
          l('M-7 14 Q-3 17 0 12 Q3 17 7 14')
        },-10)
        star(p,-15,-57,12,4);c(45,54,5,2)
        star(p,33,-57,12,1);c(8,-54,5,2);c(-47,45,5,9)
        p('M-14 82 C-31 82 -32 65 -16 68 Q-7 51 8 65 Q30 58 32 82Z',10)
        l('M-7 61 Q0 71 -4 82 M8 65 Q17 68 18 82')
      }))
    }
  }),

  pattern('Pomegranate Boughs',({bg,g,p,l,c})=>{
    bg(1)
    for(let i=0;i<4;i++)for(let j=0;j<4;j++){
      at(g,150*i+75,150*j+75,()=>g((i+j)%2?'scale(-1 1)':'',()=>{
        p('M-5 -75 Q-64 0 -5 75 H5 Q-54 0 5 -75Z',3,2)
        p('M-7 -60 Q12 -65 27 -40 Q4 -42 -7 -60Z',6)
        p('M-28 -18 Q-65 -23 -61 -64 Q-24 -59 -28 -18Z',6)
        p('M-28 13 Q-67 6 -65 65 Q-32 54 -28 13Z',11)
        p('M-13 55 Q19 34 56 57 Q14 77 -13 55Z',6)
        l('M-29 -19L-61 -64 M-28 13L-65 65 M-13 55L56 57')
        c(-55,-3,8,5);c(-41,3,6,8)
        c(-43,-11,5,4)
        p('M-21 34 Q-20 48 -36 60 Q-41 40 -21 34Z',3)
        p('M-2 -63 Q15 -78 32 -62 Q14 -55 -2 -63Z',11)
        at(g,20,2,()=>{
          p('M-12 -31 L-18 -50 L-5 -45 L0 -57 L6 -45 L18 -50 L12 -30Z',5)
          p('M0 -36 C-61 -44 -52 44 0 40 C52 44 61 -44 0 -36Z',5,2)
          p('M0 -27 C-46 -34 -40 33 0 31 C40 33 46 -34 0 -27Z',1)
          c(0,0,7,9)
          repeat(g,7,i=>c(0,-19,6.6,i%2?8:5))
        },14)
      }))
    }
  }),

  pattern('River Ribbons',({bg,p,l,g,c})=>{
    bg(3)
    for(let i=0;i<18;i++){
      const y=i*36-24
      for(let j=0;j<2;j++)at(g,0,y+15*j,()=>{
        const wave='q50 -34 100 0 t100 0'
        p('M0 0 '+wave.repeat(3)+'v40H0Z',j?3:2)
      })
    }
    for(let row=0;row<3;row++)for(let col=0;col<4;col++){
      const k=(row+col)%3,base=[1,8,1][k],patch=[5,4,7][k],fin=[8,1,5][k]
      at(g,col*150+75,row*200+100,()=>{
        p('M2 46 Q-18 63 -39 67 Q-49 86 -14 86 Q8 90 14 72 Q18 60 12 48Z',fin,2)
        l('M3 52 L-34 83 M5 54 Q2 70 -16 86 M9 56 Q14 72 1 84')
        p('M-30 -29 Q-61 -22 -53 4 Q-34 -12 -23 -12Z',fin)
        p('M18 -28 Q50 -24 43 5 Q25 -8 14 -8Z',fin)
        l('M-29 -21L-52 -8M18 -19L43 -7')
        p('M-16 -69 C-50 -55 -34 0 -14 16 Q8 34 -1 51 L11 55 C30 22 20 -10 18 -36 Q11 -77 -16 -69Z',base,2)
        p('M-32 -36 Q-9 -23 18 -35 Q17 -20 3 -22 Q-9 -2 -33 -23Z',patch)
        p('M-13 17 Q6 12 21 -1 L20 16 Q10 34 0 38 Q-1 27 -13 17Z',patch)
        c(-10,-52,10,5)
        for(const x of [-26,6])c(x,-48,5,7)
        for(let i=0;i<3;i++){
          const x=i*14-18
          c(x,-11,5.5,fin)
          c(x+5,3,5.5,4)
        }
        p('M7 43 Q11 34 21 29 Q18 44 11 55Z',4)
        l('M-13 -70 Q-28 -78 -43 -58 M-3 -69 Q13 -82 25 -60',2)
        c(40,-47,9,1);c(28,-65,5,2)
        c(-46,45,6,1)
      },(col%2?207:27)+[0,-11,10][row])
    }
  }),

  pattern('Pinwheel Lane',({bg,p,g})=>{
    bg(1)
    for(let i=0;i<4;i++)for(let j=0;j<4;j++){
      const odd=(i+j)%2
      at(g,75+i*150,75+j*150,()=>{
        repeat(g,4,()=>{
          p('M0 0 L-45 -45 L0 -75Z',odd?12:5)
          p('M0 0 V-75 L28 -28Z',odd?3:8)
          p('M0 -75 L45 -45 L28 -28Z',odd?4:9)
          p('M-75 -75 L-45 -45 L0 -75Z',odd?2:7)
          p('M75 -75 L45 -45 L0 -75Z',odd?2:7)
          p('M0 0 L-16 -16 L0 -35 L16 -16Z',odd?1:4)
        })
        repeat(g,4,()=>{
          p('M-75 -75 H-37 L-59 -59 L-75 -37Z',odd?8:3)
          p('M-75 -75 H-54 L-75 -54Z',1)
        })
      })
    }
  }),

  pattern('Silk Caravan',v=>{
    const {bg,g,p,c}=v
    bg(7)
    for(let y=0;y<4;y++)for(let x=0;x<6;x++){
      const k=(y+x)%3,base=[3,5,12][k],border=[2,9,10][k],flower=[5,8,3][k]
      at(g,50+x*100,75+y*150,()=>{
        p('M-24 -54 C-1 -88 53 -47 44 14 C37 90 -63 66 -40 6 C-33 -15 8 -21 -2 -43 Q-7 -55 -24 -54Z',border,2)
        p('M-9 -57 C30 -60 46 -7 31 31 C19 65 -47 48 -31 11 C-21 -9 35 -19 -9 -57Z',base)
        p('M-6 -57 Q22 -47 11 -28 Q0 -45 -6 -57Z',11)
        c(22,-23,5,4);c(23,-10,5,4)
        c(0,18,29,1)
        blossom(v,0,18,7,flower)
        p('M-43 -47 Q-9 -62 -12 -28 Q-44 -15 -43 -47Z',6)
        p('M-43 -47 Q-28 -30 -12 -28 Q-44 -15 -43 -47Z',11)
        c(-35,-14,5,4)
        c(36,-52,6,4)
      },x%2?180:0)
    }
  }),

  pattern('Orchard Thieves',v=>{
    const {bg,g,p,l,c}=v
    bg(2)
    for(let i=0;i<5;i++)for(let j=0;j<4;j++){
      const n=(i+j*2)%3
      at(g,60+i*120,75+j*150,()=>g(j%2?'scale(-1 1)':'',()=>{
        p('M-60 36 Q3 18 60 36 V46 Q3 28 -60 46Z',7)
        l('M28 35 Q27 49 15 53 M28 35 Q30 48 39 56',2.4)
        c(11,60,11,5);c(43,60,10,8)
        p('M-55 50 Q-30 31 -4 49 Q-25 80 -55 50Z',6)
        p('M-55 50 Q-31 55 -4 49 Q-25 80 -55 50Z',11)
        p('M38 34 Q26 7 54 1 Q55 27 38 34Z',6)
        p('M38 34 Q16 17 11 30 Q21 44 38 34Z',11)
        blossom(v,5,-50,6,1)
        p('M11 -13 L52 -58 L46 -33 L58 -34 L22 3Z',[7,12,5][n])
        l('M-10 14L-16 26 M2 15L-4 26',2.8)
        p('M-36 -24 Q-24 -31 -9 -18 Q3 -18 38 -17 C24 19 -12 36 -30 -5Z',[3,9,8][n],2)
        p('M-38 -11 L-55 -24 L-35 -28Z',8)
        c(-26,-23,18,[7,5,3][n],2)
        c(-30,-26,10,1);c(-30,-26,4.5,7)
        p('M-14 -9 Q-3 -17 32 -9 Q1 18 -14 -9Z',[11,12,5][n])
        l('M-3 -12 Q4 -5 15 1 M11 -12 L23 -5')
        p('M-48 -60 Q-33 -72 -18 -55 Q-33 -40 -48 -60Z',6)
      }))
    }
  }),

  // The gables repeat on a half-drop. Each stem passes behind the next arch.
  pattern('Empire Glass',({bg,g,p,c})=>{
    bg(7)
    for(let i=0;i<5;i++)for(let j=-1;j<4;j++){
      at(g,60+i*120,100+j*200+i%2*100,()=>{
        p('M0 -100 L60 -32 V100 H-60 V-32Z',3,2)
        p('M0 -79 L50 -23 V73 L0 100 L-50 73 V-23Z',2)
        mirror(g,()=>{
          p('M0 -80 L50 -24 V-3 L0 -56Z',1)
          p('M10 -23 L50 15 V32 L10 -6Z',4)
          p('M10 11 L50 49 V66 L10 28Z',8)
          p('M10 44 L50 82 L10 94Z',5)
        })
        p('M0 -64 L18 -26 L10 28 L0 58 L-10 28 L-18 -26Z',7)
        p('M0 -44 L8 -25 L0 22 L-8 -25Z',4)
        c(0,70,12,1)
        c(0,70,5,8)
        star(p,0,-77,14,4)
      })
    }
  }),

  pattern('Treasury of Honey',v=>{
    const {bg,p,c,e,l,g}=v
    bg(1)
    const hex='M0 -44 L38 -22 V22 L0 44 L-38 22 V-22Z'
    for(let j=0;j<=9;j++)for(let i=0;i<=8;i++){
      const kind=(i+3*j+Math.floor(j/2))%6
      at(g,34+i*76-j%2*38,66*j,()=>{
        p(hex,[1,4,8,7,8,4][kind],2)
        g('scale(.8)',()=>p(hex,[2,1,4,11,4,1][kind],2))
        if(kind===0||kind===3){
          at(g,0,0,()=>{
            mirror(g,()=>{
              e(14,2,8,15,1,28)
              l('M5 -19 L12 -25',2.5)
            })
            e(0,6,10,16,4)
            p('M-10 2 H10 V11 H-10Z',7)
            c(0,-12,9,7)
          },kind===0?37:-37)
        }else if(kind===1||kind===5){
          blossom(v,0,0,kind===1?6:7,kind===1?5:9)
        }else{
          p('M0 -24 C-53 38 53 38 0 -24Z',8)
          e(-6,7,4.5,7,1,-18)
        }
      })
    }
  }),

  // A single shared lattice keeps the seams closed as the cloth billows.
  pattern('The Warped Loom',({bg,p})=>{
    bg(7)
    function point(i,j){
      const x=i*25,y=j*25
      let u=x,v=y
      for(const [a,b,r] of [[142,143,128],[446,444,132]]){
        const dx=x-a,dy=y-b,f=1.05*Math.exp(-(dx*dx+dy*dy)/(r*r))
        u+=dx*f;v+=dy*f
      }
      return u.toFixed(2)+' '+v.toFixed(2)
    }
    const brights=[1,4,8,5,9,10,2,1],shadows=[3,3,7,7,12,7,7,3]
    for(let j=0;j<24;j++)for(let i=0;i<24;i++){
      const color=((i+j)%2?brights:shadows)[Math.floor((i-j+24)/2)%8]
      const corners=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]]
      p('M'+corners.map(([x,y])=>point(x,y)).join('L')+'Z',color,1.4)
    }
  }),

  pattern('Carnival Jellies',({bg,g,p,l,e,c})=>{
    bg(7)
    for(let i=0;i<4;i++)for(let j=-1;j<=3;j++){
      const k=(i+j+3)%3,base=[9,2,4][k],stripe=[5,3,8][k],trim=[10,11,1][k]
      at(g,i*150+75,j*200+65+i%2*100,()=>{
        for(let t=-2;t<=2;t++){
          const h=124-Math.abs(t)*13
          g(`translate(${t*20} 0) scale(1 ${h/120})`,()=>{
            p('M-6 -9 Q-18 12 -6 30 T-6 72 Q-18 96 -6 120 Q-9 94 6 72 Q18 50 6 30 Q-6 10 6 -9Z',t%2?stripe:base)
            e(-6,115,5,8,trim)
          })
        }
        p('M-61 -7 C-60 -77 60 -77 61 -7 Q0 -16 -61 -7Z',base,2)
        mirror(g,()=>{
          p('M12 -57 Q45 -40 39 -8 L21 -9 Q26 -48 12 -57Z',stripe)
          c(9,-30,5,7)
          c(51,-21,5,trim)
        })
        for(let t=-2;t<=2;t++){
          const x=t*24
          p(`M${x-12} -12 q12 34 24 0Z`,t%2?trim:base)
        }
        l('M-60 -12H60 M-5 -22 Q0 -16 5 -22',2)
        star(p,-56,-56,15,4);star(p,-62,70,12,10)
        c(60,47,7,2);c(63,65,4.8,2)
        c(43,-55,6,1)
      },(i+j)%2?5:-5)
    }
  }),

  pattern('Iris Trellis',({bg,p,g,c})=>{
    bg(7)
    for(let j=0;j<=3;j++)for(let i=0;i<6;i++){
      const odd=(i+j)%2
      at(g,50+i*100,j*200+100*(i%2),()=>{
        p('M0 -100 Q88 -10 0 89 Q-88 -10 0 -100Z',odd?3:6,2)
        p('M0 -82 Q-51 -32 0 26 Q51 -32 0 -82Z',odd?2:11)
        c(0,-61,6,1)
        p('M-5 -4 V60 H5 V-4Z',4)
        mirror(g,()=>{
          p('M0 77 Q0 33 30 23 Q34 54 0 77Z',11)
          p('M0 100 V77 Q20 40 46 30 Q45 70 0 100Z',odd?6:3)
        })
        at(g,0,-10,()=>{
          const petal=odd?9:10,edge=odd?5:12
          p('M0 -43 Q-40 -8 0 24 Q40 -8 0 -43Z',edge,2)
          mirror(g,()=>{
            p('M0 24 Q27 -24 45 -25 Q38 0 28 9 Q21 24 0 24Z',petal,2)
            p('M0 24 Q24 -2 37 17 Q22 39 0 24Z',petal)
            p('M0 24 Q15 8 26 16 Q20 27 0 24Z',edge)
          })
          p('M0 -27 Q-22 -1 0 24 Q22 -1 0 -27Z',1)
          c(0,4,6,4)
        })
      })
    }
  }),

  pattern('Zellige in Blue',({bg,p,g,c})=>{
    bg(1)
    for(let row=0;row<4;row++)for(let col=0;col<4;col++){
      const base=(row+col)%2?3:7
      at(g,75+150*col,75+150*row,()=>{
        repeat(g,4,()=>{
          p('M-75 -31 L-43 -43 L-31 -75 L-75 -75Z',2)
          p('M-75 -11 L-30 -30 L-11 -75 H-31 L-43 -43 L-75 -31Z',3)
        })
        repeat(g,8,()=>{
          p('M0 0 L-14 -34 L0 -75 L14 -34Z',base,2)
          p('M0 -21 L-9 -37 L0 -57 L9 -37Z',2)
        })
        repeat(g,8,()=>{
          p('M0 0 L-7 -17 L0 -29 L7 -17Z',4)
        })
        c(0,0,12,1);c(0,0,5,base)
      })
    }
    for(let i=0;i<=4;i++)for(let j=0;j<=4;j++){
      at(g,i*150,j*150,()=>{
        repeat(g,4,()=>{
          p('M0 0 L-19 -19 L0 -44 L19 -19Z',7)
          p('M0 0 L-9 -18 L0 -29 L9 -18Z',1)
        })
        c(0,0,11,4)
      })
    }
  })
]
