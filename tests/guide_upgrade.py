"""Verify a real tap-to-fill upgrade from the first Open Coloring Book Git revision."""
from contextlib import contextmanager
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from zipfile import ZipFile
import json
import subprocess

from functional import (IPAD, ROOT, WORK, TIMEOUT, WHITE, backup_valid, checksum, count_art, export,
                        open_book, pixel, ready, restore, stroke, sync_playwright, tap, until, wait_saved)

BASELINE = '65dca2f3f6410cb6059c3853bf5ed504d7b47cee'


def old_book(scratch):
    """Rebuild v1 without changing the working tree. Requires a full Git clone."""
    folder = scratch/'first'
    archive = scratch/'first.zip'
    with archive.open('wb') as output:
        subprocess.run(['git', 'archive', '--format=zip', '-0', BASELINE, '--', 'public', 'src',
                        'docs/scene-book.md', 'art/files.json', 'art/titles.json', 'art/paintbook.json',
                        'tools/build.mjs', 'LICENSE', 'ARTWORK.md'], cwd=ROOT, stdout=output, check=True)
    with ZipFile(archive) as files:
        files.extractall(folder)
    archive.unlink()
    # Backups store a pixel map and its digest. Its color/number key comes from the app.
    pages = json.loads((folder/'art/paintbook.json').read_bytes())
    expected = [{k: page[k] for k in ('id', 'sha', 'guide')} for page in pages]
    assert expected == json.loads((ROOT/'art/guide-v1.json').read_bytes())
    subprocess.run(['node', 'tools/build.mjs'], cwd=folder, check=True)
    return folder/'dist'


@contextmanager
def serving(dist):
    # Both builds need the same temporary origin for IndexedDB and the worker.
    class Handler(SimpleHTTPRequestHandler):
        def __init__(self, *args):
            super().__init__(*args, directory=str(server.release))

        def end_headers(self):
            self.send_header('Cache-Control', 'no-store')
            super().end_headers()

        def log_message(self, *args):
            pass

    with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server:
        server.release = dist
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield server, 'http://127.0.0.1:'+str(server.server_port)+'/'
        finally:
            server.shutdown()
            thread.join()


def verify_painting(p, path, expected, source_sha):
    # Compare the complete raw RGBA buffer, then check the editable export's
    # embedded original outlines against the corresponding release.
    assert checksum(p)==expected
    data = export(p, 'backup', path)
    assert backup_valid(data)==expected
    header = json.loads(data[4:4+int.from_bytes(data[:4], 'big')])
    assert header['scene']['sha']==source_sha


def works(p):
    return p.evaluate("""async () => Object.fromEntries(
        (await (await import('./storage.js')).listWorks()).map(w=>[w.uid,w.scene.sha]))""")


def fox(filename):
    return next(s for s in json.loads((ROOT/'art'/filename).read_bytes()) if s['id']=='CLR-001')


def center(cell, offset=0):
    _, x, y, radius = cell
    return ((x+.5)/1536, (y+.5+radius*offset)/1536)


def check_guide(p, scene, finished):
    cells = scene['guide']['cells']
    labels = p.locator('.guideNumbers span')
    assert labels.all_text_contents()==[str(c[0]) for c in cells]
    assert p.locator('.guideNumbers span:visible').count()==len(cells)-finished


