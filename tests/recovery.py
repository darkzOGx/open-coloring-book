"""Exercise save errors, old revisions and interrupted downloads in a disposable profile."""
from functional import server, sync_playwright, launch, IPAD, open_book, checksum, stroke, ready, wait_saved, count_art, LEFT, RIGHT, WORK, TIMEOUT, backup_valid, until
from browser import capture

def failed_writes(p):
    # Simulate a storage abort only inside this test profile.
    p.evaluate("""()=>{
        const put=IDBObjectStore.prototype.put
        window.failWrites=true
        IDBObjectStore.prototype.put=function(...args){
          const req=put.apply(this,args)
          if(this.name==='work'&&window.failWrites)queueMicrotask(()=>this.transaction.abort())
          return req
        }
    }""")
    stroke(p,LEFT,RIGHT)
    p.wait_for_selector('#saveState.error')
    stroke(p,(.38,.24),(.43,.29))
    before=checksum(p)
    p.click('#back')
    p.wait_for_selector('#safeCopy')
    assert p.locator('#editor').is_visible()
    with p.expect_download() as d:
        p.click('#safeCopy')
    path=WORK/'after-error.ocb'
    d.value.save_as(str(path))
    assert backup_valid(path.read_bytes())==before
    ready(p)
    p.evaluate('window.failWrites=false')
    p.click('#saveState')
    p.click('#retry')
    wait_saved(p)
    p.click('#back');ready(p,'#library')
    p.click('#continue button');ready(p)
    assert checksum(p)==before
    print('Aborted save, retained edits, safety copy and retry passed',flush=True)
    return before

def revision(p,ctx,url,before):
    # Replace only the in-memory catalog of the test window. An older work must
    # still load its original ink and region map from local storage.
    p.click('#back');ready(p,'#library')
    count_art(p,53)
    p.evaluate("""async()=>{
      const {findScene}=await import('./library.js')
      const page=findScene('FLR-01')
      window.revision={...page}
      page.sha='a'.repeat(64);page.bytes=100
    }""")
    ctx.set_offline(True)
    p.click('#continue button');ready(p)
    assert checksum(p)==before
    p.evaluate("""async()=>Object.assign((await import('./library.js')).findScene('FLR-01'),window.revision)""")
    ctx.set_offline(False)
    # Two independent windows editing a shared painting cannot silently overwrite each other.
    errors=[]
    p2=open_book(ctx,url,errors,'#library')
    p2.click('#continue button');ready(p2)
    stroke(p2,RIGHT,(.66,.41));wait_saved(p2)
    newer=checksum(p2)
    assert newer!=before
    stroke(p,(.41,.76),(.4,.732))
    p.wait_for_selector('#saveState.error')
    p.click('#saveState');p.click('#abandon');p.click('#leave');ready(p,'#library')
    p.click('#continue button');ready(p)
    assert checksum(p)==newer
    assert not any(errors),errors
    p2.close()
    print('Pinned old drawing and simultaneous edits passed',flush=True)

def downloads(p,ctx):
    p.click('#back');ready(p,'#library')
    p.click('[data-tab=offline]')
    p.wait_for_selector('[data-download-all]')
    p.evaluate("""()=>{
        const real=window.fetch.bind(window)
        window.broken=true
        window.fetch=async(path,opts)=>{
          if(window.broken&&String(path).includes('FLR-04-')&&String(path).endsWith('.bin'))return new Response('incomplete')
          return real(path,opts)
        }
    }""")
    p.click('[data-pack="0"]')
    until(p,"document.querySelector('#note').textContent.includes('paused')")
    assert p.evaluate("""async()=>{const l=await import('./library.js')
        return !l.available.has(l.findScene('FLR-04').sha)}""")
    p.evaluate("window.broken=false")
    p.click('[data-pack="0"]')
    until(p,"""document.querySelector('[data-pack="0"]').textContent==='Ready'""",timeout=TIMEOUT)
    p.click('[data-open-ready]')
    assert p.locator('.card').count()==77
    p.fill('#search','hibiscus')
    assert p.locator('[data-scene=FLR-01]').count()==1
    p.fill('#search','')
    assert p.locator('.card').count()==77
    p.click('[data-tab=offline]')
    p.click('[data-download-all]')
    p.click('[data-stop-download]')
    p.wait_for_selector('[data-download-all]')
    p.click('[data-download-all]')
    until(p,"document.querySelector('.offlineInfo strong').textContent.startsWith('1033 of 1033')",timeout=240000)
    p.wait_for_selector('[data-stop-download]',state='hidden')
    assert p.locator('[data-pack]:disabled').count()==13
    capture(p,'all-offline')
    ctx.set_offline(True)
    p.reload();ready(p,'#library')
    assert p.locator('.card').count()==533
    p.click('[data-tab=hearts]')
    assert p.locator('[data-scene^="FAV-"]').count()==350
    p.click('[data-tab=expert]')
    assert p.locator('.card').count()==50
    p.click('[data-tab=colors]')
    assert p.locator('.card').count()==100
    p.click('[data-scene=CLR-100]');ready(p)
    assert p.locator('#guideColors button').count()==12
    p.click('#back');ready(p,'#library');p.click('[data-tab=browse]')
    p.locator('#library').evaluate("s=>s.scrollTop=s.scrollHeight")
    offset=p.locator('#library').evaluate("s=>s.scrollTop")
    assert offset>1000 and p.locator('[data-tab=work]').bounding_box()['y']>=0
    # Use the actual last card. Clicking an offscreen card scrolls it into view
    # before the library can record the position.
    assert p.locator('.card:last-child [data-scene]').get_attribute('data-scene')=='SUB-40'
    p.click('[data-scene=SUB-40]');ready(p)
    print('Corrupt response rejected, partial resume and all 1033 downloads passed',flush=True)
    assert p.locator('#title').text_content()=='Winter Windows'
    stroke(p,(.06,.15),(.87,.18))
    wait_saved(p)
    p.click('#back');ready(p,'#library')
    assert abs(p.locator('#library').evaluate("s=>s.scrollTop")-offset)<2
    p.click('[data-tab=browse]')
    assert p.locator('#library').evaluate("s=>s.scrollTop")==0
    print('Deep scroll, reopen at the same offset and return to top passed')

if __name__=='__main__':
    with server() as url,sync_playwright() as pw:
        browser=launch(pw,'chromium')
        errors=[]
        try:
            ctx=browser.new_context(**IPAD)
            p=open_book(ctx,url,errors)
            before=failed_writes(p)
            revision(p,ctx,url,before)
            downloads(p,ctx)
            assert not any(errors),errors
        finally:
            browser.close()
