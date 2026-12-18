import fs from "node:fs"
import {generate} from './assets.mjs'
import {pack} from './car.mjs'
import {zipSync} from 'fflate'
import sharp from 'sharp'
const z={}
for(let i=0;i<4;i++)for(let j=0;j<10;j++){
const pixels=Buffer.alloc(64)
pixels.set([j*22,120,i*64,255],i*4)
z[i+'_position/'+j+'#'+(1+j)+'.png']=await sharp(pixels,{raw:{width:4,height:4,channels:4}}).png().toBuffer()
}
fs.mkdirSync("build",{recursive:true})
const cfg={supply:10000,mode:'zip',seed:'HRM-10000',title:'Scale test'}
await generate(zipSync(z),cfg,'./build/scale',(_,t)=>{if(t.startsWith('1000')||t.startsWith('5000'))console.log(t)})
const proof=await pack('./build/scale',cfg);console.log(proof.root,proof.entries.length,new Set(proof.entries.map(e=>e.image)).size)
