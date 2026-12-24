"""Exercise Magic Selector against real page pixels in disposable browser profiles."""
from functional import (IPAD, LEFT, RIGHT, RED, WHITE, WORK, checksum, launch, open_book, pixel,
                        ready, server, stroke, sync_playwright, tap, wait_saved, xy)
from layout import sizes
from paintbook import BOOK, area
from version12 import gesture
from version13 import at, current, reopen

WAND = 'button[data-tool=magic]'
TOP = (.5,.2)

def preview(p,pt):
    return p.locator('.magicPreview').evaluate("""(c,[x,y])=>{
      const a=c.getContext('2d').getImageData(Math.floor(x*c.width),Math.floor(y*c.height),1,1).data
      return a[3]?'#'+[...a.slice(0,3)].map(n=>n.toString(16).padStart(2,'0')).join(''):null
    }""",list(pt)) or pixel(p,pt)

def selection(p,n):
    ready(p)
    assert p.locator('#magicCount').inner_text()==f'{n} selected'
    assert p.locator('.magicMarks i').count()==n
    for button in ['#magicApply','#magicClear']:
        assert p.locator(button).is_enabled()==bool(n)

def layouts(p,paired=False):
    for w,h in sizes:
        p.set_viewport_size(dict(width=w,height=h))
        ready(p)
        issues=p.evaluate("""paired=>{
          const selectors=['#magicPanel','#magicField','#magicColor','#magicHue','#magicSaturation','#magicPanel .shadeGridToggle',
            '#magicShade','#magicSolid','#magicClear','#magicApply','#magicCancel','#navTools','.sheet']
          if(paired)selectors.push('#model canvas')
          const errors=[],at=s=>document.querySelector(s).getBoundingClientRect()
          for(const s of selectors){
            const r=at(s)
            if(!r.width||!r.height||r.left< -1||r.top< -1||r.right>innerWidth+1||r.bottom>innerHeight+1)errors.push(s)
          }
          const panel=document.querySelector('#magicPanel')
          if(panel.scrollWidth>panel.clientWidth+1||panel.scrollHeight>panel.clientHeight+1)errors.push('panel scroll')
          for(const s of ['.sheet','#navTools',...(paired?['#model canvas']:[])]){
            const r=at(s),t=at('#magicPanel')
            if(r.left<t.right-1&&r.right>t.left+1&&r.bottom>t.top+1&&r.top<t.bottom-1)errors.push('covered '+s)
          }
          if(paired&&Math.abs(at('#model canvas').width-at('.sheet').width)>1)errors.push('scale')
          return errors
        }""",paired)
        assert not issues,(w,h,paired,issues)
    p.set_viewport_size(IPAD['viewport'])
    ready(p)

def gestures(p,pen):
    def touch(action,*points):
        pen.send('Input.dispatchTouchEvent',dict(type='touch'+action,touchPoints=[
            dict(x=x,y=y,id=i+1,radiusX=4,radiusY=4,force=.5) for i,(x,y) in enumerate(points)]))
    left=xy(p,LEFT)
    touch('Start',left);touch('Cancel')
    touch('Start',(350,390),(500,390))
    touch('Move',(305,380),(545,400));touch('End')
    selection(p,0)
    assert int(p.locator('#fit').inner_text()[:-1])>125
    p.click('#fit');ready(p)
    touch('Start',left)
    gesture(p,pen,xy(p,RIGHT))
    touch('End');selection(p,1)
    assert preview(p,LEFT)==WHITE
    p.click('#magicClear')

