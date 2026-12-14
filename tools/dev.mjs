import {createServer} from 'node:http'
import {readFileSync, statSync} from 'node:fs'
import {resolve, extname, sep} from 'node:path'

const dist=resolve('dist')
const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png',
  '.svg':'image/svg+xml','.woff2':'font/woff2','.webmanifest':'application/manifest+json',
  '.webp':'image/webp','.txt':'text/plain'}
if(!statSync(resolve(dist,'index.html'),{throwIfNoEntry:false})?.isFile()){
  throw Error('Run npm run build before starting the server.')
}
createServer((req,res)=>{
  try{
    const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname)
    const file=resolve(dist,'.'+p+(p.endsWith('/')?'index.html':''))
    if(!file.startsWith(dist+sep)||!statSync(file).isFile())throw Error()
    const data=readFileSync(file)
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream',
      'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
    res.end(data)
  }catch{res.writeHead(404);res.end()}
}).listen(Number(process.env.PORT||4321),'127.0.0.1',function(){
  console.log('http://127.0.0.1:'+this.address().port+'/')
})
