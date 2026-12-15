"""Paint Along, brush materials and isolated saves in disposable tablet profiles."""
import hashlib
import os
import struct
from functional import (IPAD, RED, WHITE, WORK, backup_valid, checksum, count_art, export,
                        launch, offline_restart, open_book, open_news, pixel, ready, restore, server,
                        stroke, sync_playwright, wait_saved)
from layout import sizes
from paintbook import BOOK, area, shot


def materials(p,opacity,texture,verify=False):
    p.click('#materials')
    slider=p.locator('#opacity')
    option=p.locator(f'#panel [data-texture="{texture}"]')
    if not verify:
        slider.fill(str(opacity))
        option.click()
    assert slider.input_value()==str(opacity)
    assert option.get_attribute('aria-pressed')=='true'
    p.click('#panel header [data-close]');ready(p)


def reset_brush(p):
    original=checksum(p)
    p.tap('#defaultBrush');ready(p)
    assert p.locator('#defaultBrush').is_hidden() and p.locator('#panel').is_hidden()
    assert p.locator('button[data-tool=marker]').get_attribute('aria-pressed')=='true'
    assert p.locator('#effects').get_attribute('aria-pressed')=='false'
    assert checksum(p)==original


def test_brushes(p,name):
    p.click('#new');ready(p)
    assert p.locator('#model').is_hidden()
    p.click('#custom');p.fill('#code',RED);p.click('#use')
    p.fill('#size','100')
    a,b,mid=(.32,.5),(.68,.5),(.5,.5)
    materials(p,100,'smooth',verify=True)
    before=checksum(p)
    materials(p,0,'smooth')
    stroke(p,a,b)
    assert checksum(p)==before
    materials(p,50,'smooth')
    stroke(p,a,b);wait_saved(p)
    # Check the center of overlapping dabs, away from any soft brush edges.
    for v,c in zip(bytes.fromhex(pixel(p,mid)[1:]),bytes.fromhex(RED[1:])):
        assert abs(v-(255+c)/2)<=1
    half=checksum(p)
    assert p.locator('#defaultBrush').is_hidden()  # Opacity alone keeps the plain brush.
    for combined in (False,True):
        if combined:materials(p,50,'leather')
        p.click('#effects');p.click('[data-pattern=dotted]')
        if combined:
            p.click('[data-shape=heart]');p.click('[data-effect=neon]')
        p.click('#applyMarker')
        reset_brush(p)
        materials(p,50,'smooth',verify=True)
    # Reset adds no undo step. Repeating the gesture reproduces the original
    # marker's color, width, opacity and unpatterned shape pixel for pixel.
    p.click('#undo');wait_saved(p)
    assert checksum(p)==before
    stroke(p,a,b);wait_saved(p)
    assert checksum(p)==half
    materials(p,0,'leather')
    p.click('button[data-tool=eraser]')
    stroke(p,(.5,.4),(.5,.6));wait_saved(p)
    assert pixel(p,mid)==WHITE
    p.click('#undo');wait_saved(p)
    p.click('button[data-tool=blend]')
    stroke(p,mid,(.5,.65));wait_saved(p)
    assert checksum(p)!=half
    p.click('#undo');wait_saved(p)
    assert checksum(p)==half
    p.click('#undo');wait_saved(p)
    assert checksum(p)==before
    p.click('button[data-tool=marker]')
    samples=[]
    for texture in ('leather','fur','tuft','hair','stucco'):
        materials(p,100,texture)
        stroke(p,a,b);wait_saved(p)
        grains=p.locator('canvas.paint').evaluate("""c=>{
            const data=c.getContext('2d').getImageData(c.width/2-32,c.height/2-32,64,64).data
            return new Set(new Uint32Array(data.buffer)).size
        }""")
        assert grains>8,(texture,grains)
        samples.append(checksum(p))
        p.click('#undo');wait_saved(p)
        assert checksum(p)==before
    assert len(set(samples))==5
    p.click('#redo');wait_saved(p)
    assert checksum(p)==samples[-1]
    p.click('#materials');shot(p,name+'-materials');p.click('#panel header [data-close]')
    p.click('#back');ready(p,'#library')
    p.click('[data-tab=browse]')
    p.click('#continue button');ready(p)
    materials(p,100,'stucco',verify=True)
    assert checksum(p)==samples[-1]
    reset_brush(p)
    p.click('#back');ready(p,'#library')
    p.click('#continue button');ready(p)
    materials(p,100,'smooth',verify=True)
    assert p.locator('#defaultBrush').is_hidden() and checksum(p)==samples[-1]
    print(name,'opacity, erase, blend, leather, fur, fine hair, stucco, undo and reopen passed',flush=True)


