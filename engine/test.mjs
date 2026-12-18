import ganache from 'ganache'
import {BrowserProvider,Wallet,ContractFactory,Contract,ZeroAddress,ZeroHash,parseEther} from 'ethers'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {types,invoice,verifyReceipt,init,unlock,quote} from './payments.mjs'
import {DatabaseSync} from 'node:sqlite'
import {generate,cid,verifiedPin} from './assets.mjs'
import {zipSync} from 'fflate'
import sharp from 'sharp'
import {draw,layers} from './traits.mjs'
const input=layers(Array.from({length:40},(_,i)=>Math.floor(i/10)+'/'+i+'#'+(i+1)+'.png'))
const sample=()=>Array.from(draw(input,10000,'HRM'),a=>a.map(x=>x.file).join(','))
assert.equal(new Set(sample()).size,10000);assert.deepEqual(sample(),sample())
const z={}
for(let i=0;i<4;i++)z[(i<2?'01_Base/':'02_Top/')+i+'#5.png']=await sharp({create:{width:32,height:32,channels:4,background:{r:i*50,g:50,b:90,alpha:i<2?1:.3}}}).png().toBuffer()
const bundle=zipSync(z);
await generate(bundle,{title:'sample',mode:'zip',supply:4,seed:'a',wallets:['0x'+'1'.repeat(40)]},'./build/fixture')
assert.match(await verifiedPin(bundle,[async()=>'',cid]),/^b/);await assert.rejects(verifiedPin(bundle,[async()=>'x']))
console.log('10k reproducible DNA, 4 composites, Merkle and CID tests passed')
const db=new DatabaseSync(':memory:');init(db);assert.equal(quote(10000,'Card'),'51900')
db.prepare("insert into jobs values('1','u',?,'AWAITING_PAYMENT',?,null)").run(JSON.stringify({supply:1,rail:'Card'}),Date.now()+60000)
assert.throws(()=>unlock(db,'1','a','1','Card'));assert(unlock(db,'1','a','1900','Card'));assert(!unlock(db,'1','a','1900','Card'))
const g=ganache.provider({logging:{quiet:true}}),p=new BrowserProvider(g);p.pollingInterval=20
const w=await p.getSigner(),a=await w.getAddress(),b=await (await p.getSigner(1)).getAddress(),c=await (await p.getSigner(2)).getAddress()
function artifact(name){return JSON.parse(fs.readFileSync('build/'+name+'.json'))}
async function deploy(n,...args){const o=artifact(n),d=await new ContractFactory(o.abi,o.evm.bytecode.object,w).deploy(...args);return d.waitForDeployment()}
const f=await deploy('NFTStudioFactory',a)
for(const multi of [false,true]){
 const h=invoice(String(multi))
 await (await f.deployCollection(h,multi,['Art','ART',a,500,2,ZeroHash])).wait()
 const n=new Contract(await f.collection(h),artifact(multi?'Art1155':'Art721').abi,w)
 await (await n.batchMint(1,['ipfs://a','ipfs://b'])).wait()
 assert.equal(await n.issued(),2n);assert.equal((await n.royaltyInfo(1,10000))[1],500n)
 await assert.rejects(n.batchMint(3,['x']))
}
const s=Wallet.createRandom(),split=await deploy('SaaSPaymentSplitter',b,c,f.target,s.address,8000)
const q={invoiceHash:invoice('t'),payer:a,token:ZeroAddress,amount:parseEther('0.006'),expiry:Math.floor(Date.now()/1000)+300}
const sig=await s.signTypedData({name:'AXIOM',version:'1',chainId:1337,verifyingContract:split.target},types,q)
const pay=(amount)=>split.pay(q.invoiceHash,q.token,amount,q.expiry,sig,{value:amount})
await assert.rejects(pay(1n));const r=await (await pay(q.amount)).wait()
await assert.rejects(async()=>{await(await pay(q.amount)).wait()})
console.log('SQLite replay, native split, underpayment, replay, both clones, mint caps and royalties passed')
await g.disconnect()
const {pack}=await import('./car.mjs')
const proof=await pack('./build/fixture',{supply:4})
assert.equal(proof.root,(await pack('./build/fixture',{supply:4})).root)
assert.equal(proof.entries.length,4)
console.log('CAR root reproducibility passed')
const {default:Stripe}=await import('stripe')
const {webhook}=await import('./payments.mjs')
process.env.STRIPE_SECRET_KEY='sk_test_local_fixture'
process.env.STRIPE_WEBHOOK_SECRET='whsec_local_fixture'
const client=new Stripe(process.env.STRIPE_SECRET_KEY)
db.prepare("insert into jobs values('2','u',?,'AWAITING_PAYMENT',?,'cs_test')").run(JSON.stringify({supply:1,rail:'Card'}),Date.now()+60000)
const payload=JSON.stringify({id:'evt_test',type:'checkout.session.completed',data:{object:{id:'cs_test',metadata:{key:'2'},currency:'usd',amount_total:1900,mode:'payment',payment_status:'paid'}}})
const header=client.webhooks.generateTestHeaderString({payload,secret:process.env.STRIPE_WEBHOOK_SECRET})
assert.throws(()=>webhook(db,Buffer.from(payload+' '),header))
assert(webhook(db,Buffer.from(payload),header))
assert(!webhook(db,Buffer.from(payload),header))
console.log('Stripe signed fixture, tamper detection and replay passed')
