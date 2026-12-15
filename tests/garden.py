"""End-to-end animal book, farm composition, postcard and replay workflow."""
from functional import (server,sync_playwright,launch,IPAD,open_book,ready,count_art,
                        wait_saved,tap,stroke,until,checksum,WORK,RED,WHITE,pixel)
import struct
import os

def shot(p,file):
    p.mouse.move(6,20)
    p.evaluate("document.fonts.ready")
    p.wait_for_timeout(400)
    p.screenshot(path=str(WORK/(file+'.png')),scale='css')

def farm_ready(p):
    until(p,"() => !!document.querySelector('#postcard:enabled')",timeout=20000)
    assert p.locator('#adventures h2').inner_text()=='The Meadow'
    assert p.locator('.spot canvas').count()==9
    assert p.evaluate("""()=>[...document.querySelectorAll('.spot canvas')].every(c=>{
      const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data
      let area=0;for(let i=3;i<data.length;i+=4)if(data[i]>127)area++
      return area>20000&&area<c.width*c.height*.8&&data[3]===0
    })""")

def copy_pixel(p):
    return p.locator('.spot[data-animal=FRM-09] canvas').evaluate("""c=>{
      const v=c.getContext('2d').getImageData(360,378,1,1).data
      return '#'+[...v.slice(0,3)].map(v=>v.toString(16).padStart(2,'0')).join('')
    }""")

def has_signature(p):
    return p.locator('.postcard canvas').evaluate("""c=>{
      const data=c.getContext('2d').getImageData(668,1451,550,119).data
      for(let i=0;i<data.length;i+=4)if(data[i+1]<200)return true
      return false
    }""")

def replay(p):
    p.click('#share');p.click('#replay')
    until(p,"()=>document.querySelector('.film img')?.naturalWidth===512")
    seek=p.locator('.film input')
    assert int(seek.get_attribute('max'))>=3
    seek.evaluate("s=>{s.value=0;s.dispatchEvent(new Event('input'))}")
    first=p.locator('.film img').get_attribute('src')
    seek.evaluate("s=>{s.value=s.max;s.dispatchEvent(new Event('input'))}")
    assert first!=p.locator('.film img').get_attribute('src')
    p.click('#panel header button[data-close]')
    ready(p)

def check(name,b,url):
    errors=[]
    ctx=b.new_context(**IPAD)
    p=open_book(ctx,url,errors)
    count_art(p,48)
    p.click('#back');ready(p,'#library')
    assert p.locator('.card').count()==533
    p.click('[data-theme="Animals"]')
    assert p.locator('.card').count()==200
    groups=p.locator('[data-family]')
    for i,n in enumerate([200,30,25,25,25,20,20,20,15,10,10]):
        groups.nth(i).click()
        assert p.locator('.card').count()==n
    groups.first.click()
    p.fill('#search','red panda')
    assert p.locator('[data-scene=CUB-20]').count()==1
    p.fill('#search','')
    p.wait_for_timeout(800)
    shot(p,name+'-animals')
    p.click('[data-theme="Little Adventures"]')
    farm_ready(p)
    assert p.locator('#cards [data-scene^="TRP-"]').count()==4
    assert copy_pixel(p)==WHITE
    for w,h in [(768,1024),(320,568),(390,844),(1180,820)]:
        p.set_viewport_size(dict(width=w,height=h))
        ready(p,'#library')
        assert p.locator('#library').evaluate('s=>s.scrollWidth<=s.clientWidth+1')
        if w in (768,1180):shot(p,name+'-farm-'+str(w))
    p.click('.spot[data-animal=FRM-09]');ready(p)
    assert p.locator('#title').text_content()=='The Little Donkey'
    p.click('[data-tool=fill]')
    tap(p,(.56,.59));wait_saved(p)
    assert pixel(p,(.56,.59))==RED
    assert pixel(p,(.88,.15))==WHITE
    p.click('[data-tool=marker]')
    p.click('#swatches button:nth-child(3)')
    stroke(p,(.56,.5),(.60,.51));wait_saved(p)
    stroke(p,(.56,.55),(.61,.55));wait_saved(p)
    final=checksum(p)
    replay(p)
    assert checksum(p)==final
    p.click('#back');ready(p,'#library')
    farm_ready(p)
    assert copy_pixel(p)==RED
    p.click('#postcard')
    for w,h in [(320,568),(390,844),(1180,820)]:
        p.set_viewport_size(dict(width=w,height=h))
        ready(p,'#panel.printFarm')
        preview=p.locator('.postcard canvas').bounding_box()
        signature=p.locator('.byline input').bounding_box()
        save=p.locator('#saveFarm').bounding_box()
        assert preview['y']+preview['height']<=signature['y'],(w,h,preview,signature)
        assert signature['y']+signature['height']<=save['y'],(w,h,signature,save)
        assert p.locator('#panel').evaluate('d=>d.scrollWidth<=d.clientWidth+1')
    assert p.locator('.byline input').input_value()==''
    assert not has_signature(p)
    p.fill('.byline input','Color Club')
    assert has_signature(p)
    with p.expect_download() as d:p.click('#saveFarm')
    out=WORK/(name+'-postcard.png')
    d.value.save_as(str(out))
    assert struct.unpack('>II',out.read_bytes()[16:24])==(1218,1570)
    p.reload()
    ready(p,'#library')
    p.click('[data-theme="Little Adventures"]')
    farm_ready(p)
    assert copy_pixel(p)==RED
    p.click('#postcard')
    assert p.locator('.byline input').input_value()=='' and not has_signature(p)
    p.click('#panel header button[data-close]')
    p.click('.companion[data-animal=FRM-09]');ready(p)
    assert checksum(p)==final
    replay(p)
    assert not any(errors),errors
    ctx.close()
    print(name,'200 animals, ten filters, nine friends, painted meadow, postcard and persistent replay passed',flush=True)

if __name__=='__main__':
    with server() as url,sync_playwright() as pw:
        for name in os.environ.get('ENGINES','chromium webkit').split():
            b=launch(pw,name)
            try:check(name,b,url)
            finally:b.close()