def layouts(p,name):
    issues=[]
    for w,h in sizes:
        p.set_viewport_size(dict(width=w,height=h));ready(p)
        errors=p.evaluate("""()=>{
            const bounds=s=>document.querySelector(s).getBoundingClientRect()
            const model=bounds('#model canvas'),sheet=bounds('.sheet')
            const out=[],overlap=(a,b)=>a.right>b.left+2&&a.left<b.right-2&&a.bottom>b.top+2&&a.top<b.bottom-2
            for(const s of ['#model canvas','.sheet','#tools','#navTools','#materials']){
                const r=bounds(s)
                if(!r.width||r.left< -2||r.top< -2||r.right>innerWidth+2||r.bottom>innerHeight+2)out.push(s+' clipped')
                if(s.startsWith('#')&&s!=='#model canvas'&&(overlap(r,sheet)||overlap(r,model)))out.push(s+' overlaps art')
            }
            if(overlap(model,sheet))out.push('overlapping pages')
            if(innerWidth>=744&&(model.right>sheet.left+2||Math.abs(model.top-sheet.top)>2||
               Math.abs(model.width-sheet.width)>2||Math.abs(model.height-sheet.height)>2))out.push('pages misaligned')
            return out
        }""")
        if errors:issues.append((w,h,errors))
        if errors or (w,h) in [(1180,820),(820,1180),(390,844)]:
            shot(p,f'{name}-pair-{w}x{h}')
    p.set_viewport_size(IPAD['viewport']);ready(p)
    assert not issues,issues
    print(name,len(sizes),'Paint Along layouts passed',flush=True)


def model_colors(p,points):
    return p.locator('#model canvas').evaluate("""(c,points)=>{
        const context=c.getContext('2d')
        return points.map(([x,y])=>{
            const v=context.getImageData(Math.floor(x*c.width),Math.floor(y*c.height),1,1).data
            return '#'+[...v.slice(0,3)].map(n=>n.toString(16).padStart(2,'0')).join('')
        })
    }""",points)