def exercise(pw, scratch):
    old = old_book(scratch)
    first, latest = fox('guide-v1.json'), fox('paintbook.json')
    cells = first['guide']['cells']
    assert len(latest['guide']['cells'])>len(cells), 'Compile the new drawings before testing'
    backup = scratch/'before.ocb'
    errors = []

    def start(offline=False):
        return pw.chromium.launch_persistent_context(scratch/'profile', **IPAD, offline=offline)

    with serving(old) as (server, url), start() as ctx:
        p = open_book(ctx, url, errors)
        until(p, '!!navigator.serviceWorker.controller', timeout=TIMEOUT)
        count_art(p, 44)
        p.click('#back')
        ready(p, '#library')
        p.click('[data-tab=colors]')
        p.click('[data-scene=CLR-001]')
        ready(p)
        check_guide(p, first, 0)
        tap(p, center(cells[0]))
        wait_saved(p)
        assert pixel(p, center(cells[0], .5))==first['guide']['colors'][0]
        check_guide(p, first, 1)
        before = checksum(p)
        verify_painting(p, backup, before, first['sha'])
        original, = works(p)
        p.click('#back')
        ready(p, '#library')

        # The entire origin belongs to the app. Observe the new worker directly
        # so a second probe tab cannot keep the old worker alive.
        server.release = ROOT/'dist'
        with ctx.expect_event('serviceworker', timeout=TIMEOUT) as updated:
            p.evaluate('async()=>{const r=await navigator.serviceWorker.ready;await r.update()}')
        until(p, "async()=>(await navigator.serviceWorker.ready).waiting?.state==='installed'", timeout=TIMEOUT)
        p.close()
        assert updated.value.evaluate("""async timeout=>{
            const reg=self.registration, end=performance.now()+timeout
            while(reg.waiting || reg.active?.state!=='activated'){
                if(performance.now()>=end)return false
                await new Promise(resolve=>setTimeout(resolve,75))
            }
            return !!await caches.match(new URL('guide-history.js',reg.scope))
        }""", TIMEOUT), 'The updated offline book did not activate with its previous guides'

    # A fresh process with the server stopped must use the stored original art.
    with start(offline=True) as ctx:
        p = open_book(ctx, url, errors, '#library')
        assert not p.evaluate('navigator.onLine')
        p.click('#continue button')
        ready(p)
        check_guide(p, first, 1)
        assert checksum(p)==before
        assert p.locator('#size').is_visible()
        for tool in ['marker', 'pencil', 'wash', 'eraser']:
            assert p.locator(f'#tools [data-tool={tool}]').is_visible(), tool
        assert p.locator('#tools [data-tool=fill]').is_hidden()
        pressed = p.locator('#guideColors [data-number][aria-pressed=true]')
        assert pressed.count()==0
        point = center(cells[1])
        tap(p, point)
        assert pressed.count()==0 and checksum(p)==before
        pen = ctx.new_cdp_session(p)
        stroke(p, point, center(cells[1], -.5), pen)
        assert pressed.count()==0 and checksum(p)==before
        p.click('#guideColors [data-number="2"]')
        assert pressed.get_attribute('data-number')=='2'
        tap(p, point)
        tap(p, center(cells[2]))
        assert pressed.get_attribute('data-number')=='2' and checksum(p)==before
        stroke(p, center(cells[2]), center(cells[2], .5), pen)
        assert pressed.get_attribute('data-number')=='2' and checksum(p)==before
        stroke(p, point, center(cells[1], -.5), pen)
        wait_saved(p)
        assert pixel(p, point)==first['guide']['colors'][1]
        assert pixel(p, center(cells[1], .5))==WHITE
        check_guide(p, first, 1)
        edited = checksum(p)
        assert edited!=before

        p.click('#more')
        assert p.locator('#refresh').is_hidden()
        p.click('#again')
        ready(p)
        check_guide(p, latest, 0)
        assert pressed.count()==0
        new_cell = latest['guide']['cells'][0]
        p.click(f'#guideColors [data-number="{new_cell[0]}"]')
        stroke(p, center(new_cell), center(new_cell, .5), pen)
        wait_saved(p)
        versions = works(p)
        copy, = set(versions)-{original}
        assert versions=={original:first['sha'], copy:latest['sha']}
        p.click('#back')
        ready(p, '#library')
        p.click('[data-tab=work]')
        p.click(f'#cards [data-work="{original}"]')
        ready(p)
        check_guide(p, first, 1)
        assert checksum(p)==edited
        p.click('#back')
        ready(p, '#library')
        restore(p, backup)
        check_guide(p, first, 1)
        assert pressed.count()==0
        verify_painting(p, scratch/'restored.ocb', before, first['sha'])
        imported, = set(works(p))-set(versions)
        assert works(p)=={**versions, imported:first['sha']}
    assert not any(errors), errors
    print('Offline upgrade kept original pixels, enabled brushes, created a denser copy and restored the original backup.')


if __name__=='__main__':
    with TemporaryDirectory(dir=WORK) as scratch, sync_playwright() as pw:
        exercise(pw, Path(scratch))
