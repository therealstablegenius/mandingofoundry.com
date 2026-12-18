import {draw,layers} from './traits.mjs'
import {unzipSync,zipSync,strToU8} from 'fflate'
import {importer} from 'ipfs-unixfs-importer'
import {CarWriter} from '@ipld/car'
const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('')
const opts={cidVersion:1,rawLeaves:true,fileImportConcurrency:1,blockWriteConcurrency:1}
// Identify audio and cover images by their bytes, not by the file name.
const ascii=(b,i,n)=>String.fromCharCode(...b.subarray(i,i+n))
export function audioKind(b){
 if(ascii(b,0,3)==='ID3'||(b[0]===0xff&&(b[1]&0xe0)===0xe0&&(b[1]&0x06)!==0))return{ext:'mp3',mime:'audio/mpeg',label:'MP3'}
 if(ascii(b,0,4)==='RIFF'&&ascii(b,8,4)==='WAVE')return{ext:'wav',mime:'audio/wav',label:'WAV'}
 if(ascii(b,0,4)==='fLaC')return{ext:'flac',mime:'audio/flac',label:'FLAC'}
 if(ascii(b,0,4)==='OggS')return{ext:'ogg',mime:'audio/ogg',label:'OGG'}
 if(ascii(b,4,4)==='ftyp')return{ext:'m4a',mime:'audio/mp4',label:'M4A'}
 return null
}
export function imageKind(b){
 if(b[0]===0x89&&ascii(b,1,3)==='PNG')return{ext:'png',mime:'image/png'}
 if(b[0]===0xff&&b[1]===0xd8)return{ext:'jpg',mime:'image/jpeg'}
 if(ascii(b,0,4)==='RIFF'&&ascii(b,8,4)==='WEBP')return{ext:'webp',mime:'image/webp'}
 return null
}
self.onmessage=async({data:c})=>{
 try{
 const source=new Uint8Array(await c.art.arrayBuffer()),multi=c.mode==='zip',out=Object.create(null),supply=+c.supply
 let size=0,used=0,total=0
 const files=c.mode==='music'?{}:multi?unzipSync(source,{filter:f=>{
 if((size+=f.originalSize)>100000000||++total>1100||f.originalSize>16000000)throw Error('Use a smaller ZIP for in-browser export.')
 return /\.png$/i.test(f.name)
 }}):{'01_Image/Original.png':source}
 const seen=new Set(),manifest=[],blocks=new Map()
 const store={async put(cid,bytes){blocks.set(cid.toString(),{cid,bytes});return cid}}
 const put=async bytes=>{let cid;for await(const f of importer([{content:bytes}],store,opts))cid=f.cid;return 'ipfs://'+cid}
 let n=0
 if(c.mode==='music'){
 const audio=source,cover=new Uint8Array(await c.cover.arrayBuffer()),kind=audioKind(audio),ckind=imageKind(cover)
 if(!kind)throw Error('Choose an MP3, WAV, FLAC, OGG or M4A audio file.')
 if(!ckind)throw Error('Cover art must be a PNG, JPG or WebP image.')
 if(audio.length>52428800)throw Error('Keep audio under 50 MB for in-browser export.')
 if(audio.length+cover.length>64000000)throw Error('Browser export exceeded 64 MB. Use a smaller file.')
 const img=await createImageBitmap(new Blob([cover],{type:ckind.mime}))
 if(img.width*img.height>16777216){img.close();throw Error('Limit cover art to 16 megapixels.')}
 img.close()
 postMessage({progress:'Hashing track'})
 const animation_url=await put(audio),image=await put(cover),audioSHA256=await sha(audio)
 const attributes=[{trait_type:'Artist',value:c.artist}]
 if(c.genre?.trim())attributes.push({trait_type:'Genre',value:c.genre.trim()})
 if(+c.bpm>0)attributes.push({trait_type:'BPM',value:+c.bpm,display_type:'number'})
 if(+c.duration>0)attributes.push({trait_type:'Duration (seconds)',value:Math.round(+c.duration),display_type:'number'})
 attributes.push({trait_type:'Format',value:kind.label})
 out['1.'+kind.ext]=audio;out['1-cover.'+ckind.ext]=cover
 out['1.json']=strToU8(JSON.stringify({name:c.title,artist:c.artist,description:c.description,image,animation_url,attributes,
 properties:{category:'audio',files:[{uri:animation_url,type:kind.mime},{uri:image,type:ckind.mime}]},audio_sha256:audioSHA256,license_preference:c.license},null,2))
 manifest.push({id:1,image,animation_url,audio_sha256:audioSHA256});n=1
 postMessage({progress:'Track packed'})
 }else{
 const groups=layers(Object.keys(files))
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
 }}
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
