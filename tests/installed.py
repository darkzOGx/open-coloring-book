"""Use a completely closed browser process and its on-disk app cache."""
from functional import (server, sync_playwright, open_book, IPAD, until, count_art, WORK, LEFT,
                        RIGHT, stroke, wait_saved, ready, checksum, TIMEOUT)
from tempfile import TemporaryDirectory
import json
from urllib.parse import urljoin

with server() as url,sync_playwright() as pw,TemporaryDirectory(dir=WORK) as profile:
    expected_scope=url
    errors=[]
    def start(offline=False):
        return pw.chromium.launch_persistent_context(profile,**IPAD,offline=offline)
    ctx=start()
    try:
        p=open_book(ctx,url,errors)
        until(p,'!!navigator.serviceWorker.controller',timeout=TIMEOUT)
        count_art(p,44)
        session=ctx.new_cdp_session(p)
        response=session.send('Page.getAppManifest')
        assert not response.get('errors'),response.get('errors')
        manifest=json.loads(response['data'])
        assert urljoin(response['url'],manifest['id'])==expected_scope
        assert urljoin(response['url'],manifest['start_url'])==expected_scope
        assert urljoin(response['url'],manifest['scope'])==expected_scope
        assert manifest['name']=='Open Coloring Book'
        assert manifest['display']=='standalone'
        print('Recognized app manifest and launch URL',flush=True)
        icons=p.evaluate("""async()=>Promise.all([...document.querySelectorAll('link[rel=apple-touch-icon]')].map(async link=>{
           const img=new Image();img.src=link.href;await img.decode()
           return [link.sizes.value,img.naturalWidth,img.naturalHeight]
        }))""")
        assert icons==[[f'{n}x{n}',n,n] for n in (120,152,167,180)],icons
        print('Home Screen icons',icons,flush=True)
        stroke(p,LEFT,RIGHT,session);wait_saved(p)
        assert p.evaluate("async()=> (await indexedDB.databases()).map(db=>db.name)")==['Open Coloring Book']
        assert p.evaluate("()=> Object.keys(localStorage).every(key=>key.startsWith('ocb.'))")
        caches=p.evaluate("async()=>await caches.keys()")
        assert any(key.startswith('ocb:'+url+':') for key in caches),caches
        initial=checksum(p)
        p.click('#back');ready(p,'#library')
    finally:ctx.close()
    ctx=start(True)
    try:
        p=open_book(ctx,expected_scope,errors,'#library')
        assert not p.evaluate('navigator.onLine')
        assert p.locator('.card').count()==40
        p.click('[data-tab=colors]')
        assert p.locator('.card').count()==4
        p.click('[data-tab=browse]')
        p.click('#continue button');ready(p)
        assert checksum(p)==initial
        p.click('#back');ready(p,'#library')
        p.click('[data-scene=PLT-03]');ready(p)
        assert p.locator('#title').text_content()=='String of Pearls'
        print('Cold launch in a new browser process with networking disabled passed')
        assert not any(errors),errors
    finally:ctx.close()
