const browserMode=window.foundry==='browser',paidMode=window.foundry==='checkout',localMode=window.foundry==='local'
const $=id=>document.getElementById(id), form=$('studio'),fields=form.elements,canvas=document.querySelector('.art canvas'),dlg=document.querySelector('dialog:not(#ez)'),panel=$('content')
const paths={eye:'M2 12Q12 -4 22 12Q12 28 2 12 M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0',upload:'M12 16V3m-6 6 6-6 6 6M3 15v5h18v-5',install:'M12 3v13m-6-6 6 6 6-6M3 16v5h18v-5',arrow:'M3 12h17m-6-6 6 6-6 6',expand:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',motion:'M12 3v4m0 10v4M3 12h4m10 0h4M5.6 5.6l2.8 2.8m7.2 7.2 2.8 2.8M5.6 18.4l2.8-2.8m7.2-7.2 2.8-2.8',tilt:'M8 3h8v18H8z M11 17.5h2',sound:'M4 9v6h4l5 4V5L8 9z M16 9a4 4 0 0 1 0 6 M19 6a8 8 0 0 1 0 12',wallet:'M3 7h17v13H3z M3 7l13-4v4 M15 13.5h2',mic:'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z M5 11a7 7 0 0 0 14 0 M12 18v3',play:'M7 5l12 7-12 7z'}
document.querySelectorAll('i').forEach(el=>el.innerHTML='<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="'+paths[el.dataset.i]+'"/></svg>')
function render(){
 const c=canvas.getContext('2d'),g=c.createLinearGradient(0,0,700,800)
 g.addColorStop(0,'#402920');g.addColorStop(.48,'#180e0b');g.addColorStop(1,'#030304');c.fillStyle=g;c.fillRect(0,0,800,800)
 c.filter='blur(25px)';c.fillStyle='#000000aa';c.beginPath();c.ellipse(415,705,195,24,0,0,7);c.fill();c.filter='none'
 const {sin,cos,hypot}=Math,im=c.getImageData(0,0,800,800),zbuf=new Float32Array(640000).fill(-999)
 function pos(t){return [sin(t)+2*sin(2*t),cos(t)-2*cos(2*t),-1.3*sin(3*t)]}
 for(let j=0;j<4800;j++){
 const t=j*Math.PI/2400,[x,y,z]=pos(t),[a,b,d]=pos(t+.001).map((v,i)=>v-[x,y,z][i]),h=hypot(a,b),l=hypot(h,d)
 for(let k=0;k<850;k++){
 const u=k*Math.PI/425,m=cos(u),n=sin(u),X=(-b*m-a*d/l*n)/h,Y=(a*m-b*d/l*n)/h,Z=h/l*n
 if(Z<0)continue
 const r=89+1.1*cos(72*u+12*t),px=Math.floor(400+94*x+r*X),py=Math.floor(467+94*y+r*Y),depth=z*94+r*Z
 const wave=sin(5*X-3*Y+2*t+3*Z),light=.53+.34*Z-.25*Y-.15*X+.045*cos(72*u+12*t)
 const shine=190*Math.pow(Math.max(0,1-4*(Y+.45*Z+.24*sin(4*X+t))**2),10)+95*Math.pow(1-Z,4)
 const red=(213+54*wave)*light+shine,green=(141+60*cos(5*Y+4*Z+t)+18*wave)*light+shine,blue=(38+26*wave)*light+shine
 for(const i of [px+800*py,px+800*py+1,px+800*py+800,px+800*py+801])if(depth>zbuf[i]){zbuf[i]=depth;im.data[i*4]=red;im.data[i*4+1]=green;im.data[i*4+2]=blue}
 }}
 c.putImageData(im,0,0)
}
render()
function badge(n){$('ordercount').textContent=n;$('ordercount').hidden=!n}
function add(tag,str,parent=panel){const e=document.createElement(tag);e.textContent=str;parent.append(e);return e}
function modal(title,msg){panel.replaceChildren();add('h2',title);if(msg)add('p',msg);dlg.showModal()}
$('close').onclick=()=>dlg.close()
$('expand').onclick=()=>{modal('Artwork');add('img','').src=art?$('preview').src:canvas.toDataURL()}
$('fees').onclick=()=>modal('Pricing','Single artwork costs $19. Collections of two or more cost $19 plus $0.05 per item. 100 items cost $24 and 10,000 cost $519. ETH quotes use a separate rate of 0.006 ETH plus 0.000015 ETH per item for collections. '+(paidMode?'Confirm the final quote before paying.':'Demo only. No payment or blockchain transaction occurs.'))
function contractInfo(){modal('What does this smart contract do?');panel.append($('contractinfo').content.cloneNode(true));dlg.classList.add('wide');dlg.addEventListener('close',()=>dlg.classList.remove('wide'),{once:true})}
$('contractlink').onclick=contractInfo;$('contractbtn').onclick=()=>location.assign('/contracts.html');$('decoderbtn').onclick=()=>location.assign('/decoder.html')
let promptEvent,art
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e})
$('install').onclick=async()=>{if(promptEvent){await promptEvent.prompt();promptEvent=null}else modal('Install Mandingo Foundry','On iPhone or iPad, open in Safari, tap Share and choose Add to Home Screen. In Chrome or Edge, look for Install app in the browser menu. Installation depends on browser support.')}
$('create').onclick=()=>{$('drop').focus()}
$('test').onclick=()=>fields.wallet.value='0x'+'1'.repeat(40)
function refresh(){
 const n=Number(fields.supply.value)||1
 $('chain').textContent=fields.network.value+' · '+fields.standard.value
 $('edition').textContent='1 of '+n
 $('price').textContent=fields.rail.value==='ETH'?(0.006+(n>1?n*.000015:0)).toFixed(6)+' ETH':(fields.rail.value==='Card'?'$':'')+(19+(n>1?n*.05:0)).toFixed(2)+(fields.rail.value==='USDC'?' USDC':'')
 fields.rail.querySelectorAll('option')[1].disabled=fields.network.value==='Polygon'
 if(fields.network.value==='Polygon'&&fields.rail.value==='ETH'){fields.rail.value='Card';return refresh()}
 const counter=$('count');cancelAnimationFrame(counter.frame);const start=performance.now()
 function roll(t){const x=quiet?1:Math.min(1,Math.max(0,(t-start)/400));counter.textContent=(art?Math.round(n*(1-(1-x)**3)):0).toLocaleString()+(art&&n===1?' planned token':' planned tokens');if(x<1)counter.frame=requestAnimationFrame(roll)}
 roll(start)
 $('nameplate').textContent=fields.title.value.trim()||(art?'Untitled':'Genesis Loop')
 $('by').textContent='by '+(fields.artist.value.trim()||(art?'Artist':'Mandingo Foundry'))
}
let cover=null
const music=()=>fields.mode.value==='music'
function player(f){const p=$('player');if(p.src)URL.revokeObjectURL(p.src);p.removeAttribute('src');p.hidden=!(f&&music());if(!p.hidden){p.src=URL.createObjectURL(f);p.load()}}
function display(f,preview=f){
 if($('preview').src.startsWith('blob:'))URL.revokeObjectURL($('preview').src)
 const shown=!!(f&&preview)
 art=f;if(f)$('vault').hidden=false;else if(!processing)$('vault').hidden=true;canvas.hidden=shown;$('badge').hidden=shown;$('preview').hidden=!shown;$('remove').hidden=!f
 if(shown)$('preview').src=URL.createObjectURL(preview)
 player(f)
 $('filename').textContent=f?f.name:music()?'Drag and drop your track':'Drag and drop your artwork'
 $('error').textContent='';refresh()
 $('proof').hidden=true;$('hash').textContent=''
 if(f){statusFX('Hashing artwork',true);f.arrayBuffer().then(b=>crypto.subtle.digest('SHA-256',b)).then(h=>{if(f!==art)return
 $('hash').textContent='SHA-256 · '+Array.from(new Uint8Array(h),x=>x.toString(16).padStart(2,'0')).join('')
 $('proof').hidden=false;statusFX('Local hash ready')})}
 else statusFX('Waiting for artwork')
}
async function choose(f){
 if(!f)return
 try{if(music()){
 if(f.size>52428800||!(/^audio\//.test(f.type)||/\.(mp3|wav|flac|ogg|m4a|aac)$/i.test(f.name)))throw Error('Choose an MP3, WAV, FLAC, OGG or M4A file up to 50 MB.')
 return display(f,cover)}
 if(fields.mode.value==='zip'){
 if(!browserMode&&window.foundry!=='private'&&f.size>10485760&&f.size<=524288000&&/\.zip$/i.test(f.name))return display(f,await(await fetch('/icon-512.png')).blob());if(!/\.zip$/i.test(f.name)||f.size>10485760)throw Error('Choose a ZIP up to 10 MB')
 const thumb=await plan(f,+fields.supply.value,fields.seed.value)
 return display(f,thumb)}
 if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>10485760)throw Error()
 const bitmap=await createImageBitmap(f);bitmap.close();display(f)}
 catch(e){display(null);modal('Check your file',e.message||'Choose a readable PNG, JPG or WebP image up to 10 MB.')}
}
$('drop').onclick=()=>$('file').click()
$('file').onchange=e=>{choose(e.target.files[0]);e.target.value=''}
$('drop').ondragover=e=>{e.preventDefault();$('drop').classList.add('over')}
$('drop').ondragleave=()=>$('drop').classList.remove('over')
$('drop').ondrop=e=>{e.preventDefault();$('drop').ondragleave();choose(e.dataTransfer.files[0])}
$('remove').onclick=()=>display(null)
// An 8-second demo track made in the browser, so anyone can try music mode without a file.
function sampleTrack(){const rate=22050,len=rate*8,buf=new ArrayBuffer(44+len*2),v=new DataView(buf),w=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)))
 w(0,'RIFF');v.setUint32(4,36+len*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,len*2,true)
 const notes=[220,261.63,329.63,392,329.63,261.63,196,246.94],beat=rate/2
 for(let i=0;i<len;i++){const n=Math.floor(i/beat)%notes.length,t=(i%beat)/rate,env=Math.exp(-t*5),kick=(i%rate<rate*.12)?Math.sin(2*Math.PI*55*t*(1-t*3))*Math.exp(-t*30)*.6:0
  const x=(Math.sin(2*Math.PI*notes[n]*i/rate)*.35+Math.sin(2*Math.PI*notes[n]*2*i/rate)*.08)*env+kick;v.setInt16(44+i*2,Math.max(-1,Math.min(1,x))*30000,true)}
 return new File([buf],'Genesis Loop.wav',{type:'audio/wav'})}
