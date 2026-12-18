"""Verify the illustrated page controls in isolated iPad-size browser profiles."""
from functional import (
    IPAD, LEFT, RED, RIGHT, WHITE, WORK, backup_valid, checksum, export, launch,
    open_book, pixel, ready, restore, server, stroke, sync_playwright, tap, wait_saved,
)

def pin_shape(p,name):
    initial=checksum(p)
    p.click('#pin');tap(p,LEFT)
    assert p.locator('#pin').get_attribute('aria-pressed')=='true'
    assert checksum(p)==initial
    # The pen can start on a neighboring petal, even after an earlier stroke.
    stroke(p,RIGHT,LEFT);wait_saved(p)
    assert pixel(p,LEFT)==RED and pixel(p,RIGHT)==WHITE
    p.click('#swatches button:nth-child(2)')
    stroke(p,RIGHT,LEFT);wait_saved(p)
    assert pixel(p,LEFT)!=RED and pixel(p,RIGHT)==WHITE
    pinned=export(p,'png',WORK/(name+'-pinned.png'))
    p.click('#focus');ready(p)
    p.click('#focusPin')
    assert p.locator('#focusPin').is_hidden()
    p.click('#focus');ready(p)
    assert p.locator('#pin').get_attribute('aria-pressed')=='false'
    assert pinned==export(p,'png',WORK/(name+'-released.png'))

def shades(p,ctx,name):
    buttons=p.locator('#swatches [data-color]')
    p.click('#shades')
    tones=p.locator('.shadeTones [data-color]')
    assert tones.count()==5
    highlight=tones.last.get_attribute('data-color')
    tones.last.click()
    assert p.input_value('#code')==highlight
    p.click('#use')
    tap(p,RIGHT);wait_saved(p)
    assert pixel(p,RIGHT)==highlight
    assert buttons.count()==12
    swatch=buttons.nth(6)
    color=swatch.get_attribute('data-color')
    if name=='chromium':
        cdp=ctx.new_cdp_session(p)
        box=swatch.bounding_box()
        touch=dict(x=box['x']+box['width']/2,y=box['y']+box['height']/2,id=1)
        cdp.send('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=[touch]))
        p.wait_for_timeout(560)
        cdp.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
        ready(p)
    else:
        swatch.click(delay=560)
    assert p.input_value('#code')==color
    p.locator('#hue').press('Home')
    field=p.locator('#shadeField').bounding_box()
    x,y=field['x'],field['y']
    p.mouse.move(x+20,y+20);p.mouse.down()
    p.mouse.move(x+field['width']+10,y-10,steps=5);p.mouse.up()
    assert p.input_value('#code')=='#ff0000'
    p.click('.shadeMenu .choices [data-close]')
    p.click('#shades')
    assert p.input_value('#code')==highlight
    p.click('#use')

def brushes(p):
    prior=checksum(p)
    right=pixel(p,RIGHT)
    p.click('button[data-tool=blend]')
    assert p.locator('#lock').is_disabled()
    stroke(p,LEFT,(.19,.5));wait_saved(p)
    assert checksum(p)!=prior and pixel(p,RIGHT)==right
    p.click('button[data-tool=fill]');p.click('#blend')
    stroke(p,LEFT,(.25,.4));wait_saved(p)
    assert pixel(p,LEFT)!=pixel(p,(.25,.4)) and pixel(p,RIGHT)==right

def shapes(p):
    before=checksum(p)
    right=pixel(p,RIGHT)
    p.click('#effects')
    preview=p.locator('#sampleMarker')
    def sample():
        return preview.evaluate('c=>c.toDataURL()')
    base=sample()
    p.click('[data-shape=heart]')
    p.click('[data-pattern=dotted]')
    p.click('[data-effect=neon]')
    assert sample()!=base and checksum(p)==before
    p.click('#applyMarker')
    assert p.locator('button[data-tool=marker]').get_attribute('aria-pressed')=='true'
    assert p.locator('#effects').get_attribute('aria-pressed')=='true'
    stroke(p,LEFT,RIGHT);wait_saved(p)
    assert checksum(p)!=before and pixel(p,RIGHT)==right
    p.click('#undo');wait_saved(p)
    assert checksum(p)==before
    p.click('#effects')
    assert p.locator('[data-pattern=dotted]').get_attribute('aria-pressed')=='true'
    p.click('#resetMarker')
    assert sample()==base
    p.click('[data-shape=star]')
    p.click('[data-effect=highlight]')
    p.click('#applyMarker')
    p.click('button[data-tool=marker]')
    assert p.locator('#effects').get_attribute('aria-pressed')=='false'

def soft_ink(p,name):
    before=checksum(p)
    dark=export(p,'png',WORK/(name+'-graphite.png'))
    p.click('#more');p.click('#softInk');wait_saved(p)
    soft=export(p,'png',WORK/(name+'-soft.png'))
    assert dark!=soft and checksum(p)==before
    p.click('#back');ready(p,'#library')
    p.click('#continue button');ready(p)
    assert checksum(p)==before
    assert soft==export(p,'png',WORK/(name+'-soft-reopened.png'))
    path=WORK/(name+'-soft.ocb')
    assert backup_valid(export(p,'backup',path))==before
    p.click('#back');ready(p,'#library')
    restore(p,path)
    assert checksum(p)==before
    p.click('#more')
    assert p.locator('#softInk').get_attribute('aria-checked')=='true'
    p.click('#sketch');ready(p)
    assert p.locator('#pin').is_hidden()
    p.click('#more')
    assert p.locator('#softInk').count()==0

def run(browser,name,url):
    ctx=browser.new_context(**IPAD)
    errors=[]
    try:
        p=open_book(ctx,url,errors)
        pin_shape(p,name)
        shades(p,ctx,name)
        brushes(p)
        shapes(p)
        soft_ink(p,name)
        assert not any(errors),errors
        print(name,'pinning, shades, blend, gradient, marker effects, soft ink and backups passed',flush=True)
    finally:ctx.close()

if __name__=='__main__':
    with server() as url,sync_playwright() as pw:
        for name in ('chromium','webkit'):
            browser=launch(pw,name)
            try:run(browser,name,url)
            finally:browser.close()
