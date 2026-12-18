import http from 'node:http'
import {existsSync,readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import {Readable} from 'node:stream'
const read = p=>readFileSync(p,'utf8')
if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const routes = new Map()
for(const name of ['chat','tts','status','telemetry','desktop']){
  const src = read('src/app/api/'+name+'/route.ts').replace(/^import .*next\/server.*$/m,'const NextResponse = Response;')
  routes.set('/api/'+name,await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(src)).toString('base64')))
}
const sources = {page:read('src/app/page.tsx'),utils:read('src/lib/utils.ts')}
for(const name of 'ParticleBackground JarvisProvider TopBar LeftRail CenterStage RightRail CommandDock HudPrimitives MissionHub MessageStream NeuralCore'.split(' ')){
  sources[name]=read('src/components/jarvis/'+name+'.tsx')
}
for(const name of ['DesktopActions','SpotifyControl']) sources[name]=read('src/components/jarvis/'+name+'.ts')
const html=read('local-view.html').replace('/*styles*/',read('src/app/globals.css').replace(/^@import .*$/gm,''))
http.createServer(async(req,res)=>{
  try{
    if(!['localhost:3000','127.0.0.1:3000'].includes(req.headers.host))return res.writeHead(403).end()
    const url=new URL(req.url,'http://'+req.headers.host)
    if(req.headers.origin && req.headers.origin!==url.origin)return res.writeHead(403).end()
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('Referrer-Policy','no-referrer')
    const path=url.pathname
    const send=(type,data)=>res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'}).end(data)
    if(path==='/')return send('text/html; charset=utf-8',html)
    if(path==='/spotify-callback.html')return send('text/html; charset=utf-8',read('public/spotify-callback.html'))
    if(path==='/sources')return send('application/json',JSON.stringify(sources))
    if(path==='/ai-core.png')return send('image/png',readFileSync('public/ai-core.png'))
    const route=routes.get(path)?.[req.method]
    if(!route || !['GET','POST'].includes(req.method))return res.writeHead(404).end()
    const abort=new AbortController()
    res.on('close',()=>{if(!res.writableEnded)abort.abort()})
    const response=await route(new Request(url,{signal:abort.signal,method:req.method,headers:req.headers,...(req.method==='POST'?{body:req,duplex:'half'}:{})}))
    res.writeHead(response.status,Object.fromEntries(response.headers))
    if(response.body)Readable.fromWeb(response.body).pipe(res)
    else res.end()
  }catch(e){if (!res.destroyed) { console.error(e); res.writeHead(500).end() }}
}).listen(3000,'127.0.0.1',()=>console.log('http://localhost:3000'))
