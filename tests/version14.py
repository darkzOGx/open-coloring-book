"""Round-trip the book between disposable profiles and compare real canvas pixels."""
from functional import (IPAD, WORK, LEFT, RIGHT, checksum, export, launch, open_book, pixel, ready, restore,
                        server, stroke, sync_playwright, until, wait_saved, WHITE)
from paintbook import BOOK, area, selected

def finish(p,value):
    p.click('#share');p.click('#finish')
    p.click(f'[data-finish="{value}"]')
    p.click('#finishZoom')
    assert p.get_attribute('#finishZoom','aria-pressed')=='true'
    p.click('#finishApply')
    p.click('#panel header [data-close]');wait_saved(p)

def select_file(p,path):
    p.locator('#file').set_input_files(path)
    p.wait_for_selector('#restoreBook')
    assert not p.is_checked('#bookSettings')

def works(p):
    return p.evaluate("async()=> (await (await import('./storage.js')).listWorks()).map(w=>[w.uid,w.scene.id,w.version])")

def create(p,pen,name):
    p.click('#heart')
    p.click('#palette');p.click('#newPalette')
    p.fill('#paletteTitle','Blue hour');p.click('#addPaletteColor')
    p.fill('#code','#153c78');p.click('#use');p.click('#savePalette')
    p.click('#swatches button:last-child')
    p.click('#recipes');p.fill('#recipeName','Deep blue');p.click('#saveRecipe')
    p.click('#panel header [data-close]')
    p.click('#layers');p.click('#addLayer');p.click('#layerDone')
    stroke(p,LEFT,RIGHT,pen);wait_saved(p)
    assert pixel(p,LEFT)=='#153c78' and pixel(p,RIGHT)==WHITE
    flower=checksum(p)
    raw=export(p,'png',WORK/(name+'-raw.png'))
    finish(p,'canvas')
    assert checksum(p)==flower and p.is_visible('.sheet .paperSurface')
    textured=export(p,'png',WORK/(name+'-textured.png'))
    assert textured!=raw
    finish(p,'plain')
    assert export(p,'png',WORK/(name+'-again.png'))==raw
    finish(p,'watercolor')
    single=WORK/(name+'-finish.backup')
    export(p,'backup',single)
    p.click('#back');ready(p,'#library')
    p.click('[data-tab=colors]');p.click('[data-scene=CLR-001]');ready(p)
    cell=BOOK['CLR-001']['guide']['cells'][0]
    number=cell[0];x,y=area(cell)
    assert selected(p)==0
    p.click(f'[data-number="{number}"]')
    stroke(p,(x,y),(x+.06,y+.01),pen);wait_saved(p)
    finish(p,'cardstock')
    guide=checksum(p)
    assert selected(p)==number
    p.click('#back');ready(p,'#library')
    p.click('[data-tab=reference]');p.click('[data-scene=REF-001]');ready(p)
    stroke(p,(x,y),(x+.05,y+.03),pen);wait_saved(p)
    paired=checksum(p)
    p.click('#more');p.select_option('#side','right');p.click('#book')
    assert p.inner_text('.bookSummary h3')=='3 paintings'
    with p.expect_download(timeout=35000) as d:p.click('#saveBook')
    file=WORK/(name+'-all.backup')
    d.value.save_as(file)
    assert d.value.suggested_filename.endswith(p.get_attribute('#file','accept').split(',')[0]+'book')
    assert not d.value.failure()
    return file,single,flower,guide,number,paired

def run(browser,name,url):
    errors=[]
    with browser.new_context(**IPAD) as ctx:
        p=open_book(ctx,url,errors)
        pen=ctx.new_cdp_session(p) if name=='chromium' else None
        file,single,flower,guide,number,paired=create(p,pen,name)
        print(name,'unchanged stroke pixels, reversible PNG finish and multi-mode book export passed',flush=True)
    with browser.new_context(**IPAD) as ctx:
        p=open_book(ctx,url,errors)
        stroke(p,RIGHT,LEFT);wait_saved(p)
        existing=checksum(p)
        p.click('#back');ready(p,'#library')
        original=works(p)
        assert len(original)==1
        select_file(p,file);p.click('#panelContent [data-close]')
        assert works(p)==original
        # A corrupt last entry must leave no visible earlier entries or preferences.
        damaged=WORK/(name+'-damaged.backup')
        blob=bytearray(file.read_bytes());blob[-1]^=1;damaged.write_bytes(blob)
        select_file(p,damaged);p.click('#restoreBook');ready(p,'#library')
        assert works(p)==original and 'restore' in p.inner_text('#note')
        p.click('[data-tab=hearts]')
        assert p.locator('.card').count()==0
        select_file(p,file);p.check('#bookSettings');p.click('#restoreBook');ready(p,'#library')
        rows=works(p)
        assert len(rows)==4 and original[0] in rows
        assert p.locator('.card [data-work]').count()==4
        p.reload(wait_until='load');ready(p,'#library')
        p.click('[data-tab=hearts]');assert p.locator('.card').count()==1
        p.click('[data-tab=work]')
        for uid,scene,_ in rows:
            p.click(f'.card [data-work="{uid}"]');ready(p)
            assert p.locator('#editor.right').count()==1
            if uid==original[0][0]:
                assert checksum(p)==existing
            elif scene=='CLR-001':
                assert selected(p)==number and checksum(p)==guide
                assert p.is_visible('.sheet .paperSurface')
            elif scene=='REF-001':
                assert p.is_visible('#model') and checksum(p)==paired
            else:
                assert scene=='FLR-01' and checksum(p)==flower
                assert p.inner_text('#paletteName')=='Blue hour'
                assert p.get_attribute('#layers','aria-pressed')=='true'
                p.click('#recipes');assert p.locator('[data-recipe]').count()==1
                p.click('#panel header [data-close]')
                p.click('#share');p.click('#replay')
                p.wait_for_selector('#saveVideo')
                assert int(p.get_attribute('.filmBar input','max'))>=1
                p.click('#panel header [data-close]')
                p.click('#share');p.click('#finish')
                assert p.get_attribute('[data-finish=watercolor]','aria-pressed')=='true'
                p.click('#panelContent [data-close]')
            p.click('#back');ready(p,'#library')
        restore(p,single)
        assert checksum(p)==flower and p.is_visible('.sheet .paperSurface')
        assert not any(errors),errors
        print(name,'cancellation, damaged archive rollback, settings, favorites, palettes, recipes, layers, replay, numbered and Paint Along restore passed',flush=True)

if __name__=='__main__':
    with server() as url,sync_playwright() as pw:
        for name in ('chromium','webkit'):
            browser=launch(pw,name)
            try:run(browser,name,url)
            finally:browser.close()
