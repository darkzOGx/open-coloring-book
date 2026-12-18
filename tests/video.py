"""Download real time-lapses and check their first and final frames with Chromium."""
from base64 import b64encode
from functional import (IPAD, LEFT, RIGHT, WORK, checksum, launch, open_book, ready, server,
                        sync_playwright, tap, until, wait_saved)

def decode(browser,path,frames):
    # A blank page keeps the video decoder separate from the painting app.
    with browser.new_context() as ctx:
        page=ctx.new_page()
        result=page.evaluate("""async ([data,type,x,y])=>{
            const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
            const v=document.createElement('video')
            v.muted=true
            v.src=URL.createObjectURL(new Blob([bytes],{type}))
            const canvas=document.createElement('canvas'),c=canvas.getContext('2d',{willReadFrequently:true})
            function next(event){
                return new Promise((resolve,reject)=>{
                    const timer=setTimeout(()=>reject(Error('No '+event)),8000)
                    v.onerror=()=>reject(Error(v.error.message))
                    v['on'+event]=()=>{clearTimeout(timer);resolve()}
                })
            }
            await next('loadeddata')
            canvas.width=v.videoWidth;canvas.height=v.videoHeight
            function sample(){
                c.drawImage(v,0,0)
                return [...c.getImageData(Math.floor(x*canvas.width),Math.floor(y*canvas.height),1,1).data]
            }
            async function at(time){
                const complete=next('seeked')
                v.currentTime=time
                await complete
                return sample()
            }
            return [v.duration,v.videoWidth,v.videoHeight,await at(.05),await at(v.duration-.5)]
        }""",[b64encode(path.read_bytes()).decode(),'video/'+path.suffix[1:],*LEFT])
        duration,w,h,start,end=result
        assert (w,h)==(512,384) and duration>=min(800,5500/frames)*(frames-1)/1000+1,result
        assert min(start[:3])>220 and end[0]>180 and end[1]<125 and end[2]<150,result
        return round(duration,2)

def export_clip(browser,name):
    errors=[]
    with browser.new_context(**IPAD) as ctx:
        with server() as url:
            p=open_book(ctx,url,errors)
            p.click('#share');p.click('#replay')
            until(p,"()=>document.querySelector('.film img')?.naturalWidth===512")
            assert p.is_hidden('#saveVideo')
            p.click('#panel header [data-close]')
            p.click('button[data-tool=fill]')
            tap(p,LEFT);wait_saved(p)
            p.click('#swatches button:nth-child(5)')
            tap(p,RIGHT);wait_saved(p)
            before=checksum(p)
            p.click('#share');p.click('#replay')
            p.wait_for_selector('#saveVideo')
            frames=int(p.get_attribute('.filmBar input','max'))+1
            assert frames>=3
            p.wait_for_load_state('networkidle')
        # Stop the server for both engines. WebKit's forced-offline setting
        # also blocks local Blob reads, even with no HTTP request.
        if name=='chromium':ctx.set_offline(True)
        with p.expect_download(timeout=30000) as d:p.click('#saveVideo')
        download=d.value
        assert download.suggested_filename.endswith(('.mp4','.webm'))
        path=WORK/(name+'-timelapse.'+download.suggested_filename.split('.')[-1])
        download.save_as(path)
        assert not download.failure() and p.is_enabled('#saveVideo')
        assert p.is_hidden('#videoProgress')
        p.click('#panel header [data-close]');ready(p)
        assert checksum(p)==before
        assert not any(errors),errors
        return path,frames

if __name__=='__main__':
    with sync_playwright() as pw:
        chrome=launch(pw,'chromium')
        try:
            for name in ('chromium','webkit'):
                browser=chrome if name=='chromium' else launch(pw,name)
                try:
                    path,n=export_clip(browser,name)
                    seconds=decode(chrome,path,n)
                    print(name,'offline export',path.suffix,seconds,'seconds, first and final pixels passed',flush=True)
                finally:
                    if browser!=chrome:browser.close()
        finally:chrome.close()
