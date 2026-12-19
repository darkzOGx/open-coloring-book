"""End-to-end gate. Each run uses fresh local browser profiles. Only our app is touched."""
import hashlib
from time import monotonic
import os
import struct
import json
import zlib
from browser import ROOT,WORK,server,launch,watch,capture,sync_playwright

TIMEOUT=35000
IPAD={'viewport':dict(width=1180,height=820),'device_scale_factor':2,'has_touch':True,'is_mobile':True,'accept_downloads':True}
LEFT=(.19,.4)
RIGHT=(.69,.46)
RED='#e44760'
WHITE='#ffffff'

# Playwright's wait_for_function evaluates strings inside the page. The live
# site's CSP forbids that. Poll from the test process using normal evaluations.
def until(p,check,arg=None,timeout=11000):
    deadline=monotonic()+timeout/1000
    while monotonic()<deadline:
        if p.evaluate(check,arg):return
        p.wait_for_timeout(75)
    raise AssertionError('Timed out waiting for '+check)

def ready(p,selector='#editor'):
    p.locator('#busy').wait_for(state='hidden',timeout=TIMEOUT)
    p.locator(selector).first.wait_for(state='visible',timeout=TIMEOUT)
    p.evaluate("()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))")
def open_book(ctx,url,errors,selector='#editor'):
    p=ctx.new_page()
    errors.append(watch(p))
    p.set_default_timeout(11000)
    response=p.goto(url,wait_until='load',timeout=TIMEOUT)
    assert response.ok
    if selector=='#library':
        assert response.from_service_worker,'Expected the installed app to serve this page'
    ready(p,selector)
    assert p.title()=='Open Coloring Book'
    return p
def xy(p,pt):
    b=p.locator('.sheet').bounding_box()
    return (b['x']+pt[0]*b['width'],b['y']+pt[1]*b['height'])
def pixel(p,pt):
    return p.evaluate("""([x,y])=>{
    const c=document.querySelector('canvas.paint'),v=c.getContext('2d').getImageData(Math.floor(x*c.width),Math.floor(y*c.height),1,1).data
    return '#'+[...v.slice(0,3)].map(x=>x.toString(16).padStart(2,'0')).join('')
    }""",list(pt))
def checksum(p):
    return p.evaluate("""async()=>{const c=document.querySelector('canvas.paint')
    const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256',data))].map(x=>x.toString(16).padStart(2,'0')).join('')}""")
def wait_saved(p):
    until(p,"""()=>document.querySelector('#saveState').textContent==='Saved'""",timeout=10000)
    ready(p)
def stroke(p,a,b,cdp=None,inside=None):
    x,y=xy(p,a)
    X,Y=xy(p,b)
    if cdp:
        def pen(event,x,y,pressure=.5):
            held=event!='mouseReleased'
            cdp.send('Input.dispatchMouseEvent',dict(type=event,x=x,y=y,button='left',buttons=1 if held else 0,
                    pointerType='pen',force=pressure if held else 0,clickCount=1))
        pen('mousePressed',x,y,.22)
        for i in range(1,9):
            pen('mouseMoved',x+(X-x)*i/8,y+(Y-y)*i/8,.24+i*.085)
        if inside:inside()
        pen('mouseReleased',X,Y)
    else:
        p.mouse.move(x,y)
        p.mouse.down()
        p.mouse.move(X,Y,steps=8)
        if inside:inside()
        p.mouse.up()
    ready(p)
def tap(p,pt):
    p.mouse.click(*xy(p,pt))
    ready(p)
def export(p,element,out):
    p.click('#share')
    with p.expect_download(timeout=TIMEOUT) as d:p.click('#'+element)
    item=d.value
    if element=='backup':assert item.suggested_filename.endswith('.ocb')
    item.save_as(str(out))
    assert item.failure() is None
    ready(p)
    return out.read_bytes()
def restore(p,path):
    p.locator('#file').set_input_files(str(path))
    until(p,"()=>document.querySelector('#editor').hidden===false&&!document.querySelector('#busy').offsetHeight",timeout=TIMEOUT)
    wait_saved(p)
