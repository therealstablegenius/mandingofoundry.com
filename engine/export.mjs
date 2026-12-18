import {draw,layers} from './traits.mjs'
import {unzipSync,zipSync,strToU8} from 'fflate'
import {importer} from 'ipfs-unixfs-importer'
import {CarWriter} from '@ipld/car'
const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('')
const opts={cidVersion:1,rawLeaves:true,fileImportConcurrency:1,blockWriteConcurrency:1}
self.onmessage=async({data:c})=>{
 try{
 const source=new Uint8Array(await c.art.arrayBuffer()),multi=c.mode==='zip',out=Object.create(null),supply=+c.supply
 let size=0,used=0,total=0
 const files=multi?unzipSync(source,{filter:f=>{
 if((size+=f.originalSize)>100000000||++total>1100||f.originalSize>16000000)throw Error('Use a smaller ZIP for in-browser export.')
 return /\.png$/i.test(f.name)
 }}):{'01_Image/Original.png':source}
 const groups=layers(Object.keys(files)),seen=new Set(),manifest=[],blocks=new Map()
 const store={async put(cid,bytes){blocks.set(cid.toString(),{cid,bytes});return cid}}
 let n=0
 for(const traits of draw(groups,supply,c.seed)){
 let canvas
 for(const t of traits){
 const data=files[t.file]
 if(multi){
 const view=new DataView(data.buffer,data.byteOffset,data.length)
 if(view.getUint32(0)!==0x89504e47||view.getUint32(16)*view.getUint32(20)>16777216)throw Error('Check PNG size and format.')
 }
 const img=await createImageBitmap(new Blob([data],{type:multi?'image/png':c.art.type}))
 if(img.width*img.height>16777216)throw Error('Limit images to 16 megapixels.')
 canvas??=new OffscreenCanvas(img.width,img.height)
 if(canvas.width!==img.width||canvas.height!==img.height)throw Error('All layers must use identical dimensions.')
 canvas.getContext('2d').drawImage(img,0,0);img.close()
 }
 const bytes=new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer())
 if((used+=bytes.length)>64000000)throw Error('Browser export exceeded 64 MB. Use the Node engine for larger jobs.')
 let image
 for await(const f of importer([{content:bytes}],store,opts))image='ipfs://'+f.cid
 if(seen.has(image))throw Error('Two images match. Check hidden or duplicate layers.')
 seen.add(image);n++
 const attributes=traits.map(({trait_type,value})=>({trait_type,value}))
 const dna=await sha(strToU8(JSON.stringify(attributes)))
 out[n+'.png']=bytes
 out[n+'.json']=strToU8(JSON.stringify({name:c.title+(multi?' #'+n:''),artist:c.artist,description:c.description,image,attributes,dna,license_preference:c.license},null,2))
 manifest.push({id:n,image,dna})
 if(n===1||n%25===0||n===supply)postMessage({progress:n+' / '+supply+' images rendered'})
 }
 let root
 for await(const f of importer(Object.keys(out).sort().map(path=>({path,content:out[path]})),store,{...opts,wrapWithDirectory:true}))root=f.cid
 const car=CarWriter.create([root]),parts=[]
 const drain=(async()=>{for await(const chunk of car.out)parts.push(chunk)})()
 for(const b of blocks.values())await car.writer.put(b)
 await car.writer.close();await drain
 const archive=new Blob(parts,{type:'application/vnd.ipld.car'})
 out['proof.json']=strToU8(JSON.stringify({sourceSHA256:await sha(source),root:root.toString(),created:new Date().toISOString(),status:'Local export, unpinned and unminted',manifest},null,2))
 postMessage({archive,zip:new Blob([zipSync(out,{level:0})],{type:'application/zip'}),root:root.toString()})
 }catch(e){postMessage({error:e.message})}
}