def paint(p,pen,name):
    base=checksum(p)
    p.click(WAND);selection(p,0)
    layouts(p)
    if pen:gestures(p,pen)
    # A page drag and an interrupted gesture must not select any region.
    stroke(p,LEFT,RIGHT,pen);selection(p,0)
    x,y=xy(p,LEFT)
    gesture(p,pen,(x,y),(x+3,y+2),hold=590)
    assert p.locator('#detail').is_hidden()
    p.touchscreen.tap(*xy(p,RIGHT));selection(p,2)
    assert preview(p,LEFT)==preview(p,RIGHT)==RED
    p.fill('#magicHue','180');p.fill('#magicSaturation','100');ready(p)
    assert preview(p,LEFT)==preview(p,RIGHT)=='#00e4e4'
    # Keep the marker and slider in sync while changing the field with a pen.
    gesture(p,pen,at(p,'#magicField',(.35,.33)),at(p,'#magicField',(.8,.1)))
    assert abs(int(p.input_value('#magicSaturation'))-80)<=1
    assert preview(p,LEFT)==preview(p,RIGHT) and preview(p,LEFT)!=RED
    tap(p,TOP);selection(p,3)
    assert preview(p,TOP)==preview(p,LEFT)
    tap(p,RIGHT);selection(p,2)
    assert preview(p,RIGHT)==WHITE
    p.fill('#magicSaturation','0');ready(p)
    gray=preview(p,LEFT)
    assert gray[1:3]==gray[3:5]==gray[5:]
    p.locator('#magicHue').press('Home')
    p.locator('#magicSaturation').press('End')
    p.locator('#magicField').press('ArrowDown');ready(p)
    assert preview(p,TOP)==preview(p,LEFT) and preview(p,LEFT).endswith('0000')
    assert checksum(p)==base and current(p)==RED
    p.click('#magicClear');selection(p,0)
    assert preview(p,LEFT)==WHITE
    tap(p,RIGHT);p.keyboard.press('Escape');ready(p)
    assert checksum(p)==base and p.locator('#undo').is_disabled()
    assert not p.locator('.magicPreview,.magicMarks').count()
    p.click(WAND);p.click('#in');ready(p)
    gesture(p,pen,xy(p,RIGHT));p.click('#fit');ready(p)
    for point in [LEFT,TOP,(.3,.68)]:tap(p,point)
    selection(p,4)
    p.fill('#magicHue','319');p.fill('#magicSaturation','61')
    ready(p)
    color=preview(p,LEFT)
    p.mouse.move(2,2)
    p.screenshot(path=WORK/('magic-selector-'+name+'.png'),scale='css')
    p.click('#magicApply');wait_saved(p)
    assert current(p)==color
    assert all(pixel(p,pt)==color for pt in [LEFT,RIGHT,TOP,(.3,.68)])
    applied=checksum(p)
    assert applied!=base and pixel(p,(.97,.97))==WHITE
    p.click('#undo');wait_saved(p)
    assert checksum(p)==base and p.locator('#undo').is_disabled()
    p.click(WAND);tap(p,TOP);p.click('#magicCancel');ready(p)
    assert p.locator('#redo').is_enabled()
    p.click('#redo');wait_saved(p)
    assert checksum(p)==applied
    reopen(p)
    assert checksum(p)==applied and p.locator('#magicPanel').is_hidden()

def color_grid(p,pen,name):
    base=checksum(p)
    p.click('#shades')
    box=p.locator('#panel .shadeGridToggle input')
    assert not box.is_checked()
    # Toggling between continuous and discrete views must not round a hex color.
    p.fill('#code','#c96241')
    box.check()
    assert p.input_value('#code')=='#c96241'
    assert p.locator('#shadeField .shadeGrid span').count()==99
    p.fill('#hue','0')
    field=p.locator('#shadeField')
    gesture(p,pen,at(p,'#shadeField',(.01,.01)),at(p,'#shadeField',(.49,.045)))
    assert p.input_value('#code')=='#ff8080'
    field.press('ArrowDown')
    assert p.input_value('#code')=='#df7070'
    p.fill('#hue','120')
    assert p.input_value('#code')=='#70df70'
    box.uncheck()
    assert p.input_value('#code')=='#70df70' and p.locator('#shadeField .shadeGrid').is_hidden()
    p.fill('#code','oops')
    box.check()
    assert p.locator('#use').is_disabled() and p.input_value('#code')=='oops'
    p.click('#panel .choices [data-close]')
    reopen(p)
    p.click(WAND);ready(p)
    box=p.locator('#magicPanel .shadeGridToggle input')
    assert box.is_checked()
    tap(p,LEFT);tap(p,RIGHT)
    p.fill('#magicHue','120')
    gesture(p,pen,at(p,'#magicField',(.467,.46)))
    assert preview(p,LEFT)==preview(p,RIGHT)=='#408040'
    gesture(p,pen,at(p,'#magicField',(.53,.53)))
    assert preview(p,LEFT)=='#408040'
    p.fill('#magicSaturation','37');ready(p)
    assert preview(p,LEFT)==preview(p,RIGHT)=='#508050'
    box.uncheck();ready(p)
    assert preview(p,LEFT)=='#508050'
    box.check();ready(p)
    p.set_viewport_size(dict(width=320,height=568));ready(p)
    assert p.locator('#magicField .shadeGrid span').count()==30
    assert preview(p,LEFT)=='#508050'
    p.set_viewport_size(IPAD['viewport']);ready(p)
    assert p.locator('#magicField .shadeGrid span').count()==99
    assert preview(p,RIGHT)=='#508050'
    p.click('#magicCancel')
    assert checksum(p)==base
    p.click('#custom')
    assert p.locator('#panel .shadeGridToggle input').is_checked()
    p.fill('#hue','197')
    p.mouse.click(*at(p,'#shadeField',(.7,.35)))
    p.mouse.move(2,2);ready(p)
    p.screenshot(path=WORK/('color-grid-'+name+'.png'),scale='css')
    p.locator('#panel .shadeGridToggle input').uncheck()
    p.click('#panel .choices [data-close]')

