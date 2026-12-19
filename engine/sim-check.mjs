// Proves public/contract-sim.js matches the real contracts: every scenario runs on the simulator
// and on the compiled bytecode in a local EVM (Ganache), and every outcome must be identical.
// Run: node compile.mjs && node sim-check.mjs
import ganache from 'ganache'
import {BrowserProvider,ContractFactory,Contract,Wallet,ZeroAddress,toBeHex,zeroPadValue} from 'ethers'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {Factory,Splitter,ZERO} from '../public/contract-sim.js'
const art=n=>JSON.parse(fs.readFileSync('build/'+n+'.json','utf8'))
const g=ganache.provider({logging:{quiet:true},wallet:{totalAccounts:6}}),p=new BrowserProvider(g);p.pollingInterval=20
const [platform,creator,stranger,treasury,relayer]=await Promise.all([0,1,2,3,4].map(i=>p.getSigner(i)))
const A={platform:platform.address,creator:creator.address,stranger:stranger.address,treasury:treasury.address,relayer:relayer.address}
const as={platform,creator,stranger}
const deploy=async(n,...args)=>(await new ContractFactory(art(n).abi,art(n).evm.bytecode.object,platform).deploy(...args)).waitForDeployment()
const inv=n=>zeroPadValue(toBeHex(n),32)
const show=v=>typeof v==='bigint'?v.toString():Array.isArray(v)?v.map(show):v
async function evm(fn){try{const r=await fn();if(r&&r.wait)await r.wait();return {ok:true,value:show(r&&r.wait?undefined:r)}}catch(e){return {ok:false}}}
function sim(fn){try{const r=fn();return {ok:true,value:show(r)}}catch(e){if(!e.code)throw e;return {ok:false}}}
const log=[];let count=0
function same(label,a,b){count++;assert.deepEqual(b,a,label);log.push((a.ok?'ok    ':'refused')+'  '+label)}

const f=await deploy('NFTStudioFactory',A.platform),F=new Factory(A.platform)
for(const multi of [false,true]){
 const kind=multi?'1155':'721',base=multi?100:0
 const spec=(royalty=500,supply=5,who=A.creator)=>['Art','ART',who,royalty,supply,ZeroAddress.replace('0x','0x'+'0'.repeat(24))]
 const sspec=(royalty=500,supply=5,who=A.creator)=>({name:'Art',symbol:'ART',creator:who,royalty,supply,root:0n})
 const step=async(label,e,s)=>same(kind+' · '+label,await evm(e),sim(s))
 await step('stranger cannot create a collection',()=>f.connect(stranger).deployCollection(inv(base+1),multi,spec()),()=>F.deployCollection(A.stranger,base+1,multi,sspec()))
 await step('royalty above 15% is refused',()=>f.deployCollection(inv(base+2),multi,spec(2000)),()=>F.deployCollection(A.platform,base+2,multi,sspec(2000)))
 await step('supply above 10,000 is refused',()=>f.deployCollection(inv(base+3),multi,spec(500,10001)),()=>F.deployCollection(A.platform,base+3,multi,sspec(500,10001)))
 await step('zero creator is refused',()=>f.deployCollection(inv(base+4),multi,spec(500,5,ZeroAddress)),()=>F.deployCollection(A.platform,base+4,multi,sspec(500,5,ZERO)))
 await step('platform creates the collection',()=>f.deployCollection(inv(base+5),multi,spec()),()=>{F.deployCollection(A.platform,base+5,multi,sspec())})
 await step('same order number cannot be reused',()=>f.deployCollection(inv(base+5),multi,spec()),()=>F.deployCollection(A.platform,base+5,multi,sspec()))
 const c=new Contract(await f.collection(inv(base+5)),art(multi?'Art1155':'Art721').abi,platform),C=F.collections.get(String(base+5))
 const at=w=>c.connect(as[w])
 await step('creator is owner',()=>c.owner(),()=>C.owner)
 await step('creator cannot mint while the platform is minter',()=>at('creator').batchMint(1,['ipfs://a']),()=>C.batchMint(A.creator,1,['ipfs://a']))
 await step('minting must start at the next number',()=>c.batchMint(2,['ipfs://a']),()=>C.batchMint(A.platform,2,['ipfs://a']))
 await step('empty metadata link is refused',()=>c.batchMint(1,['ipfs://a','']),()=>C.batchMint(A.platform,1,['ipfs://a','']))
 await step('nothing was minted by the refused calls',()=>c.issued(),()=>BigInt(C.issued))
 await step('platform mints #1 and #2',()=>c.batchMint(1,['ipfs://a','ipfs://b']),()=>{C.batchMint(A.platform,1,['ipfs://a','ipfs://b'])})
 await step('cannot mint past the cap',()=>c.batchMint(3,['c','d','e','f']),()=>C.batchMint(A.platform,3,['c','d','e','f']))
 await step('token #1 metadata',()=>multi?c.uri(1):c.tokenURI(1),()=>multi?C.uri(1):C.tokenURI(1))
 await step('unminted token #9 metadata',()=>multi?c.uri(9):c.tokenURI(9),()=>multi?C.uri(9):C.tokenURI(9))
 await step('token #1 went to the creator',()=>multi?c.balanceOf(A.creator,1):c.ownerOf(1),()=>multi?BigInt(C.balanceOf(A.creator,1)):C.ownerOf(1))
 await step('royalty on a 10,000 sale',()=>c.royaltyInfo(1,10000),()=>C.royaltyInfo(1,10000))
 await step('stranger cannot change the minter',()=>at('stranger').setMinter(A.stranger),()=>C.setMinter(A.stranger,A.stranger))
 await step('creator makes themselves the minter',()=>at('creator').setMinter(A.creator),()=>{C.setMinter(A.creator,A.creator)})
 await step('platform can no longer mint',()=>c.batchMint(3,['ipfs://c']),()=>C.batchMint(A.platform,3,['ipfs://c']))
 await step('creator mints #3 from their own wallet',()=>at('creator').batchMint(3,['ipfs://c']),()=>{C.batchMint(A.creator,3,['ipfs://c'])})
 await step('ownership cannot go to the zero address',()=>at('creator').transferOwnership(ZeroAddress),()=>C.transferOwnership(A.creator,ZERO))
 await step('creator renounces ownership',()=>at('creator').renounceOwnership(),()=>{C.renounceOwnership(A.creator)})
 await step('after renouncing, minting is locked for good',()=>at('creator').batchMint(4,['ipfs://d']),()=>C.batchMint(A.creator,4,['ipfs://d']))
 await step('issued count',()=>c.issued(),()=>BigInt(C.issued))
}

