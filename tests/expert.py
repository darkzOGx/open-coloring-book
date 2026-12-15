"""The standalone Expert library, painting controls and 2048-square backups."""
import struct
from functional import (IPAD, WORK, backup_valid, checksum, count_art, export, launch,
    offline_restart, open_book, ready, restore, server, stroke, sync_playwright, wait_saved)
from layout import sizes

def run(browser,name,url):
    ctx=browser.new_context(**{**IPAD,'device_scale_factor':1})
    errors=[]
    try:
        p=open_book(ctx,url,errors)
        p.click('#back');ready(p,'#library')
        p.click('[data-tab=expert]')
        count_art(p,48)
        cards=p.locator('.card [data-scene]')
        assert cards.count()==50
        for w,h in sizes:
            p.set_viewport_size(dict(width=w,height=h));ready(p,'#library')
            assert p.evaluate("""()=>{
                const nav=document.querySelector('.libraryTop nav')
                return nav.scrollWidth<=nav.clientWidth+1&&
                [...document.querySelectorAll('[data-tab], [data-kind]')].every(b=>{
                    const r=b.getBoundingClientRect()
                    return r.left>=0&&r.right<=innerWidth+1&&b.scrollWidth<=b.clientWidth+1
                })
            }"""), (w,h)
        p.set_viewport_size(IPAD['viewport']);ready(p,'#library')
        for kind,n in [('Patterns',15),('Kaleidoscopes',15),('Scenes',20)]:
            p.click(f'[data-kind="{kind}"]')
            assert cards.count()==n
        p.fill('#search','striped snail')
        assert cards.count()==10
        p.fill('#search','')
        p.click('[data-kind=Kaleidoscopes]')
        p.fill('#search','Water Lily Mirror')
        assert cards.count()==1
        p.click('[data-heart=EXP-17]')
        p.click('[data-tab=hearts]')
        assert cards.count()==1
        p.click('[data-scene=EXP-17]');ready(p)
        assert p.locator('#guideBar').is_hidden() and p.locator('#model').is_hidden()
        assert p.locator('#lock').get_attribute('aria-pressed')=='true'
        before=checksum(p)
        p.fill('#size','90')
        cdp=ctx.new_cdp_session(p) if name=='chromium' else None
        stroke(p,(.5,.5),(.87,.50),cdp);wait_saved(p)
        painted=checksum(p)
        assert painted!=before
        p.click('#undo');wait_saved(p)
        assert checksum(p)==before
        p.click('#redo');wait_saved(p)
        assert checksum(p)==painted
        path=WORK/(name+'-expert.ocb')
        assert backup_valid(export(p,'backup',path))==painted
        png=export(p,'png',WORK/(name+'-expert.png'))
        assert struct.unpack('>II',png[16:24])==(2048,2048)
        p.click('#back');ready(p,'#library')
        restore(p,path)
        assert checksum(p)==painted
        p.click('#back');ready(p,'#library')
        p.click('[data-tab=offline]');p.click('[data-open-ready=expert]')
        assert cards.count()==4
        p.close()
        p=offline_restart(ctx,name,url,errors)
        p.click('[data-tab=expert]')
        assert p.locator('.card [data-scene]').count()==4
        p.click('[data-scene=EXP-17]');p.click('#recent');ready(p)
        assert checksum(p)==painted
        assert not any(errors),errors
        print(name,len(sizes),'Expert layouts, filters, favorites, painting, 2048px backups and offline resume passed',flush=True)
    finally:ctx.close()

if __name__=='__main__':
    with server() as url,sync_playwright() as pw:
        for name in ('chromium','webkit'):
            browser=launch(pw,name)
            try:run(browser,name,url)
            finally:browser.close()
