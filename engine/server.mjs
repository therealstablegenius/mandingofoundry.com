import express from 'express'
import multer from 'multer'
import fs from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID,randomBytes} from 'node:crypto'
import {getAddress,ZeroAddress} from 'ethers'
import {init,webhook,checkout,verifyCrypto,quote,chains} from './payments.mjs'
import {generate,sha} from './assets.mjs'
import {pack,uploadCar} from './car.mjs'
import {mint} from './sender.mjs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const app=express(),paid=process.env.PAYMENTS==='configured'
fs.mkdirSync('state/tmp',{recursive:true,mode:0o700})
const db=new DatabaseSync('state/foundry.sqlite');init(db)
const sql=s=>db.prepare(s),get=k=>sql('select * from jobs where k=?').get(k)
function event(k,step,detail){sql('insert into events(k,body) values(?,?)').run(k,JSON.stringify({step,detail,time:new Date().toISOString()}))}
const own=(req,k)=>{const j=get(k);if(!j||j.owner!==req.user)throw Error('Access denied');return j}
const upload=multer({dest:'state/tmp',limits:{files:1,fileSize:500*1024*1024,fields:25,fieldSize:128000}})
app.disable('x-powered-by')
if(process.env.NODE_ENV==='production'&&(!process.env.ORIGIN_TOKEN||process.env.ORIGIN_TOKEN.length<32))throw Error('Set a strong origin token')
app.get('/healthz',(req,res)=>res.json({ok:!!sql('select 1').get()}))
app.use((req,res,next)=>{if(process.env.ORIGIN_TOKEN&&req.get('x-foundry-origin')!==process.env.ORIGIN_TOKEN)return res.sendStatus(403);next()})
app.use((req,res,next)=>{
 res.set('X-Content-Type-Options','nosniff')
 if(req.path.startsWith('/api/'))res.set('Cache-Control','private, no-store')
 if(req.method!=='GET'&&req.path!=='/webhooks/stripe'&&req.get('x-studio')!=='demo')return res.sendStatus(403)
 const key=req.headers.cookie?.match(/(?:^|; )foundry=([a-f0-9]{64})(?:;|$)/)?.[1]||randomBytes(32).toString('hex')
 req.user=sha(key);res.cookie('foundry',key,{httpOnly:true,sameSite:'lax',secure:paid,maxAge:2592000000});next()
})
app.get('/',(req,res)=>res.redirect('/studio.html'))
app.get('/runtime.js',(req,res)=>res.type('js').set('Cache-Control','no-store').send('window.foundry='+JSON.stringify(paid?'checkout':'local')))
app.use(express.static('../public'))
app.post('/webhooks/stripe',express.raw({type:'application/json'}),(req,res)=>{
 if(!paid)return res.sendStatus(403)
 webhook(db,req.body,req.get('stripe-signature'));res.json({received:true})
})
app.post('/api/v1/checkout/verify-crypto',express.json(),async(req,res)=>{
 if(!paid)return res.sendStatus(403)
 await verifyCrypto(db,own(req,req.body.id),req.body.txHash);res.json({verified:true})
})
app.post(['/api/orders','/api/v1/checkout/prepare'],upload.single('art'),async(req,res)=>{
 const f=req.file,b=req.body
 if(!f)return res.sendStatus(400)
 try{
 const k=b.id,n=Number(b.supply),wallet=getAddress(b.wallet),prefix=b.network.toUpperCase()
 if(!/^[0-9a-f-]{36}$/.test(k)||!b.title.trim()||!b.artist.trim()||wallet===ZeroAddress||b.rights!=='on'||!Object.hasOwn(chains,b.network)||!['ERC-1155','ERC-721A'].includes(b.standard)||!['zip','single'].includes(b.mode)||b.mode==='single'&&n!==1||!/^\d+$/.test(b.royalty)||+b.royalty>1500||!b.seed||!b.symbol||b.network==='Polygon'&&b.rail==='ETH')throw Error('Parameters')
 const amount=quote(n,b.rail)
 const c={title:b.title,artist:b.artist,symbol:b.symbol,description:b.description,license:b.license,network:b.network,mode:b.mode,seed:b.seed,standard:b.standard,royalty:+b.royalty,rail:b.rail,supply:n,wallet,amount,digest:sha(fs.readFileSync(f.path)),wallets:(b.allowlist||'').split(/[\s,]+/).filter(Boolean).map(getAddress),bps:8000,splitter:process.env[prefix+'_SPLITTER'],usdc:process.env[prefix+'_USDC'],paid,created:new Date().toISOString()}
 const prev=get(k)
 if(prev){if(prev.owner!==req.user||JSON.parse(prev.cfg).digest!==c.digest||Object.keys(c).some(x=>x!=='created'&&JSON.stringify(c[x])!==JSON.stringify(JSON.parse(prev.cfg)[x])))return res.sendStatus(409)}
 else{
 if(paid&&(!process.env.CAR_IMPORT_URL||process.env.ENABLE_SIGNING!=='YES'||!process.env[prefix+'_FACTORY']||!process.env.MINTER_PRIVATE_KEY||!process.env[prefix+'_RPC']||!process.env.MAX_TX_WEI||!process.env.CAR_TOKEN))throw Error('Configuration')
 fs.mkdirSync('state/'+k);fs.renameSync(f.path,'state/'+k+'/source')
 sql('insert into jobs values(?,?,?,?,?,null)').run(k,req.user,JSON.stringify(c),paid?'AWAITING_PAYMENT':'QUEUED',Date.now()+86400000)
 event(k,paid?'PAYMENT':'QUEUED',paid?'Awaiting payment':'Local processing queued')
 }
 res.json({id:k,checkout:paid?await checkout(db,get(k)):null})
 }finally{fs.rmSync(f.path,{force:true})}
})
app.get('/api/orders',(req,res)=>{
 if(req.query.id){const j=own(req,req.query.id);return res.type('png').sendFile('1.png',{root:'state/'+j.k})}
 res.json(sql('select * from jobs where owner=? order by rowid desc').all(req.user).map(j=>{const c=JSON.parse(j.cfg);return {...c,id:j.k,status:j.state,hash:c.digest}}))
})
app.get('/api/files/:id/:name',(req,res)=>{
 const j=own(req,req.params.id),n=req.params.name
 if(!['COMPLETE','LOCAL_READY'].includes(j.state)||!/^((proof\.(pdf|json)|collection\.car|allowlist\.json)|[1-9]\d{0,4}\.(png|json))$/.test(n))return res.sendStatus(404)
 res.download('state/'+j.k+'/'+n)
})
app.get('/api/v1/stream/:k',(req,res)=>{
 const j=own(req,req.params.k)
 res.type('text/event-stream');res.set('X-Accel-Buffering','no');res.flushHeaders()
 let seq=Number(req.get('last-event-id'))||0
 const tick=()=>{for(const row of sql('select * from events where k=? and seq>? order by seq').all(j.k,seq)){seq=row.seq;res.write('id: '+seq+'\ndata: '+row.body+'\n\n')}res.write(': heartbeat\n\n')}
 const timer=setInterval(tick,1500);tick();res.on('close',()=>clearInterval(timer))
})
app.use((err,req,res,next)=>{if(!res.headersSent)res.status(400).json({error:'Check input, quote and configuration.'})})
function sweep(){
 for(const j of sql("select * from jobs where state='AWAITING_PAYMENT' and expires<=?").all(Date.now())){
 sql("update jobs set state='EXPIRED' where k=?").run(j.k);fs.rmSync('state/'+j.k,{recursive:true,force:true});event(j.k,'ERROR','Unpaid upload expired')
 }}
