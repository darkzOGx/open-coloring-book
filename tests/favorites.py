"""Our Collection, saved hearts, stylus boundaries and offline access."""
from functional import (IPAD, WORK, checksum, count_art, launch, open_book,
                        pixel, ready, server, stroke, sync_playwright, until, wait_saved)

TOTAL = 350


def check_stroke(page, session, start, outside):
    assert page.locator('#lock').get_attribute('aria-pressed') == 'true'
    original = checksum(page)
    before, neighbor = pixel(page, start), pixel(page, outside)
    stroke(page, start, outside, session)
    wait_saved(page)
    assert pixel(page, start) != before and pixel(page, outside) == neighbor
    page.click('#undo')
    wait_saved(page)
    assert original == checksum(page)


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
        assert drawings.count() == TOTAL
        assert page.locator('.favoriteHeading').count() == 5
        assert page.locator('.favoritePick .need').count() == TOTAL - 5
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
        groups = page.locator('.favoriteHeading').all_text_contents()
        for group in groups:
            page.click('[data-kind="' + group + '"]')
            assert drawings.count() == TOTAL // len(groups)
        page.click('[data-kind=""]')
        page.fill('#search', 'One Tiny Step')
        assert drawings.count() == 1
        page.click('[data-heart="FAV-02"]')
        page.fill('#search', '')
        assert page.locator('.favoriteHeading').first.text_content() == 'Saved by you'
        assert drawings.count() == TOTAL and page.locator('[data-scene=FAV-02]').count() == 1
        page.click('[data-heart=FAV-02]')
        assert page.locator('.favoriteHeading').count() == 5 and drawings.count() == TOTAL
        page.click('[data-tab=expert]')
        assert page.locator('[data-kind=Kaleidoscopes]').count() == 1
        page.click('[data-tab=hearts]')
        page.click('[data-scene=FAV-02]')
        ready(page)
        session = ctx.new_cdp_session(page) if name == 'chromium' else None
        check_stroke(page, session, (.283, .283), (.486, .267))  # Umbrella panels
        page.click('#back')
        ready(page, '#library')
        page.click('[data-tab=offline]')
        pack = page.locator('.pack').filter(has_text='Our Collection')
        pack.locator('button').click()
        until(page, """total=>Array.from(document.querySelectorAll('.pack')).some(el=>
          el.querySelector('h3').textContent==='Our Collection' &&
          el.querySelector('small').textContent===total+' of '+total+' pages')""", TOTAL, timeout=180000)
        page.locator('[data-stop-download]').wait_for(state='hidden')
        assert page.locator('[data-open-ready=hearts]').text_content() == 'Our Collection'
        page.click('[data-open-ready=hearts]')
        assert drawings.count() == TOTAL
        ctx.set_offline(True)
        until(page, "()=>!navigator.onLine && document.querySelector('#offlineOnly').disabled")
        # Exercise every cached preview without decoding 350 images at once.
        for group in groups:
            page.click('[data-kind="' + group + '"]')
            assert drawings.count() == TOTAL // len(groups)
            drawings.locator('img').evaluate_all("images=>images.forEach(i=>i.loading='eager')")
            until(page, """()=>Array.from(document.querySelectorAll('[data-scene^="FAV-"] img'))
              .every(img=>img.complete && img.naturalWidth===412)""")
            assert drawings.evaluate_all("cards=>new Set(cards.map(c=>c.querySelector('img').src)).size") == drawings.count()
        page.click('[data-kind=""]')
        page.fill('#search', 'Biscuit Inspector')
        assert drawings.count() == 1
        page.click('[data-scene=FAV-51]')
        ready(page)
        check_stroke(page, session, (.56, .5), (.67, .5))  # Biscuit and kitchen wall
        page.click('#back')
        ready(page, '#library')
        page.fill('#search', '')
        last = page.locator('[data-scene=FAV-350]')
        title = last.locator('h3').text_content()
        last.click()
        ready(page)
        assert page.locator('#title').text_content() == title
        page.click('#back')
        ready(page, '#library')
        page.click('[data-scene=FAV-50]')
        ready(page)
        assert page.locator('#title').text_content() == 'Home Before Dark'
        assert not any(errors), errors
        print(name, 'Our Collection, heart, umbrella and biscuit strokes, undo and offline pack passed', flush=True)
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
