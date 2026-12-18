import fs from 'node:fs'
import {Readable} from 'node:stream'
import {pipeline} from 'node:stream/promises'
import {CarWriter} from '@ipld/car'
import {importer} from 'ipfs-unixfs-importer'
import PDFDocument from 'pdfkit'
import {sha} from './assets.mjs'
import {createHash} from 'node:crypto'
export async function pack(dir,cfg,report=()=>{}){
 const count=cfg.supply,entries=[],blocks=dir+'/blocks'
 fs.mkdirSync(blocks,{recursive:true})
 const names=new Map(),seen=new Set()
 const store={async put(cid,bytes){
 const key=cid.toString()
 if(!seen.has(key)){fs.writeFileSync(blocks+'/'+key,bytes);seen.add(key)}
 return cid}}
 async function* source(){
 for(let n=1;n<=count;n++)for(const ext of ['png','json']){
 const path=n+'.'+ext
 yield {path,content:fs.createReadStream(dir+'/'+path)}
 }}
 let root
 for await(const f of importer(source(),store,{cidVersion:1,rawLeaves:true,wrapWithDirectory:true,fileImportConcurrency:1,blockWriteConcurrency:1})){
 root=f.cid;if(f.path)names.set(f.path,f.cid.toString())
 }
 for(let i=1;i<=count;i++){
 const meta=JSON.parse(fs.readFileSync(dir+'/'+i+'.json'))
 if('ipfs://'+names.get(i+'.png')!==meta.image||!names.get(i+'.json'))throw Error('CAR manifest mismatch')
 entries.push({token:i,image:meta.image,metadata:'ipfs://'+names.get(i+'.json'),dna:meta.dna})
 }
 const {writer,out}=CarWriter.create([root]),dest=dir+'/collection.car'
 const sink=pipeline(Readable.from(out),fs.createWriteStream(dest))
 const {CID}=await import('multiformats/cid')
 for(const key of seen)await writer.put({cid:CID.parse(key),bytes:fs.readFileSync(blocks+'/'+key)})
 await writer.close();await sink
 fs.rmSync(blocks,{recursive:true,force:true})
 const hash=createHash('sha256')
 for await(const buf of fs.createReadStream(dest))hash.update(buf)
 const proof={title:cfg.title,artist:cfg.artist,licensePreference:cfg.license,generatedAt:new Date().toISOString(),sourceSHA256:cfg.digest,carSHA256:hash.digest('hex'),root:root.toString(),entries}
 fs.writeFileSync(dir+'/proof.json',JSON.stringify(proof,null,2))
 const pdf=new PDFDocument(),done=pipeline(pdf,fs.createWriteStream(dir+'/proof.pdf'))
 pdf.fontSize(22).text('Mandingo Foundry').moveDown().fontSize(14).text('Collection provenance record').moveDown().fontSize(11)
 for(const [k,v] of Object.entries(proof))if(k!=='entries')pdf.text(k+'  '+v).moveDown(.5)
 pdf.text('Items: '+count).moveDown().text('This record identifies local files. It does not certify copyright, originality, payment, publication or minting. See proof.json for the token manifest.');pdf.end();await done
 report('CAR',proof.root)
 return proof
}
export async function uploadCar(dir,root){
 const u=new URL(process.env.CAR_IMPORT_URL)
 if(u.protocol!=='https:'||!process.env.CAR_TOKEN)throw Error('Missing storage credentials')
 const r=await fetch(u,{method:'POST',headers:{Authorization:'Bearer '+process.env.CAR_TOKEN,'Content-Type':'application/vnd.ipld.car'},body:fs.createReadStream(dir+'/collection.car'),duplex:'half',redirect:'error',signal:AbortSignal.timeout(1800000)})
 if(!r.ok||(await r.json()).cid!==root)throw Error('CAR import unverified')
}
