import solc from 'solc'
import fs from 'node:fs'
const sources=Object.fromEntries(['SaaSPaymentSplitter.sol','NFTStudioFactory.sol'].map(f=>[f,{content:fs.readFileSync(f,'utf8')}]))
const out=JSON.parse(solc.compile(JSON.stringify({language:'Solidity',sources,settings:{optimizer:{enabled:true,runs:200},evmVersion:'shanghai',outputSelection:{'*':{'*':['abi','evm.bytecode.object','evm.deployedBytecode.object']}}}}),{import:p=>({contents:fs.readFileSync('node_modules/'+p,'utf8')})}))
for(const e of out.errors||[])console.log(e.formattedMessage)
if(out.errors?.some(e=>e.severity==='error'))process.exit(1)
fs.mkdirSync('build',{recursive:true})
for(const f in sources)for(const [n,o] of Object.entries(out.contracts[f])){console.log(n,o.evm.bytecode.object.length/2);fs.writeFileSync('build/'+n+'.json',JSON.stringify(o))}
