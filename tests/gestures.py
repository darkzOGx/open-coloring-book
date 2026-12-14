"""Test pointer capture with Chromium's touch and pen input dispatch."""
from functional import server, sync_playwright, launch, IPAD, open_book, checksum, xy, stroke, ready, pixel, wait_saved, RED, LEFT, RIGHT, WHITE

def run(p,ctx):
    session=ctx.new_cdp_session(p)
    def finger(action,*points):
        touches=[dict(x=x,y=y,id=i+1,radiusX=5,radiusY=5,force=.5) for i,(x,y) in enumerate(points)]
        session.send('Input.dispatchTouchEvent',dict(type='touch'+action,touchPoints=touches))
    before=checksum(p)
    left=xy(p,LEFT);right=xy(p,RIGHT)
    finger('Start',left)
    finger('Move',right)
    ready(p)
    assert pixel(p,LEFT)==RED and pixel(p,RIGHT)==WHITE
    finger('Cancel');ready(p)
    assert checksum(p)==before and p.locator('#undo').is_disabled()
    # A touch in progress yields to the second finger and the pending paint is rolled back.
    finger('Start',(450,420))
    finger('Move',(468,429))
    finger('Start',(468,429),(745,420))
    finger('Move',(412,429),(812,427))
    finger('End');ready(p)
    assert checksum(p)==before
    print('Pinch',p.locator('#fit').inner_text(),flush=True)
    assert int(p.locator('#fit').inner_text()[:-1])>120
    p.click('#fit');ready(p)
    # Rest a finger on the right petal, then draw with a pen on the left one.
    finger('Start',right)
    stroke(p,LEFT,RIGHT,session)
    finger('End')
    wait_saved(p)
    assert pixel(p,LEFT)==RED and pixel(p,RIGHT)==WHITE
    p.click('#undo');wait_saved(p)
    assert checksum(p)==before
    def palm():
        finger('Start',right)
        finger('Move',(right[0]+20,right[1]+25))
        finger('End')
    stroke(p,LEFT,(.26,.41),session,palm)
    wait_saved(p)
    assert pixel(p,LEFT)==RED and pixel(p,RIGHT)==WHITE
    assert p.locator('#fit').inner_text()=='100%'
    p.click('#undo');wait_saved(p)
    assert checksum(p)==before
    p.touchscreen.tap(*left);ready(p)
    assert checksum(p)==before
    # Change handedness, zoom, turn the iPad and paint with the new transform.
    p.click('#in')
    p.set_viewport_size(dict(width=820,height=1180));ready(p)
    p.click('#more');p.select_option('#side','right');p.click('dialog header [data-close]')
    stroke(p,(.27,.39),(.66,.41),session)
    wait_saved(p)
    assert pixel(p,(.27,.39))==RED and pixel(p,(.66,.41))==WHITE
    p.click('#undo');wait_saved(p)
    p.click('#fit');ready(p)
    # Explicit touch mode for a passive stylus, plus capture far beyond the page edge.
    p.click('#more');p.select_option('#inputMode','touch');p.click('#panel header [data-close]')
    p.touchscreen.tap(*xy(p,LEFT));wait_saved(p)
    assert pixel(p,LEFT)==RED
    p.click('#undo');wait_saved(p)
    stroke(p,LEFT,(1.2,.48),session);wait_saved(p)
    assert pixel(p,LEFT)==RED and pixel(p,RIGHT)==WHITE
    p.click('#undo');wait_saved(p)
    assert checksum(p)==before
    # A large pressure-sensitive stroke must branch cleanly when interrupted by rotation.
    left=xy(p,LEFT);right=xy(p,RIGHT)
    p.mouse.move(*left);p.mouse.down();p.mouse.move(*right,steps=3)
    ready(p);assert pixel(p,LEFT)==RED
    p.set_viewport_size(dict(width=1180,height=820));ready(p)
    p.mouse.up();ready(p)
    assert checksum(p)==before
    print('Cancel, pinch, pen and palm order, zoomed rotation, touch, capture and resize passed')

if __name__=='__main__':
    with server() as url,sync_playwright() as pw:
        browser=launch(pw,'chromium')
        errors=[]
        try:
            ctx=browser.new_context(**IPAD)
            p=open_book(ctx,url,errors)
            run(p,ctx)
            assert not any(errors),errors
        finally:
            browser.close()
