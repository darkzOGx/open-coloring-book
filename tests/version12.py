"""Exercise the 1.2 studio on real pages, with isolated device storage."""
from functional import (IPAD, LEFT, RIGHT, RED, WHITE, checksum, launch, open_book,
                        pixel, ready, server, sync_playwright, tap, wait_saved, xy)
from paintbook import BOOK, area, selected

def gesture(p,pen,a,b=None,hold=0):
    if pen:
        def send(event,point):
            down=event!='mouseReleased'
            pen.send('Input.dispatchMouseEvent',dict(type=event,x=point[0],y=point[1],
                button='left',buttons=int(down),pointerType='pen',force=.56 if down else 0,clickCount=1))
        send('mousePressed',a)
        if hold:p.wait_for_timeout(hold)
        if b:send('mouseMoved',b)
        send('mouseReleased',b or a)
    else:
        p.mouse.move(*a);p.mouse.down()
        if hold:p.wait_for_timeout(hold)
        if b:p.mouse.move(*b,steps=4)
        p.mouse.up()
    ready(p)

def center(p):
    b=p.locator('#detailPad').bounding_box()
    return (b['x']+b['width']/2,b['y']+b['height']/2)

def history(p,pen):
    p.click('button[data-tool=fill]')
    tap(p,LEFT);wait_saved(p)
    assert pixel(p,LEFT)==RED
    p.click('#swatches button:nth-child(4)')
    tap(p,LEFT);wait_saved(p)
    tap(p,RIGHT);wait_saved(p)
    before=checksum(p)
    other=pixel(p,RIGHT)
    assert pixel(p,LEFT)==other and other!=RED
    p.click('button[data-tool=marker]')
    p.click('#swatches button:first-child')
    gesture(p,pen,xy(p,LEFT),hold=690)
    assert p.is_visible('#detailPad') and checksum(p)==before
    p.click('#detailUndo')
    assert p.get_attribute('#shapeVersion','max')=='2'
    p.click('#shapeOlder')
    assert p.input_value('#shapeVersion')=='0' and checksum(p)==before
    p.click('#shapeNewer');p.click('#restoreShape');wait_saved(p)
    assert pixel(p,LEFT)==RED and pixel(p,RIGHT)==other
    p.click('#undo');wait_saved(p)
    assert checksum(p)==before
    p.click('#detailZoom')
    assert p.inner_text('#detailZoom')=='8×'
    p.click('#detailZoom')
    assert p.inner_text('#detailZoom')=='2×'
    x,y=center(p)
    gesture(p,pen,(x,y),(x+135,y+10));wait_saved(p)
    assert pixel(p,LEFT)==RED and pixel(p,RIGHT)==other
    p.click('#undo');wait_saved(p)
    assert checksum(p)==before
    frame=p.locator('#detailFrame')
    pos=frame.bounding_box()
    location=p.locator('#detail').bounding_box()
    p.click('#detailSide')
    assert p.locator('#detail').bounding_box()['x']!=location['x']
    assert frame.bounding_box()==pos and checksum(p)==before
    if pen:p.touchscreen.tap(*xy(p,RIGHT))
    else:tap(p,RIGHT)
    ready(p)
    assert frame.bounding_box()['x']>pos['x'] and checksum(p)==before
    pos=frame.bounding_box()
    p.click('#detailNext')
    assert pos!=frame.bounding_box() and checksum(p)==before
    p.click('#detailClose')
    assert p.is_hidden('#detailFrame')

