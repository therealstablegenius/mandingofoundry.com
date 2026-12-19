import {ask,greeting} from './ezmerelda/ask.mjs'
import {handleDecode} from './decoder-api.mjs'
export default {async fetch(request,env,ctx){
 const url=new URL(request.url)
 if(url.pathname.startsWith('/api/decode/'))return handleDecode(request,env,ctx)
 if(url.pathname==='/api/ezmerelda'){
 if(request.method==='GET')return Response.json({greeting:greeting()},{headers:{'cache-control':'no-store'}})
 if(request.method!=='POST')return Response.json({error:'POST a JSON body: {"question":"..."}'},{status:405,headers:{allow:'GET, POST'}})
 const raw=await request.text()
 if(raw.length>2048)return Response.json({error:'Question too long'},{status:413})
 let question;try{question=JSON.parse(raw).question}catch{return Response.json({error:'Send JSON'},{status:400})}
 return Response.json(await ask(question,env),{headers:{'cache-control':'no-store'}})
 }
 const origin=env.FOUNDRY_ORIGIN
 if(url.pathname==='/'||url.pathname==='/index.html'){const page=await env.ASSETS.fetch(new Request(url.origin+'/index.html',request));const r=new Response(page.body,page);r.headers.set('content-type','text/html; charset=utf-8');r.headers.set('X-Content-Type-Options','nosniff');r.headers.set('Referrer-Policy','no-referrer');r.headers.set('Content-Security-Policy',"default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");return r}
 if(url.pathname==='/healthz')return Response.json({service:'Mandingo Foundry',mode:origin?'server':'browser'})
 if(url.pathname.startsWith('/api/')||url.pathname==='/webhooks/stripe'||url.pathname==='/runtime.js'){
 if(!origin){
 if(url.pathname==='/runtime.js')return new Response('window.foundry="browser"',{headers:{'content-type':'text/javascript','cache-control':'no-store'}})
 return Response.json({error:'Server processing is offline'},{status:503})
 }
 const base=new URL(origin)
 if(base.protocol!=='https:'||!env.ORIGIN_TOKEN)return new Response(null,{status:503})
 base.pathname=url.pathname;base.search=url.search
 const r=new Request(base.href,request);r.headers.set('X-Foundry-Origin',env.ORIGIN_TOKEN)
 return fetch(r,{redirect:'manual'})
 }
 const src=await env.ASSETS.fetch(request);const response=new Response(src.body,src)
 response.headers.set('X-Content-Type-Options','nosniff')
 response.headers.set('Referrer-Policy','no-referrer')
 response.headers.set('Content-Security-Policy',"default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
 return response
}}
