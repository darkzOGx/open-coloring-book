"""Exercise Living Paintings, animated characters and loop downloads in fresh profiles."""
from base64 import b64encode
from functional import (IPAD, LEFT, RIGHT, WHITE, RED, WORK, TIMEOUT, checksum, export, launch, open_book,
                        pixel, ready, restore, server, stroke, sync_playwright, until, wait_saved)
from version14 import select_file

CLOSE='#panel header [data-close]'
STAGE='#motionCanvas'

def clip(p,name):
    with p.expect_download(timeout=65000) as result:p.click('#saveMotion')
    item=result.value
    assert item.suggested_filename.endswith(('.mp4','.webm'))
    path=WORK/(name+'.'+item.suggested_filename.split('.')[-1])
    item.save_as(path)
    assert not item.failure() and path.stat().st_size>12000
    assert p.is_enabled('#saveMotion') and p.is_hidden('.motionProgress')
    return path

def frame(p):
    return p.eval_on_selector(STAGE,"""async canvas=>{
        const c=canvas.getContext('2d')
        const pixels=c.getImageData(0,0,canvas.width,canvas.height).data
        return [...new Uint32Array(await crypto.subtle.digest('SHA-256',pixels))]
    }""")

def at(p,x,y):
    r=p.locator(STAGE).bounding_box()
    p.mouse.click(r['x']+r['width']*x,r['y']+r['height']*y)

def layout(p):
    assert p.locator('#panel').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
    assert p.locator(STAGE).evaluate("""el=>{
        const b=el.getBoundingClientRect()
        return b.width>180 && Math.abs(b.width/b.height-el.width/el.height)<.02
    }""")

def run(browser,name,url):
    errors=[]
    with browser.new_context(**IPAD,reduced_motion='reduce') as ctx:
        p=open_book(ctx,url,errors)
        pen=ctx.new_cdp_session(p) if name=='chromium' else None
        stroke(p,LEFT,RIGHT,pen);wait_saved(p)
        assert pixel(p,LEFT)==RED and pixel(p,RIGHT)==WHITE
        raw=checksum(p)
        png=export(p,'png',WORK/(name+'-before.png'))
        p.click('#share');p.click('#living')
        assert p.inner_text('#playMotion')=='Play'
        layout(p)
        for key in ['butterflies','fireflies','waves','rain','stars']:
            p.click('[data-motion='+key+']')
            first=frame(p)
            assert frame(p)==first
            at(p,.78,.2)
            placed=frame(p)
            assert placed!=first,key
            p.click('#playMotion');p.wait_for_timeout(230);p.click('#playMotion')
            assert frame(p)!=placed,key
        # Masking the left shape must leave a neighboring white petal clean.
        def rgb(point):
            return p.eval_on_selector(STAGE,"""(el,[x,y])=>[...el.getContext('2d')
                .getImageData(Math.floor(x*el.width),Math.floor(y*el.height),1,1).data].slice(0,3)""",list(point))
        at(p,.5,.85)
        p.click('#motionShapes');at(p,*LEFT)
        assert '1 selected' in p.inner_text('#motionHint')
        assert min(rgb(RIGHT))>245
        at(p,*RIGHT)
        assert '2 selected' in p.inner_text('#motionHint') and min(rgb(RIGHT))<234
        at(p,*RIGHT)
        assert min(rgb(RIGHT))>245
        p.click('#motionShapes');at(p,.78,.2)
        p.eval_on_selector('#saveMotion',"b=>{b.click();document.querySelector('#cancelMotion').click()}")
        until(p,"document.querySelector('#motionStatus').textContent==='Canceled.'")
        art=clip(p,name+'-living')
        p.click(CLOSE)
        assert checksum(p)==raw and export(p,'png',WORK/(name+'-after.png'))==png
        p.click('#share');p.click('#living');p.click('#motionShapes');at(p,*LEFT);p.click(CLOSE)
        single=WORK/(name+'-living.backup')
        export(p,'backup',single)
        p.click('#back');ready(p,'#library')
        restore(p,single)
        assert checksum(p)==raw
        p.click('#share');p.click('#living')
        assert '1 selected' in p.inner_text('#motionHint')
        assert p.get_attribute('[data-motion=stars]','aria-pressed')=='true'
        p.click(CLOSE);p.click('#back');ready(p,'#library')
        print(name,'five effects, positioning, reduced motion, cancel, still image and backup passed',flush=True)
        p.click('#worlds')
        for key in ['garden','sky','reef']:
            p.click('[data-world='+key+']');p.wait_for_selector(STAGE)
            assert p.locator('[data-actor]').count()==3
            layout(p)
            before=frame(p)
            p.click('#playMotion');at(p,.7,.88);p.wait_for_timeout(260);p.click('#playMotion')
            assert frame(p)!=before
        at(p,.205,.46);ready(p)
        assert p.inner_text('#title')=='Clownfish'
        p.click('#heart')
        p.click('#layers');p.click('#addLayer');p.click('#layerDone')
        p.click('#custom');p.fill('#code','#e600cf');p.click('#use')
        p.locator('#size').evaluate("s=>{s.value=95;s.dispatchEvent(new Event('input'))}")
        point=(.397,.449)
        stroke(p,point,(.95,.44),pen);wait_saved(p)
        assert pixel(p,point)=='#e600cf' and pixel(p,(.95,.44))==WHITE
        fish=checksum(p)
        p.click('#back');p.wait_for_selector(STAGE)
        assert p.get_attribute('[data-world=reef]','aria-pressed')=='true'
        assert 'Continue' in p.inner_text('[data-actor="LIV-04"]')
        # Distinctive magenta on the saved top layer, inside the real fish.
        assert p.eval_on_selector(STAGE,"""canvas=>{
            const d=canvas.getContext('2d').getImageData(130,240,60,50).data
            let n=0
            for(let i=0;i<d.length;i+=4)if(d[i]>188&&d[i+1]<35&&d[i+2]>165)n++
            return n>35
        }""")
        reef=clip(p,name+'-world')
        p.click('[data-actor="LIV-04"]');ready(p)
        assert checksum(p)==fish
        p.click('#share');p.click('#seeWorld');p.wait_for_selector(STAGE)
        p.click(CLOSE);p.click('[data-tab=hearts]')
        assert p.is_visible('[data-scene="LIV-04"]')
        p.click('#librarySettings');p.click('#book')
        with p.expect_download(timeout=TIMEOUT) as result:p.click('#saveBook')
        book=WORK/(name+'-worlds.book')
        result.value.save_as(book)
        print(name,'all worlds, stylus boundaries, moving layer pixels, favorites and book export passed',flush=True)
    with browser.new_context(**IPAD) as ctx:
        p=open_book(ctx,url,errors)
        select_file(p,book);p.click('#restoreBook');ready(p,'#library')
        p.click('#worlds');p.click('[data-world=reef]');p.click('[data-actor="LIV-04"]')
        ready(p)
        assert checksum(p)==fish
        p.click('#back');p.wait_for_selector(STAGE);p.click(CLOSE)
        p.click('[data-tab=work]')
        p.locator('.card [data-work]').nth(1).click();ready(p)
        p.click('#share');p.click('#living')
        assert '1 selected' in p.inner_text('#motionHint')
        assert p.get_attribute('[data-motion=stars]','aria-pressed')=='true'
        assert p.inner_text('#playMotion')=='Pause'
        assert not any(errors),errors
        print(name,'new profile recovered the layered fish and Living Painting settings',flush=True)
    return art,reef

