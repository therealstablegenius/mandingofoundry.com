import {Transaction,Contract,ZeroAddress,ZeroHash,JsonRpcProvider,Wallet} from 'ethers'
import {invoice,chains} from './payments.mjs'
import fs from 'node:fs'
export const bump=v=>(115n*v+99n)/100n
export async function send(db,signer,op,call,chain,limit){
 const p=signer.provider,address=signer.address
 if((await p.getNetwork()).chainId!==BigInt(chain))throw Error('Network mismatch')
 const row=()=>db.prepare('select * from sends where op=?').get(op)
 if(!row()){
 const pending=await p.getTransactionCount(address,'pending')
 const fee=await p.getFeeData()
 if(!fee.maxFeePerGas||!fee.maxPriorityFeePerGas)throw Error('Missing fee data')
 const gasLimit=(await signer.estimateGas(call))*12n/10n
 if(gasLimit*fee.maxFeePerGas>limit)throw Error('Gas budget exceeded')
 db.exec('BEGIN IMMEDIATE')
 try{
 const last=db.prepare('select max(nonce) as n from sends where signer=? and chain=?').get(address,String(chain))
 const nonce=Math.max(pending,(last.n??-1)+1)
 if(nonce>pending)throw Error('Reconcile earlier transaction')
 const raw=await signer.signTransaction({...call,nonce,chainId:chain,type:2,gasLimit,maxFeePerGas:fee.maxFeePerGas,maxPriorityFeePerGas:fee.maxPriorityFeePerGas})
 db.prepare('insert into sends values(?,?,?,?,?,0)').run(String(chain),address,nonce,op,JSON.stringify([raw]))
 db.exec('COMMIT')
 }catch(e){db.exec('ROLLBACK');throw e}
 }
 const stored=row(),history=JSON.parse(stored.raw)
 if(stored.signer!==address||stored.chain!==String(chain))throw Error('Signer changed')
 while(true){
 for(const raw of history){
 const tx=Transaction.from(raw)
 if(tx.to!==call.to||tx.data!==call.data)throw Error('Call changed')
 const receipt=await p.getTransactionReceipt(tx.hash)
 if(receipt){
 if(receipt.status!==1)throw Error('Reverted')
 const result=await p.waitForTransaction(tx.hash,2,120000)
 if(!result||result.status!==1)throw Error('Reconcile receipt')
 db.prepare('update sends set done=1 where op=?').run(op);return result
 }}
 const raw=history.at(-1),tx=Transaction.from(raw)
 try{await p.broadcastTransaction(raw)}catch(e){if(!/already known/i.test(e.message))throw e}
 await new Promise(r=>setTimeout(r,30000))
 if((await Promise.all(history.map(x=>p.getTransactionReceipt(Transaction.from(x).hash)))).some(Boolean))continue
 if(history.length>=3||await p.getTransactionCount(address)>tx.nonce)throw Error('Reconcile pending nonce')
 const maxFeePerGas=bump(tx.maxFeePerGas),maxPriorityFeePerGas=bump(tx.maxPriorityFeePerGas)
 if(tx.gasLimit*maxFeePerGas>limit)throw Error('Replacement exceeds budget')
 history.push(await signer.signTransaction({...call,type:2,nonce:tx.nonce,gasLimit:tx.gasLimit,chainId:chain,maxFeePerGas,maxPriorityFeePerGas}))
 db.prepare('update sends set raw=? where op=?').run(JSON.stringify(history),op)
 }
}
export async function mint(db,k,c,urls,root,emit){
 const chain=chains[c.network],prefix=c.network.toUpperCase(),rpc=process.env[prefix+'_RPC']
 if(!rpc||process.env.ENABLE_SIGNING!=='YES')throw Error('Signing disabled')
 const p=new JsonRpcProvider(rpc)
 try{
 const w=new Wallet(process.env.MINTER_PRIVATE_KEY,p),limit=BigInt(process.env.MAX_TX_WEI)
 const contract=(name,address)=>new Contract(address,JSON.parse(fs.readFileSync('build/'+name+'.json')).abi,w)
 const f=contract('NFTStudioFactory',process.env[prefix+'_FACTORY']),hash=invoice(k)
 const run=(tag,call)=>send(db,w,k+':'+tag,call,chain,limit)
 if(await f.collection(hash)===ZeroAddress)await run('deploy',await f.deployCollection.populateTransaction(hash,c.standard==='ERC-1155',[c.title,c.symbol,c.wallet,c.royalty,c.supply,root||ZeroHash]))
 const addr=await f.collection(hash),n=contract(c.standard==='ERC-1155'?'Art1155':'Art721',addr)
 if(await n.owner()!==c.wallet||Number(await n.cap())!==urls.length)throw Error('Clone mismatch')
 emit('DEPLOY_CONTRACT',addr)
 for(let i=Number(await n.issued());i<urls.length;i+=40){
 const r=await run(String(i),await n.batchMint.populateTransaction(i+1,urls.slice(i,i+40)))
 emit('MINTING',r.hash)
 }
 if(Number(await n.issued())!==urls.length)throw Error('Incomplete supply')
 }finally{p.destroy()}
}
