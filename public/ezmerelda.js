// Ask Ezmerelda: question-and-answer panel. Answers come from /api/ezmerelda; she cannot mint, pay or sign.
(()=>{
const $=id=>document.getElementById(id),box=$('ez'),log=$('ezlog'),input=$('ezq')
const still=()=>document.body.classList.contains('still')||matchMedia('(prefers-reduced-motion: reduce)').matches
function type(node,text){if(still()){node.textContent=text;return Promise.resolve()}return new Promise(done=>{let i=0;const t=setInterval(()=>{i+=Math.max(2,Math.ceil(text.length/90));node.textContent=text.slice(0,i);log.scrollTop=log.scrollHeight;if(i>=text.length){clearInterval(t);done()}},16)})}

// Voice: the browser's own speech service, tuned like Ezmerelda on therealhowardrice.cricket.
const canSpeak='speechSynthesis' in window&&typeof SpeechSynthesisUtterance!=='undefined'
let voiceOn=canSpeak;try{if(localStorage.getItem('ezVoice')==='off')voiceOn=false}catch{}
function female(){try{const vs=speechSynthesis.getVoices()||[];for(const n of ['samantha','zira','jenny','aria','ava','allison','susan','karen','moira','fiona','veena','female','woman']){const v=vs.find(x=>x.name.toLowerCase().includes(n));if(v)return v}return vs.find(x=>/^en/i.test(x.lang))||null}catch{return null}}
if(canSpeak){try{speechSynthesis.getVoices();speechSynthesis.onvoiceschanged=()=>speechSynthesis.getVoices()}catch{}}
const clean=t=>String(t).replace(/\s*\[K\d+\]/g,'').replace(/[`*_#]/g,'').replace(/—/g,', ').replace(/\s+/g,' ').trim()
function say(text,force){if(!canSpeak||(!voiceOn&&!force))return;try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(clean(text));u.rate=.96;u.pitch=1.12;const v=female();if(v)u.voice=v;u.onstart=()=>box.classList.add('speaking');u.onend=u.onerror=()=>box.classList.remove('speaking');speechSynthesis.speak(u)}catch{}}
function hush(){try{if(canSpeak)speechSynthesis.cancel()}catch{}box.classList.remove('speaking')}
function voiceBtn(){const b=$('ezvoice');b.hidden=!canSpeak;b.setAttribute('aria-pressed',voiceOn);b.setAttribute('aria-label',voiceOn?'Voice on':'Voice off');b.title=b.getAttribute('aria-label')}
$('ezvoice').onclick=()=>{voiceOn=!voiceOn;try{localStorage.setItem('ezVoice',voiceOn?'on':'off')}catch{};voiceBtn();if(!voiceOn)hush();else say('Voice on. I am right here in the signal.')}
voiceBtn()
function replay(parent,text){if(!canSpeak)return;const b=el('button','ezplay',null,parent);b.type='button';b.setAttribute('aria-label','Hear this answer');b.title='Hear this answer';b.innerHTML='<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M7 5l12 7-12 7z"/></svg> Hear it';b.onclick=()=>say(text,true)}
// Ask out loud, where the browser offers speech recognition.
const Rec=window.SpeechRecognition||window.webkitSpeechRecognition
let rec,listening=false
if(Rec){$('ezmic').hidden=false;$('ezmicnote').hidden=false
 $('ezmic').onclick=()=>{if(listening){rec.stop();return}
  hush();rec=new Rec();rec.lang='en-US';rec.interimResults=true;rec.maxAlternatives=1
  rec.onstart=()=>{listening=true;$('ezmic').setAttribute('aria-pressed',true);$('ezmic').classList.add('live');input.placeholder='Listening…'}
  rec.onresult=e=>{let t='';for(const r of e.results)t+=r[0].transcript;input.value=t;if(e.results[e.results.length-1].isFinal){rec.stop();send()}}
  rec.onerror=e=>{if(e.error==='not-allowed'||e.error==='service-not-allowed')input.placeholder='Microphone blocked. Type your question instead.'}
  rec.onend=()=>{listening=false;$('ezmic').setAttribute('aria-pressed',false);$('ezmic').classList.remove('live');if(input.placeholder==='Listening…')input.placeholder='Ask Ezmerelda a question'}
  try{rec.start()}catch{}}}
const starters=['How do I set up a trait collection ZIP?','What is ERC-2981?','How do I keep my NFT files safe on IPFS?']
function el(tag,cls,text,parent){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;parent.append(e);return e}
function chips(){const row=el('div','ezchips',null,log);for(const q of starters){const b=el('button','',q,row);b.type='button';b.onclick=()=>{input.value=q;send()}}}
async function open(){box.showModal();input.focus()
 if(log.childElementCount)return
 const m=el('div','ezmsg ezbot',null,log),hi=el('p','ezvoice','I am Ezmerelda—part tactical co-pilot, part late-night signal on Blueback Radio.',m)
 el('p','',"Ask me about NFTs, smart contracts, IPFS or using this studio. I answer questions only: no minting, no payments, no moving funds.",m);chips()
 try{const g=await (await fetch('/api/ezmerelda')).json();if(g.greeting)hi.textContent=g.greeting}catch{}
 say(hi.textContent)}
async function send(){
 const q=input.value.trim();if(!q)return
 hush()
 input.value='';el('p','ezmsg ezyou',q,log)
 const wait=el('p','ezmsg ezbot ezwait','Tuning the signal…',log);log.scrollTop=log.scrollHeight;$('askez').classList.add('busy');box.classList.add('busy')
 try{
  const r=await fetch('/api/ezmerelda',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({question:q})})
  const d=await r.json();if(!r.ok)throw Error(d.error)
  wait.remove();const m=el('div','ezmsg ezbot',null,log)
  if(d.opener)el('p','ezvoice ezopen',d.opener,m)
  const spoken=[d.opener,d.answer,d.maxim].filter(Boolean).join(' ')
  say(spoken)
  await type(el('p','','',m),d.answer)
  if(d.maxim)el('p','ezvoice',d.maxim,m)
  replay(m,spoken)
  if(d.sources?.length){const s=el('small','ezsrc','Source: ',m);s.append(d.sources.map(x=>x.id+' · '+x.q).join(' | '))}
  if(d.related?.length){const row=el('div','ezchips',null,m);for(const x of d.related.slice(0,2)){const b=el('button','',x.q,row);b.type='button';b.onclick=()=>{input.value=x.q;send()}}}
  el('small','ezmode',d.mode==='ollama'?'Ezmerelda · checked against cited sources':d.mode==='refused'?'Blocked for your safety':'From the knowledge base'+(d.receipt?' · receipt '+d.receipt:''),m)
 }catch(e){wait.textContent='Ezmerelda is offline right now. Try again in a moment.';wait.classList.remove('ezwait')}
 $('askez').classList.remove('busy');box.classList.remove('busy');log.scrollTop=log.scrollHeight
}
$('askez').onclick=open
$('ezclose').onclick=()=>box.close()
box.addEventListener('close',()=>{hush();if(listening)rec.stop()})
$('ezform').onsubmit=e=>{e.preventDefault();send()}
})()
