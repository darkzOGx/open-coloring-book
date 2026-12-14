"""Exercise a local production build on a temporary loopback port."""
import os, subprocess
from pathlib import Path
from contextlib import contextmanager
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
WORK=ROOT/'work'
WORK.mkdir(exist_ok=True)

@contextmanager
def server():
    if not (ROOT/'dist/index.html').is_file():
        raise RuntimeError('Run npm run build before the browser tests.')
    with subprocess.Popen(['node','tools/dev.mjs'],cwd=ROOT,env={**os.environ,'PORT':'0'},
                          stdout=subprocess.PIPE,text=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0)) as p:
        try:
            url=p.stdout.readline().strip()
            if not url.startswith('http://127.0.0.1:') or not url.endswith('/') or url.endswith(':0/'):
                raise RuntimeError('Local server did not start at the expected URL')
            yield url
        finally:
            p.terminate()
            try:p.wait(timeout=8)
            except subprocess.TimeoutExpired:p.kill()

def launch(pw,name):
    engine=getattr(pw,name)
    opts={}
    if name=='webkit' and not Path(engine.executable_path).is_file():
        exe=os.environ.get('WEBKIT_EXECUTABLE')
        if not exe and os.name=='nt':
            exe=next(Path(os.environ['LOCALAPPDATA']).glob('ms-playwright/webkit-*/Playwright.exe'),None)
        if exe: opts['executable_path']=str(exe)
    return engine.launch(**opts)
def describe(page):
    return page.evaluate("""()=>({
    view:[innerWidth,innerHeight],visible:document.querySelector('main:not([hidden])')?.id,title:document.title,
    offline:!!navigator.serviceWorker?.controller, decompress:typeof DecompressionStream,
    note:document.querySelector('#note').innerText, greeting:document.querySelector('#busy span').innerText})""")
def watch(page):
    errors=[]
    logged=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def log(m):
        if m.type not in ('error','warning') or m.text in logged or len(logged)>5:return
        logged.append(m.text)
        if 'willReadFrequently' not in m.text:print(m.type,m.text[:200])
    page.on('console',log)
    page.set_default_timeout(9000)
    return errors
def capture(page,name):
    page.evaluate('document.fonts.ready');page.wait_for_timeout(260)
    page.screenshot(path=str(WORK/(name+'.png')))
if __name__=='__main__':
    with server() as url, sync_playwright() as pw:
        for name in ('chromium','webkit'):
            browser=launch(pw,name)
            page=browser.new_page(viewport={'width':1180,'height':820},device_scale_factor=1,has_touch=True,is_mobile=True)
            errors=watch(page)
            page.goto(url,wait_until='load')
            page.wait_for_timeout(850)
            print(name,describe(page),errors,flush=True)
            capture(page,name+'-studio')
            if page.locator('#editor').is_visible():
                for label,w,h in [('portrait',820,1180),('phone',390,844),('compact',852,393),('desktop',1440,900)]:
                    page.set_viewport_size({'width':w,'height':h})
                    capture(page,name+'-'+label)
                page.locator('#back').click()
                page.locator('.card').first.wait_for()
                capture(page,name+'-library')
                page.set_viewport_size({'width':390,'height':844})
                capture(page,name+'-library-phone')
                print('Library',describe(page),errors,flush=True)
            browser.close()
