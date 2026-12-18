import {unzipSync} from 'fflate'
import {draw,layers} from './traits.mjs'
window.plan=async(file,supply,seed)=>{
 let total=0
 const files=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:f=>{
 if((total+=f.originalSize)>100000000||f.originalSize>16000000)throw Error('Archive too large for preview')
 return /\.png$/i.test(f.name)
 }})
 const groups=layers(Object.keys(files)),selected=draw(groups,supply,seed).next().value
 const canvas=document.createElement('canvas')
 let first=true
 for(const t of selected){
 const bytes=files[t.file],v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 if(v.getUint32(0)!==0x89504e47||v.getUint32(16)*v.getUint32(20)>16777216)throw Error('Invalid or oversized PNG')
 const img=await createImageBitmap(new Blob([bytes],{type:'image/png'}))
 if(first){canvas.width=img.width;canvas.height=img.height;first=false}
 if(img.width!==canvas.width||img.height!==canvas.height)throw Error('Layer dimensions differ')
 canvas.getContext('2d').drawImage(img,0,0);img.close()
 }
 return new Promise(r=>canvas.toBlob(r))
}