$('sample').onclick=()=>{fields.title.value||='Genesis Loop';fields.artist.value||='Mandingo Foundry';if(music())return choose(sampleTrack());canvas.toBlob(b=>display(new File([b],'Genesis Loop.png',{type:'image/png'})))}
$('coverbtn').onclick=()=>$('coverfile').click()
$('coverfile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return
 try{if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>10485760)throw Error();(await createImageBitmap(f)).close()
  cover=f;$('covername').textContent=f.name;$('coverbtn').textContent='Change cover art';if(art)display(art,cover)}
 catch{modal('Check your cover','Choose a PNG, JPG or WebP image up to 10 MB.')}}
form.oninput=()=>{refresh();$('saved').textContent=''}
function draft(action,value){return new Promise((res,rej)=>{
 const q=indexedDB.open('mandingofoundry',1);q.onupgradeneeded=()=>q.result.createObjectStore('draft')
 q.onerror=rej;q.onsuccess=()=>{const tx=q.result.transaction('draft','readwrite'),s=tx.objectStore('draft'),request=action==='put'?s.put(value,1):s[action](1);tx.oncomplete=()=>res(request.result);tx.onabort=rej}
})}
$('save').onclick=async()=>{try{await draft('put',{art,values:Object.fromEntries(new FormData(form))});$('saved').textContent='Saved locally. Reopen on this device to resume.'}catch{$('saved').textContent='Device storage unavailable.'}}
draft('get').then(d=>{if(d&&!art&&!fields.title.value){mode(d.values.mode);for(const k in d.values)if(k!=='rights'&&fields[k])fields[k].value=d.values[k];refresh();choose(d.art);$('saved').textContent='Local draft restored.'}}).catch(()=>{})
let id=crypto.randomUUID()
form.onsubmit=e=>{
 e.preventDefault()
 if(!art){$('drop').focus();return modal('Artwork required','Choose an image or use the sample artwork.')}
 if(browserMode)return runExport();
 if(!fields.artist.value.trim()||!fields.title.value.trim()||/^0x0+$/.test(fields.wallet.value))return modal('Check details','Enter a title, artist and nonzero receiving address.')
 const data=new FormData(form);data.set('art',art);data.set('id',id)
 modal(paidMode?'Review checkout':localMode?'Review local export':'Review demo order',fields.supply.value+' on '+fields.network.value+' · '+fields.standard.value+' · '+$('price').textContent+' via '+fields.rail.value)
 add('p',fields.title.value+' by '+fields.artist.value);add('p',fields.description.value);add('p','Delivery to '+fields.wallet.value);add('p',paidMode?'Payment authorizes publication of your files to IPFS and on-chain minting. Check the address and amount carefully.':localMode?'Generate local PNGs, metadata, a CAR archive and provenance records. No payment or mint.':'Due today $0.00. This stores your image and details privately for review. No NFT will be minted.')
 const btn=add('button',paidMode?'Continue to payment':localMode?'Generate files':'Submit demo order');btn.className='primary'
 btn.onclick=async()=>{statusFX('Submitting order',true);btn.disabled=true;btn.textContent='Uploading…'
 try{const r=await fetch('/api/orders',{method:'POST',headers:{'x-studio':'demo'},body:data});if(!r.ok)throw Error()
 const result=await r.json()
 if(result.checkout){
 const co=result.checkout
 if(co.url){location.assign(co.url);return}
 const msg=add('p','Confirm your chosen payment method.')
 const txHash=await payQuote(co,x=>msg.textContent=x)
 const v=await fetch('/api/v1/checkout/verify-crypto',{method:'POST',headers:{'Content-Type':'application/json','x-studio':'demo'},body:JSON.stringify({id:result.id,txHash})})
 if(!v.ok){statusFX('Payment unconfirmed');msg.textContent='Keep this transaction hash. Do not pay again. '+txHash;return}
 }
 id=crypto.randomUUID();form.reset();mode(false);draft('delete').catch(()=>{});$('saved').textContent=''
 statusFX('Order received');watch(result.id);modal(paidMode?'Payment verified':localMode?'Local export queued':'Demo order received','Order reference · '+result.id);add('button','View my orders').onclick=showOrders}
 catch{statusFX('Submission unconfirmed');btn.disabled=false;btn.textContent='Retry submission';add('p','Order unconfirmed. Check My orders and your connection. Sign in to the private site to submit.')}
 }
}
async function showOrders(){
 if(browserMode)return downloads()
 modal('My orders','Loading…')
 try{const list=await (await fetch('/api/orders',{cache:'no-store'})).json()
 badge(list.length);modal('My orders',list.length?'':'No orders yet.')
 for(const o of list){
 const item=add('article','');if(o.mode!=='zip')add('img','',item).src='/api/orders?id='+o.id;add('h3',o.title,item);add('small',o.status+' · '+new Date(o.created).toLocaleDateString(),item);add('p',o.artist+' · '+o.network+(o.paid?' · '+o.rail:' · $0 charged'),item);add('p',o.wallet,item)
 if(['LOCAL_READY','COMPLETE'].includes(o.status)){
 for(const filename of ['collection.car','proof.json','proof.pdf','allowlist.json','1.png','1.json']){
 const a=add('a',filename,item);a.href='/api/files/'+o.id+'/'+filename;a.download=filename;a.style.cssText='display:inline-block;margin:10px 15px 4px 0'}
 }else if(o.status==='WORKING'||o.status==='QUEUED'){add('button','Track job',item).onclick=()=>{watch(o.id);dlg.close()}}
 const link=add('a','Download metadata draft',item);link.download='metadata.json';link.href='data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify({name:o.title,description:o.description,artist:o.artist,image_sha256:o.hash,edition:'1 of '+o.supply},null,2))
 }}catch{modal('My orders','Reconnect and sign in to the private site to load your orders.')}
}
$('orders').onclick=showOrders
if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{})