def backup_valid(blob):
    n=struct.unpack('>I',blob[:4])[0]
    head=json.loads(blob[4:4+n])
    data=blob[4+n:]
    page=data[:head['source']]
    paint=data[head['source']:]
    assert head['format']=='Open Coloring Book 1'
    if page:
        assert hashlib.sha256(page).hexdigest()==head['scene']['sha']
    assert hashlib.sha256(paint).hexdigest()==head['checksum']
    return hashlib.sha256(zlib.decompress(paint)).hexdigest()
def count_art(p,n):
    available=p.evaluate_handle("async()=>(await import('./library.js')).available")
    try:
        until(p,"([pages,n])=>pages.size>=n",arg=[available,n],timeout=TIMEOUT)
    finally:available.dispose()
def offline_restart(ctx,name,url,errors):
    # This WebKit driver cancels navigation before it can reach a service worker
    # when Playwright's offline switch is already set. Verify a worker response
    # and separately run an actual restart with the server stopped.
    ctx.set_offline(name!='webkit')
    p=open_book(ctx,url,errors,'#library')
    if name=='webkit':
        ctx.set_offline(True)
        until(p,'!navigator.onLine')
    return p

def open_news(p):
    p.click('#whatsNew')
    panel=p.locator('#panel')
    assert panel.is_visible() and panel.locator('#panelTitle').inner_text()=='New in version 2.1'
    check_news_images(panel)
    p.click('#previous20')
    assert panel.locator('#panelTitle').inner_text()=='New in version 2.0'
    check_news_images(panel)
    p.click('#previous14')
    assert panel.locator('#panelTitle').inner_text()=='New in version 1.4'
    check_news_images(panel)
    p.click('#previous13')
    assert panel.locator('#panelTitle').inner_text()=='New in version 1.3'
    check_news_images(panel,4)
    p.click('#previous12')
    assert panel.locator('#panelTitle').inner_text()=='New in version 1.2'
    check_news_images(panel)
    p.click('#previousNews')
    assert panel.locator('#panelTitle').inner_text()=='New in version 1.1'
    check_news_images(panel)

def check_news_images(panel,count=3):
    pictures=panel.locator('img')
    assert pictures.count()==count
    for picture in pictures.all():
        picture.scroll_into_view_if_needed()
        assert picture.evaluate("""async img=>{
            await img.decode()
            return img.naturalWidth>0&&img.naturalHeight>0&&img.clientWidth>0
        }""")
    assert panel.evaluate('el=>el.scrollWidth<=el.clientWidth+1')

def disconnected_test(browser):
    ctx=browser.new_context(**IPAD)
    errors=[]
    with server() as temporary:
        p=open_book(ctx,temporary,errors)
        until(p,'!!navigator.serviceWorker.controller',timeout=TIMEOUT)
        count_art(p,48)
        stroke(p,LEFT,RIGHT)
        wait_saved(p)
        initial=checksum(p)
        p.click('#back');ready(p,'#library');p.close()
    # There is no longer a listener on this origin.
    p=open_book(ctx,temporary,errors,'#library')
    # WebKit's forced-offline switch can reject images before the worker sees them.
    # Load the guide for the first time here, after shutting down the server.
    open_news(p)
    p.click('#panel header [data-close]')
    assert p.locator('#panel').is_hidden()
    p.click('#continue button');ready(p)
    assert checksum(p)==initial
    p.click('#back');ready(p,'#library')
    p.click('[data-tab=offline]');p.click('[data-open-ready]')
    assert p.locator('.card').count()==40,(p.locator('.card').count(),p.locator('#libraryTitle').text_content(),errors,p.evaluate("async()=>(await import('./library.js')).available.size"))
    p.click('[data-scene=SKY-03]');ready(p)
    assert p.locator('#title').text_content()=='Manhattan by String Light'
    assert not any(errors),errors
    ctx.close()
    print('Server stopped, reopened painting and another drawing successfully',flush=True)

