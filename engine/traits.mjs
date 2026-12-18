export function layers(entries){
 const map=new Map()
 for(const file of entries.sort()){
 const m=/^(?:[^/]+\/)?([^/]+)\/([^/#]+)(?:#([1-9]\d{0,5}))?\.png$/i.exec(file)
 if(!m||file.includes('..')||file.includes('\\'))throw Error('Use Layer/Trait#Weight.png with weights from 1 to 999999')
 const [,key,value,weight]=m
 if(!map.has(key))map.set(key,[])
 const group=map.get(key)
 if(group.some(x=>x.value===value))throw Error('Duplicate trait')
 group.push({file,trait_type:key.replace(/^\d+_/,''),value,w:BigInt(weight||10)})
 }
 if(!map.size||map.size>32||entries.length>1024)throw Error('Expected 1–32 layers and up to 1024 PNGs')
 return [...map.keys()].sort().map(k=>map.get(k))
}
// Weighted selection without replacement. Each prefix tracks remaining product mass.
export function* draw(groups,count,seed){
 if(!Number.isInteger(count)||count<1||count>10000||!seed)throw Error('Check supply and seed')
 if(groups.reduce((s,g)=>s*BigInt(g.length),1n)<BigInt(count))throw Error('Not enough trait combinations')
 let state=2166136261
 for(const b of new TextEncoder().encode(seed))state=Math.imul(state^b,16777619)>>>0
 function roll(n){
 let v=0n,range=1n
 while(range<n){state=(state+0x6D2B79F5)>>>0;let t=Math.imul(state^state>>>15,1|state);t^=t+Math.imul(t^t>>>7,61|t);v=(v<<32n)+BigInt((t^t>>>14)>>>0);range<<=32n}
 return v*n/range
 }
 const suffix=[1n]
 for(const g of [...groups].reverse())suffix.unshift(suffix[0]*g.reduce((a,b)=>a+b.w,0n))
 const root={mass:suffix[0],children:new Map()}
 for(let i=0;i<count;i++){
 let node=root,prefix=1n,r=roll(root.mass)
 const path=[root],chosen=[]
 for(const [j,g] of groups.entries()){
 for(const t of g){
 let child=node.children.get(t)
 const mass=child?.mass??prefix*t.w*suffix[j+1]
 if(r>=mass){r-=mass;continue}
 if(!child){child={mass,children:new Map()};node.children.set(t,child)}
 node=child;prefix*=t.w;path.push(node);chosen.push(t);break
 }}
 for(const p of path)p.mass-=prefix
 yield chosen
 }}
