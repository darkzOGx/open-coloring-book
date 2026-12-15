"""Paint by Colors in disposable iPad-sized profiles. Check real canvas data."""
import json
import os
from array import array
import zlib
from functional import (IPAD, ROOT, WORK, backup_valid, checksum, count_art, export,
                        launch, open_book, pixel, ready, restore, server, stroke, sync_playwright,
                        tap, until, wait_saved)
from layout import sizes

BOOK = {s['id']: s for s in json.loads((ROOT/'art/paintbook.json').read_bytes())}

def shot(p,name):
    p.mouse.move(1,1)
    p.evaluate("document.fonts.ready")
    p.wait_for_timeout(400)
    p.screenshot(path=str(WORK/('book-'+name+'.png')),scale='css')

def area(cell):
    return ((cell[1]+.5)/1536,(cell[2]+.5)/1536)

def count(p):
    return p.locator('.guideNumbers span:visible').count()

def selected(p):
    picked=p.locator('[data-number][aria-pressed=true]')
    return int(picked.get_attribute('data-number')) if picked.count() else 0

def sweep_paths(scene):
    # Plan one zigzag marker stroke per shape from the original line map.
    # The browser does all the painting, clipping and progress tracking.
    w=BOOK[scene]['w']
    cells=BOOK[scene]['guide']['cells']
    labels=array('H',zlib.decompress((ROOT/'public/pages'/f'{scene}.bin').read_bytes())[w*w:])
    bounds=[[w,w,0,0] for _ in range(len(cells)+1)]
    for i,label in enumerate(labels):
        if label>len(cells):continue
        box=bounds[label]
        y,x=divmod(i,w)
        if x<box[0]:box[0]=x
        if y<box[1]:box[1]=y
        if x>box[2]:box[2]=x
        box[3]=y
    paths={}
    for cell,(left,top,right,bottom) in zip(cells,bounds[1:]):
        rows=1+(bottom-top)//170
        points=[area(cell)]
        for row in range(rows):
            y=(top+(row+.5)*(bottom-top)/rows)/w
            for x in (left,right) if row%2==0 else (right,left):
                points.append((max(.002,min(.998,x/w)),y))
        paths[tuple(cell)]=points
    return paths

def sweep(p,path):
    box=p.locator('.sheet').bounding_box()
    def move(pt):
        p.mouse.move(box['x']+pt[0]*box['width'],box['y']+pt[1]*box['height'])
    move(path[0])
    p.mouse.down()
    for pt in path[1:]:
        move(pt)
    p.mouse.up()

def inspect(p,part):
    return p.evaluate("""part=>{
        const errors=[]
        const within=selector=>{
          const node=document.querySelector(selector),rect=node.getBoundingClientRect()
          if(!rect.width||rect.left< -2||rect.right>innerWidth+2||rect.top< -2||rect.bottom>innerHeight+2)errors.push(selector+' clipped')
          return rect
        }
        if(part==='shelf'){
          for(const sel of ['#difficulties','#subject','#searchBox','[data-tab=colors]'])within(sel)
          if(document.querySelector('#library').scrollWidth>innerWidth+2)errors.push('shelf too wide')
        }else{
          for(const sel of ['#reference','.pageTitle','#share','#guideBar','#guideColors','#findArea','.guideProgress','#navTools'])within(sel)
          const sheet=within('.sheet')
          const overlaps=(a,b)=>a.right>b.left+2&&a.left<b.right-2&&a.bottom>b.top+2&&a.top<b.bottom-2
          for(const sel of ['#navTools','#tools'])if(overlaps(within(sel),sheet))errors.push(sel+' overlaps paper')
          const slider=within('#size')
          for(const sel of ['.guideProgress','#guideColors','#findArea'])if(overlaps(slider,within(sel)))errors.push(sel+' overlaps brush size')
          const swatches=document.querySelector('#guideColors')
          if(swatches.scrollWidth>swatches.clientWidth+2&&innerHeight>600)errors.push('palette not in view')
          const progress=within('.guideProgress')
          const colors=within('#guideColors')
          if(progress.right>colors.left+2&&progress.bottom>colors.top+2)errors.push('overlapping palette')
        }
        return errors
    }""",part)

