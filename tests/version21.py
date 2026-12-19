"""Exercise saved motion, speed changes and recovery using disposable profiles."""
from shutil import which
from subprocess import check_output
from functional import (IPAD, LEFT, RIGHT, WHITE, WORK, TIMEOUT, checksum, launch, open_book, pixel, ready,
                        server, stroke, sync_playwright, until, wait_saved)
from version14 import select_file, works
from version20 import CLOSE, STAGE, at, clip, frame, layout

def capture(p,name,seconds):
    path=clip(p,name+'-'+str(seconds)+'s')
    assert f'{seconds} seconds' in p.inner_text('#motionStatus')
    if which('ffprobe'):
        result=check_output(['ffprobe','-v','error','-show_entries','format=duration',
                             '-of','default=nokey=1:noprint_wrappers=1',str(path)])
        assert abs(float(result)-seconds)<.2,result
    print(name,seconds,'second',path.suffix,'download passed',flush=True)

def gallery(p):
    p.click('#gallery')
    p.wait_for_selector(STAGE)
    layout(p)

def run(browser,name,url):
    errors=[]
    with browser.new_context(**IPAD,reduced_motion='reduce') as ctx:
        p=open_book(ctx,url,errors)
        pen=ctx.new_cdp_session(p) if name=='chromium' else None
        stroke(p,LEFT,RIGHT,pen);wait_saved(p)
        assert pixel(p,RIGHT)==WHITE
        still=checksum(p)
        p.click('#back');ready(p,'#library')
        p.click('#whatsNew');p.click('#tryGallery')
        p.click('#galleryLatest');p.wait_for_selector('#motionSpeed')
        assert p.input_value('#motionSpeed')=='1'
        assert p.get_attribute('#saveToGallery','aria-pressed')=='false'
        p.click('[data-motion=stars]')
        p.select_option('#motionSpeed','0.5')
        at(p,.65,.45)
        p.click('#motionShapes');at(p,*LEFT)
        assert '1 selected' in p.inner_text('#motionHint')
        p.click('#motionPresets');p.fill('#presetName','Quiet stars');p.click('#savePreset')
        assert p.locator('[data-preset]').count()==1
        p.click('#presetDone');p.click('#saveToGallery');wait_saved(p)
        assert p.get_attribute('#saveToGallery','aria-pressed')=='true'
        masked=frame(p)
        p.click(CLOSE)
        assert checksum(p)==still
        p.click('#back');ready(p,'#library')
        rows=works(p)
        gallery(p)
        assert p.inner_text('#playMotion')=='Play' and frame(p)==masked
        assert '12s' in p.inner_text('.galleryHeading')
        capture(p,name,12)
        assert frame(p)==masked and works(p)==rows
        p.click(CLOSE)
        p.click('#new');ready(p)
        stroke(p,LEFT,RIGHT,pen);wait_saved(p)
        p.click('#share');p.click('#living')
        p.click('#motionPresets');p.click('[data-preset]')
        assert p.input_value('#motionSpeed')=='0.5'
        assert p.get_attribute('[data-motion=stars]','aria-pressed')=='true'
        assert 'selected' not in p.inner_text('#motionHint') and p.is_hidden('#motionShapes')
        assert p.get_attribute('#saveToGallery','aria-pressed')=='false'
        p.select_option('#motionSpeed','2')
        p.click('#saveToGallery');wait_saved(p)
        p.click(CLOSE);p.click('#back');ready(p,'#library')
        p.click('#worlds');p.click('[data-world=sky]');p.wait_for_selector(STAGE)
        p.select_option('#motionSpeed','2');p.click('#saveToGallery')
        sky=frame(p)
        p.click(CLOSE)
        gallery(p)
        assert p.locator('[data-animation]').count()==3
        assert '3s' in p.inner_text('.galleryHeading')
        p.click('#prevMotion');p.wait_for_selector(STAGE)
        assert frame(p)==sky
        capture(p,name,3)
        p.evaluate("""()=>{
            for(const i of [0,1,2,0,2,1])document.querySelectorAll('[data-animation]')[i].click()
        }""")
        p.wait_for_selector(STAGE)
        assert frame(p)==masked
        p.click(CLOSE)
        p.click('#librarySettings');p.click('#book')
        assert '1 motion preset' in p.inner_text('.bookSummary')
        with p.expect_download(timeout=TIMEOUT) as result:p.click('#saveBook')
        book=WORK/(name+'-gallery.book')
        result.value.save_as(book)
        print(name,'pinned gallery, exact editor frames, reusable placement, world speed and rapid switching passed',flush=True)
    with browser.new_context(**IPAD,reduced_motion='reduce') as ctx:
        p=open_book(ctx,url,errors)
        select_file(p,book);p.click('#restoreBook');ready(p,'#library')
        gallery(p)
        assert p.locator('[data-animation]').count()==3
        p.click('[data-animation="1"]');p.wait_for_selector(STAGE)
        assert frame(p)==masked
        p.click('#editMotion');p.wait_for_selector('#motionSpeed')
        assert p.input_value('#motionSpeed')=='0.5' and frame(p)==masked
        p.click('#motionPresets');assert 'Quiet stars' in p.inner_text('[data-preset]')
        p.click('[data-remove-preset]');p.click('#deletePreset')
        assert not p.locator('[data-preset]').count()
        p.click('#presetDone');p.click('#saveToGallery');wait_saved(p)
        p.click(CLOSE)
        assert checksum(p)==still
        p.click('#back');ready(p,'#library')
        gallery(p)
        assert p.locator('[data-animation]').count()==2 and len(works(p))==2
        p.click('#prevMotion');p.wait_for_selector(STAGE)
        assert frame(p)==sky
        p.click('#editMotion');p.wait_for_selector('#motionSpeed')
        assert p.input_value('#motionSpeed')=='2'
        p.click('#saveToGallery');p.click(CLOSE)
        gallery(p)
        assert p.is_hidden('#nextMotion') and '1 of 1' in p.inner_text('.galleryHeading')
        assert not any(errors),errors
        print(name,'fresh-profile gallery restore, preset deletion and non-destructive removal passed',flush=True)

if __name__=='__main__':
    with server() as url,sync_playwright() as pw:
        for name in ('chromium','webkit'):
            browser=launch(pw,name)
            try:run(browser,name,url)
            finally:browser.close()
