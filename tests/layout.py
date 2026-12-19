"""Check the studio and bookshelf at split view, phone and iPad sizes."""
from functional import server, sync_playwright, launch, IPAD, open_book, ready, capture

sizes=[(1440,900),(1366,1024),(1280,720),(1194,834),(1180,820),(1112,834),(1024,768),(1001,746),
       (1024,1366),(834,1194),(820,1180),(768,1024),(744,1133),(700,830),(640,940),(601,616),
       (428,926),(390,844),(375,667),(320,568),(844,390),(667,375),(568,320)]
def inspect(p,section):
    return p.evaluate("""section=>{
      const w=visualViewport.width,h=visualViewport.height,errors=[]
      function bounds(sel){
        const el=document.querySelector(sel),r=el.getBoundingClientRect()
        if(r.width===0||r.left< -2||r.right>w+2||r.top< -2||r.bottom>h+2)errors.push(sel+' '+[r.left,r.top,r.width,r.height].map(Math.round).join(','))
        return r
      }
      if(Math.abs(visualViewport.scale-1)>.02)errors.push('scale '+visualViewport.scale)
      if(document.body.scrollWidth>w+2)errors.push('body '+document.body.scrollWidth)
      if(section==='studio'){
        const sheet=bounds('.sheet')
        const a=bounds('#tools'),b=bounds('#navTools'),c=bounds('.history')
        for(const t of [a,b,c])if(!(t.right<=sheet.left+2||t.left>=sheet.right-2||t.bottom<=sheet.top+2||t.top>=sheet.bottom-2))errors.push('page overlaps controls')
        for(const key of ['#size','#lock','.pageTitle','#heart','#share','#back','#palette','#custom','#swatches','footer'])bounds(key)
        if(document.querySelector('#swatches').clientWidth<74)errors.push('no color room')
      }
      if(section==='fill'){
        for(const sel of ['#lock','#fillOptions','#endColor','#palette','#custom','#swatches'])bounds(sel)
      }
      if(section==='detail'){
        for(const key of ['#detailTool','#recipes','#detailZoom','#detailUndo','#detailNext','#detailSide','#detailClose','#detailPad'])bounds(key)
        const r=bounds('#detail'),pad=bounds('#detailPad')
        if(pad.width<240||pad.height<72)errors.push('unusable close-up')
        for(const key of ['#tools','#navTools','.history','footer']){
          const t=bounds(key)
          if(!(t.right<=r.left+2||t.left>=r.right-2||t.bottom<=r.top+2||t.top>=r.bottom-2))errors.push('close-up overlaps '+key)
        }
      }
      if(section==='gradient'||section==='blend'){
        const controls=section==='blend'?['#size','#intensity','#blendStrength output']:['#dotLabel','#size','#widthValue','#gradientStart','#gradientEnd','#reverseGradient','#gradientEdit']
        for(const sel of ['#lock','#pin','#palette','#shades','#custom','#swatches',...controls])bounds(sel)
        if(document.querySelector('#swatches').clientWidth<74)errors.push('no color room')
      }
      if(section==='library'){
        for(const key of ['.wordmark','.wordmark h1','#worlds','#new','.libraryTop nav','#books','#filters','#searchBox','#levelBox'])bounds(key)
        const shelf=document.querySelector('#library')
        if(shelf.scrollWidth>shelf.clientWidth+1)errors.push('library '+shelf.scrollWidth)
      }
      return errors
    }""",section)

def run(b,name,url):
    errors=[];issues=[]
    ctx=b.new_context(**{**IPAD,'device_scale_factor':1})
    p=open_book(ctx,url,errors)
    p.evaluate('document.fonts.ready')
    sections=['studio','fill','gradient','blend','detail','library']
    for section in sections:
        if section=='fill':p.click('button[data-tool=fill]');p.click('#blend')
        if section in ['gradient','blend']:p.click(f'button[data-tool={section}]')
        if section=='detail':
            p.set_viewport_size(IPAD['viewport']);ready(p)
            p.click('#detailTool')
        if section=='library':p.click('#back');ready(p,'#library')
        for w,h in sizes:
            p.set_viewport_size(dict(width=w,height=h))
            p.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))")
            found=inspect(p,section)
            if found:
                issues.append([name,section,w,h,found])
                print(issues[-1],flush=True)
    print(name,len(sizes)*len(sections),'layouts,',len(issues),'with issues',flush=True)
    assert not any(errors),errors
    return issues
if __name__=='__main__':
    all_issues=[]
    with server() as url,sync_playwright() as pw:
        for name in ['chromium','webkit']:
            b=launch(pw,name)
            try:all_issues+=run(b,name,url)
            finally:b.close()
    assert not all_issues