def shades(p):
    p.click('button[data-tool=gradient]')
    stroke(p,(.10,.47),(.34,.50));wait_saved(p)
    original=checksum(p)
    p.click(WAND);tap(p,LEFT);tap(p,TOP)
    p.fill('#magicHue','211');ready(p)
    sample=[(.11,.47),(.30,.47)]
    keep=[preview(p,pt) for pt in sample]
    assert keep[0]!=keep[1],keep
    p.click('#magicSolid');ready(p)
    assert preview(p,sample[0])==preview(p,sample[1])==preview(p,TOP)
    p.click('#magicShade');ready(p)
    assert [preview(p,pt) for pt in sample]==keep
    assert checksum(p)==original
    p.keyboard.press('Control+z')
    assert checksum(p)==original
    p.click('#magicApply');wait_saved(p)
    assert [pixel(p,pt) for pt in sample]==keep
    assert p.locator('button[data-tool=gradient]').get_attribute('aria-pressed')=='true'
    p.click('#undo');wait_saved(p)
    assert checksum(p)==original
    p.click('#layers');p.click('#addLayer');p.click('[data-visibility="1"]');p.click('#layerDone');ready(p)
    p.click(WAND);ready(p)
    assert p.locator('#magicPanel').is_hidden()
    p.click('#layers');p.click('[data-visibility="1"]');p.fill('#layerOpacity','50');p.click('#layerDone');ready(p)
    p.click(WAND);tap(p,LEFT);tap(p,RIGHT)
    p.fill('#magicHue','23');p.click('#magicSolid');ready(p)
    color=preview(p,LEFT)
    p.click('#magicApply');wait_saved(p)
    assert pixel(p,LEFT)==color
    p.click('#undo');wait_saved(p)
    assert checksum(p)==original

def other_pages(p):
    p.click('#more');p.select_option('#side','right');p.click('#panel header [data-close]')
    p.click('#back');ready(p,'#library')
    p.click('[data-tab=reference]');p.click('[data-scene=REF-001]');ready(p,'#editor.paired')
    p.click(WAND);ready(p)
    layouts(p,True)
    assert p.locator('#magicPanel').bounding_box()['x']<p.locator('.sheet').bounding_box()['x']
    key=BOOK['CLR-001']['guide']
    a,b,sample=[area(cell) for cell in key['cells'][:3]]
    tap(p,a);tap(p,b);selection(p,2)
    p.touchscreen.tap(*at(p,'#model canvas',sample));ready(p)
    picked=key['colors'][key['cells'][2][0]-1].lower()
    assert preview(p,a)==preview(p,b)==picked
    p.click('#magicApply');wait_saved(p)
    assert pixel(p,a)==pixel(p,b)==picked
    p.click('#back');ready(p,'#library')
    p.click('[data-tab=colors]');p.click('[data-scene=CLR-001]');ready(p,'#editor.guided')
    assert p.locator(WAND).is_hidden()
    p.click('#back');ready(p,'#library')
    p.click('#new');ready(p)
    assert p.locator(WAND).is_hidden()

if __name__=='__main__':
    with server() as url,sync_playwright() as pw:
        for name in ['chromium','webkit']:
            browser=launch(pw,name)
            try:
                with browser.new_context(**IPAD) as ctx:
                    errors=[]
                    p=open_book(ctx,url,errors)
                    pen=ctx.new_cdp_session(p) if name=='chromium' else None
                    paint(p,pen,name)
                    color_grid(p,pen,name)
                    shades(p)
                    other_pages(p)
                    assert not any(errors),errors
                    print(name,'Magic Selector gestures, color grids, previews, undo, layers, reload and responsive layouts passed',flush=True)
            finally:browser.close()
