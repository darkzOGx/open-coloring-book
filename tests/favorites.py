"""Our Collection, saved hearts, stylus boundaries and offline access."""
from functional import (IPAD, WORK, checksum, count_art, launch, open_book,
                        pixel, ready, server, stroke, sync_playwright, until, wait_saved)


def check(engine, name, url):
    ctx = engine.new_context(**{**IPAD, 'device_scale_factor': 1})
    errors = []
    try:
        page = open_book(ctx, url, errors)
        page.click('#back')
        ready(page, '#library')
        count_art(page, 53)
        assert page.locator('.libraryTop nav button').all_text_contents()[:2] == ['Browse', 'Our Collection']
        page.click('[data-tab=hearts]')
        assert page.locator('#libraryTitle').text_content() == 'Our Collection'
        drawings = page.locator('[data-scene^="FAV-"]')
        assert drawings.count() == 50
        assert page.locator('.favoriteHeading').count() == 5
        assert page.locator('.favoritePick .need').count() == 45
        for width, height in [(320, 650), (820, 1180), (1180, 820)]:
            page.set_viewport_size(dict(width=width, height=height))
            ready(page, '#library')
            assert page.locator('#library').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
            assert page.locator('.libraryTop nav').evaluate(
                'nav=>[nav,...nav.children].every(el=>el.scrollWidth<=el.clientWidth+1)')
            assert drawings.first.evaluate('e=>Math.abs(e.firstChild.clientWidth-e.firstChild.clientHeight)<3')
        page.evaluate('document.fonts.ready')
        until(page, """()=>Array.from(document.querySelectorAll('.proof img')).slice(0,4)
            .every(img=>img.complete && img.naturalWidth>0)""")
        page.screenshot(path=str(WORK / ('favorites-' + name + '.png')))
        for group in page.locator('.favoriteHeading').all_text_contents():
            page.click('[data-kind="' + group + '"]')
            assert drawings.count() == 10
        page.click('[data-kind=""]')
        page.fill('#search', 'One Tiny Step')
        assert drawings.count() == 1
        page.click('[data-heart="FAV-02"]')
        page.fill('#search', '')
        assert page.locator('.favoriteHeading').first.text_content() == 'Saved by you'
        assert drawings.count() == 50 and page.locator('[data-scene=FAV-02]').count() == 1
        page.click('[data-heart=FAV-02]')
        assert page.locator('.favoriteHeading').count() == 5 and drawings.count() == 50
        page.click('[data-tab=expert]')
        assert page.locator('[data-kind=Kaleidoscopes]').count() == 1
        page.click('[data-tab=hearts]')
        page.click('[data-scene=FAV-02]')
        ready(page)
        assert page.locator('#lock').get_attribute('aria-pressed') == 'true'
        original = checksum(page)
        session = ctx.new_cdp_session(page) if name == 'chromium' else None
        left, right = (.283, .283), (.486, .267)
        before, neighbor = pixel(page, left), pixel(page, right)
        stroke(page, left, right, session)
        wait_saved(page)
        assert pixel(page, left) != before and pixel(page, right) == neighbor
        page.click('#undo')
        wait_saved(page)
        assert original == checksum(page)
        page.click('#back')
        ready(page, '#library')
        page.click('[data-tab=offline]')
        pack = page.locator('.pack').filter(has_text='Our Collection')
        pack.locator('button').click()
        until(page, """()=>Array.from(document.querySelectorAll('.pack')).some(el=>
          el.querySelector('h3').textContent==='Our Collection' &&
          el.querySelector('small').textContent==='50 of 50 pages')""", timeout=70000)
        assert page.locator('[data-open-ready=hearts]').text_content() == 'Our Collection'
        page.click('[data-open-ready=hearts]')
        assert drawings.count() == 50
        ctx.set_offline(True)
        until(page, "()=>!navigator.onLine && document.querySelector('#offlineOnly').disabled")
        page.evaluate("""()=>document.querySelectorAll('[data-scene^="FAV-"] img')
          .forEach(img=>{img.loading='eager'})""")
        until(page, """()=>Array.from(document.querySelectorAll('[data-scene^="FAV-"] img'))
          .filter(img=>img.complete && img.naturalWidth===412).length===50""")
        assert drawings.evaluate_all("cards=>new Set(cards.map(c=>c.querySelector('img').src)).size") == 50
        page.click('[data-scene=FAV-50]')
        ready(page)
        assert page.locator('#title').text_content() == 'Home Before Dark'
        assert not any(errors), errors
        print(name, 'Our Collection, heart, umbrella stroke, undo and offline pack passed', flush=True)
    finally:
        ctx.close()


if __name__ == '__main__':
    with server() as url, sync_playwright() as pw:
        for name in ('chromium', 'webkit'):
            browser = launch(pw, name)
            try:
                check(browser, name, url)
            finally:
                browser.close()
