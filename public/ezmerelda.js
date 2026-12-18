// Ask Ezmerelda: question-and-answer panel. Answers come from /api/ezmerelda; she cannot mint, pay or sign.
(()=>{
const $=id=>document.getElementById(id),box=$('ez'),log=$('ezlog'),input=$('ezq')
const starters=['How do I set up a trait collection ZIP?','What is ERC-2981?','How do I keep my NFT files safe on IPFS?']
function el(tag,cls,text,parent){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;parent.append(e);return e}
function chips(){const row=el('div','ezchips',null,log);for(const q of starters){const b=el('button','',q,row);b.type='button';b.onclick=()=>{input.value=q;send()}}}
function open(){if(!log.childElementCount){el('p','ezmsg ezbot',"I'm Ezmerelda. Ask me about NFTs, smart contracts, IPFS or using this studio. I answer questions only: I can't mint, pay or move anything.",log);chips()}box.showModal();input.focus()}
async function send(){
 const q=input.value.trim();if(!q)return
 input.value='';el('p','ezmsg ezyou',q,log)
 const wait=el('p','ezmsg ezbot ezwait','Checking the vault…',log);log.scrollTop=log.scrollHeight
 try{
  const r=await fetch('/api/ezmerelda',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({question:q})})
  const d=await r.json();if(!r.ok)throw Error(d.error)
  wait.remove();const m=el('div','ezmsg ezbot',null,log);el('p','',d.answer,m)
  if(d.sources?.length){const s=el('small','ezsrc','Source: ',m);s.append(d.sources.map(x=>x.id+' · '+x.q).join(' | '))}
  if(d.related?.length){const row=el('div','ezchips',null,m);for(const x of d.related.slice(0,2)){const b=el('button','',x.q,row);b.type='button';b.onclick=()=>{input.value=x.q;send()}}}
  el('small','ezmode',d.mode==='ollama'?'Ezmerelda · checked against cited sources':d.mode==='refused'?'Blocked for your safety':'From the knowledge base'+(d.receipt?' · receipt '+d.receipt:''),m)
 }catch(e){wait.textContent='Ezmerelda is offline right now. Try again in a moment.';wait.classList.remove('ezwait')}
 log.scrollTop=log.scrollHeight
}
$('askez').onclick=open
$('ezclose').onclick=()=>box.close()
$('ezform').onsubmit=e=>{e.preventDefault();send()}
})()
