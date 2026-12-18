import sharp from 'sharp'
import {layers,draw} from './traits.mjs'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import Hash from 'ipfs-only-hash'
import {unzipSync} from 'fflate'
import {StandardMerkleTree} from '@openzeppelin/merkle-tree'
import {getAddress} from 'ethers'
export const sha=b=>createHash('sha256').update(b).digest('hex')
export const cid=b=>Hash.of(b,{cidVersion:1,rawLeaves:true})
export function allowlist(wallets){
 if(!wallets.length)return null
 const addresses=[...new Set(wallets.map(x=>getAddress(x)))].sort()
 const t=StandardMerkleTree.of(addresses.map(a=>[a]),['address'])
 return {root:t.root,proofs:addresses.map(a=>({address:a,proof:t.getProof([a])}))}
}
export async function verifiedPin(bytes,providers){
 const expected=await cid(bytes)
 for(const provider of providers){
 try{if((await provider(bytes))===expected)return expected}catch{}
 }
 throw Error('No matching CIDv1 returned')
}
export function pinners(){
 return [async bytes=>{
 const form=new FormData();form.set('file',new Blob([bytes]),'asset');form.set('pinataOptions',JSON.stringify({cidVersion:1}))
 if(!process.env.PINATA_JWT)throw Error()
 const r=await fetch('https://api.pinata.cloud/pinning/pinFileToIPFS',{method:'POST',body:form,headers:{Authorization:'Bearer '+process.env.PINATA_JWT},signal:AbortSignal.timeout(60000)})
 if(!r.ok)throw Error();return (await r.json()).IpfsHash
 },async bytes=>{
 if(!process.env.LIGHTHOUSE_API_KEY)throw Error()
 const form=new FormData();form.set('file',new Blob([bytes]),'asset')
 const r=await fetch('https://node.lighthouse.storage/api/v0/add?cid-version=1',{method:'POST',body:form,headers:{Authorization:'Bearer '+process.env.LIGHTHOUSE_API_KEY},signal:AbortSignal.timeout(60000)})
 if(!r.ok)throw Error();return (await r.json()).Hash
 }]
}
export async function generate(input,cfg,dir,progress=()=>{}){
 fs.mkdirSync(dir,{recursive:true})
 const multi=cfg.mode==='zip',files={},opts={limitInputPixels:16777216,failOn:'warning'}
 if(multi){
 let total=0,entries=0
 const names=new Set()
 const data=unzipSync(input,{filter:f=>{
 if(++entries>1100||f.originalSize>33554432||(total+=f.originalSize)>536870912||names.has(f.name))throw Error('Archive limit or duplicate entry')
 names.add(f.name);return /\.png$/i.test(f.name)
 }})
 for(const [key,v] of Object.entries(data))files[key]=Buffer.from(v)
 }else{if(cfg.supply!==1)throw Error('Single supply');files['01_Image/Original.png']=input}
 const groups=layers(Object.keys(files))
 let dims=''
 for(const bytes of Object.values(files)){
 const m=await sharp(bytes,opts).metadata(),d=m.width+'x'+m.height
 if((dims&&dims!==d)||!((multi?['png']:['png','jpeg','webp']).includes(m.format))||m.pages>1)throw Error('Use equal-size still layers')
 dims=d
 }
 const list=allowlist(cfg.wallets||[])
 fs.writeFileSync(dir+'/allowlist.json',JSON.stringify(list))
 let id=0;const seen=new Set(),visual=new Set()
 for(const chosen of draw(groups,cfg.supply,cfg.seed)){
 const attributes=chosen.map(({trait_type,value})=>({trait_type,value}))
 const dna=sha(JSON.stringify(attributes))
 if(seen.has(dna))throw Error('Duplicate DNA')
 seen.add(dna)
 const [base,...rest]=chosen
 const img=sharp(files[base.file],opts).ensureAlpha()
 if(rest.length)img.composite(rest.map(t=>({input:files[t.file]})))
 const png=await img.png().toBuffer(),hash=sha(png)
 if(visual.has(hash))throw Error('Identical output PNGs. Check opaque or redundant traits.')
 visual.add(hash);id++
 const image=await cid(png),meta=Buffer.from(JSON.stringify({name:cfg.title+(multi?' #'+id:''),description:cfg.description,artist:cfg.artist,attributes,dna,image:'ipfs://'+image}))
 fs.writeFileSync(dir+'/'+id+'.png',png);fs.writeFileSync(dir+'/'+id+'.json',meta)
 if(id===1||id%100===0||id===cfg.supply)progress('ASSETS',id+'/'+cfg.supply)
 }
 return {count:id,root:list?.root}
}
export async function pinAll(dir,count,providers,progress){
 const urls=[]
 for(let i=1;i<=count;i++){
 const path=dir+'/'+i,meta=fs.readFileSync(path+'.json')
 const image=await verifiedPin(fs.readFileSync(path+'.png'),providers)
 if(JSON.parse(meta).image!=='ipfs://'+image)throw Error('Image changed')
 urls.push('ipfs://'+await verifiedPin(meta,providers))
 progress('IPFS',i+'/'+count)
 }
 fs.writeFileSync(dir+'/uris.json',JSON.stringify(urls));return urls
}
