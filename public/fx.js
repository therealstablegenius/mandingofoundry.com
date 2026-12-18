const E=id=>document.getElementById(id)
let quiet=matchMedia('(prefers-reduced-motion: reduce)').matches,audio,on=false,hot=false,mx=.5,my=.5
function flag(id,state,label){const b=E(id);b.setAttribute('aria-pressed',state);b.setAttribute('aria-label',label);b.title=label}
function motion(){document.body.classList.toggle('still',quiet);flag('motion',!quiet,quiet?'Motion off':'Motion on');E('alien-canvas').hidden=quiet;const v=document.querySelector('.brand .logo');if(v){quiet?v.pause():v.play().catch(()=>{})}}
motion();E('motion').onclick=()=>{quiet=!quiet;motion()}
function tone(hz,vol=.035,d=.25){
 if(!on)return
 for(const n of [1,1.5]){
 const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime
 o.frequency.value=hz*n;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.014);g.gain.exponentialRampToValueAtTime(.0001,t+d)
 o.connect(g).connect(audio.destination);o.start();o.stop(t+d+.02)
 }}
E('audio').onclick=async()=>{try{audio??=new (window.AudioContext||window.webkitAudioContext)();await audio.resume();on=!on;flag('audio',on,on?'Sound on':'Sound off');tone(55,.14,.8)}catch{flag('audio',false,'Sound unavailable')}}
document.querySelectorAll('button').forEach(b=>b.onmouseenter=()=>tone(730,.009,.11))
function decode(el,text){
 clearInterval(el.timer);el.textContent=text;el.setAttribute('aria-label',text)
 if(quiet)return
 let i=0;el.timer=setInterval(()=>{i+=3;el.textContent=[...text].map((c,j)=>j<i||c===' '?c:'◈⬡⌖01X'[Math.floor(Math.random()*6)]).join('');if(i>=text.length)clearInterval(el.timer)},35)
}
decode(document.querySelector('.kicker'),'HOWARD RICE MEDIA  /  NFT STUDIO')
function statusFX(text,busy=false){if(busy)E('vault').hidden=false;hot=busy;document.body.classList.toggle('busy',busy);decode(E('statusText'),text);tone(busy?55:740,busy?.1:.03,busy?.7:.3)}
function tilt(el,x,y){
 if(quiet)return
 el.style.setProperty('--x',100*x+'%');el.style.setProperty('--y',100*y+'%')
 if(el.closest('aside'))el.style.transform='perspective(1000px) rotateX('+((.5-y)*11)+'deg) rotateY('+((x-.5)*12)+'deg)'
}
const observer=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('unveil');observer.unobserve(e.target)}}))
document.querySelectorAll('.panel').forEach(el=>{
 observer.observe(el)
 el.onpointermove=e=>{if(e.pointerType==='touch')return;const r=el.getBoundingClientRect();tilt(el,(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)}
 el.onpointerleave=()=>{el.style.transform='';el.style.removeProperty('--x');el.style.removeProperty('--y')}
})
if('DeviceOrientationEvent'in window&&matchMedia('(pointer:coarse)').matches){
 E('gyro').hidden=false
 let enabled=false
 const rotate=e=>tilt(document.querySelector('aside .panel'),.5+Math.max(-.5,Math.min(.5,e.gamma/60)),.5+Math.max(-.5,Math.min(.5,(e.beta-45)/90)))
 E('gyro').onclick=async()=>{try{if(!enabled&&DeviceOrientationEvent.requestPermission&&await DeviceOrientationEvent.requestPermission()!=='granted')return
 enabled=!enabled;window[enabled?'addEventListener':'removeEventListener']('deviceorientation',rotate);flag('gyro',enabled,enabled?'Disable tilt':'Enable tilt');if(!enabled)tilt(document.querySelector('aside .panel'),.5,.5)}catch{flag('gyro',false,'Tilt unavailable')}}
}
function depth(){
 if(quiet)return
 const s=Math.min(scrollY,430)
 E('back').style.transform='translate3d('+(mx-.5)*-17+'px,'+(s*.04+(my-.5)*8)+'px,0)'
 E('front').style.transform='translate3d('+(mx-.5)*5+'px,'+s*.018+'px,0)'
 document.querySelector('.brand .logo').style.transform='translate3d('+(mx-.5)*9+'px,'+(my-.5)*9+'px,0)'
}
addEventListener('pointermove',e=>{mx=e.clientX/innerWidth;my=e.clientY/innerHeight;depth()},{passive:true});addEventListener('scroll',depth,{passive:true})
function dust(){
 const cv=E('alien-canvas'),gl=cv.getContext('webgl2',{alpha:true,antialias:false})
 if(!gl)return
 const p=gl.createProgram()
 for(const [type,src] of [[gl.VERTEX_SHADER,`#version 300 es
 uniform float time; uniform vec2 mouse; out float light;
 float hash(float n){return fract(sin(n*127.1)*43758.5453);}
 void main(){
 float i=float(gl_VertexID)+1.,z=hash(i*3.1);
 vec2 v=vec2(hash(i)+.022*sin(i+time*.32),fract(hash(i*2.)+time*(.009+.018*z)));
 vec2 r=v-mouse;float d=length(r);float a=1.9*exp(-10.*d);
 v=mouse+mat2(cos(a),sin(a),-sin(a),cos(a))*r;
 gl_Position=vec4(v*2.-1.,0.,1.);gl_PointSize=2.+z*5.;light=.25+.65*z;
 }`],[gl.FRAGMENT_SHADER,`#version 300 es
 precision mediump float;in float light;out vec4 col;
 void main(){float d=distance(gl_PointCoord,vec2(.5));col=vec4(1.,.76,.27,light*(exp(-12.*d)+.3*exp(-90.*d*d)));}`]]){
 const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);gl.attachShader(p,sh)}
 gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))return
 gl.useProgram(p);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE,gl.ONE,gl.ONE)
 const u=gl.getUniformLocation(p,'time'),v=gl.getUniformLocation(p,'mouse')
 let last=0,t=0
 function frame(now){
 requestAnimationFrame(frame);if(quiet||document.hidden)return
 if(cv.width!==innerWidth||cv.height!==innerHeight){cv.width=innerWidth;cv.height=innerHeight;gl.viewport(0,0,cv.width,cv.height)}
 t+=Math.min(50,now-last)*(hot?.006:.001);last=now;gl.clear(gl.COLOR_BUFFER_BIT);gl.uniform1f(u,t);gl.uniform2f(v,mx,1-my);gl.drawArrays(gl.POINTS,0,400)
 }
 requestAnimationFrame(frame)
}
dust()
