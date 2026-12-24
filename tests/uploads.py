"""Exercise local drawing imports in fresh browser profiles."""
from base64 import b64decode
from pathlib import Path
from tempfile import TemporaryDirectory
from functional import (IPAD, RED, WHITE, WORK, backup_valid, checksum, count_art, export, launch, open_book,
                        pixel, ready, restore, server, stroke, sync_playwright, tap, until, wait_saved)

CARDS='#cards [data-scene^="upload-"]'
SECTION='#books [data-theme^="section-"]'
NAME='Pen & ink'
LEFT=(.3,.4)
RIGHT=(.7,.4)

def drawing(p,kind):
    # Two adjoining empty rectangles. Only the negative control has color.
    return p.evaluate("""kind=>{
      const canvas=document.createElement('canvas')
      canvas.width=canvas.height=512
      const g=canvas.getContext('2d')
      g.fillStyle='white';g.fillRect(0,0,512,512)
      if(kind==='colored'){g.fillStyle='red';g.fillRect(48,48,208,416)}
      g.lineWidth=10
      g.strokeRect(48,48,416,416)
      g.beginPath()
      if(kind==='horizontal'){g.moveTo(48,256);g.lineTo(464,256)}
      else {g.moveTo(256,48);g.lineTo(256,464)}
      g.stroke()
      return canvas.toDataURL().split(',')[1]
    }""",kind)

def library(ctx,url,errors):
    p=open_book(ctx,url,errors)
    # Finish the starter download before going offline or restarting the tab.
    until(p,'()=>!!navigator.serviceWorker.controller')
    count_art(p,53)
    p.click('#back');ready(p,'#library')
    return p

def name_section(p,button,name):
    p.click(button)
    p.fill('#sectionName',name)
    p.click('#saveSection')
    p.locator('#panel').wait_for(state='hidden')
    assert p.inner_text('#libraryTitle')==name

def import_pages(p):
    assert p.locator('.libraryTop nav button').last.get_attribute('data-tab')=='upload'
    assert p.locator('#books button').first.get_attribute('id')=='newSection'
    name_section(p,'#newSection','Pencil')
    name_section(p,'#editSection',NAME)
    assert p.locator(SECTION).count()==1
    section=p.get_attribute(SECTION,'data-theme')
    p.click('[data-tab=upload]')
    assert p.input_value('#destination')==section
    cards=p.locator(CARDS)
    def file(kind):
        return dict(name=kind+'.png',mimeType='image/png',buffer=b64decode(drawing(p,kind)))
    p.locator('#uploadFiles').set_input_files(file('colored'))
    until(p,"()=>/black|colou?r/i.test(document.querySelector('#uploadStatus').innerText)")
    assert cards.count()==0

    with p.expect_file_chooser() as chooser:p.click('#dropZone')
    chooser.value.set_files(file('vertical'))
    cards.first.wait_for()
    vertical=cards.first.get_attribute('data-scene')
    p.locator('#dropZone').evaluate("""(target,data)=>{
      const t=new DataTransfer()
      const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
      t.items.add(new File([bytes],'horizontal.png',{type:'image/png'}))
      for(const type of ['dragenter','dragover','drop'])
        target.dispatchEvent(new DragEvent(type,{dataTransfer:t,bubbles:true,cancelable:true}))
    }""",drawing(p,'horizontal'))
    cards.nth(1).wait_for()
    assert cards.count()==2
    p.click('#cards [data-scene="'+vertical+'"]')
    ready(p)

def paint(p,pen):
    assert p.get_attribute('#lock','aria-pressed')=='true'
    stroke(p,LEFT,RIGHT,pen);wait_saved(p)
    assert pixel(p,LEFT)==RED and pixel(p,RIGHT)==WHITE
    painted=checksum(p)
    p.click('[data-tool=magic]')
    tap(p,LEFT);tap(p,RIGHT)
    assert p.inner_text('#magicCount')=='2 selected'
    p.click('#magicCancel');ready(p)
    assert checksum(p)==painted
    return painted

def reopen(p,painted,check_section):
    p.click('#back');ready(p,'#library')
    p.reload(wait_until='load');ready(p,'#library')
    if check_section:
        p.click('[data-tab=browse]');p.click(SECTION)
        assert p.inner_text('#libraryTitle')==NAME
        assert p.locator(CARDS).count()==2
    p.click('[data-tab=work]')
    p.click('#cards [data-work]');ready(p)
    assert checksum(p)==painted and p.get_attribute('#lock','aria-pressed')=='true'

def organize(p,painted):
    p.click('#back');ready(p,'#library')
    p.click('[data-tab=browse]')
    name_section(p,'#newSection','Sketches')
    target=p.get_attribute(SECTION+'[aria-pressed=true]','data-theme')
    p.click('[data-tab=browse]')
    p.click('[data-drawing][aria-label*="vertical"]')
    p.fill('#drawingName','Two windows')
    p.select_option('#moveTo',target)
    p.click('#saveDrawing')
    p.locator('#panel').wait_for(state='hidden')
    assert p.inner_text('#libraryTitle')=='Sketches'
    assert p.locator(CARDS).count()==1 and p.inner_text(CARDS+' h3')=='Two windows'
    p.click('[data-drawing]');p.click('.removeUpload');p.click('#removeUpload')
    p.locator('#panel').wait_for(state='hidden')
    assert p.locator(CARDS).count()==0
    p.click('#editSection');p.click('.removeUpload');p.click('#removeUpload')
    p.locator('#panel').wait_for(state='hidden')
    assert p.locator(SECTION).count()==1
    p.click('[data-tab=work]');p.click('#cards [data-work]');ready(p)
    assert checksum(p)==painted

def run(browser,name,backup):
    errors=[]
    with browser.new_context(**IPAD) as ctx:
        # Stop the actual server. Playwright's simulated offline mode also
        # disables reading local Blobs on WebKit, including in-memory files.
        with server() as url:
            p=library(ctx,url,errors)
        if name=='chromium':
            ctx.set_offline(True)
            until(p,'()=>!navigator.onLine')
        import_pages(p)
        painted=paint(p,ctx.new_cdp_session(p) if name=='chromium' else None)
        reopen(p,painted,True)
        organize(p,painted)
        assert backup_valid(export(p,'backup',backup))==painted
    # A new device has neither the original upload nor its section.
    with server() as url,browser.new_context(**IPAD) as ctx:
        p=library(ctx,url,errors)
        restore(p,backup)
        assert checksum(p)==painted
        reopen(p,painted,False)
    assert not any(errors),errors
    print(name,'offline upload, sections, picker, drop, color rejection, clipping, Magic Selector, reload, move, removal and backup passed',flush=True)

if __name__=='__main__':
    with sync_playwright() as pw,TemporaryDirectory(dir=WORK) as tmp:
        for name in ('chromium','webkit'):
            browser=launch(pw,name)
            try:run(browser,name,Path(tmp)/(name+'.backup'))
            finally:browser.close()
