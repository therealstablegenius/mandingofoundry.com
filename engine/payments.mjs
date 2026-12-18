import {id,Interface,ZeroAddress,getAddress,Wallet,JsonRpcProvider} from 'ethers'
import Stripe from 'stripe'
export const chains={Base:8453,Polygon:137,Ethereum:1}
export const invoice=k=>id('HFC_INVOICE:'+k)
export const iface=new Interface(['event PaymentVerified(bytes32 indexed invoiceHash,address indexed payer,address token,uint256 totalAmount,uint256 platformShare,uint256 gasShare)'])
export function quote(supply,rail){
 if(!Number.isInteger(supply)||supply<1||supply>10000)throw Error('Invalid supply')
 const extra=supply===1?0:supply,cents=1900+extra*5
 if(rail==='USDC')return String(cents*10000)
 if(rail==='ETH')return String(6000000000000000n+BigInt(extra)*15000000000000n)
 if(rail==='Card')return String(cents)
 throw Error('Invalid rail')
}
export function init(db){
 db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
 CREATE TABLE IF NOT EXISTS jobs(k TEXT PRIMARY KEY,owner TEXT, cfg TEXT, state TEXT,expires INTEGER,session TEXT UNIQUE);
 CREATE TABLE IF NOT EXISTS payments(ref TEXT PRIMARY KEY,k TEXT UNIQUE,amount TEXT,rail TEXT,verified INTEGER);
 CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY,k TEXT,body TEXT);
 CREATE TABLE IF NOT EXISTS sends(chain TEXT,signer TEXT,nonce INTEGER,op TEXT UNIQUE,raw TEXT,done INTEGER,PRIMARY KEY(chain,signer,nonce));`)
}
export function unlock(db,k,ref,amount,rail){
 db.exec('BEGIN IMMEDIATE')
 try{
 const j=db.prepare('select * from jobs where k=?').get(k)
 if(!j)throw Error('Unknown invoice')
 const cfg=JSON.parse(j.cfg)
 if(cfg.rail!==rail||amount!==quote(cfg.supply,rail))throw Error('Wrong amount or currency')
 const prev=db.prepare('select * from payments where k=?').get(k)
 if(prev&&prev.ref===ref){db.exec('COMMIT');return false}
 if(j.state!=='AWAITING_PAYMENT'||Date.now()>=j.expires)throw Error('Closed invoice')
 db.prepare('insert into payments values(?,?,?,?,?)').run(ref,k,amount,rail,Date.now())
 db.prepare("update jobs set state='QUEUED' where k=?").run(k)
 db.exec('COMMIT');return true
 }catch(e){db.exec('ROLLBACK');throw e}
}
export function verifyReceipt(j,r,height,chainId){
 const c=JSON.parse(j.cfg)
 if(!r||r.status!==1||height-r.blockNumber+1<2||BigInt(chainId)!==BigInt(chains[c.network])||!['USDC','ETH'].includes(c.rail))throw Error('Unconfirmed or wrong network')
 const token=c.rail==='ETH'?ZeroAddress:getAddress(c.usdc)
 if(c.rail==='USDC'&&token===ZeroAddress)throw Error('Bad token')
 const due=BigInt(quote(c.supply,c.rail))
 for(const log of r.logs){
 if(getAddress(log.address)!==getAddress(c.splitter))continue
 const a=iface.parseLog(log)?.args
 if(a&&a.invoiceHash===invoice(j.k)&&a.payer===getAddress(c.wallet)&&a.token===token&&a.totalAmount===due&&a.platformShare===due*BigInt(c.bps)/10000n&&a.gasShare===due-a.platformShare)return due.toString()
 }
 throw Error('Payment mismatch')
}
export const types={Quote:['bytes32 invoiceHash','address payer','address token','uint256 amount','uint256 expiry'].map(x=>{const [type,name]=x.split(' ');return {type,name}})}
export async function checkout(db,j){
 const c=JSON.parse(j.cfg),amount=quote(c.supply,c.rail),expiry=Math.floor(j.expires/1000)-3600
 if(j.state!=='AWAITING_PAYMENT'||expiry<=Date.now()/1000)throw Error('Quote expired')
 if(c.rail==='Card'){
 const stripe=new Stripe(process.env.STRIPE_SECRET_KEY)
 const single=c.supply===1&&process.env.STRIPE_SINGLE_PRICE
 const s=await stripe.checkout.sessions.create({mode:'payment',payment_method_types:['card'],metadata:{key:j.k},expires_at:expiry,line_items:[single?{quantity:1,price:single}:{quantity:1,price_data:{currency:'usd',unit_amount:Number(amount),product_data:{name:'Mandingo Foundry • '+c.supply}}}],success_url:process.env.APP_URL+'/studio.html?paid=1',cancel_url:process.env.APP_URL+'/studio.html'},{idempotencyKey:j.k})
 db.prepare('update jobs set session=? where k=?').run(s.id,j.k);return {url:s.url}
 }
 const domain={name:'AXIOM',version:'1',chainId:chains[c.network],verifyingContract:c.splitter}
 const q={invoiceHash:invoice(j.k),payer:c.wallet,token:c.rail==='ETH'?ZeroAddress:c.usdc,amount,expiry}
 return {domain,q,signature:await new Wallet(process.env.QUOTE_SIGNER_KEY).signTypedData(domain,types,q)}
}
export function webhook(db,raw,sig){
 const event=new Stripe(process.env.STRIPE_SECRET_KEY).webhooks.constructEvent(raw,sig,process.env.STRIPE_WEBHOOK_SECRET)
 if(event.type!=='checkout.session.completed')return
 const s=event.data.object,k=s.metadata.key
 if(s.mode!=='payment'||s.payment_status!=='paid'||s.currency!=='usd'||db.prepare('select session from jobs where k=?').get(k)?.session!==s.id)throw Error('Session mismatch')
 return unlock(db,k,event.id,String(s.amount_total),'Card')
}
export async function verifyCrypto(db,j,hash){
 const c=JSON.parse(j.cfg),url=process.env[c.network.toUpperCase()+'_RPC']
 if(!url||!/^0x[0-9a-fA-F]{64}$/.test(hash))throw Error()
 const provider=new JsonRpcProvider(url)
 try{
 const r=await provider.getTransactionReceipt(hash)
 if(!r||r.hash.toLowerCase()!==hash.toLowerCase()||(await provider.getBlock(r.blockNumber))?.hash!==r.blockHash)throw Error()
 const amount=verifyReceipt(j,r,await provider.getBlockNumber(),(await provider.getNetwork()).chainId)
 return unlock(db,j.k,c.network+':'+r.hash.toLowerCase(),amount,c.rail)
 }finally{provider.destroy()}
}