def decode(browser,path,world):
    # Decode both formats in Chromium, including files made on WebKit builds
    # without a local WebM player.
    with browser.new_context() as ctx:
        result=ctx.new_page().evaluate("""async ([bytes,type,world])=>{
            const v=document.createElement('video')
            v.muted=true
            const ready=new Promise((ok,fail)=>{v.onloadeddata=ok;v.onerror=()=>fail(Error('Invalid movie'))})
            v.src=URL.createObjectURL(new Blob([Uint8Array.from(atob(bytes),c=>c.charCodeAt(0))],{type}))
            await ready
            const canvas=document.createElement('canvas'),c=canvas.getContext('2d',{willReadFrequently:true})
            canvas.width=v.videoWidth;canvas.height=v.videoHeight
            async function sample(time){
                await new Promise(resolve=>{v.onseeked=resolve;v.currentTime=time})
                c.drawImage(v,0,0)
                return c.getImageData(0,0,canvas.width,canvas.height).data
            }
            const a=await sample(.05),b=await sample(1.55)
            let color=0,change=0
            for(let i=0;i<a.length;i+=4){
                const x=(i/4)%canvas.width,y=Math.floor(i/4/canvas.width)
                if(Math.abs(a[i]-b[i])>30)change++
                if(world?x<250&&y>200&&y<330&&a[i]>160&&a[i+1]<85&&a[i+2]>145:
                    x>170&&x<196&&y>273&&y<303&&a[i]>185&&a[i+1]<120&&a[i+2]<140)color++
            }
            return [v.duration,canvas.width,canvas.height,change,color]
        }""",[b64encode(path.read_bytes()).decode(),'video/'+path.suffix[1:],world])
        duration,w,h,change,color=result
        assert 5.8<duration<6.2 and (w,h)==(960,600 if world else 720),result
        assert change>50 and color>15,result
        print(path.name,'decoded motion and original brush color',result,flush=True)

if __name__=='__main__':
    with server() as url,sync_playwright() as pw:
        chrome=launch(pw,'chromium')
        try:
            for name in ('chromium','webkit'):
                browser=chrome if name=='chromium' else launch(pw,name)
                try:
                    for i,path in enumerate(run(browser,name,url)):decode(chrome,path,i==1)
                finally:
                    if browser!=chrome:browser.close()
        finally:chrome.close()