// Ownership handover keeps royalties with the original creator; a zero minter pauses minting.
{const step=async(label,e,s)=>same('handover · '+label,await evm(e),sim(s))
 const spec=['Art','ART',A.creator,700,5,ZeroAddress.replace('0x','0x'+'0'.repeat(24))],sspec={name:'Art',symbol:'ART',creator:A.creator,royalty:700,supply:5,root:0n}
 await step('platform creates a collection',()=>f.deployCollection(inv(500),false,spec),()=>{F.deployCollection(A.platform,500,false,sspec)})
 const c=new Contract(await f.collection(inv(500)),art('Art721').abi,platform),C=F.collections.get('500')
 await step('creator hands ownership to a stranger',()=>c.connect(creator).transferOwnership(A.stranger),()=>{C.transferOwnership(A.creator,A.stranger)})
 await step('royalty still goes to the original creator',()=>c.royaltyInfo(1,10000),()=>C.royaltyInfo(1,10000))
 await step('old owner can no longer change the minter',()=>c.connect(creator).setMinter(A.creator),()=>C.setMinter(A.creator,A.creator))
 await step('new owner pauses minting with a zero minter',()=>c.connect(stranger).setMinter(ZeroAddress),()=>{C.setMinter(A.stranger,ZERO)})
 await step('nobody can mint while paused',()=>c.batchMint(1,['ipfs://x']),()=>C.batchMint(A.platform,1,['ipfs://x']))}

const signer=Wallet.createRandom(),usdc=f.target
const sp=await deploy('SaaSPaymentSplitter',A.treasury,A.relayer,usdc,signer.address,8000),S=new Splitter(A.treasury,A.relayer,usdc,signer.address,8000)
const types={Quote:[{name:'invoiceHash',type:'bytes32'},{name:'payer',type:'address'},{name:'token',type:'address'},{name:'amount',type:'uint256'},{name:'expiry',type:'uint256'}]}
const domain={name:'AXIOM',version:'1',chainId:1337,verifyingContract:sp.target}
const now=async()=>(await p.getBlock('latest')).timestamp
async function quote(by,n,payer,token,amount,expiry){const w=by==='foundry'?signer:Wallet.createRandom();return {evm:await w.signTypedData(domain,types,{invoiceHash:inv(n),payer,token,amount,expiry}),sim:Splitter.quote(by==='foundry'?signer.address:w.address,n,payer,token,amount,expiry)}}
const t0=await now(),later=t0+3600
const bal=async a=>BigInt(await g.request({method:'eth_getBalance',params:[a,'latest']}))
const before=[await bal(A.treasury),await bal(A.relayer)]
const pay=async(label,who,n,token,amount,expiry,q,value)=>same('payment · '+label,await evm(()=>sp.connect(as[who]).pay(inv(n),token,amount,expiry,q.evm,{value})),sim(()=>{S.pay(A[who],n,token,amount,expiry,q.sim,value,t0+1)}))
let q=await quote('foundry',7,A.creator,ZeroAddress,1000n,later)
await pay('wrong ETH amount is refused','creator',7,ZeroAddress,1000n,later,q,999n)
await pay('stranger cannot use the creator’s quote','stranger',7,ZeroAddress,1000n,later,q,1000n)
await pay('creator pays the quote','creator',7,ZeroAddress,1000n,later,q,1000n)
await pay('a paid order cannot be paid twice','creator',7,ZeroAddress,1000n,later,q,1000n)
q=await quote('someone else',8,A.creator,ZeroAddress,1000n,later);await pay('quote not signed by the Foundry is refused','creator',8,ZeroAddress,1000n,later,q,1000n)
q=await quote('foundry',9,A.creator,ZeroAddress,1000n,t0-10);await pay('expired quote is refused','creator',9,ZeroAddress,1000n,t0-10,q,1000n)
q=await quote('foundry',10,A.creator,usdc,1000n,later);await pay('USDC with ETH attached is refused','creator',10,usdc,1000n,later,q,5n)
const after=[await bal(A.treasury),await bal(A.relayer)]
same('payment · 80% to the Foundry, 20% to the minting wallet',{ok:true,value:[(after[0]-before[0]).toString(),(after[1]-before[1]).toString()]},{ok:true,value:[S.paid[A.treasury].toString(),S.paid[A.relayer].toString()]})
for(const f of ['NFTStudioFactory.sol','SaaSPaymentSplitter.sol'])assert.equal(fs.readFileSync('../public/contracts/'+f,'utf8'),fs.readFileSync(f,'utf8'),'public/contracts/'+f+' must match engine/'+f)
console.log(log.join('\n'));console.log(`\nAll ${count} simulator outcomes match the compiled contracts.`)
await g.disconnect?.()