def run(browser,name,url):
    ctx=browser.new_context(**IPAD)
    errors=[]
    try:
        p=open_book(ctx,url,errors)
        p.click('#back');ready(p,'#library')
        count_art(p,44)
        open_news(p)
        p.click('#tryAlong')
        assert p.locator('#panel').is_hidden()
        assert p.locator('[data-tab=reference]').get_attribute('aria-pressed')=='true'
        cards=p.locator('#cards [data-scene]').evaluate_all('els=>els.map(e=>e.dataset.scene)')
        assert sorted(cards)==[s.replace('CLR','REF') for s in sorted(BOOK)]
        shot(p,name+'-references')
        p.select_option('#subject','Animals')
        assert p.locator('.card').count()==10
        p.click('[data-difficulty=Easy]');p.fill('#search','fox')
        assert p.locator('.card').count()==1
        p.click('[data-scene=REF-001]');ready(p,'#editor.paired')
        assert p.locator('#guideBar').is_hidden() and not p.locator('.guideNumbers').count()
        assert p.locator('#lock').get_attribute('aria-pressed')=='true'
        assert p.locator('#swatches').is_visible() and p.locator('canvas.ink').is_visible()
        paper=checksum(p)
        assert paper==hashlib.sha256(b'\xff'*(1536*1536*4)).hexdigest()
        key=BOOK['CLR-001']['guide']
        points=[area(cell) for cell in key['cells']]
        colors=[key['colors'][cell[0]-1] for cell in key['cells']]
        assert model_colors(p,points)==colors
        layouts(p,name)
        width=p.locator('.sheet').bounding_box()['width']
        p.click('#in');ready(p)
        for layer in ['#model canvas','.sheet']:
            assert abs(p.locator(layer).bounding_box()['width']-1.4*width)<2
        def offsets():
            return p.evaluate("""()=>['#model canvas','.sheet'].map(s=>{
                const box=document.querySelector(s),r=box.getBoundingClientRect()
                const pane=box.parentNode.getBoundingClientRect()
                return [Math.round(r.left-pane.left),Math.round(r.top-pane.top)]
            })""")
        prior=offsets()
        p.click('#pan');stroke(p,(.5,.5),(.43,.48));p.click('#pan')
        moved=offsets()
        assert moved[0]==moved[1] and moved!=prior,(prior,moved)
        p.click('#fit');ready(p)
        # Pick a different pigment than the numbered solution for this area.
        a,b,sample=points[:3]
        model=p.locator('#model canvas').bounding_box()
        def pick(point):
            p.touchscreen.tap(model['x']+point[0]*model['width'],model['y']+point[1]*model['height'])
            ready(p)
        pick(sample)
        assert checksum(p)==paper and p.locator('#undo').is_disabled()
        cdp=ctx.new_cdp_session(p) if name=='chromium' else None
        p.fill('#size','70')
        p.click('button[data-tool=pencil]')
        materials(p,100,'leather')
        reset_brush(p)
        assert p.locator('#size').input_value()=='70'
        assert p.locator('#lock').get_attribute('aria-pressed')=='true'
        stroke(p,a,b,cdp);wait_saved(p)
        assert pixel(p,a)==colors[2] and pixel(p,b)==WHITE
        assert model_colors(p,points)==colors
        painted=checksum(p)
        p.click('#undo');wait_saved(p)
        assert checksum(p)==paper
        p.click('#redo');wait_saved(p)
        assert checksum(p)==painted
        # A finger can still select a pigment after a pen has touched the drawing.
        pick(a)
        stroke(p,b,a,cdp);wait_saved(p)
        assert pixel(p,b)==colors[0]
        p.click('#undo');wait_saved(p)
        assert checksum(p)==painted
        materials(p,64,'leather')
        stroke(p,b,a,cdp);wait_saved(p)
        assert pixel(p,a)==colors[2] and pixel(p,b)!=WHITE
        painted=checksum(p)
        path=WORK/(name+'-reference.ocb')
        assert backup_valid(export(p,'backup',path))==painted
        png=export(p,'png',WORK/(name+'-reference.png'))
        assert struct.unpack('>II',png[16:24])==(1536,1536)
        p.click('#back');ready(p,'#library')
        # Saving the numbered edition must not overwrite the free-color copy.
        p.click('[data-tab=colors]');p.click('[data-scene=CLR-001]');ready(p,'#editor.guided')
        assert p.locator('#model').is_hidden()
        materials(p,52,'hair')
        blank=checksum(p)
        stroke(p,a,b,cdp)
        assert checksum(p)==blank
        p.click('[data-number="2"]')
        stroke(p,a,b,cdp)
        assert checksum(p)==blank
        stroke(p,b,a,cdp);wait_saved(p)
        assert checksum(p)!=blank and pixel(p,a)==WHITE
        p.click('#undo');wait_saved(p)
        assert checksum(p)==blank
        p.click('#materials');p.click('#resetPaint');p.click('#donePaint')
        p.click('[data-number="1"]');stroke(p,a,b,cdp);wait_saved(p)
        assert pixel(p,a)==colors[0]
        p.click('#back');ready(p,'#library')
        p.click('[data-tab=work]')
        assert p.locator('.card').count()==2
        assert p.locator('.card').filter(has_text='Paint Along').count()==1
        assert p.locator('.card').filter(has_text='Paint by Colors').count()==1
        p.click('[data-tab=reference]');p.click('[data-scene=REF-001]');p.click('#recent')
        ready(p,'#editor.paired')
        assert checksum(p)==painted
        materials(p,64,'leather',verify=True)
        p.click('#back');ready(p,'#library')
        test_brushes(p,name)
        p.click('#back');ready(p,'#library')
        p.click('[data-tab=work]')
        restore(p,path)
        assert checksum(p)==painted and model_colors(p,points)==colors
        materials(p,64,'leather',verify=True)
        assert png==export(p,'png',WORK/(name+'-reference-restored.png'))
        p.click('#back');ready(p,'#library')
        assert p.locator('.card').count()==4
        p.close()
        p=offline_restart(ctx,name,url,errors)
        p.click('#continue button');ready(p,'#editor.paired')
        assert checksum(p)==painted and model_colors(p,points)==colors
        assert not any(errors),errors
        print(name,'reference sampling, clipping, zoom, separate saves, PNG, backup and offline resume passed',flush=True)
    finally:ctx.close()


if __name__=='__main__':
    with server() as url,sync_playwright() as pw:
        for name in os.environ.get('ENGINES','chromium webkit').split():
            browser=launch(pw,name)
            try:run(browser,name,url)
            finally:browser.close()