function mode(m){
 const zip=m===true||m==='zip',song=m==='music'
 fields.mode.value=song?'music':zip?'zip':'single';fields.supply.value=zip?4:1;fields.seed.value='Genesis'
 $('group').hidden=!zip;$('seedrow').hidden=!zip;$('musicgroup').hidden=!song;$('sample').hidden=zip||paidMode;$('sample').textContent=song?'Try sample track':'Try sample art'
 $('single').setAttribute('aria-pressed',!zip&&!song);$('zip').setAttribute('aria-pressed',zip);$('music').setAttribute('aria-pressed',song)
 $('file').accept=song?'audio/*,.mp3,.wav,.flac,.ogg,.m4a':zip?'.zip':'image/png,image/jpeg,image/webp'
 $('hint').textContent=song?'MP3, WAV, FLAC, OGG or M4A up to 50 MB':zip?(!paidMode&&!localMode?'Layered PNG archive · ZIP up to 10 MB':'ZIP up to 500 MB · Preview up to 10 MB'):'PNG, JPG or WEBP up to 10 MB'
 display(null)
}
$('single').onclick=()=>mode(false);$('zip').onclick=()=>mode(true);$('music').onclick=()=>mode('music')
fields.seed.onchange=fields.supply.onchange=()=>{if(art&&fields.mode.value==='zip')choose(art)}
$('connect').onclick=async()=>{
 if(!window.ethereum){modal('No wallet found','Install or open a browser wallet, then press Connect wallet again. You can also paste a public receiving address. Never share a recovery phrase or private key.');const a=add('a','Create a wallet with AfroLedger ↗');a.href='https://afroledger.org/wallet-create';a.target='_blank';a.rel='noreferrer';return}
 try{const [address]=await window.ethereum.request({method:'eth_requestAccounts'});if(address){fields.wallet.value=address;$('connect').innerHTML='';$('connect').append('Connected · '+address.slice(0,6)+'…'+address.slice(-4));refresh()}}
 catch{modal('Wallet not connected','The request was cancelled or the wallet is locked. Try again, or paste your public receiving address.')}}
