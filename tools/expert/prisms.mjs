// Each repeat is drawn in a local frame pointing north. Petals and facets
// are closed individually, so matching points never have to be painted together.
function plate(title,background,paint){
  return {title,draw({bg,g,p,c,e,l}){
    bg(background)
    function repeat(n,fn,phase=0){
      for(let i=0;i<n;i++)g('rotate('+(phase+360*i/n)+')',()=>fn(i))
    }
    const at=(x,y,fn)=>g('translate('+x+' '+y+')',fn)
    const mirror=fn=>{fn();g('scale(-1 1)',fn)}
    const path=(d,b,w=1.55)=>p(d,b,w)
    const circle=(x,y,r,b,w=1.55)=>c(x,y,r,b,w)
    const oval=(x,y,rx,ry,b,a=0)=>e(x,y,rx,ry,b,a,1.55)
    const disk=(r,b)=>circle(0,0,r,b)
    const point=(r,a)=>[r*Math.sin(a*Math.PI/180),-r*Math.cos(a*Math.PI/180)].join(' ')
    function star(n,r,t,b,phase=0){
      let d=''
      for(let i=0;i<n*2;i++)d+=(i?'L':'M')+point(i%2?t:r,i*180/n+phase)
      path(d+'Z',b)
    }
    function beads(n,r,s,colors,phase=0){
      repeat(n,i=>circle(0,-r,s,colors[i%colors.length]),phase)
    }
    function spear(from,to,width,color){
      const mid=(from+to)/2
      path(`M0 ${-from}Q${-width*2} ${-mid} 0 ${-to}Q${width*2} ${-mid} 0 ${-from}Z`,color)
    }
    function rosette(n,r,colors){
      repeat(n,i=>oval(0,-r*.65,r*1.72/n,r*.35,colors[i%colors.length]))
      disk(r*.38,colors.at(-1))
      if(r>=34)disk(r*.17,colors[0])
    }
    function facets(n,r,t,colors,phase=0,twist=0){
      const a=180/n
      repeat(n,i=>{
        const pt=point(t,twist),b=2*i%colors.length
        path('M'+point(r,-a)+'L'+point(r,a)+'L'+pt+'Z',colors[b])
        path('M'+point(r,a)+'L'+pt+'L'+point(t,2*a+twist)+'Z',colors[(b+1)%colors.length])
      },phase)
    }
    const corners=(inset,fn)=>repeat(4,i=>at(-300+inset,-300+inset,()=>fn(i)))
    at(300,300,()=>paint({at,repeat,mirror,path,circle,oval,disk,point,star,beads,spear,rosette,facets,corners,line:d=>l(d,1.5)}))
  }}
}