def session_test(browser,name,url):
    print(name,'drawing and saving',flush=True)
    errors=[]
    ctx=browser.new_context(**IPAD)
    p=open_book(ctx,url,errors)
    assert p.locator('#title').inner_text()=='Hibiscus After Rain'
    until(p,'!!navigator.serviceWorker?.controller',timeout=TIMEOUT)
    assert p.locator('#lock').get_attribute('aria-pressed')=='true'
    assert pixel(p,LEFT)==WHITE
    original=checksum(p)
    if name=='chromium':
        cdp=ctx.new_cdp_session(p)
    else:cdp=None
    def live():
        ready(p)
        assert pixel(p,LEFT)==RED and pixel(p,RIGHT)==WHITE
    stroke(p,LEFT,RIGHT,cdp,live)
    wait_saved(p)
    assert pixel(p,LEFT)==RED and pixel(p,RIGHT)==WHITE
    changed=checksum(p)
    assert changed!=original
    if cdp:
        # Once pen was detected, an actual bare touch must leave a second petal alone.
        p.touchscreen.tap(*xy(p,RIGHT));ready(p)
        assert checksum(p)==changed
    p.click('#undo');wait_saved(p)
    assert checksum(p)==original
    p.click('#redo');wait_saved(p)
    assert checksum(p)==changed
    p.click('button[data-tool="eraser"]')
    stroke(p,LEFT,RIGHT)
    assert pixel(p,LEFT)==WHITE
    p.click('#undo');wait_saved(p)
    assert checksum(p)==changed
    p.click('button[data-tool="marker"]')
    p.click('#lock')
    stroke(p,LEFT,RIGHT)
    assert pixel(p,RIGHT)==RED
    p.click('#undo');wait_saved(p)
    p.click('#lock')
    assert checksum(p)==changed
    p.click('#custom')
    p.fill('#code','bad')
    assert p.locator('#use').is_disabled()
    p.fill('#code','#156645')
    p.click('#use')
    p.click('button[data-tool=fill]')
    tap(p,RIGHT)
    wait_saved(p)
    assert pixel(p,RIGHT)=='#156645'
    p.click('button[data-tool=dropper]');tap(p,LEFT)
    assert p.locator('button[data-tool=fill]').get_attribute('aria-pressed')=='true'
    assert p.locator('#swatches [data-color="'+RED+'"]').first.get_attribute('aria-pressed')=='true'
    p.click('#blend')
    tap(p,(.44,.25))
    wait_saved(p)
    assert pixel(p,(.44,.25)) not in (WHITE,RED)
    assert pixel(p,(.44,.25))!=pixel(p,(.41,.4))
    p.click('#palette')
    assert p.locator('.paletteRow').count()==24
    p.click('[data-palette="8"] [data-tone="#c5b9ee"]')
    assert p.locator('#paletteName').text_content()=='Pastels'
    assert p.locator('#swatches [data-color="#c5b9ee"]').get_attribute('aria-pressed')=='true'
    p.click('#palette')
    p.click('[data-palette="9"]')
    assert p.locator('#paletteName').text_content()=='Watercolors'
    p.click('#palette')
    p.click('[data-palette="2"]')
    p.click('button[data-tool=pencil]')
    stroke(p,(.54,.76),(.69,.46))
    assert pixel(p,RIGHT)=='#156645'
    p.click('button[data-tool=wash]')
    stroke(p,(.44,.78),(.31,.76))
    wait_saved(p)
    p.click('#heart')
    assert p.locator('#heart').get_attribute('aria-pressed')=='true'
    p.click('#in')
    assert p.locator('#fit').inner_text()=='140%'
    p.click('#focus')
    assert p.locator('footer').is_hidden()
    p.click('#focus')
    p.click('#more')
    p.select_option('#side','right')
    p.click('#panel header [data-close]')
    assert p.locator('#tools').bounding_box()['x']>800
    p.click('#fit')
    ready(p)
    final=checksum(p)
    assert final!=changed
    path=WORK/(name+'-painting.ocb')
    assert backup_valid(export(p,'backup',path))==final
    png=export(p,'png',WORK/(name+'-painting.png'))
    assert png.startswith(b'\x89PNG\r\n\x1a\n') and struct.unpack('>II',png[16:24])==(2048,1536)
    p.click('#back');ready(p,'#library')
    assert p.locator('#continue img').count()==1
    assert p.locator('.card').count()==533
    p.click('[data-tab="hearts"]')
    assert p.locator('.card').count()==1
    p.click('[data-tab="browse"]')
    p.click('[data-theme="Sunsets"]')
    assert p.locator('.card').count()==40
    p.fill('#search','lighthouse')
    assert p.locator('[data-scene=SUN-14]').count()==1
    p.select_option('#level','Intricate')
    assert not p.locator('[data-scene=SUN-14]').count()
    p.click('[data-tab="browse"]')
    p.click('[data-scene=FLR-01]')
    p.click('#another')
    ready(p)
    assert checksum(p)==original
    p.click('#back');ready(p,'#library')
    count_art(p,48)
    p.click('[data-tab=offline]')
    p.wait_for_selector('[data-download-all]')
    print(name,'starter book saved, offline restart',flush=True)
    p.close()
    p=offline_restart(ctx,name,url,errors)
    assert p.locator('.card').count()==40, p.locator('.card').count()
    assert p.locator('#offlineOnly').is_visible()
    p.click('#continue button');ready(p)
    assert checksum(p)==final
    assert p.locator('#paletteName').text_content()=='Sea glass'
    assert p.locator('#lock').get_attribute('aria-pressed')=='true'
    tap(p,(.15,.16));wait_saved(p)
    assert checksum(p)!=final
    p.click('#undo');wait_saved(p)
    assert checksum(p)==final
    assert backup_valid(export(p,'backup',WORK/(name+'-offline.ocb')))==final
    p.click('#back');ready(p,'#library')
    p.click('[data-scene=SUN-02]');ready(p)
    assert p.locator('#title').text_content()=='Last Ferry on the Bosphorus'
    p.click('#more');p.click('#sketch');ready(p)
    assert p.locator('#lock').is_hidden() and p.locator('.ink').is_hidden()
    stroke(p,(.15,.3),(.78,.6));wait_saved(p)
    blank_sum=checksum(p)
    assert blank_sum!=original
    doodle=WORK/(name+'-doodle.ocb')
    assert backup_valid(export(p,'backup',doodle))==blank_sum
    p.click('#back');ready(p,'#library')
    p.click('[data-tab=work]')
    assert p.locator('.card').count()==2
    p.click('[data-work]:visible');ready(p)
    assert checksum(p)==blank_sum
    ctx.close()
    print(name,'fresh profile, importing both backups',flush=True)
    ctx=browser.new_context(**IPAD)
    # The WebKit driver's switch also prevents reading local File objects.
    # Stop this profile's origin before importing. Chromium uses its offline signal too.
    with server() as fresh:
        p=open_book(ctx,fresh,errors)
        until(p,'!!navigator.serviceWorker?.controller',timeout=TIMEOUT)
        count_art(p,48)
        p.click('#back');ready(p,'#library')
        p.click('[data-tab=work]')
    if name!='webkit':ctx.set_offline(True)
    restore(p,path)
    assert checksum(p)==final
    assert p.locator('#paletteName').text_content()=='Sea glass'
    assert p.locator('.ink').is_visible()
    stroke(p,LEFT,RIGHT)
    assert pixel(p,RIGHT)=='#156645'
    p.click('#undo');wait_saved(p)
    assert checksum(p)==final
    p.click('#back');ready(p,'#library')
    restore(p,doodle)
    assert checksum(p)==blank_sum
    p.close()
    p=offline_restart(ctx,name,fresh,errors)
    p.click('#continue button');ready(p)
    assert checksum(p)==blank_sum
    p.click('#back');ready(p,'#library')
    p.click('[data-tab=work]')
    p.locator('[data-details]').first.click()
    p.click('#deleteIt')
    p.click('#confirmDelete')
    p.locator('#panel').wait_for(state='hidden')
    assert p.locator('.card').count()==1
    if name=='webkit':ctx.set_offline(False)
    p.locator('#file').set_input_files(dict(name='corrupt.ocb',mimeType='application/octet-stream',buffer=path.read_bytes()[:-5]))
    until(p,"document.querySelector('#note').textContent.includes('could not be read')")
    assert p.locator('#library').is_visible()
    assert p.locator('.card').count()==1
    assert not any(errors),errors
    ctx.close()
    print(name,'OK',flush=True)
if __name__=='__main__':
    with server() as url,sync_playwright() as pw:
        for name in os.environ.get('ENGINES','chromium webkit').split():
            b=launch(pw,name)
            try:
                session_test(b,name,url)
                disconnected_test(b)
            finally:
                b.close()