sweep();setInterval(sweep,60000)
sql("update jobs set state='QUEUED' where state='WORKING'").run()
async function worker(){
 const j=sql("update jobs set state='WORKING' where rowid=(select rowid from jobs where state='QUEUED' order by rowid limit 1) returning *").get()
 if(j){
 const {k}=j,c=JSON.parse(j.cfg),dir='state/'+k,emit=(s,d)=>event(k,s,d)
 try{
 if(c.paid&&(!paid||!sql('select ref from payments where k=?').get(k)))throw Error()
 const input=fs.readFileSync(dir+'/source')
 if(sha(input)!==c.digest)throw Error()
 const a=await generate(input,c,dir,emit),proof=await pack(dir,c,emit)
 if(c.paid){
 await uploadCar(dir,proof.root);emit('IPFS','CAR root matched')
 await mint(db,k,c,proof.entries.map(x=>x.metadata),a.root,emit)
 }
 sql('update jobs set state=? where k=?').run(c.paid?'COMPLETE':'LOCAL_READY',k)
 emit('COMPLETE',c.paid?'Mint confirmed':'Local files ready · No mint')
 }catch(e){sql("update jobs set state='FAILED' where k=?").run(k);emit('ERROR','Processing halted. Review source, layers and configuration.');console.error(k,e.name)}
 }
 setTimeout(worker,500)
}
worker()
app.listen(Number(process.env.PORT||3000),process.env.BIND_ADDRESS||'127.0.0.1',()=>console.log('Mandingo Foundry listening on loopback'))
