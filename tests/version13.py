"""Version 1.3 integration on an original drawing in a fresh browser profile."""
from functional import (IPAD, LEFT, RIGHT, RED, WHITE, WORK, checksum, export, launch, open_book,
                        pixel, ready, restore, server, sync_playwright, wait_saved, xy)
from version12 import gesture

def at(p,selector,pt):
    b=p.locator(selector).bounding_box()
    return (b['x']+b['width']*pt[0],b['y']+b['height']*pt[1])

def current(p):
    return p.evaluate("document.documentElement.style.getPropertyValue('--pigment')")

def reopen(p):
    p.click('#back');ready(p,'#library')
    p.reload(wait_until='load');ready(p,'#library')
    p.click('#continue button');ready(p)

def run(browser,name,url):
    errors=[]
    with browser.new_context(**IPAD) as ctx:
        p=open_book(ctx,url,errors)
        pen=ctx.new_cdp_session(p) if name=='chromium' else None
        gesture(p,pen,xy(p,LEFT),xy(p,RIGHT));wait_saved(p)
        assert pixel(p,LEFT)==RED and pixel(p,RIGHT)==WHITE
        original=checksum(p)
        p.click('#layers');p.click('#addLayer')
        p.fill('#layerName','Petal glow');p.fill('#layerOpacity','65')
        p.click('#layerDone');wait_saved(p)
        assert p.is_disabled('#undo') and checksum(p)==original
        p.click('#links')
        for pt in [LEFT,RIGHT,LEFT,LEFT]:
            p.mouse.click(*at(p,'.linkPage canvas',pt))
        assert p.inner_text('#linkCount')=='2 selected'
        p.click('#linkApply')
        assert p.is_disabled('#lock') and p.is_disabled('#pin')
        p.click('button[data-tool=gradient]');p.click('#gradientEdit')
        p.click('[data-gradient-mode=radial]');p.click('#addStop');p.fill('#stopPosition','41')
        p.click('#editStop');p.fill('#code','#056692');p.click('#use')
        p.click('#applyGradient');p.click('#reverseGradient')
        p.click('#recipes');p.fill('#recipeName','Blue iris');p.click('#saveRecipe')
        p.click('#panel header [data-close]')
        gesture(p,pen,xy(p,LEFT));wait_saved(p)
        # The linked petal is rotated. A dot lands at the corresponding
        # point inside it, leaving the rest of both petals alone.
        assert pixel(p,LEFT)!=RED and pixel(p,(.651,.573))!=WHITE
        assert pixel(p,(.17,.49))==WHITE and pixel(p,RIGHT)==WHITE
        p.click('#undo');wait_saved(p)
        assert checksum(p)==original and p.is_disabled('#undo')
        gesture(p,pen,xy(p,LEFT),xy(p,(.33,.58)));wait_saved(p)
        painted=checksum(p)
        assert painted!=original and pixel(p,RIGHT)!=WHITE and pixel(p,LEFT)!=RED
        assert pixel(p,(.17,.49))==WHITE
        p.click('#undo');wait_saved(p)
        assert checksum(p)==original and p.is_disabled('#undo')
        p.click('#redo');wait_saved(p)
        assert checksum(p)==painted
        p.click('#layers');p.click('[data-visibility="1"]');p.click('#layerDone');wait_saved(p)
        assert checksum(p)==original and p.is_disabled('#undo')
        p.keyboard.press('Control+z')
        gesture(p,pen,xy(p,LEFT),xy(p,RIGHT))
        p.click('#layers');p.click('[data-visibility="1"]');p.click('#layerDone');wait_saved(p)
        assert checksum(p)==painted
        print(name,'linked radial gradient, clipping, grouped undo and hidden-layer protection passed',flush=True)
        before=current(p)
        p.click('#lighting')
        gesture(p,pen,at(p,'#lightMap',(.15,.16)),at(p,'#lightMap',(.82,.76)))
        p.click('#lightTarget');p.mouse.click(*at(p,'#lightMap',LEFT))
        assert current(p)==before and checksum(p)==painted
        p.click('#lightApply')
        assert current(p)==before and p.is_visible('#view .lightRay')
        with_light=export(p,'png',WORK/(name+'-guide.png'))
        p.click('#lighting');p.click('#lightOff')
        assert not p.is_visible('#view .lightRay')
        assert with_light==export(p,'png',WORK/(name+'-plain.png'))
        p.click('#lighting')
        shade='[data-light-tone=shadow]'
        expected=p.get_attribute(shade,'aria-label').split()[-1]
        p.click(shade)
        assert current(p)==expected and checksum(p)==painted
        reopen(p)
        assert checksum(p)==painted and p.is_visible('#view .lightRay')
        assert p.get_attribute('#links','aria-pressed')=='true'
        p.click('#recipes');p.click('[data-recipe]');p.click('#gradientEdit')
        assert p.get_attribute('[data-gradient-mode=radial]','aria-pressed')=='true'
        assert p.inner_text('[data-stop="1"]').strip()=='59%'
        p.click('#applyGradient')
        backup=WORK/(name+'-layered.backup')
        export(p,'backup',backup)
        print(name,'light guide, clean PNG, reload and multi-color recipe passed',flush=True)
        p.click('#layers');p.click('#removeLayer');p.click('#deleteLayer')
        p.click('#addLayer');p.click('#layerDone');wait_saved(p)
        reopen(p)
        assert checksum(p)==original
        p.click('#back');ready(p,'#library')
        restore(p,backup)
        assert checksum(p)==painted
        reopen(p)
        assert checksum(p)==painted
        p.click('#layers')
        assert p.input_value('#layerName')=='Petal glow' and p.input_value('#layerOpacity')=='65'
        p.click('[data-visibility="1"]');p.click('#layerDone');wait_saved(p)
        assert checksum(p)==original
        p.click('#links');p.click('#linkClear');p.click('#linkApply')
        assert not p.is_disabled('#pin')
        p.click('#back');ready(p,'#library')
        p.click('[data-tab=colors]');p.click('[data-scene=CLR-001]');ready(p)
        assert p.is_hidden('#studioGroup') and p.is_hidden('#gradientOptions')
        assert not any(errors),errors
        print(name,'layer deletion/reuse, editable backup round trip and numbered-page separation passed',flush=True)

if __name__=='__main__':
    with server() as url,sync_playwright() as pw:
        for name in ('chromium','webkit'):
            browser=launch(pw,name)
            try:run(browser,name,url)
            finally:browser.close()