def favorites(p):
    p.click('#palette');p.click('#newPalette')
    p.fill('#paletteTitle','Dusk & dawn')
    p.click('#addPaletteColor')
    p.fill('#code','#153c78');p.click('#use')
    p.click('#savePalette')
    assert p.locator('#swatches button').count()==2
    p.click('#swatches button:last-child')
    p.click('#effects');p.click('[data-effect=stars]')
    p.click('[data-pattern=dotted]');p.click('#applyMarker')
    p.fill('#size','45')
    p.click('#materials');p.fill('#opacity','67')
    p.click('[data-texture=linen]');p.click('#donePaint')
    p.click('#recipes');p.fill('#recipeName','Night sky');p.click('#saveRecipe')
    assert p.locator('[data-recipe]').count()==1
    p.click('#panel header [data-close]');p.click('#defaultBrush')
    p.fill('#size','13')
    p.click('#swatches button:first-child')
    tap(p,LEFT);wait_saved(p)
    p.click('#back');ready(p,'#library')
    p.reload(wait_until='load');ready(p,'#library')
    p.click('#continue button');ready(p)
    assert p.inner_text('#paletteName')=='Dusk & dawn'
    p.click('#recipes');p.click('[data-recipe]')
    assert p.input_value('#size')=='45'
    assert p.locator('#swatches [aria-pressed=true]').get_attribute('data-color')=='#153c78'
    assert p.inner_text('#materials .strength')=='67%'
    p.click('#effects')
    for field in ['[data-pattern=dotted]','[data-effect=stars]']:
        assert p.get_attribute(field,'aria-pressed')=='true'
    p.click('#applyMarker')
    p.click('#materials')
    assert p.get_attribute('[data-texture=linen]','aria-pressed')=='true'
    p.click('#donePaint')
    p.click('#recipes');p.click('[data-remove-recipe]');p.click('#deleteRecipe')
    assert p.locator('[data-recipe]').count()==0
    p.click('#panel header [data-close]')
    p.click('#palette');p.click('[data-edit-palette]')
    p.click('#deletePalette');p.click('#confirmDeletePalette')
    assert p.locator('.customPalette').count()==0
    p.click('#panel header [data-close]')
    assert p.locator('#swatches button').count()==12

def expert(p,pen):
    p.click('#back');ready(p,'#library')
    p.click('[data-tab=expert]');p.click('[data-scene=EXP-01]');ready(p)
    blank=checksum(p)
    p.click('#detailTool');p.click('#detailNext')
    p.set_viewport_size(dict(width=820,height=1180));ready(p)
    x,y=center(p)
    gesture(p,pen,(x,y),(x+75,y+40));wait_saved(p)
    assert checksum(p)!=blank
    p.click('#detailUndo');p.click('#restoreShape');wait_saved(p)
    assert checksum(p)==blank
    p.set_viewport_size(IPAD['viewport']);ready(p)

def numbered(p,pen):
    p.click('#back');ready(p,'#library')
    p.click('[data-tab=colors]');p.click('[data-scene=CLR-001]');ready(p)
    assert p.is_hidden('#recipes') and p.is_hidden('#palette') and selected(p)==0
    cells=BOOK['CLR-001']['guide']['cells']
    pt=area(cells[0]);n=cells[0][0]
    blank=checksum(p)
    gesture(p,pen,xy(p,pt),hold=690)
    x,y=center(p)
    gesture(p,pen,(x,y),(x+32,y))
    assert selected(p)==0 and checksum(p)==blank
    p.click(f'[data-number="{n}"]')
    gesture(p,pen,(x,y))
    assert checksum(p)==blank
    gesture(p,pen,(x,y),(x+50,y));wait_saved(p)
    assert pixel(p,pt)!=WHITE and selected(p)==n
    p.click('#detailUndo');p.click('#restoreShape');wait_saved(p)
    assert checksum(p)==blank and selected(p)==n
    p.click('#detailNext')
    assert selected(p)==n and checksum(p)==blank

def run(browser,name,url):
    errors=[]
    with browser.new_context(**IPAD) as ctx:
        p=open_book(ctx,url,errors)
        pen=ctx.new_cdp_session(p) if name=='chromium' else None
        history(p,pen)
        print(name,'detail, hold, exact restore, undo and Next passed',flush=True)
        favorites(p)
        print(name,'custom swatches, recipe recall, persistence and deletion passed',flush=True)
        expert(p,pen)
        print(name,'Expert detail after rotation and label-clipped stroke passed',flush=True)
        numbered(p,pen)
        print(name,'manual numbered detail and shape restoration passed',flush=True)
        assert not any(errors),errors

if __name__=='__main__':
    with server() as url,sync_playwright() as pw:
        for name in ('chromium','webkit'):
            browser=launch(pw,name)
            try:run(browser,name,url)
            finally:browser.close()