export default [
  plate('Prism of the North',7,({corners,disk,star,facets,repeat,path,beads})=>{
    corners(0,()=>{facets(20,98,174,[3,2,10,7]);facets(16,49,98,[12,10,7,2]);star(8,56,22,4)})
    star(12,344,254,2,15)
    facets(48,242,291,[2,7,3,10,1,12])
    facets(24,220,241,[4,1,8,4],3.75)
    star(12,226,147,7)
    repeat(12,i=>{
      path('M0 -226L-29 -134L0 -78L29 -134Z',i%2?2:10)
      path('M0 -226L0 -78L29 -134Z',i%2?3:12)
      path('M0 -178L-14 -135L0 -109L14 -135Z',1)
      path('M0 -163L0 -120L10 -136Z',4)
    })
    beads(24,203,7,[7,1],7.5)
    facets(12,46,90,[2,7,4,1])
    disk(46,7);star(6,44,21,4);star(6,29,11,5,30)
  }),
  plate('Water Lily Mirror',3,({corners,repeat,disk,spear,circle,beads,rosette,path,oval})=>{
    corners(9,()=>{disk(130,6);disk(112,11);rosette(12,98,[6,2,1]);disk(25,4)})
    disk(291,2);disk(269,3)
    beads(72,280,7,[1,2,4])
    for(const [n,r,t,w,a,b,phase] of [[24,149,267,22,6,11,0],[16,100,241,29,9,5,11.25],[16,79,183,23,1,9,0],[12,42,132,20,9,1,15]]){
      repeat(n,()=>{
        spear(r,t,w,a);spear(r+13,t-23,w*.58,b)
        oval(0,-(r+t)/2,w*.3,(t-r)*.16,4)
      },phase)
    }
    disk(63,8);beads(18,50,7,[4,1]);disk(39,4);rosette(7,35,[1,11,6])
  }),
  plate('Marquee at Midnight',7,({repeat,corners,path,disk,star,beads,facets,rosette,circle,mirror})=>{
    corners(38,()=>{disk(105,3);disk(88,7);star(12,80,42,4);star(12,58,26,8);rosette(8,37,[7,1])})
    repeat(16,i=>{
      path('M0 -46L-55 -257Q0 -327 55 -257Z',i%2?3:12)
      path('M0 -81L-43 -252Q0 -308 43 -252Z',7)
      mirror(()=>{
        path('M5 -165L10 -271L31 -250Z',4)
        path('M17 -167L39 -232L27 -163Z',1)
        circle(23,-261,6,8)
      })
      path('M0 -100L-13 -180L0 -230L13 -180Z',2)
      circle(0,-252,8,5)
      circle(0,-281,6,1)
    },11.25)
    disk(144,4);disk(132,7);facets(32,98,128,[3,4,7,1])
    disk(93,3);star(16,86,54,1);star(8,74,35,8)
    beads(12,32,6,[7,4]);disk(23,5)
  }),
  plate('Frost on the Observatory',10,({repeat,corners,facets,disk,path,star,mirror,circle,beads,rosette,at})=>{
    corners(50,()=>{star(8,109,69,1);star(8,83,38,3);rosette(8,44,[2,1])})
    disk(285,1);facets(36,255,284,[7,2,1,3,10,12]);disk(253,7)
    repeat(6,()=>{
      at(0,-212,()=>{star(8,38,22,2);rosette(6,24,[10,1])})
      circle(0,-124,11,1)
    },30)
    repeat(6,()=>{
      path('M-12 -55V-251L0 -297L12 -251V-55Z',1)
      for(const [y,s] of [[96,50],[149,52],[201,41]])mirror(()=>{
        path(`M10 ${-y+20}l${s} ${-s}v-24L11 ${-y-5}Z`,2)
        at(s+9,-y-s+7,()=>{star(4,19,14,1);disk(7,3)})
      })
      for(const y of [124,166,208,249])circle(0,-y,7,10)
      path('M0 -277L-7 -250L0 -228L7 -250Z',3)
    })
    star(6,116,69,3,30);star(6,95,56,2,30)
    facets(12,32,59,[7,1,3,1]);disk(32,1);star(6,28,13,12)
  }),
  plate('Parade of Peacocks',7,({repeat,at,path,circle,oval,corners,rosette,beads,disk,mirror})=>{
    function plume(){
      path('M0 2C-9 -42 -50 -72 -43 -116C-37 -175 37 -175 43 -116C50 -72 9 -42 0 2Z',6)
      oval(0,-108,35,45,11);oval(0,-106,29,36,3);oval(0,-103,22,28,2)
      oval(0,-101,15,19,7);circle(-3,-106,6,1)
      mirror(()=>{
        for(let i=0;i<3;i++)oval(12+i*5,-36-i*12,5,13,4,33)
        circle(28,-131,5,1)
      })
    }
    corners(18,()=>{disk(108,2);disk(96,3);rosette(13,91,[7,6,11,4])})
    repeat(16,()=>at(0,-139,plume))
    repeat(10,()=>at(0,-32,plume),18)
    disk(75,3);beads(24,63,6,[1,4,11]);rosette(12,52,[11,2,7,4])
  }),
  plate('Blood Orange Grove',1,({corners,at,repeat,oval,disk,beads,path,rosette,circle})=>{
    function fruit(flesh,rind){
      disk(65,rind);disk(57,1)
      repeat(9,()=>{
        path('M0 -6L-15 -45Q0 -57 15 -45Z',flesh)
        oval(0,-32,4.8,9,1)
      })
      disk(7,4)
    }
    corners(45,()=>fruit(11,6))
    disk(292,6);beads(56,279,8,[11,1])
    repeat(10,i=>{
      at(0,-214,()=>fruit(i%2?5:8,i%2?8:4))
      oval(0,-243,14,31,11,24);oval(0,-243,6,18,6,24)
    },18)
    repeat(8,i=>at(0,-146,()=>{
      oval(0,0,30,65,i%2?3:6);oval(0,-9,20,43,11)
      oval(0,-13,9,22,6);circle(0,25,7,1)
    }))
    disk(106,1);rosette(12,101,[4,9,8]);fruit(4,8)
  }),
  plate('Tide of Shells',2,({repeat,at,mirror,corners,path,oval,circle,disk,rosette,beads,star})=>{
    corners(30,()=>{disk(117,3);beads(24,98,10,[1,2]);star(5,92,35,8);rosette(6,33,[4,5])})
    repeat(12,i=>{
      at(0,-166,()=>{
        path('M-14 6Q-28 -31 -62 -85Q0 -162 62 -85Q28 -31 14 6Z',3)
        for(let k=-3;k<=3;k++){
          const x=17*k,y=-66+1.6*k*k
          oval(x*.62,y,11,53-k*k*.9,[9,1,8,5][Math.abs(k)],k*10)
          oval(x*.81,y-20,5.5,17,1,k*10)
        }
        circle(0,-13,17,4);circle(0,-13,9,1)
      })
    })
    disk(161,3);disk(149,2)
    repeat(12,()=>{oval(0,-97,19,50,1,12);oval(0,-105,11,32,5,12);circle(0,-90,7,9)},15)
    disk(75,7);beads(16,61,8,[4,1]);star(5,54,29,8);star(5,34,16,4)
  }),
plate('Wings of the Painted Lady',1,({corners,at,repeat,mirror,disk,star,path,oval,circle,rosette,beads})=>{
    corners(58,()=>{star(8,94,44,6);rosette(8,63,[9,1,8])})
    disk(295,11);disk(281,6)
    repeat(8,i=>at(0,-181,()=>{
      mirror(()=>{
        path('M0 14C6 7 74 3 63 49C49 87 1 73 0 14Z',7)
        oval(33,41,20,25,9,-35);oval(31,40,12,17,5,-35);circle(35,44,6,1)
        path('M0 17Q-5 -73 73 -87Q112 12 0 17Z',7)
        path('M7 6Q10 -51 65 -74Q85 -4 7 6Z',i%2?8:3)
        path('M15 -8Q14 -46 57 -64Q44 -26 15 -8Z',i%2?4:2)
        oval(53,-24,8,15,1,39)
        for(const [x,y] of [[75,-55],[74,-36],[68,-17],[56,-3],[42,5]])circle(x,y,4.7,1)
      })
      oval(0,2,8,40,7);circle(0,-32,9,4)
    }))
    disk(119,1);disk(106,11)
    repeat(16,()=>{oval(0,-72,11,29,6,14);oval(-2,-78,5,14,1,14)})
    disk(48,4);rosette(8,44,[5,9,1])
  }),
  plate('Phases of the Moon',7,({repeat,at,facets,disk,circle,star,beads,rosette,path,corners})=>{
    corners(24,()=>{disk(133,12);disk(118,7);star(12,108,60,10);star(12,76,41,2);rosette(8,48,[7,1])})
    facets(48,237,292,[12,7,3,10,1,2])
    repeat(12,i=>at(0,-208,()=>{
      disk(54,4);disk(46,7)
      path('M10 -39A40 40 0 1 0 10 39Q-29 0 10 -39Z',i%2?1:4)
      circle(-24,-12,6,8);circle(-16,19,7,9)
      at(18,0,()=>{star(5,21,11,1);disk(5,5)})
    }))
    repeat(12,()=>at(0,-160,()=>star(4,22,8,4)),15)
    disk(132,3)
    repeat(24,i=>path('M-9 -67Q-24 -106 0 -129Q-3 -96 9 -67Z',i%2?8:4))
    disk(77,8);beads(22,66,6,[1,4]);disk(55,4)
    star(8,50,28,1);star(8,34,15,5,22.5)
  }),
  plate('Courtyard of Lanterns',3,({repeat,at,corners,rosette,mirror,disk,beads,star,oval,path,circle})=>{
    corners(0,()=>{disk(177,4);disk(165,7);rosette(18,155,[3,2,10,1]);star(8,78,44,4)})
    repeat(12,()=>{
      path('M0 -300Q-53 -272 0 -207Q53 -272 0 -300Z',4)
      path('M0 -287Q-32 -263 0 -225Q32 -263 0 -287Z',12)
      oval(0,-262,8,14,1)
    })
    repeat(12,i=>{
      path('M-36 -109Q-74 -204 -27 -250L0 -298L27 -250Q74 -204 36 -109Z',4)
      path('M-28 -109Q-61 -202 -19 -245L0 -278L19 -245Q61 -202 28 -109Z',7)
      circle(0,-240,10,2);circle(0,-256,5,1)
      at(0,-186,()=>{
        path('M-24 -29Q0 -57 24 -29L32 14L0 49L-32 14Z',i%2?12:3)
        path('M-16 -24H16L20 10L0 34L-20 10Z',i%2?9:2)
        star(6,18,10,4);circle(0,0,5,1)
        mirror(()=>{oval(25,-6,5,15,1,-9);circle(14,26,5,4)})
      })
      circle(0,-119,13,8);circle(0,-119,6,1)
    },15)
    disk(114,4);disk(103,1);star(12,102,72,2,15);star(12,85,59,3,15)
    rosette(12,65,[7,1,9,4]);disk(18,5)
  }),
  plate('Silk in a Whirlwind',10,({path,repeat,point,corners,star,disk,rosette,facets})=>{
    corners(0,()=>{facets(24,82,151,[5,8,9,4]);star(10,102,46,1);star(10,75,32,12)})
    disk(297,7)
    // Bands join their neighbours on the same exact circular arcs.
    for(let k=0;k<9;k++){
      const r=37+28*k,t=r+28,n=k<3?16:32,step=360/n,shift=(k-4)**2*1.35
      const end=(k-3)**2*1.35
      repeat(n,i=>{
        const colors=[[7,3,2,1],[12,5,8,4],[7,3,2,1],[12,9,1,4]][Math.floor(i/2)%4]
        path(`M${point(r,shift)}A${r} ${r} 0 0 1 ${point(r,shift+step)}L${point(t,end+step)}A${t} ${t} 0 0 0 ${point(t,end)}Z`,colors[(k+i%2*2)%4])
      })
    }
    disk(37,4);rosette(8,33,[1,8])
  }),
  plate('Rose Glass Cathedral',7,({repeat,corners,at,disk,star,facets,rosette,circle,path,beads})=>{
    corners(70,()=>{
      disk(139,3);disk(118,7);star(12,113,74,2)
      disk(75,4);disk(62,12);rosette(12,60,[10,9,5])
    })
    repeat(4,()=>{
      for(let j=-3;j<=3;j++)at(j*29,-292,()=>{
        path('M-13 0H13V106L0 125L-13 106Z',j%2?2:12)
        path('M0 8L9 40L0 74L-9 40Z',1)
        circle(0,90,8,4)
      })
    })
    star(8,289,213,4);star(8,266,198,7)
    repeat(8,i=>at(0,-168,()=>{
      disk(74,4);disk(64,7)
      rosette(9,61,i%2?[10,12,9]:[3,2,1])
    }))
    disk(126,7);facets(24,90,122,[2,1,5,8,4,9])
    disk(88,4);disk(78,7);rosette(12,74,[5,9,1])
  }),
  plate('Fern and Fiddlehead',6,({corners,repeat,at,oval,disk,mirror,path,rosette,circle,beads})=>{
    corners(20,()=>{disk(132,11);disk(118,3);rosette(14,105,[6,2,11,1])})
    disk(296,7)
    repeat(12,i=>{
      path('M0 -82Q-98 -204 0 -290Q98 -204 0 -82Z',i%2?6:3)
      path('M0 -102Q-13 -191 0 -267Q13 -191 0 -102Z',4)
      mirror(()=>{
        for(let j=0;j<5;j++){
          const y=-141-j*24,x=20+Math.sin(j*.78)*9
          oval(x,y,8,19,j%2?2:11,42)
        }
        circle(13,-246,6,1)
      })
      at(0,-94,()=>rosette(7,26,[1,9,4]))
    })
    disk(72,11);disk(60,6)
    repeat(8,()=>oval(0,-39,9,19,1,25));disk(24,4);disk(12,8)
  }),
  plate('Opal Dragon Scales',7,({corners,disk,facets,repeat,path,star,beads,oval,rosette})=>{
    corners(0,()=>{facets(20,81,156,[10,2,3,12]);rosette(12,90,[9,12,1])})
    for(let row=0;row<6;row++){
      const r=286-38*row,n=[24,24,20,20,16,12][row],width=(r-24)*Math.sin(Math.PI/n)
      repeat(n,i=>{
        const tint=[[3,2],[12,10],[6,11]][(row+i)%3]
        path(`M0 ${-r-8}Q${width*2} ${-r+24} 0 ${-r+85}Q${-width*2} ${-r+24} 0 ${-r-8}Z`,tint[0])
        oval(0,24-r,width*.62,20,tint[1]);oval(0,21-r,width*.33,11,1)
      },row*9)
    }
    disk(72,7);beads(19,60,7,[1,2]);star(8,50,35,4);star(8,37,18,5)
  }),
  plate('Orchard in Blossom',9,({corners,at,disk,repeat,path,oval,rosette,beads,circle})=>{
    function blossom(){
      repeat(5,()=>{
        path('M0 0Q-55 -34 -13 -69L0 -57L13 -69Q55 -34 0 0Z',1)
        oval(0,-34,12,19,9)
        circle(0,-31,6,5)
      })
      disk(20,8);disk(12,4)
    }
    corners(40,()=>{disk(128,1);disk(116,2);rosette(11,112,[3,6,11]);blossom()})
    disk(287,11)
    repeat(10,()=>at(0,-220,blossom))
    repeat(10,()=>at(0,-157,()=>{
      oval(0,0,35,83,6);oval(0,-8,23,56,11);oval(0,-16,12,31,3)
      circle(0,34,8,1)
    }),18)
    disk(117,3);beads(28,101,9,[4,2]);disk(82,5);blossom()
  })
]