$('proof').onclick=()=>{const a=document.createElement('a');a.download='provenance.json';a.href='data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify({title:fields.title.value,artist:fields.artist.value,filename:art.name,sha256:$('hash').textContent.split(' ').pop(),created:new Date().toISOString(),status:'Local file fingerprint only. No ownership verification.'},null,2));a.click()}
function watch(key){
 const es=new EventSource('/api/v1/stream/'+key)
 es.onmessage=e=>{const {step,detail}=JSON.parse(e.data);const done=['REVIEW','COMPLETE','ERROR'].includes(step);statusFX(detail,!done);if(done){es.close();if(step==='COMPLETE'&&dlg.open)showOrders()}}
 es.onerror=()=>{es.close();statusFX('Stream offline · Check orders')}
}
refresh()

if(localMode||paidMode){
 $('allow').hidden=false
 document.querySelector('.demo').textContent=paidMode?'Checkout live':'Local export'
 document.querySelector('.price small').textContent=paidMode?'Review your quote before payment.':'Sample pricing. Local exports are free.'
 if(paidMode){$('test').hidden=true;$('sample').hidden=true}
}

let processing=false,latest,links=[],exports=0
function downloads(){
 if(!latest)return modal('My exports','No files generated in this session yet. Create an export and save your files before closing the studio.')
 modal('Your export is ready','These files are on this device. Save both before closing the page. Nothing has been minted or published.')
 add('p','Local CIDv1 · '+latest.root)
 for(const url of links)URL.revokeObjectURL(url)
 links=[]
 for(const [label,file,ext] of [['Download files and metadata',latest.zip,'zip'],['Download IPFS archive',latest.archive,'car']]){
 const a=add('a',label);a.href=URL.createObjectURL(file);a.download='mandingo-foundry.'+ext;links.push(a.href);a.className='primary';a.style.display='block'
 }
}
async function runExport(){
 if(processing)return
 const c=Object.fromEntries(new FormData(form));c.art=art
 if(c.mode==='music'){c.cover=cover||await new Promise(r=>canvas.toBlob(r));c.duration=$('player').duration||0}
 if(!c.title.trim()||!c.artist.trim())return modal('Check details','Enter a title and an artist name.')
 const w=new Worker('/export.js')
 const btn=document.querySelector('form .primary')
 const done=()=>{processing=false;btn.disabled=false;btn.textContent='Generate export';w.terminate()}
 const fail=message=>{done();statusFX('Export interrupted');modal('Export interrupted',message)}
 w.onerror=()=>fail('This browser could not run the image processor. Try an updated browser or the standalone Node service.')
 w.onmessage=({data})=>{
 if(data.error)return fail(data.error)
 if(data.progress){btn.textContent=data.progress;return}
 latest=data;done();badge(++exports);statusFX('Local export ready');downloads()
 }
 processing=true;statusFX('Preparing files',true);btn.disabled=true;btn.textContent='Preparing files…';w.postMessage(c)
}
if(browserMode){
 document.querySelector('.demo').textContent='Browser mode · Export only'
 document.querySelector('.demo').title='Files are made on your device. Minting and payment are not open yet.'
 document.querySelector('.stage p').textContent='Prepare NFT artwork and metadata in your browser.'
 $('orderslabel').textContent='My exports'
 $('fees').onclick=()=>modal('Pricing','Browser exports are free. Planned minting costs $19 for a single artwork or $19 plus $0.05 per item for a collection. Paid minting is not open yet.')
 document.querySelector('.price small').textContent='Planned minting fee. Exporting is free today.'
 document.querySelector('.price b').textContent='Minting estimate'
 fields.wallet.required=false
 fields.rail.closest('label').hidden=true
 $('walletlbl').textContent='Receiving wallet (optional)'
 $('test').hidden=true
 document.querySelector('.check').lastChild.textContent='I own this artwork or have permission to prepare it for minting.'
 document.querySelector('form .primary').textContent='Generate export'
 $('music').hidden=false
 $('save').insertAdjacentHTML('beforebegin','<p>Free local ZIP and CAR export. Save up to 64 MB of rendered artwork per export. Minting is not enabled.</p>')
}
form.addEventListener('invalid',e=>{const d=e.target.closest('details');if(d)d.open=true},true)
