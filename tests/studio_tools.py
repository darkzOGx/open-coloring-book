"""Check the new tools with actual canvas pixels and a fresh browser profile."""
from functional import (
    IPAD, LEFT, RIGHT, WHITE, checksum, launch, open_book, pixel, ready,
    server, stroke, sync_playwright, tap, wait_saved, xy,
)

def run(browser,name,url):
    errors=[]
    with browser.new_context(**IPAD) as ctx:
        p=open_book(ctx,url,errors)
        pen=ctx.new_cdp_session(p) if name=='chromium' else None
        marker_size=p.input_value('#size')
        p.click('button[data-tool=gradient]')
        assert p.is_disabled('#lock')
        assert p.is_visible('#size') and p.get_attribute('#size','aria-label')=='Dot size'
        p.fill('#size','38')
        for button,color in [('#gradientStart','#9033bd'),('#gradientEnd','#119977')]:
            p.click(button);p.fill('#code',color);p.click('#use')
        p.click('#reverseGradient')
        p.click('#gradientStart')
        assert p.input_value('#code')=='#119977'
        p.click('#use')
        # Press and lift without a move, then make a short mark just inside
        # the same petal's left outline. Both marks must remain local.
        if pen:
            x,y=xy(p,LEFT)
            for event,held in [('mousePressed',1),('mouseReleased',0)]:
                pen.send('Input.dispatchMouseEvent',dict(type=event,x=x,y=y,button='left',
                         buttons=held,pointerType='pen',force=.8*held,clickCount=1))
        else:tap(p,LEFT)
        wait_saved(p)
        edge=(.098,.4)
        center=pixel(p,LEFT)
        assert center!=WHITE and pixel(p,edge)==WHITE
        assert any(pixel(p,point) not in (center,WHITE) for point in [(.194,.4),(.19,.406)])
        first=checksum(p)
        stroke(p,edge,(.098,.406),pen);wait_saved(p)
        assert pixel(p,edge)!=WHITE and pixel(p,LEFT)==center
        assert all(pixel(p,point)==WHITE for point in [(.086,.4),(.09,.4),(.15,.4),RIGHT])
        dots=checksum(p)
        p.click('#undo');wait_saved(p)
        assert checksum(p)==first
        p.click('#redo');wait_saved(p)
        assert checksum(p)==dots

        # Measure the painted width across each center in the same petal.
        def diameter(point):
            return p.eval_on_selector('canvas.paint',"""(c,[x,y])=>{
                const row=c.getContext('2d').getImageData(Math.floor(x*c.width)-80,Math.floor(y*c.height),161,1)
                return row.data.filter((v,i)=>i%4===0&&v<255).length
            }""",list(point))
        small=diameter(LEFT)
        p.fill('#size','68')
        large=(.295,.4)
        stroke(p,large,large,pen);wait_saved(p)
        assert 0<small==diameter(LEFT) and diameter(large)>small*1.5
        assert pixel(p,edge)!=WHITE and pixel(p,LEFT)==center
        dots=checksum(p)
        p.click('button[data-tool=marker]')
        assert p.input_value('#size')==marker_size and p.get_attribute('#size','aria-label')=='Brush size'
        p.click('button[data-tool=gradient]')
        assert p.input_value('#size')=='68'
        p.click('#back');ready(p,'#library')
        p.click('#continue button');ready(p)
        assert checksum(p)==dots
        p.click('button[data-tool=gradient]')
        assert p.input_value('#size')=='68'

        def before_release():
            ready(p)
            assert p.is_visible('.gradientAxis')
            assert checksum(p)==dots

        stroke(p,LEFT,RIGHT,pen,before_release)
        wait_saved(p)
        assert not p.is_visible('.gradientAxis')
        assert pixel(p,(.25,.4))!=pixel(p,LEFT) and pixel(p,RIGHT)==WHITE
        shaded=checksum(p)
        p.click('#undo');wait_saved(p)
        assert checksum(p)==dots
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
        p.click('button[data-tool=gradient]')
        assert p.input_value('#size')=='68'
        p.click('#gradientEnd')
        assert p.input_value('#code')=='#9033bd'
        assert p.locator('.recent [data-color]').evaluate_all('nodes=>nodes.map(n=>n.dataset.color)')[:2]==['#119977','#9033bd']
        assert not any(errors),errors
        print(name,'gradient taps, tiny movements, long drags, blend, six effects, clipping, undo and reload passed',flush=True)

if __name__=='__main__':
    with server() as url,sync_playwright() as pw:
        for name in ('chromium','webkit'):
            browser=launch(pw,name)
            try:run(browser,name,url)
            finally:browser.close()
