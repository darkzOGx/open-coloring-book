"""A new build arrives while one tab is browsing and another is mid-stroke."""
import re
from hashlib import sha256
from pathlib import Path
from shutil import copytree
from tempfile import TemporaryDirectory

from functional import (IPAD, LEFT, RIGHT, ROOT, TIMEOUT, checksum, count_art, launch,
                        open_book, ready, stroke, sync_playwright, until, wait_saved)
from guide_upgrade import serving


def previous_release(scratch):
    # Give a temporary copy of this build a distinct HTML marker and matching
    # worker manifest. The unmodified dist is the upgrade under test.
    old = copytree(ROOT/'dist', scratch/'previous')
    index, worker = old/'index.html', old/'sw.js'
    html = index.read_bytes()
    release = re.search(rb'data-release="([a-f0-9]{16})"', html)[1]
    previous = b'0000000000000000'
    prior = html.replace(release, previous)
    current_hash = sha256(html).hexdigest().encode()
    prior_hash = sha256(prior).hexdigest().encode()
    manifest = worker.read_bytes()
    assert release in manifest and current_hash in manifest
    index.write_bytes(prior)
    worker.write_bytes(manifest.replace(release, previous).replace(current_hash, prior_hash))
    return old, 'html[data-release="' + release.decode() + '"]'


def check(browser, name, old, updated):
    with serving(old) as (server, url), browser.new_context(**{**IPAD, 'device_scale_factor': 1}) as ctx:
        errors = []
        loads = []
        ctx.on('page', lambda tab: tab.on('load', lambda: loads.append(tab)))
        library = open_book(ctx, url, errors)
        until(library, '!!navigator.serviceWorker.controller', timeout=TIMEOUT)
        count_art(library, 53)
        library.click('#back')
        ready(library, '#library')
        library.click('[data-tab=hearts]')
        library.fill('#search', 'One Tiny Step')
        library.locator('#search').blur()
        editor = open_book(ctx, url, errors)
        before = checksum(editor)
        assert loads.count(library) == loads.count(editor) == 1
        library.click('#whatsNew')
        assert library.locator('#panelTitle').inner_text() == 'New in version 2.1'
        assert library.locator('#whatsNew').is_hidden()
        library.click('#panel header [data-close]')
        until(editor, "document.querySelector('#whatsNew').hidden")

        def publish():
            server.release = ROOT/'dist'
            library.evaluate("window.dispatchEvent(new Event('online'))")
            library.locator(updated).wait_for(timeout=TIMEOUT)
            ready(library, '#library')
            assert library.locator('#whatsNew').is_hidden()
            assert library.locator('[data-tab=hearts]').get_attribute('aria-pressed') == 'true'
            assert library.input_value('#search') == 'One Tiny Step'
            assert library.locator('[data-scene] h3').all_text_contents() == ['One Tiny Step']
            assert not editor.locator(updated).count() and loads.count(editor) == 1

        pen = ctx.new_cdp_session(editor) if name == 'chromium' else None
        stroke(editor, LEFT, RIGHT, pen, inside=publish)
        wait_saved(editor)
        saved = checksum(editor)
        assert saved != before and loads.count(editor) == 1

        editor.click('#back')
        editor.locator(updated).wait_for(timeout=TIMEOUT)
        ready(editor, '#library')
        assert editor.locator('#whatsNew').is_hidden()
        editor.click('[data-tab=work]')
        # Stop the origin. WebKit's simulated offline mode can cancel even
        # requests that the installed service worker would serve from cache.
        server.shutdown()
        server.server_close()
        editor.click('#cards [data-work]')
        ready(editor)
        assert checksum(editor) == saved
        assert loads.count(library) == loads.count(editor) == 2
        assert not any(errors), errors
        print(name, 'updated both tabs once, retaining Library search and the ongoing stroke', flush=True)


if __name__ == '__main__':
    with TemporaryDirectory() as folder, sync_playwright() as pw:
        old, updated = previous_release(Path(folder))
        for name in ('chromium', 'webkit'):
            browser = launch(pw, name)
            try:
                check(browser, name, old, updated)
            finally:
                browser.close()