def layouts(p,name,part):
    issues=[]
    for w,h in sizes:
        p.set_viewport_size(dict(width=w,height=h))
        p.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))')
        errors=inspect(p,part)
        if errors:
            issues.append((w,h,errors))
            shot(p,name+part+str(w))
    print(name,part,'layout issues',issues,flush=True)
    p.set_viewport_size(IPAD['viewport']);ready(p,'#library' if part=='shelf' else '#editor')
    return issues

def run(b,name,url):
    ctx=b.new_context(**IPAD)
    errors=[]
    p=open_book(ctx,url,errors)
    p.click('#back');ready(p,'#library')
    p.click('[data-tab=colors]')
    assert p.locator('.card').count()==100
    count_art(p,48)
    shot(p,name+'-grid')
    issues=layouts(p,name,'shelf')
    for level in ('Easy','Medium','Hard','Expert'):
        p.click(f'[data-difficulty="{level}"]')
        assert p.locator('.card').count()==25
    p.click('[data-difficulty=""]')
    groups=sorted(set(x['group'] for x in BOOK.values()))
    for group in groups:
        p.select_option('#subject',group)
        assert p.locator('.card').count()==10
    p.select_option('#subject','Animals')
    p.click('[data-difficulty=Easy]')
    p.fill('#search','fox')
    assert p.locator('.card').count()==1
    p.click('[data-scene=CLR-001]');ready(p)
    assert p.locator('#tools button:visible').count()==4
    assert p.locator('#tools [data-tool=fill]').is_hidden()
    assert p.locator('[data-number]').count()==5
    cells=BOOK['CLR-001']['guide']['cells']
    assert count(p)==len(cells) and selected(p)==0
    assert p.locator('#findArea').is_disabled()
    initial=checksum(p)
    p.click('#reference')
    until(p,"document.querySelector('.guideSample').naturalWidth>0")
    p.click('#panel header [data-close]');ready(p)
    p.fill('#size','100')
    tap(p,area(cells[2]));tap(p,area(cells[2]))
    session=ctx.new_cdp_session(p) if name=='chromium' else None
    stroke(p,area(cells[2]),area(cells[0]),session)
    assert selected(p)==0 and checksum(p)==initial
    p.click('[data-number="1"]')
    tap(p,area(cells[0]));tap(p,area(cells[2]))
    stroke(p,area(cells[2]),area(cells[0]),session)
    assert selected(p)==1 and checksum(p)==initial
    assert p.locator('#undo').is_disabled()
    p.click('#findArea')
    assert p.locator('#fit').inner_text()!='100%'
    p.click('#fit');ready(p)
    # A stroke across two numbers paints just a strip of the first area.
    p.fill('#size','20')
    def stripes(cell):
        return p.evaluate("""([x,y])=>document.querySelector('.guideOverlay')
            .getContext('2d').getImageData(x,y,1,1).data[3]""",cell[1:3])
    other=next(c for c in cells[1:] if c[0]==1)
    assert stripes(cells[0])>0 and stripes(other)>0
    def mid_stroke():
        ready(p)
        assert stripes(cells[0])==0 and stripes(other)>0
        assert count(p)==len(cells)-1
    stroke(p,area(cells[0]),area(cells[1]),session,mid_stroke)
    wait_saved(p)
    assert pixel(p,area(cells[0]))==BOOK['CLR-001']['guide']['colors'][0]
    assert pixel(p,area(cells[1]))=='#ffffff'
    assert count(p)==len(cells)
    assert p.locator('.guideProgress b').inner_text()!='0% painted'
    first=checksum(p)
    p.click('#undo');wait_saved(p)
    assert checksum(p)==initial and count(p)==len(cells)
    p.click('#redo');wait_saved(p)
    assert checksum(p)==first and count(p)==len(cells)
    for tool in ('pencil','wash'):
        p.click(f'#tools [data-tool={tool}]')
        p.click('[data-number="1"]')
        stroke(p,area(cells[1]),area(cells[0]),session)
        assert checksum(p)==first and selected(p)==1
        p.click('[data-number="2"]')
        stroke(p,area(cells[1]),area(cells[0]),session);wait_saved(p)
        assert selected(p)==2 and pixel(p,area(cells[1]))!='#ffffff'
        assert pixel(p,area(cells[0]))==BOOK['CLR-001']['guide']['colors'][0]
        p.click('#undo');wait_saved(p)
        assert checksum(p)==first
    p.click('#heart')
    path=WORK/(name+'-guide.ocb')
    assert backup_valid(export(p,'backup',path))==first
    # Different keys must never tint the exported image.
    png=export(p,'png',WORK/(name+'-guide.png'))
    p.click('[data-number="4"]')
    assert png==export(p,'png',WORK/(name+'-guide-key4.png'))
    p.click('#back');ready(p,'#library')
    assert p.locator('.card').count()==1
    assert p.locator('.guideBadge').count()==1
    p.click('[data-tab=hearts]')
    assert p.locator('.card').count()==1
    p.click('[data-scene=CLR-001]');p.click('#recent');ready(p)
    assert selected(p)==4 and checksum(p)==first
    # Only an explicit swatch click may change the pigment, even on completion.
    p.fill('#size','100')
    paths=sweep_paths('CLR-001')
    remaining=cells[:]
    while remaining:
        n=remaining[0][0]
        if selected(p)!=n:p.click(f'[data-number="{n}"]')
        cell=next(c for c in remaining if c[0]==n)
        sweep(p,paths[tuple(cell)])
        remaining.remove(cell)
        assert count(p)==len(remaining),(cell,count(p),len(remaining))
        assert selected(p)==n
        if not any(c[0]==n for c in remaining):
            assert p.locator(f'[data-number="{n}"].done').count()==1
            if remaining:
                assert p.locator('#findArea').is_disabled()
                before=checksum(p)
                stroke(p,area(remaining[0]),area(cell),session)
                assert checksum(p)==before and selected(p)==n
    wait_saved(p)
    assert p.locator('#findArea').inner_text()=='Save'
    assert p.locator('.guideProgress small').inner_text()=='Made by you'
    assert p.locator('[data-number].done').count()==5
    final=checksum(p)
    p.click('[data-number="3"]')
    p.click('#tools [data-tool=eraser]')
    p.fill('#size','100')
    stroke(p,area(cells[0]),area(cells[1]),session);wait_saved(p)
    assert count(p)==1 and selected(p)==3
    assert pixel(p,area(cells[0]))=='#ffffff'
    p.click('#undo');wait_saved(p)
    assert checksum(p)==final and count(p)==0
    p.click('#undo');wait_saved(p)
    assert count(p)==1 and selected(p)>0
    p.click('#redo');wait_saved(p)
    assert checksum(p)==final and count(p)==0
    p.click('#back');ready(p,'#library')
    assert p.locator('.guideBadge').inner_text()=='Finished'
    p.reload();ready(p,'#library');p.click('#continue button');ready(p)
    assert count(p)==0 and checksum(p)==final
    p.click('#back');ready(p,'#library');p.click('[data-tab=work]')
    restore(p,path)
    assert checksum(p)==first and count(p)==len(cells) and selected(p)==2
    p.click('#back');ready(p,'#library')
    assert p.locator('.card').count()==2
    p.click('[data-tab=colors]');p.click('[data-scene=CLR-032]');ready(p)
    assert p.locator('[data-number]').count()==12
    issues+=layouts(p,name,'studio')
    p.click('[data-number="12"]')
    p.click('#findArea')
    assert p.locator('#fit').inner_text()!='100%'
    p.click('#fit');ready(p)
    shot(p,name+'-expert')
    p.click('#back');ready(p,'#library')
    p.click('[data-tab=browse]');p.click('[data-scene=FLR-01]');ready(p)
    assert p.locator('#guideBar').is_hidden() and p.locator('.guideOverlay').count()==0
    assert p.locator('#tools').is_visible()
    assert not any(errors),errors
    assert not issues,issues
    print(name,'categories, levels, taps, clipped brushes, erasing, completion, history, favorites, resume, PNG and .ocb passed',flush=True)
    ctx.close()

if __name__=='__main__':
    with server() as url,sync_playwright() as pw:
        for name in os.environ.get('ENGINES','chromium webkit').split():
            browser=launch(pw,name)
            try:run(browser,name,url)
            finally:browser.close()
