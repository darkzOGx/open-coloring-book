"""Check the new tools with actual canvas pixels and a fresh browser profile."""
from functional import (
    IPAD, LEFT, RIGHT, WHITE, checksum, launch, open_book, pixel, ready,
    server, stroke, sync_playwright, tap, wait_saved,
)

def run(browser,name,url):
    errors=[]
    with browser.new_context(**IPAD) as ctx:
        p=open_book(ctx,url,errors)
        pen=ctx.new_cdp_session(p) if name=='chromium' else None
        blank=checksum(p)
        p.click('button[data-tool=gradient]')
        assert p.is_disabled('#lock')
        for button,color in [('#gradientStart','#9033bd'),('#gradientEnd','#119977')]:
            p.click(button);p.fill('#code',color);p.click('#use')
        p.click('#reverseGradient')
        p.click('#gradientStart')
        assert p.input_value('#code')=='#119977'
        p.click('#use')
        tap(p,LEFT)
        assert checksum(p)==blank and p.is_disabled('#undo')

        def before_release():
            ready(p)
            assert p.is_visible('.gradientAxis')
            assert checksum(p)==blank

        stroke(p,LEFT,RIGHT,pen,before_release)
        wait_saved(p)
        assert not p.is_visible('.gradientAxis')
        assert pixel(p,(.25,.4))!=pixel(p,LEFT) and pixel(p,RIGHT)==WHITE
        shaded=checksum(p)
        p.click('#undo');wait_saved(p)
        assert checksum(p)==blank
        p.click('#redo');wait_saved(p)
        assert checksum(p)==shaded

        p.click('button[data-tool=blend]')
        assert p.input_value('#intensity')=='30'
        p.locator('#intensity').press('Home')
        assert p.inner_text('#blendStrength output')=='0%'
        stroke(p,LEFT,(.32,.4),pen)
        assert checksum(p)==shaded
        p.locator('#intensity').press('End')
        assert p.inner_text('#blendStrength output')=='100%'
        stroke(p,LEFT,(.32,.4),pen);wait_saved(p)
        assert checksum(p)!=shaded and pixel(p,RIGHT)==WHITE
        p.click('#undo');wait_saved(p)
        assert checksum(p)==shaded

        for effect in ('rain','snow','fireflies','stars','petals','leaves'):
            p.click('#effects')
            p.click(f'[data-effect={effect}]')
            p.click('#applyMarker')
            stroke(p,LEFT,RIGHT,pen);wait_saved(p)
            assert checksum(p)!=shaded and pixel(p,RIGHT)==WHITE,effect
            p.click('#undo');wait_saved(p)
            assert checksum(p)==shaded,effect
            p.click('#defaultBrush')
            assert p.is_hidden('#defaultBrush')

        p.reload(wait_until='load')
        ready(p,'#library')
        p.click('#continue button');ready(p)
        assert checksum(p)==shaded
        p.click('button[data-tool=blend]')
        assert p.input_value('#intensity')=='100'
        p.click('button[data-tool=gradient]');p.click('#gradientEnd')
        assert p.input_value('#code')=='#9033bd'
        assert p.locator('.recent [data-color]').evaluate_all('nodes=>nodes.map(n=>n.dataset.color)')[:2]==['#119977','#9033bd']
        assert not any(errors),errors
        print(name,'gradient, blend, six effects, clipping, undo and reload passed',flush=True)

if __name__=='__main__':
    with server() as url,sync_playwright() as pw:
        for name in ('chromium','webkit'):
            browser=launch(pw,name)
            try:run(browser,name,url)
            finally:browser.close()
