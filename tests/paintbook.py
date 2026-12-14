"""Paint by Colors in disposable iPad-sized profiles. Check real canvas data."""
import json
import os
from functional import (IPAD, ROOT, WORK, TIMEOUT, backup_valid, checksum, count_art, export,
                        launch, open_book, pixel, ready, restore, server, stroke, sync_playwright,
                        tap, until, wait_saved, xy)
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
    return int(p.locator('[data-number][aria-pressed=true]').get_attribute('data-number'))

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
          const nav=within('#navTools')
          if(nav.right>sheet.left+2&&nav.left<sheet.right-2&&nav.bottom>sheet.top+2&&nav.top<sheet.bottom-2)errors.push('overlapping controls')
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
    count_art(p,44)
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
    assert p.locator('#tools').is_hidden()
    assert p.locator('[data-number]').count()==5
    cells=BOOK['CLR-001']['guide']['cells']
    assert count(p)==len(cells) and selected(p)==1
    initial=checksum(p)
    p.click('#reference')
    until(p,"document.querySelector('.guideSample').naturalWidth>0")
    p.click('#panel header [data-close]');ready(p)
    tap(p,area(cells[2]))
    assert selected(p)==3 and checksum(p)==initial
    p.click('[data-number="1"]')
    assert selected(p)==1
    p.click('#findArea')
    assert p.locator('#fit').inner_text()!='100%'
    p.click('#fit');ready(p)
    # Even a drag ending on another number can only fill the pen-down area.
    session=ctx.new_cdp_session(p) if name=='chromium' else None
    stroke(p,area(cells[0]),area(cells[1]),session)
    wait_saved(p)
    assert pixel(p,area(cells[0]))==BOOK['CLR-001']['guide']['colors'][0]
    assert pixel(p,area(cells[1]))=='#ffffff'
    assert count(p)==len(cells)-1
    first=checksum(p)
    p.click('#undo');wait_saved(p)
    assert checksum(p)==initial and count(p)==len(cells)
    p.click('#redo');wait_saved(p)
    assert checksum(p)==first and count(p)==len(cells)-1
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
    # Complete the picture using only auto-advance from now on.
    remaining=cells[1:]
    while remaining:
        n=selected(p)
        cell=next(c for c in remaining if c[0]==n)
        tap(p,area(cell))
        remaining.remove(cell)
        assert count(p)==len(remaining)
        if not any(c[0]==n for c in remaining):
            assert p.locator(f'[data-number="{n}"]').is_disabled()
    wait_saved(p)
    assert p.locator('#findArea').inner_text()=='Save'
    assert p.locator('[data-number]:disabled').count()==5
    final=checksum(p)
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
    assert checksum(p)==first and count(p)==len(cells)-1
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
    print(name,'categories, levels, selection, locked fill, completion, history, favorites, resume, PNG and .ocb passed',flush=True)
    ctx.close()

if __name__=='__main__':
    with server() as url,sync_playwright() as pw:
        for name in os.environ.get('ENGINES','chromium webkit').split():
            browser=launch(pw,name)
            try:run(browser,name,url)
            finally:browser.close()
