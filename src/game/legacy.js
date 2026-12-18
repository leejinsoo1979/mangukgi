/* Game screen, sound, controls and the 3D arcade around the board. Moved as-is from the single-page version;
   typed modules replace it piece by piece. */
import {Seoul88,IN,bcd,claimOf} from '../emu/seoul88';
import {PARTS,parseZip,parseGameDataHtml,checkRom} from '../emu/rom';
import * as Arcade3D from '../arcade3d/arcade3d.js';

const $=i=>document.getElementById(i);
/* ---------- board model: src/emu (shared with the server) ---------- */

/* ---------- rendering ---------- */
const C=$('c'),ctx=C.getContext('2d',{alpha:false});
let mode='remaster',view3d=false,want3d=false;try{const v=localStorage.getItem('s88mode');if(v==='classic')mode='classic';if(v==='arcade'){mode='classic';want3d=true}}catch(_){}
const raw2=document.createElement('canvas');raw2.width=512;raw2.height=672;const rctx2=raw2.getContext('2d',{alpha:false,willReadFrequently:true}),rimg2=rctx2.createImageData(512,224),rout2=new Uint32Array(rimg2.data.buffer);let M2=null,sideTick=0,M2s=[],sidePend=[],sideSlot=0;const raw2a=document.createElement('canvas');raw2a.width=512;raw2a.height=224;const rctxA=raw2a.getContext('2d',{alpha:false,willReadFrequently:true});
/* each side board is switched on at a different moment; a board still catching up keeps its tube dark, like a machine warming up */
function makeSides(){if(M2s.length||!rom)return;const r=Math.random;[0,1300+(r()*700|0),2900+(r()*900|0)].forEach(k=>{M2s.push(new Seoul88(rom[PARTS[0]]));sidePend.push(k)});M2=M2s[0]}
function stepSides(){for(let k=0;k<M2s.length;k++){const m=M2s[k];m.step();for(let j=0;j<24&&sidePend[k]>0;j++,sidePend[k]--)m.step()}}
function drawSide(){const k=sideSlot++%3,m=M2s[k];if(!m||sidePend[k]>0)return;drawNative(m.mem);rout2.set(pix);rctx2.putImageData(rimg2,0,k*224);if(k===2)rctxA.putImageData(rimg2,0,0);Arcade3D.side();if(titleOn&&k===2)Arcade3D.frame()}
const raw=document.createElement('canvas');raw.width=512;raw.height=224;const rctx=raw.getContext('2d',{alpha:false,willReadFrequently:true}),rimg=rctx.createImageData(512,224),rout=new Uint32Array(rimg.data.buffer);
const low=document.createElement('canvas');low.width=1024;low.height=448;const lctx=low.getContext('2d',{alpha:false});
const img=lctx.createImageData(1024,448),out=new Uint32Array(img.data.buffer),pix=new Uint32Array(512*224);
let fg,reels,pal;
function decode(b){const plane=b.length/4,o=new Uint8Array(plane*8);for(let i=0;i<plane;i++)for(let x=0;x<8;x++)for(let p=0;p<4;p++)o[i*8+x]|=((b[(3-p)*plane+i]>>(7-x))&1)<<p;return o}
const perm=p=>(p&3)|((p&8)>>1)|((p&4)<<1);
/* The text layer's graphics ROM orders its bit planes differently from the reel ROMs: bits 0-1 are swapped as well.
   Read like the reels, the paytable flags and the double-up cards came out in the wrong, washed-out colours. */
const fgPerm=p=>((p&1)<<1)|((p&2)>>1)|((p&4)<<1)|((p&8)>>1);
let cab;/* v8 cabinet palette: slightly richer reds, blues and golds on the reel layer */
function cabinet(color){let r=color&255,g=(color>>>8)&255,b=(color>>>16)&255;
 if(r>=105&&r>1.6*g&&r>1.6*b){r=Math.min(255,Math.round(r*1.24+9));g=Math.max(20,g);b=Math.max(10,b)}
 else if(b>=65&&b>1.4*r&&b>1.3*g){b=Math.min(255,Math.round(b*1.22+20));g=Math.min(255,g+22);r=Math.min(255,r+5)}
 else if(r>100&&g>65&&b<.5*g){r=Math.min(255,Math.round(r*1.10+8));g=Math.min(255,Math.round(g*1.15+8))}
 return (0xff000000|r|(g<<8)|(b<<16))>>>0}
const edge=p=>p===12||p===14;
/* Screen composition from the user's v8 file: fg tiles, reel layer with tile banks, FEVER header strip layer, win display alignment */
function drawNative(m){
 const fever=m[0xf2bc]!==0;
 for(let y=0;y<224;y++){const yy=y+16;
  for(let c=0;c<64;c++){
   const j=(yy>>3)*64+c,fa=m[0xe800+j],fo=(m[0xe000+j]|((fa&240)<<4))*64+(yy&7)*8;
   const ry=(yy+m[0xd000+c])&255,ri=(ry>>5)*64+c,ra=m[0xc800+ri],ro=(m[0xc000+ri]|(ra&48)<<4)*256+(ry&31)*8;
   const y3=(yy+m[0xd600+c])&255,j3=(y3>>5)*64+c+1536,v3=m[0xc000+j3],a3=m[0xc800+j3],o3=(v3|((a3&48)<<4))*256+(y3&31)*8;
   const y1=(yy+m[0xd200+c])&255,j1=(y1>>5)*64+c+512,v1=m[0xc000+j1],o1=(v1|((m[0xc800+j1]&48)<<4))*256+(y1&31)*8,a1=(m[0xc800+j1]&15)*16;
   const y2=(yy+m[0xd400+c])&255,j2=(y2>>5)*64+c+1024,v2=m[0xc000+j2],o2=(v2|((m[0xc800+j2]&48)<<4))*256+(y2&31)*8,a2=(m[0xc800+j2]&15)*16;
   const reveal=y>=65&&y<181&&c>=9&&c<=62&&(c-9)%11<10;
   for(let x=0;x<8;x++){
    const f=fever&&y>=16&&y<24&&(fa===0xe1||fa===0xe3)?0:fg[fo+x],p2=v2===255?0:reels[o2+x],p1=v1===255?0:reels[o1+x],r=reveal?reels[ro+x]:0,p3=v3===255||y>=30?0:reels[o3+x];
    let fc=pal[0][(fa&15)*16+fgPerm(f)];if(y>=44&&y<58&&c>=9&&f===2&&(fa&15)===0)fc=0xff9a613c;
    const dg=p2&&a2===240?(p2===14?0xffe7e9e8:p2===12?0xff92999a:pal[1][a2+perm(p2)]):pal[1][a2+perm(p2)];
    pix[y*512+c*8+x]=f?fc:p2?dg:p1?pal[1][a1+perm(p1)]:r?(mode==='classic'||(fever&&edge(r))?pal[1][(ra&15)*16+perm(r)]:cab[(ra&15)*16+perm(r)]):p3?pal[1][(a3&15)*16+perm(p3)]:0xff000000}}}
 if(m[0xf2ea]===0x19&&(m[0xf8a5]|m[0xf8a6]|m[0xf8a7])){
  for(let y=192;y<=198;y++)for(let x=112;x<408;x++){const a=y*512+x,v=pix[a],r=v&255,g=(v>>>8)&255,b=(v>>>16)&255;
   if(r>95&&g>45&&r>b*1.6&&g>b*1.3){pix[(y+8)*512+x]=v;pix[a]=0xff000000}}}
}
/* Scale2x edge smoothing, then a smooth stretch to the 4:3 CRT shape */
const dd=new Uint32Array(512*224),tmp=new Uint32Array(512*224),mix=(a,b)=>(((a&0xfefefe)>>>1)+((b&0xfefefe)>>>1)|0xff000000)>>>0;
/* Dithered art (checkerboards, every-other-pixel stripes) is blended the way a CRT blurs it, so it reads as solid colour */
const grey=c=>{const r=c&255,g=(c>>>8)&255,b=(c>>>16)&255;return Math.max(r,g,b)-Math.min(r,g,b)<24};
/* grey-on-grey dot meshes (line panel, jackpot corner) are real texture and stay as they are */
function dedither(){const W=512,H=224;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x,P=pix[i];let v=P;
  if(x>=2&&x<W-2){const L=pix[i-1],R=pix[i+1];if(L===R&&L!==P&&pix[i-2]===P&&pix[i+2]===P&&!(grey(P)&&grey(L)))v=mix(P,L)}
  if(v===P&&y>=2&&y<H-2){const U=pix[i-W],D=pix[i+W];if(U===D&&U!==P&&pix[i-2*W]===P&&pix[i+2*W]===P&&!(grey(P)&&grey(U)))v=mix(P,U)}
  dd[i]=v}}
function present(){
 ctx.setTransform(2,0,0,2,0,0);
 /* Classic: the board's 512x224 picture, pixels enlarged as they are */
 if(mode==='classic'){rout.set(pix);rctx.putImageData(rimg,0,0);if(view3d){if(Arcade3D)Arcade3D.frame();return}ctx.imageSmoothingEnabled=false;ctx.drawImage(raw,0,0,1024,768);return}
 const W=512,H=224,O=1024;dedither();
 for(let y=0;y<H;y++){const ym=y?y-1:0,yp=y<H-1?y+1:y;
  for(let x=0;x<W;x++){const xm=x?x-1:0,xp=x<W-1?x+1:x,P=dd[y*W+x],A=dd[ym*W+x],B=dd[y*W+xp],Cc=dd[y*W+xm],D=dd[yp*W+x],o=(y*2)*O+x*2;
   if(Cc===A&&Cc!==D&&A!==B)out[o]=A;else out[o]=P;
   if(A===B&&A!==Cc&&B!==D)out[o+1]=B;else out[o+1]=P;
   if(D===Cc&&D!==B&&Cc!==A)out[o+O]=Cc;else out[o+O]=P;
   if(B===D&&B!==A&&D!==Cc)out[o+O+1]=D;else out[o+O+1]=P}}
 lctx.putImageData(img,0,0);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(low,0,0,1024,768);
}

/* ---------- sound (SN76489) ---------- */
let audio=null,synth=null,nextAudio=0,lowF=0;
const vol=Array.from({length:16},(_,i)=>i===15?0:10**(-i/10));
class PSG{constructor(){this.r=[0,15,0,15,0,15,0,15];this.p=[0,0,0,0];this.l=0;this.noise=0x4000}
 write(v){if(v&128){this.l=(v>>4)&7;this.r[this.l]=(this.r[this.l]&1008)|(v&15);if(this.l===6)this.noise=0x4000}else if(this.l===0||this.l===2||this.l===4)this.r[this.l]=(this.r[this.l]&15)|((v&63)<<4);else this.r[this.l]=v&15}
 sample(dt){let x=0;for(let c=0;c<3;c++){let a=this.p[c]+dt/(this.r[c*2]||1024);this.p[c]=a-Math.floor(a);x+=(this.p[c]<.5?1:-1)*vol[this.r[c*2+1]&15]}
  const mode=this.r[6]&3,div=mode===3?(this.r[4]*2||2048):32<<mode;this.p[3]+=dt*2/div;
  while(this.p[3]>=1){this.p[3]--;const one=this.noise&1,two=(this.r[6]&4)?(this.noise>>1)&1:0;this.noise=(this.noise>>1)|((one^two)<<14)}
  return x+((this.noise&1)?1:-1)*vol[this.r[7]&15]}}
async function soundOn(){try{if(!audio){audio=new(window.AudioContext||window.webkitAudioContext)();synth=Array.from({length:4},()=>new PSG());
  const hp=audio.createBiquadFilter(),lp=audio.createBiquadFilter(),mid=audio.createBiquadFilter();hp.type='highpass';hp.frequency.value=95;lp.type='lowpass';lp.frequency.value=3100;mid.type='peaking';mid.frequency.value=330;mid.Q.value=.8;mid.gain.value=3;
  hp.connect(mid).connect(lp).connect(audio.destination);audio.mix=hp}
 await audio.resume();nextAudio=audio.currentTime+.05;$('bSnd').textContent='소리 끄기';$('bSnd').setAttribute('aria-pressed','true')}catch(e){$('bSnd').textContent='소리 다시 켜기'}}
function soundOff(){if(audio)audio.suspend();$('bSnd').textContent='소리 켜기';$('bSnd').setAttribute('aria-pressed','false')}
function sonify(ev){
 if(!audio||audio.state!=='running'||!synth)return;
 const sr=audio.sampleRate,n=Math.round(sr/60),b=audio.createBuffer(1,n,sr),o=b.getChannelData(0),dt=3000000/(32*sr*4);let j=0;
 for(let i=0;i<n;i++){while(j<ev.length&&ev[j][0]*n<=i*100000){const e=ev[j++];synth[e[1]].write(e[2])}let s=0;for(let k=0;k<4;k++)for(const p of synth)s+=p.sample(dt);const x=s/4;lowF+=.007*(x-lowF);o[i]=Math.max(-.85,Math.min(.85,(x-lowF)*.17))}
 while(j<ev.length){const e=ev[j++];synth[e[1]].write(e[2])}
 const s=audio.createBufferSource();s.buffer=b;s.connect(audio.mix);
 if(nextAudio<audio.currentTime+.005||nextAudio>audio.currentTime+.15)nextAudio=audio.currentTime+.036;s.start(nextAudio);nextAudio+=n/sr;
}

/* ---------- input: held buttons + short taps (min 6 frames down, 6 up) ---------- */
let M=null;const held=new Map(),taps=[];let tap=null,maxRun=null;
/* HOLD: each tap goes straight to the board. The board un-holds only all at once (its cancel input, the
   PAY button on the hold screen), so tapping a held reel cancels all and re-holds the others. */
const BIT=[0x80,0x40,0x20,0x10,0x08];let holdSeen=-1e9;
const HOLD_MSG='b0b1cccdc0c1a0a1';/* "HOLD" in the board's message row while it shows PUSH HOLD */
const busyReels=()=>M.mem.slice(0xf20a,0xf20f).some(Boolean);
const winOn=()=>M&&(M.mem[0xf8a5]|M.mem[0xf8a6]|M.mem[0xf8a7])!==0;
function holdable(){return M&&(M.frame-holdSeen<150||(M.mem[0xf2ea]===4&&(M.mem[0xf26c]!==0||!busyReels())))}
function watchHold(){let s='';for(let c=20;c<44;c++)s+=M.mem[0xe000+28*64+c].toString(16).padStart(2,'0');if(s.includes(HOLD_MSG))holdSeen=M.frame}
function togglePick(i){if(!holdable()||taps.some(t=>/^h|^pay/.test(t)))return;const h=M.mem[0xf26c];
 if(h&BIT[i]){pulse('pay');BIT.forEach((b,n)=>{if(n!==i&&(h&b))pulse('h'+(n+1))})}
 else if(h.toString(2).split('1').length-1<4)pulse('h'+(i+1))}
/* TAKE (from v8): score waiting -> TAKE SCORE; holds on the hold screen -> cancel them first; otherwise confirm the result */
/* a win is waiting whenever the board's win counter (f8a5-f8a7) is not zero, on the score screen or on the hold screen */
const canScoreTake=()=>M&&(M.mem[0xf2ea]===0x19||M.mem[0xf2ea]===4)&&!!(M.mem[0xf8a5]|M.mem[0xf8a6]|M.mem[0xf8a7]);
const canTake=()=>M&&(canScoreTake()||(M.mem[0xf2ea]===4&&(M.mem[0xf26c]!==0||!busyReels())));
let takeReq=false;function requestTake(){if(canTake())takeReq=true}
function takeStep(){if(!takeReq||tap||taps.length)return;if(!canTake()){takeReq=false;return}
 if(canScoreTake()){pulse('take');takeReq=false}else if(M.mem[0xf26c])pulse('pay');else{pulse('start');takeReq=false}}
function startPress(){}
/* score counting = credits still rising; TAKE pressed again or held during it runs the board at high speed */
let lastCr=-1,crAt=-1e9,turbo=false,takeHeld=false;
function trackCredit(){const c=M.mem[0xf800]<<16|M.mem[0xf801]<<8|M.mem[0xf802];if(c!==lastCr){if(lastCr>=0&&c>lastCr)crAt=M.frame;lastCr=c}}
const counting=()=>M&&M.frame>=crAt&&M.frame-crAt<12;
/* Reels: f20a-f20e are the board's per-reel stop counters (0 = stopped). Spinning = reel scroll moved in the last few frames. */
let scrollPrev='',scrollAt=-1e9,stopped=false;
let soundCut=false;
/* The spin sound runs on its own timer in the sound RAM (c01d, counts down per frame). After an early stop it is ended with the reels. */
function trackReels(){let s='';for(let i=0;i<5;i++)s+=M.mem[0xd009+11*i]+',';if(s!==scrollPrev){scrollPrev=s;scrollAt=M.frame}
 if(stopped&&!soundCut&&!busyReels()){soundCut=true;if(M.audioRAM[0x1d]>1)M.audioRAM[0x1d]=1}}
const spinning=()=>M&&M.mem[0xf2ea]!==4&&M.frame-scrollAt<4&&busyReels();
/* Enter during a spin: shorten the counters of reels still turning so the board slows them down and stops them one by one */
function earlyStop(){if(stopped||M.mem[0xf2ea]===4)return;stopped=true;soundCut=false;M.stopReels()}
let enterHeld=false,enterAt=0,takeAt=0;const HOLD_MS=350;const heldFast=()=>{const n=performance.now();return (takeHeld&&n-takeAt>HOLD_MS)||(enterHeld&&n-enterAt>HOLD_MS)};
function down(k){if(!M)return;
 if(k==='start'){enterHeld=true;enterAt=performance.now();
  if(spinning()){earlyStop();return}
  if(counting()){turbo=true;return}
  if(canScoreTake()&&!M.mem[0xf26c]){if(M.frame-scrollAt>36)requestTake();return}
  stopped=false}
 if(k==='take'&&dblOn()){pulse('take');return}
 if(k==='take'){takeHeld=true;takeAt=performance.now();if(counting())turbo=true;else requestTake();return}if(/^h[1-5]$/.test(k)){togglePick(+k[1]-1);return}held.set(k,{at:M.frame,up:Infinity})}
function up(k){if(k==='take')takeHeld=false;if(k==='start')enterHeld=false;const h=held.get(k);if(!h||!M)return;h.up=Math.max(M.frame,h.at+6)}
function pulse(k){if(M&&taps.length<30)taps.push(k)}
function applyInputs(){
 const f=M.frame;
 for(const [k,h] of held)if(f>=h.up)held.delete(k);
 if(tap&&f>=tap.until+6)tap=null;
 if(!tap&&taps.length){const k=taps.shift();tap={k,until:f+(k==='coin'?9:6)}}
 /* MAX: 1-frame BET taps every other frame (as in v8) until the bet stops rising */
 if(maxRun){const b=bcd(M.mem[0xf8a1]);if(b!==maxRun.last){maxRun.last=b;maxRun.still=f}
  if(b>=maxRun.cap||f-maxRun.still>20||f-maxRun.at>400){maxRun=null;held.delete('bet')}else if((f-maxRun.at)&1)held.delete('bet');else held.set('bet',{at:f,up:Infinity})}
 for(const k in IN){const [p,b]=IN[k],on=held.has(k)||(tap&&tap.k===k&&f<tap.until);if(on)M.port[p]&=~(1<<b);else M.port[p]|=1<<b}
}
function maxBet(n=60){if(!M||maxRun||busyReels()||M.mem[0xf292]===2||M.mem[0xf292]===3)return;const cr=parseInt((M.mem[0xf800]*65536+M.mem[0xf801]*256+M.mem[0xf802]).toString(16),10)||0,b=bcd(M.mem[0xf8a1]);maxRun={at:M.frame,still:M.frame,last:b,cap:Math.min(60,b+n,b+cr)}}

const BTNK=['bet','max','take','double','big','small','start'];
/* the double (high/low) game */
const dblOn=()=>M&&M.mem[0xf2ea]===10;
/* what button i (0-6, left to right) does right now */
function btnKey(i){if(!M)return '';
 if(i===6)return dblOn()?'take':'start';
 if(i===5)return 'double';
 if(dblOn())return i===0?'small':i===1?'big':'';
 if(i<5&&holdable())return 'h'+(i+1);
 if(winOn())return '';
 return i===0?'bet':i===1?'bet10':''}
function pressBtn(k){if(!k)return;if(k==='bet10'){maxBet(10);return}down(k)}
function releaseBtn(k){if(k&&k!=='bet10')up(k)}
const BTN={bBet:0,bMax:1,bTake:2,bDbl:3,bBig:4,bSmall:5,bGo:6};
for(const [id,i] of Object.entries(BTN)){const el=$(id);let cur='';
 el.addEventListener('pointerdown',e=>{e.preventDefault();try{el.setPointerCapture(e.pointerId)}catch(_){ }el.classList.add('on');cur=btnKey(i);pressBtn(cur)});
 const rel=()=>{el.classList.remove('on');if(cur){releaseBtn(cur);cur=''}};['pointerup','pointercancel','lostpointercapture'].forEach(t=>el.addEventListener(t,rel));
 el.addEventListener('click',e=>{if(e.detail===0){const k=btnKey(i);if(!k)return;if(k==='bet10')maxBet(10);else if(k[0]==='h')down(k);else pulse(k)}})}
$('bCoin').onclick=()=>pulse('coin');$('bPay').onclick=()=>pulse('pay');
$('bSnd').onclick=()=>{audio&&audio.state==='running'?soundOff():soundOn()};
['pointerup','pointercancel','pointerleave'].forEach(ev=>C.addEventListener(ev,()=>{if(btnDown==='spin')up('start');else if(btnDown==='take')up('take');btnDown=''}));
C.addEventListener('pointerdown',e=>{if(!M)return;const r=C.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*512,y=(e.clientY-r.top)/r.height*224;
 /* tap a reel: pick / cancel HOLD */
 if(mode!=='classic'){remasterClick((e.clientX-r.left)/r.width*VW,(e.clientY-r.top)/r.height*VH,true);return}
 if(y<60||y>186)return;for(let i=0;i<5;i++){const x0=(9+11*i)*8;if(x>=x0&&x<x0+80){togglePick(i);return}}});
const KEYS={Space:'take',KeyB:'bet',KeyT:'take',KeyD:'double',ArrowLeft:'big',ArrowRight:'small',KeyP:'pay',};
const NUMK={Digit1:0,Digit2:1,Digit3:2,Digit4:3,Digit5:4,Digit6:5,Digit7:6,Numpad1:0,Numpad2:1,Numpad3:2,Numpad4:3,Numpad5:4,Numpad6:5,Numpad7:6,Enter:6,NumpadEnter:6};const keyDown={};
addEventListener('keydown',e=>{if(!M||e.ctrlKey||e.metaKey||e.altKey)return;if(e.target&&e.target.tagName==='INPUT')return;
 if(e.code==='KeyM'){e.preventDefault();if(!e.repeat)maxBet();return}if(e.code==='Digit0'||e.code==='Numpad0'){e.preventDefault();if(!e.repeat)pulse('coin');return}
 let k=KEYS[e.code];if(!k&&NUMK[e.code]!==undefined)k=e.repeat&&keyDown[e.code]?keyDown[e.code]:btnKey(NUMK[e.code]);if(!k){if(NUMK[e.code]!==undefined)e.preventDefault();return}e.preventDefault();if(!e.repeat){keyDown[e.code]=k;pressBtn(k)}});
addEventListener('keyup',e=>{const k=keyDown[e.code]||KEYS[e.code];delete keyDown[e.code];if(!k)return;if(M&&e.target&&e.target.tagName==='BUTTON')e.preventDefault();releaseBtn(k)});
/* buttons never keep keyboard focus, so Enter/Space always reach the game */
document.querySelectorAll('.deck button,.util button').forEach(b=>b.addEventListener('click',()=>b.blur()));
addEventListener('blur',()=>{held.clear();maxRun=null});

/* ---------- loading the user's own original data ---------- */
async function unzip(blob){return parseZip(new Uint8Array(await blob.arrayBuffer()))}
async function fromHtml(file){return parseGameDataHtml(await file.text())}
const check=checkRom;
const db=(mode,fn)=>new Promise((res,rej)=>{try{const q=indexedDB.open('seoul88-local',1);q.onupgradeneeded=()=>q.result.createObjectStore('rom');
 q.onsuccess=()=>{const tx=q.result.transaction('rom',mode),r=fn(tx.objectStore('rom'));tx.oncomplete=()=>res(r&&r.result);tx.onerror=()=>rej(tx.error)};q.onerror=()=>rej(q.error)}catch(e){rej(e)}});
let rom=null;
let acct=null;
/* logged in: wait (briefly) for the account's own board, so the game switches on with the account's credits */
async function ready(r){acct=await Promise.race([window.__s88acct||Promise.resolve(null),new Promise(res=>setTimeout(()=>res(null),6000))]).catch(()=>null);rom=r;dispatchEvent(new CustomEvent('s88rom',{detail:r}));$('lt').textContent='버전을 고르세요';$('lp').textContent='클래식은 원본 기판 화면과 소리 그대로, 리마스터는 라스베이거스 스타일 새 화면과 새 효과음, 3D 오락실은 오락기 앞에 앉아 브라운관으로 하는 클래식이에요. 게임 중에도 아래 화면 버튼으로 바꿀 수 있어요.';$('pick').hidden=true;$('modes').hidden=false;$(want3d?'goA':mode==='classic'?'goC':'goR').focus();titleReady()}
function fitCanvas(){if(mode==='classic'){if(C.width!==2048){C.width=2048;C.height=1536}C.style.aspectRatio='4/3'}else{if(C.width!==2560){C.width=2560;C.height=1440}C.style.aspectRatio='16/9'}}
function setMode(v){const a=v==='arcade';if(a)v='classic';if(v==='classic'&&M){try{spinStop()}catch(_){}try{musicStop()}catch(_){}}mode=v;fitCanvas();try{localStorage.setItem('s88mode',a?'arcade':v)}catch(_){}
 $('bMode').textContent='화면: '+(a?'3D 오락실':v==='classic'?'클래식':'리마스터');if(a)enter3d();else if(view3d)exit3d()}
/* ---------- 3D arcade: sit in front of the middle cabinet; the cabinets either side run the board's idle screen ---------- */
let padHome=null,btn3d='';const VIEWN=['넓게','기본','가까이'];
function enter3d(){if(!Arcade3D){$('info').textContent='3D 화면을 불러오지 못했어요.';return}view3d=true;document.body.classList.add('a3d');
 makeSides();
 const deck=document.querySelector('.deck');if(deck&&!padHome){padHome=deck.parentNode;$('a3Pad').appendChild(deck)}
 Arcade3D.start($('a3d'),raw,raw2,{view:v=>{$('a3d').classList.toggle('close',v===2);$('a3View').textContent='시점: '+VIEWN[v]},button:(k,d)=>{if(!M)return;const i=BTNK.indexOf(k);if(d){btn3d=btnKey(i);pressBtn(btn3d)}else if(btn3d){releaseBtn(btn3d);btn3d=''}},screenTap:(x,y)=>{if(!M||y<60||y>186)return;for(let i=0;i<5;i++){const x0=(9+11*i)*8;if(x>=x0&&x<x0+80){togglePick(i);return}}}}).catch(e=>{$('info').textContent='3D 화면 오류: '+e.message;setMode('classic')});
 if(M&&fg){drawNative(M.mem);present()}
 setTimeout(()=>$('a3Tip').classList.add('fade'),9000)}
function exit3d(){view3d=false;document.body.classList.remove('a3d');try{Arcade3D.stop()}catch(_){}
 const deck=document.querySelector('.deck');if(deck&&padHome){padHome.insertBefore(deck,padHome.querySelector('.util'));padHome=null}
 if(M&&fg){drawNative(M.mem);mode==='classic'?present():drawRemaster(performance.now())}}
$('a3Back').onclick=()=>{setMode('classic');if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})};
const nextView=()=>{Arcade3D.nextView()};$('a3View').onclick=nextView;addEventListener('keydown',e=>{if(view3d&&e.code==='KeyV'&&!e.repeat&&!e.ctrlKey&&!e.metaKey)nextView()});$('a3Coin').onclick=()=>pulse('coin');$('a3Pay').onclick=()=>pulse('pay');$('a3Snd').onclick=()=>$('bSnd').click();
$('a3Full').onclick=()=>{const d=document;if(d.fullscreenElement)d.exitFullscreen().catch(()=>{});else{const el=$('a3d');if(el.requestFullscreen)el.requestFullscreen().catch(()=>{})}};
document.querySelectorAll('#a3d .hud button').forEach(b=>b.addEventListener('click',()=>b.blur()));
setMode(mode);
$('bMode').onclick=()=>{setMode(view3d?'classic':mode==='classic'?'remaster':'arcade');if(M&&!view3d){drawNative(M.mem);mode==='classic'?present():drawRemaster(performance.now())}};
/* remember the user's data in two places (IndexedDB, then localStorage as text) and check that it stuck */
const b64=u=>{let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s)};
const unb64=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0));
async function remember(r){let ok=false;try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(_){}
 try{await db('readwrite',s=>s.put(r,'parts'));ok=!!(await db('readonly',s=>s.get('parts')))}catch(_){}
 try{const o={};for(const n of PARTS)o[n]=b64(r[n]);localStorage.setItem('s88rom',JSON.stringify(o));ok=ok||!!localStorage.getItem('s88rom')}catch(_){}
 return ok}
async function recall(){try{const r=await db('readonly',s=>s.get('parts'));if(r)return check(r)}catch(_){}
 try{const t=localStorage.getItem('s88rom');if(t){const o=JSON.parse(t),r={};for(const n of PARTS)r[n]=unb64(o[n]);return check(r)}}catch(_){}return null}
async function loadFile(f){if(!f)return;$('lmsg').textContent='읽는 중…';
 try{const r=check(/\.zip$/i.test(f.name)?await unzip(f):await fromHtml(f));const kept=await remember(r);
  $('lmsg').textContent=kept?'저장했어요. 다음부터는 고르지 않아도 돼요.':'이 창에서는 브라우저가 저장을 막고 있어요. 다음에 또 고르지 않으려면 아티팩트를 새 탭으로 열거나, 실행 파일을 한 곳에 두고 Chrome으로 여세요.';ready(r)}
 catch(e){$('lmsg').textContent=e.message}}
$('file').addEventListener('change',()=>loadFile($('file').files[0]));
/* drop the file anywhere on the page */
addEventListener('dragover',e=>{e.preventDefault()});addEventListener('drop',e=>{e.preventDefault();if(!M&&e.dataTransfer&&e.dataTransfer.files[0])loadFile(e.dataTransfer.files[0])});
$('goC').onclick=()=>{setMode('classic');boot(rom);soundOn()};$('goR').onclick=()=>{setMode('remaster');boot(rom);soundOn()};$('goA').onclick=()=>{boot(rom);setMode('arcade');soundOn()};
$('forget').onclick=async()=>{try{await db('readwrite',s=>s.delete('parts'))}catch(_){ }try{localStorage.removeItem('s88rom')}catch(_){}$('info').textContent='저장된 원본 데이터를 지웠어요. 새로고침하면 다시 불러와야 해요.'};
/* ---------- title screen ---------- */
let titleOn=false;window.__s88log=()=>M&&M.log&&{log:M.log,claim:claimOf(M)};window.__s88=()=>M&&{ea:M.mem[0xf2ea],hold:M.mem[0xf26c],win:M.mem[0xf8a5]|M.mem[0xf8a6]|M.mem[0xf8a7],bet:M.mem[0xf8a1].toString(16),pool:[0xf8c3,0xf8c4,0xf8c5].map(a=>M.mem[a].toString(16)).join('.'),keyin:[0xf817,0xf818,0xf819,0xf81a].map(a=>M.mem[a].toString(16)).join('.'),sc:[0,1,2,3,4].map(i=>M.mem[0xd009+11*i]).join()};
function noBoard(){const g=rctx2;g.fillStyle='#04060f';g.fillRect(0,0,512,224);g.fillStyle='#1c2a66';for(let y=0;y<224;y+=4)g.fillRect(0,y,512,1);
 g.fillStyle='#ffd34a';g.font='16px "Press Start 2P",monospace';g.textAlign='center';g.fillText('NO BOARD',256,104);g.fillStyle='#8fa6ff';g.font='10px "Press Start 2P",monospace';g.fillText('PLEASE INSERT ORIGINAL DATA',256,134)}
function startTitle(){if(!Arcade3D)return;titleOn=true;document.body.classList.add('a3d','title');noBoard();
 Arcade3D.start($('a3d'),raw2a,raw2,{},{title:true}).then(()=>{Arcade3D.frame();Arcade3D.side()}).catch(()=>leaveTitle());
 setTimeout(()=>{if(titleOn){noBoard();Arcade3D.frame();Arcade3D.side()}},1500)}
function leaveTitle(){if(!titleOn)return;titleOn=false;document.body.classList.remove('title','a3d');try{Arcade3D.stop()}catch(_){}}
function titleReady(){if(!titleOn)return;prep(rom);makeSides();$('tPick').hidden=true;$('tModes').hidden=false;
 $('tMsg').textContent='어디서 하시겠어요?';try{document.activeElement&&document.activeElement.blur()}catch(_){}}
new MutationObserver(()=>{if(titleOn&&$('tModes').hidden&&$('lmsg').textContent)$('tMsg').textContent=$('lmsg').textContent}).observe($('lmsg'),{childList:true,characterData:true,subtree:true});
$('tC').onclick=()=>{leaveTitle();$('goC').click()};$('tR').onclick=()=>{leaveTitle();$('goR').click()};
$('tA').onclick=()=>{titleOn=false;document.body.classList.remove('title');Arcade3D.setTitle(false);$('goA').click()};
try{const t=document.createElement('canvas');if(Arcade3D&&(t.getContext('webgl2')||t.getContext('webgl')))startTitle()}catch(_){}
(async()=>{const r=await recall();if(r)ready(r);else dispatchEvent(new Event('s88norom'))})();
/* the owner's own devices: board data fetched from the owner's server (src/online) */
window.__s88useRom=async parts=>{const r=check(parts);await remember(r);ready(r)};

/* Colour: each palette entry is 4 bits per channel from the PROMs. An arcade CRT shows the middle steps darker than a
   modern screen does with the same steps spread evenly, so colours there were deeper. CRT_GAMMA bends the 16 steps
   the way such a tube does (1 = evenly spread). */
let CRT_GAMMA=1;
function buildPal(r){const lut=Array.from({length:16},(_,i)=>Math.round(255*Math.pow(i/15,CRT_GAMMA)));pal=[new Uint32Array(256),new Uint32Array(256)];
 for(let k=0;k<2;k++)for(let i=0;i<256;i++)pal[k][i]=0xff000000|lut[r[PARTS[3+3*k]][i]&15]|(lut[r[PARTS[4+3*k]][i]&15]<<8)|(lut[r[PARTS[5+3*k]][i]&15]<<16);
 cab=Uint32Array.from(pal[1],cabinet)}
function prep(r){if(fg)return;fg=decode(r[PARTS[1]]);reels=decode(r[PARTS[2]]);buildPal(r)}
/* Battery-backed memory: like a cabinet that is switched off at closing time, the board keeps its credits and books
   between visits. Saved in this browser every few seconds and when the page is left. */
const NV_KEY='s88nv';
const loadNv=()=>{try{const s=JSON.parse(localStorage.getItem(NV_KEY)||'null');return s&&s.v===1&&typeof s.ram==='string'?s:null}catch{return null}};
function saveNv(){if(!M||acct)return;try{localStorage.setItem(NV_KEY,JSON.stringify(M.snapshot()))}catch(_){}}
addEventListener('pagehide',saveNv);document.addEventListener('visibilitychange',()=>{if(document.hidden)saveNv()});
window.__s88newBoard=()=>{try{localStorage.removeItem(NV_KEY)}catch(_){}M=null;location.reload()};
function boot(r){
 /* an account board comes from the server (null: the account's first game); a guest board from this browser */
 const nv=acct?acct.snapshot:loadNv();window.__s88kind=acct?'acct':'guest';
 prep(r);M=new Seoul88(r[PARTS[0]],{arcade:true,record:true,resume:nv});for(let i=0;i<100;i++)M.step();if(!nv)pulse('coin');dispatchEvent(new CustomEvent('s88boot',{detail:window.__s88kind}));$('load').hidden=true;$('c').focus?.();
 $('info').textContent='BET 또는 MAX를 누르고 START. 판이 끝나면 릴을 눌러 HOLD할 수 있어요.';
}

/* ================= REMASTER: Las Vegas style screen and sound, driven by the board's memory ================= */
const SYM={0x000:'CH',0x00a:'SE',0x01e:'DE',0x028:'CA',0x032:'US',0x03c:'UK',0x046:'MIX',0x050:'KR',0x0e4:'COIN',0x300:'FR',0x332:'F',0x364:'E',0x396:'V',0x3c8:'R'};
const RW=148,RHt=88,REEL_X=[118,276,434,592,750],WIN_Y=232,WIN_H=340,KSC=WIN_H/116;
const LINE_Y=[0,1,2].map(r=>WIN_Y+(92+32*r-65)*KSC);/* rows II, I, III */
const LINE_COL=['#22d3ee','#facc15','#f472b6'];
/* line bet shown on the board's line tags: BET split over I, II, III in that order */
const lineBet=row=>{const b=bcd(M.mem[0xf8a1]);return Math.floor(b/3)+(b%3>[1,0,2][row]?1:0)};
/* ---------- symbol art (cached) ---------- */
const symCache={};
function rr(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
function flagArt(g,code,w,h){
 const R='#e0242f',B='#1d3f9e',Wh='#f8f8f4',Y='#ffc93c',K='#151515';
 const fill=(c,x,y,ww,hh)=>{g.fillStyle=c;g.fillRect(x,y,ww,hh)};
 g.save();g.scale(w/96,h/64);
 if(code==='KR'){fill(Wh,0,0,96,64);const a=Math.atan2(2,3);g.save();g.translate(48,32);g.rotate(a);
  g.fillStyle='#cd2e3a';g.beginPath();g.arc(0,0,16,Math.PI,0);g.fill();g.fillStyle='#0047a0';g.beginPath();g.arc(0,0,16,0,Math.PI);g.fill();
  g.beginPath();g.arc(8,0,8,0,7);g.fill();g.fillStyle='#cd2e3a';g.beginPath();g.arc(-8,0,8,0,7);g.fill();g.restore();
  [[23.6,15.7,a-Math.PI/2,'111'],[72.4,48.3,a-Math.PI/2,'000'],[72.4,15.7,Math.PI/2-a,'010'],[23.6,48.3,Math.PI/2-a,'101']].forEach(([cx,cy,rot,p])=>{g.save();g.translate(cx,cy);g.rotate(rot);
   [...p].forEach((s,i)=>{const yy=(i-1)*4.1-1.3;g.fillStyle=K;if(s==='1')g.fillRect(-8,yy,16,2.6);else{g.fillRect(-8,yy,7.2,2.6);g.fillRect(.8,yy,7.2,2.6)}});g.restore()})}
 else if(code==='US'){for(let i=0;i<13;i++)fill(i%2?Wh:'#b22234',0,i*64/13,96,64/13+.4);fill('#3c3b6e',0,0,40,34.5);g.fillStyle=Wh;
  for(let i=0;i<9;i++)for(let j=0;j<(i%2?5:6);j++){const cx=3.4+j*6.6+(i%2?3.3:0),cy=2.6+i*3.6;g.beginPath();for(let k=0;k<10;k++){const t=-Math.PI/2+k*Math.PI/5,r=k%2?.6:1.4;g.lineTo(cx+Math.cos(t)*r,cy+Math.sin(t)*r)}g.fill()}}
 else if(code==='UK'){fill('#012169',0,0,96,64);g.lineCap='butt';const ln=(c,w,a,b)=>{g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke()};
  ln(Wh,13,[0,0],[96,64]);ln(Wh,13,[0,64],[96,0]);ln('#c8102e',4.3,[0,0],[96,64]);ln('#c8102e',4.3,[0,64],[96,0]);fill(Wh,37,0,22,64);fill(Wh,0,22,96,20);fill('#c8102e',42,0,12,64);fill('#c8102e',0,26.5,96,11)}
 else if(code==='DE'){fill(K,0,0,96,22);fill('#dd0000',0,21,96,22);fill('#ffce00',0,42,96,22)}
 else if(code==='FR'||code==='F'||code==='E'||code==='V'||code==='R'){fill('#0055a4',0,0,33,64);fill(Wh,32,0,33,64);fill('#ef4135',64,0,32,64);
  if(code!=='FR'){g.font='900 54px Georgia,serif';g.textAlign='center';g.textBaseline='middle';
   g.fillStyle='rgba(0,0,0,.45)';g.fillText(code,50.5,37.5);
   const gr=g.createLinearGradient(0,10,0,58);gr.addColorStop(0,'#fff6c2');gr.addColorStop(.45,'#ffd34d');gr.addColorStop(.55,'#e09a12');gr.addColorStop(1,'#ffe07a');
   g.fillStyle=gr;g.fillText(code,48,35);g.lineWidth=2;g.strokeStyle='#6b3a00';g.strokeText(code,48,35)}}
 else if(code==='CA'){fill(Wh,0,0,96,64);fill('#d52b1e',0,0,24,64);fill('#d52b1e',72,0,24,64);g.fillStyle='#d52b1e';g.beginPath();
  [[30,7],[32.2,11.5],[34.6,10.6],[33.4,17],[37.4,13.6],[38.4,16],[41.6,15.2],[40.4,19.2],[42.4,20.4],[36,24.6],[37,27],[31,26],[31.2,32],[28.8,32],[29,26],[23,27],[24,24.6],[17.6,20.4],[19.6,19.2],[18.4,15.2],[21.6,16],[22.6,13.6],[26.6,17],[25.4,10.6],[27.8,11.5]].forEach(([x,y],i)=>i?g.lineTo(x*1.6,y*1.6):g.moveTo(x*1.6,y*1.6));g.fill()}
 else if(code==='CH'){fill('#da291c',0,0,96,64);fill(Wh,41,12,14,40);fill(Wh,28,25,40,14)}
 else if(code==='SE'){fill('#006aa7',0,0,96,64);fill('#fecc00',30,0,11,64);fill('#fecc00',0,26.5,96,11)}
 g.restore();
}
function coinArt(g,w,h){
 const draw=(cx,cy,r)=>{const gr=g.createRadialGradient(cx-r*.35,cy-r*.4,r*.1,cx,cy,r);gr.addColorStop(0,'#fff7c0');gr.addColorStop(.45,'#ffc83d');gr.addColorStop(1,'#a8620a');
  g.fillStyle=gr;g.beginPath();g.arc(cx,cy,r,0,7);g.fill();g.lineWidth=r*.12;g.strokeStyle='#7a4300';g.stroke();g.lineWidth=r*.06;g.strokeStyle='#ffe9a0';g.beginPath();g.arc(cx,cy,r*.78,0,7);g.stroke();
  g.fillStyle='#8a4b00';g.font='900 '+r*1.1+'px Georgia,serif';g.textAlign='center';g.textBaseline='middle';g.fillText('$',cx,cy+r*.05)};
 const r=h*.36;draw(w*.33,h*.55,r);draw(w*.67,h*.55,r);draw(w*.5,h*.45,r*1.08);
}
function symbolCanvas(code){
 if(symCache[code])return symCache[code];
 const c=document.createElement('canvas');c.width=RW*2;c.height=RHt*2;const g=c.getContext('2d');g.scale(2,2);
 const pad=6,w=RW-pad*2,h=RHt-pad*2;
 g.shadowColor='rgba(0,0,0,.55)';g.shadowBlur=8;g.shadowOffsetY=4;
 if(code==='COIN'){coinArt(g,RW,RHt)}
 else if(code==='MIX'){
  const one=(k,x,y,ww,hh)=>{g.save();g.shadowColor='rgba(0,0,0,.5)';g.shadowBlur=6;g.shadowOffsetY=3;rr(g,x,y,ww,hh,7);g.fillStyle='#000';g.fill();g.shadowColor='transparent';g.clip();g.translate(x,y);flagArt(g,k,ww,hh);g.restore()};
  one('US',pad,pad,w*.72,h*.72);one('KR',pad+w*.28,pad+h*.28,w*.72,h*.72)}
 else{rr(g,pad,pad,w,h,9);g.fillStyle='#000';g.fill();g.shadowColor='transparent';g.save();rr(g,pad,pad,w,h,9);g.clip();g.translate(pad,pad);flagArt(g,code,w,h);g.restore()}
 g.shadowColor='transparent';
 if(code!=='COIN'){g.save();rr(g,pad,pad,w,h,9);g.clip();const gl=g.createLinearGradient(0,pad,0,pad+h);gl.addColorStop(0,'rgba(255,255,255,.42)');gl.addColorStop(.42,'rgba(255,255,255,.06)');gl.addColorStop(.5,'rgba(0,0,0,0)');gl.addColorStop(1,'rgba(0,0,0,.22)');g.fillStyle=gl;g.fillRect(pad,pad,w,h);g.restore();
  rr(g,pad+.5,pad+.5,w-1,h-1,9);g.lineWidth=1.5;g.strokeStyle='rgba(255,255,255,.55)';g.stroke()}
 return symCache[code]=c;
}
/* unknown reel pictures (bonus numbers etc.): the board's own tile art, smoothed */
function boardSymbol(full,attr){
 const key='b'+full+'_'+attr;if(symCache[key])return symCache[key];
 const t=document.createElement('canvas');t.width=80;t.height=32;const tg=t.getContext('2d'),id=tg.createImageData(80,32),o=new Uint32Array(id.data.buffer);
 for(let k=0;k<10;k++)for(let y=0;y<32;y++)for(let x=0;x<8;x++){const p=reels[(full+k)*256+y*8+x];o[y*80+k*8+x]=p?cab[(attr&15)*16+perm(p)]:0}
 tg.putImageData(id,0,0);const c=document.createElement('canvas');c.width=RW*2;c.height=RHt*2;const g=c.getContext('2d');g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';g.drawImage(t,0,0,c.width,c.height);
 return symCache[key]=c;
}
/* ---------- reading the board ---------- */
const bcd3=(a,b,c)=>parseInt(((a<<16)|(b<<8)|c).toString(16),10)||0;
function bigText(row){let s='';for(let c=0;c<64;c+=1){const v=M.mem[0xe000+row*64+c];if(v>=0x94&&v<=0xfb&&(v-0x94)%4===0)s+=String.fromCharCode(65+(v-0x94)/4);else if(v===0xff&&s&&s[s.length-1]!==' ')s+=' '}return s.trim()}
function smallText(row,c0,c1){let s='';for(let c=c0;c<c1;c++){const v=M.mem[0xe000+row*64+c];if(v>=0x38&&v<=0x6b&&(v-0x38)%2===0)s+=String.fromCharCode(65+(v-0x38)/2);else if(v>=0x24&&v<=0x37&&(v-0x24)%2===0)s+=String((v-0x24)/2);else if(v===0xfe&&s&&s[s.length-1]!==' ')s+=' '}return s.trim()}
const isGameScreen=()=>(M.mem[0xe000+7*64+9]===0x97&&(M.mem[0xe800+7*64+9]>>4)===2);
function lineWon(row){/* the board turns its line tag pink when that line pays: sample the classic picture */
 const y=[88,120,152][row],x=24,v=pix[y*512+x],r=v&255,g2=(v>>>8)&255,b=(v>>>16)&255;return r>180&&b>90&&g2<170}
function boardState(){const m=M.mem;
 return{credit:bcd3(m[0xf800],m[0xf801],m[0xf802]),bet:bcd(m[0xf8a1]),win:bcd3(m[0xf8a5],m[0xf8a6],m[0xf8a7]),hold:m[0xf26c],fever:m[0xf2bc],
  msg:bigText(28),small:smallText(27,14,46),game:isGameScreen()}}
/* ---------- particles / celebrations ---------- */
const parts=[];let bigWinAt=-1e9,bigWinAmt=0,feverAt2=-1e9;
function burst(n,x,y){for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,sp=3+Math.random()*7;parts.push({x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-6,r:7+Math.random()*7,life:90+Math.random()*50,spin:Math.random()*6})}}
function drawParts(g){for(let i=parts.length-1;i>=0;i--){const p=parts[i];p.x+=p.vx;p.y+=p.vy;p.vy+=.35;p.life--;p.spin+=.2;if(p.life<=0||p.y>800){parts.splice(i,1);continue}
 const sx=Math.abs(Math.cos(p.spin));g.save();g.translate(p.x,p.y);g.scale(sx||.05,1);const gr=g.createRadialGradient(-p.r*.3,-p.r*.3,1,0,0,p.r);gr.addColorStop(0,'#fff7c0');gr.addColorStop(.5,'#ffc83d');gr.addColorStop(1,'#9a5a08');g.fillStyle=gr;g.beginPath();g.arc(0,0,p.r,0,7);g.fill();g.restore()}}
const bokeh=Array.from({length:26},()=>({x:Math.random()*1024,y:Math.random()*768,r:8+Math.random()*30,v:.2+Math.random()*.5,h:Math.random()<.5?320:45}));
/* ---------- REMASTER screen v3: wide 16:9 premium video-slot look ---------- */
const VW=1280,VH=720,SC=2;
const FT='"Alfa Slab One","Russo One",Georgia,serif',FN='"Oswald","Russo One",Impact,sans-serif';
const GX=330,GY=78,CW=184,CH=158,CELLW=178,CELLH=150;/* reel grid */
const KY=CH/32;/* our px per board px */
const BTN_R={max:[792,594,104,96],dbl:[904,594,104,96],take:[1016,594,104,96],spin:[1128,588,138,108]};
function goldG(g,y0,y1){const gr=g.createLinearGradient(0,y0,0,y1);gr.addColorStop(0,'#fffbe0');gr.addColorStop(.25,'#ffe27a');gr.addColorStop(.5,'#f2b321');gr.addColorStop(.52,'#c77d0a');gr.addColorStop(1,'#ffd34a');return gr}
function slab(g,txt,x,y,size,fill,stroke='#3a1600',align='center',glow=null){g.save();g.font=size+'px '+FT;g.textAlign=align;g.textBaseline='middle';g.lineJoin='round';
 g.shadowColor='rgba(0,0,0,.65)';g.shadowOffsetY=size*.08;g.shadowBlur=size*.12;g.lineWidth=size*.2;g.strokeStyle=stroke;g.strokeText(txt,x,y);g.shadowColor='transparent';
 if(glow){g.shadowColor=glow;g.shadowBlur=size*.4}g.fillStyle=fill;g.fillText(txt,x,y);g.shadowBlur=0;
 g.save();g.beginPath();g.rect(x-2000,y-size*.6,4000,size*.38);g.clip();g.fillStyle='rgba(255,255,255,.35)';g.fillText(txt,x,y);g.restore();g.restore()}
function num(g,txt,x,y,size,fill,align='right',glow=null){g.save();g.font='700 '+size+'px '+FN;g.textAlign=align;g.textBaseline='middle';g.lineJoin='round';g.lineWidth=size*.14;g.strokeStyle='#1a0a00';g.strokeText(txt,x,y);if(glow){g.shadowColor=glow;g.shadowBlur=size*.35}g.fillStyle=fill;g.fillText(txt,x,y);g.restore()}
function navyBox(g,x,y,w,h,r=14){g.save();g.shadowColor='rgba(0,0,0,.6)';g.shadowBlur=10;g.shadowOffsetY=4;rr(g,x,y,w,h,r);g.fillStyle=goldG(g,y,y+h);g.fill();g.restore();
 rr(g,x+3,y+3,w-6,h-6,r-3);const ng=g.createLinearGradient(0,y,0,y+h);ng.addColorStop(0,'#16306a');ng.addColorStop(.5,'#0a1a42');ng.addColorStop(1,'#050c22');g.fillStyle=ng;g.fill();
 g.save();rr(g,x+3,y+3,w-6,h-6,r-3);g.clip();const hl=g.createLinearGradient(0,y,0,y+h*.5);hl.addColorStop(0,'rgba(140,190,255,.25)');hl.addColorStop(1,'rgba(140,190,255,0)');g.fillStyle=hl;g.fillRect(x,y,w,h*.5);g.restore()}
function bigButton(g,[x,y,w,h],top,bot,label,lines,pressed,size){g.save();g.translate(0,pressed?3:0);
 g.shadowColor='rgba(0,0,0,.7)';g.shadowBlur=12;g.shadowOffsetY=pressed?2:6;rr(g,x,y,w,h,16);g.fillStyle=goldG(g,y,y+h);g.fill();g.shadowColor='transparent';
 rr(g,x+4,y+4,w-8,h-8,13);const bg=g.createLinearGradient(0,y,0,y+h);bg.addColorStop(0,top);bg.addColorStop(1,bot);g.fillStyle=bg;g.fill();
 g.save();rr(g,x+4,y+4,w-8,h-8,13);g.clip();const gl=g.createLinearGradient(0,y,0,y+h*.5);gl.addColorStop(0,'rgba(255,255,255,.55)');gl.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gl;g.beginPath();g.ellipse(x+w/2,y+4,w*.55,h*.42,0,0,7);g.fill();g.restore();
 lines.forEach((l,i)=>slab(g,l,x+w/2,y+h/2+(i-(lines.length-1)/2)*size*1.02,size,goldG(g,y,y+h)));g.restore()}
/* ---------- symbol art: waving cloth flags, gold letters, coin pile ---------- */
const sym3={};
function waveFlag(g,code,x,y,w,h,amp=5){
 const f=document.createElement('canvas');f.width=w*2;f.height=h*2;const fg2=f.getContext('2d');fg2.scale(2,2);flagArt(fg2,code,w,h);
 const strips=48,sw=w/strips;
 g.save();g.shadowColor='rgba(60,0,0,.55)';g.shadowBlur=10;g.shadowOffsetX=4;g.shadowOffsetY=6;
 for(let i=0;i<strips;i++){const ph=i/strips*Math.PI*2.2,dy=Math.sin(ph)*amp*(i/strips+.3);g.drawImage(f,i*sw*2,0,sw*2+2,h*2,x+i*sw,y+dy,sw+1.2,h)}
 g.shadowColor='transparent';
 for(let i=0;i<strips;i++){const ph=i/strips*Math.PI*2.2,dy=Math.sin(ph)*amp*(i/strips+.3),lit=Math.cos(ph);g.fillStyle=lit>0?'rgba(255,255,255,'+(lit*.26)+')':'rgba(0,0,0,'+(-lit*.3)+')';g.fillRect(Math.round((x+i*sw)*2)/2,y+dy,Math.ceil(sw*2)/2,h)}
 g.restore();
 /* pole */
 const pg=g.createLinearGradient(x-9,0,x-1,0);pg.addColorStop(0,'#7a4a06');pg.addColorStop(.5,'#fff0a8');pg.addColorStop(1,'#8a5a0a');g.fillStyle=pg;g.fillRect(x-9,y-12,7,h+30);
 const kg=g.createRadialGradient(x-7,y-16,1,x-5,y-14,8);kg.addColorStop(0,'#fffbe0');kg.addColorStop(1,'#b8740a');g.fillStyle=kg;g.beginPath();g.arc(x-5,y-14,7,0,7);g.fill()}
function sym3Canvas(name){if(sym3[name])return sym3[name];
 const c=document.createElement('canvas');c.width=CELLW*SC;c.height=CELLH*SC;const g=c.getContext('2d');g.scale(SC,SC);
 const fw=128,fh=86,fx=(CELLW-fw)/2+6,fy=(CELLH-fh)/2;
 if(name==='COIN'){/* pile of coins */
  const coin=(cx,cy,r)=>{g.save();g.shadowColor='rgba(70,20,0,.6)';g.shadowBlur=8;g.shadowOffsetY=4;const gr=g.createRadialGradient(cx-r*.35,cy-r*.45,r*.1,cx,cy,r);gr.addColorStop(0,'#fffbd0');gr.addColorStop(.4,'#ffd23a');gr.addColorStop(1,'#a05a04');g.fillStyle=gr;g.beginPath();g.arc(cx,cy,r,0,7);g.fill();g.restore();
   g.lineWidth=r*.1;g.strokeStyle='#7a3c00';g.beginPath();g.arc(cx,cy,r,0,7);g.stroke();g.lineWidth=r*.06;g.strokeStyle='#fff0a0';g.beginPath();g.arc(cx,cy,r*.76,0,7);g.stroke();
   g.font=r*1.15+'px '+FT;g.textAlign='center';g.textBaseline='middle';g.fillStyle='#8a4300';g.fillText('$',cx,cy+r*.06)};
  [[52,98,26],[126,98,26],[89,104,28],[70,70,27],[110,70,27],[90,46,29]].forEach(a=>coin(...a))}
 else if(name==='MIX'){waveFlag(g,'US',fx-6,fy-20,fw*.82,fh*.82,4);waveFlag(g,'KR',fx+30,fy+16,fw*.82,fh*.82,4)}
 else if('FEVR'.includes(name)&&name.length===1){waveFlag(g,'FR',fx,fy,fw,fh,5);slab(g,name,CELLW/2+6,CELLH/2+2,84,goldG(g,CELLH/2-40,CELLH/2+40),'#5a0000','center')}
 else waveFlag(g,name,fx,fy,fw,fh,5);
 return sym3[name]=c}
/* ---------- static art (cached) ---------- */
let art3=null;
function buildArt3(){const c=document.createElement('canvas');c.width=VW*SC;c.height=VH*SC;const g=c.getContext('2d');g.scale(SC,SC);
 /* reel frame */
 g.save();g.shadowColor='rgba(0,0,0,.8)';g.shadowBlur=24;rr(g,GX-14,GY-14,CW*5+28,CH*3+28,18);g.fillStyle=goldG(g,GY-14,GY+CH*3+14);g.fill();g.restore();
 rr(g,GX-7,GY-7,CW*5+14,CH*3+14,13);g.fillStyle='#5a1a00';g.fill();
 /* left panel boxes */
 ['I','II','III'].forEach((n,j)=>navyBox(g,16,74+j*92,298,84));
 navyBox(g,16,350,298,104);navyBox(g,16,462,298,98);
 /* bottom bars */
 navyBox(g,16,584,388,60,30);navyBox(g,412,584,368,60,30);navyBox(g,16,652,764,56,28);
 return c}
function cellBg(g,x,y,fever,t,i,r){const gr=g.createRadialGradient(x+CELLW/2,y+CELLH/2,10,x+CELLW/2,y+CELLH/2,CELLW*.75);
 if(fever){gr.addColorStop(0,'#fff6b0');gr.addColorStop(.6,'#ffc21a');gr.addColorStop(1,'#d77a00')}else{gr.addColorStop(0,'#ffb347');gr.addColorStop(.55,'#f26b1d');gr.addColorStop(1,'#b8200c')}
 g.fillStyle=gr;g.fillRect(x,y,CELLW,CELLH);
 g.save();g.globalCompositeOperation='lighter';for(let k=0;k<5;k++){const sx=x+((i*53+r*31+k*41)%CELLW),sy=y+((i*29+r*67+k*37)%CELLH),tw=.5+.5*Math.sin(t/260+k+i*2+r);
  g.fillStyle='rgba(255,250,220,'+(.55*tw)+')';g.beginPath();for(let q=0;q<8;q++){const a=q*Math.PI/4,rad=q%2?1.2:5*tw+1;g.lineTo(sx+Math.cos(a)*rad,sy+Math.sin(a)*rad)}g.fill()}g.restore()}
function drawRemaster(t){
 const g=ctx,S=boardState();lastBoard=S;g.setTransform(SC,0,0,SC,0,0);g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
 if(!art3)art3=buildArt3();
 /* background */
 const bg=g.createRadialGradient(VW/2,VH*.4,40,VW/2,VH/2,900);bg.addColorStop(0,S.fever?'#8a1a10':'#5a0f3a');bg.addColorStop(.6,S.fever?'#3a0806':'#22051a');bg.addColorStop(1,'#080208');g.fillStyle=bg;g.fillRect(0,0,VW,VH);
 g.save();g.globalCompositeOperation='lighter';for(const b of bokeh){b.y-=b.v;if(b.y<-40){b.y=VH+40;b.x=Math.random()*VW}const bg2=g.createRadialGradient(b.x*1.25,b.y,0,b.x*1.25,b.y,b.r*1.4);bg2.addColorStop(0,'hsla('+(S.fever?30:b.h)+',100%,65%,.18)');bg2.addColorStop(1,'hsla(0,0%,0%,0)');g.fillStyle=bg2;g.beginPath();g.arc(b.x*1.25,b.y,b.r*1.4,0,7);g.fill()}g.restore();
 if(!S.game){dedither();const W2=512,O=1024;for(let y=0;y<224;y++){const ym=y?y-1:0,yp=y<223?y+1:y;for(let x=0;x<W2;x++){const xm=x?x-1:0,xp=x<511?x+1:x,P=dd[y*W2+x],A=dd[ym*W2+x],B=dd[y*W2+xp],Cc=dd[y*W2+xm],D=dd[yp*W2+x],o=(y*2)*O+x*2;
   out[o]=(Cc===A&&Cc!==D&&A!==B)?A:P;out[o+1]=(A===B&&A!==Cc&&B!==D)?B:P;out[o+O]=(D===Cc&&D!==B&&Cc!==A)?Cc:P;out[o+O+1]=(B===D&&B!==A&&D!==Cc)?D:P}}
  lctx.putImageData(img,0,0);g.save();g.shadowColor='#000';g.shadowBlur=24;rr(g,170,40,940,560,20);g.fillStyle=goldG(g,40,600);g.fill();g.restore();rr(g,180,50,920,540,14);g.fillStyle='#000';g.fill();g.drawImage(low,186,56,908,528);
  drawBottom(g,S,t);drawParts(g);return}
 g.drawImage(art3,0,0,VW,VH);
 /* title over the reels */
 if(S.fever){const fl=g.createLinearGradient(0,14,0,62);fl.addColorStop(0,'#fffbd0');fl.addColorStop(.45,'#ffb020');fl.addColorStop(1,'#ff3a00');slab(g,'FEVER CHANCE',GX+CW*2.5,36,46,fl,'#3a0000','center','#ff6a00')}
 else slab(g,'FEVER',GX+CW*2.5,36,52,goldG(g,10,62),'#3a1600','center','#ff2a7a');
 /* left panel: jackpots */
 ['I','II','III'].forEach((n,j)=>{const y=74+j*92;slab(g,n+' JACKPOT',30,y+24,20,goldG(g,y+12,y+36),'#2a1000','left');num(g,'BET×'+[50,100,150][j],300,y+24,16,'#8fc4ff','right');num(g,(S.bet*[50,100,150][j]).toLocaleString(),300,y+60,40,goldG(g,y+42,y+78),'right','#ffb020')});
 /* left panel: FEVER letters on screen + FEVER CHANCE games */
 const vis=[0,1,2,3,4].map(i=>{for(let R=0;R<8;R++){const c0=9+11*i,ri=R*64+c0,full=M.mem[0xc000+ri]|((M.mem[0xc800+ri]&48)<<4);if(SYM[full]===('FEVER')[i]){const s=M.mem[0xd000+c0];let yt=((R*32-s-16)%256+256)%256;if(yt>200)yt-=256;if(yt>50&&yt<180)return true}}return false});
 slab(g,S.fever?'FEVER CHANCE':'FEVER BONUS',165,372,20,goldG(g,360,384),'#2a1000');
 'FEVER'.split('').forEach((ch,i)=>{const x=36+i*54,y=384,on=vis[i]||S.fever;g.save();rr(g,x,y,46,44,8);const lg=g.createLinearGradient(0,y,0,y+44);lg.addColorStop(0,on?'#ff5a3a':'#1c2a52');lg.addColorStop(1,on?'#8a0a00':'#0a1230');g.fillStyle=lg;g.fill();g.lineWidth=2;g.strokeStyle=on?'#ffd34a':'#2f4a8a';g.stroke();g.restore();slab(g,ch,x+23,y+23,30,on?goldG(g,y+8,y+44):'#5a6a9a',on?'#3a0000':'#0a1020')});
 if(S.fever){const left=Math.min(7,Math.round(S.fever/3));num(g,'GAMES LEFT',36,442,14,'#8fc4ff','left');num(g,String(left),294,442,16,'#ffd34a','right')}
 /* left panel: line bets */
 slab(g,'LINE BET',165,484,20,goldG(g,472,496),'#2a1000');['I','II','III'].forEach((n,k)=>{const r=[1,0,2][k],x=40+k*92;slab(g,n,x+20,520,22,LINE_COL[r],'#000');num(g,String(lineBet(r)),x+62,522,26,'#fff','center')});
 /* reels */
 const onLine=[[],[],[],[],[]];
 for(let i=0;i<5;i++){const x=GX+i*CW,c0=9+11*i,s=M.mem[0xd000+c0];
  for(let r=0;r<3;r++)cellBg(g,x+3,GY+r*CH+4,S.fever,t,i,r);
  g.save();g.beginPath();g.rect(x,GY,CW,CH*3);g.clip();
  const sp=(s-(reelPrev[i]??s)+256)&255,blur=sp>3&&sp<128;reelPrev[i]=s;
  for(let R=0;R<8;R++){const ri=R*64+c0,code=M.mem[0xc000+ri],a=M.mem[0xc800+ri],full=code|((a&48)<<4);if(code===255)continue;
   let yt=((R*32-s-16)%256+256)%256;if(yt>200)yt-=256;const y=GY+(yt-76)*KY+4;if(y<GY-CH||y>GY+CH*3)continue;
   const name=SYM[full],art=name?sym3Canvas(name):boardSymbol(full,a);
   for(let r=0;r<3;r++)if(Math.abs(yt+16-(92+32*r))<9)onLine[i][r]={name,y};
   if(blur){g.globalAlpha=.3;g.drawImage(art,x+3,y-26,CELLW,CELLH);g.drawImage(art,x+3,y+26,CELLW,CELLH);g.globalAlpha=.9}
   g.drawImage(art,x+3,y,CELLW,CELLH);g.globalAlpha=1}
  g.restore();
  for(let r=0;r<3;r++){g.lineWidth=3;g.strokeStyle='rgba(255,215,90,.9)';g.strokeRect(x+4.5,GY+r*CH+5.5,CELLW-3,CELLH-3)}
  if(S.hold&BIT[i]){slab(g,'HOLD',x+CW/2,GY+CH*3+2,24,'#ff8ad4','#3a0020','center','#ff3fb4')}}
 /* winning cells, lines */
 const PT3={CH:1,SE:1,DE:1,FR:1,CA:1,US:1,UK:1},hits=[0,0,0];
 if(S.win&&!busyReels())for(let r=0;r<3;r++){const ln=onLine.map(c=>c[r]&&c[r].name);const s0=ln[0];let n=0;while(n<5&&ln[n]===s0)n++;
  if(s0==='KR'&&n===5)hits[r]=5;else if(PT3[s0]&&n>=3)hits[r]=n;else if(s0==='UK')hits[r]=n;
  for(let i=0;i<hits[r];i++){const x=GX+i*CW+3,y=GY+r*CH+4,p=.6+.4*Math.sin(t/110);g.save();g.shadowColor='#fff3a0';g.shadowBlur=26*p;g.lineWidth=6;g.strokeStyle=goldG(g,y,y+CELLH);g.strokeRect(x+3,y+3,CELLW-6,CELLH-6);g.restore();
   g.save();g.globalCompositeOperation='lighter';g.translate(x+CELLW/2,y+CELLH/2);g.rotate(t/900);for(let k=0;k<8;k++){g.rotate(Math.PI/4);const rg=g.createLinearGradient(0,0,0,100);rg.addColorStop(0,'rgba(255,240,150,'+(.3*p)+')');rg.addColorStop(1,'rgba(255,240,150,0)');g.fillStyle=rg;g.beginPath();g.moveTo(0,0);g.lineTo(-14,100);g.lineTo(14,100);g.closePath();g.fill()}g.restore()}
  if(hits[r]){const y=GY+r*CH+CH/2,c=LINE_COL[r],p=.55+.45*Math.sin(t/90);g.save();g.globalAlpha=p;g.shadowColor=c;g.shadowBlur=20;g.strokeStyle=c;g.lineWidth=5;g.beginPath();g.moveTo(GX-10,y);g.lineTo(GX+CW*5+10,y);g.stroke();g.restore()}}
 /* line gems on both sides */
 for(let r=0;r<3;r++){const y=GY+r*CH+CH/2,c=LINE_COL[r];[GX-14,GX+CW*5+14].forEach(bx=>{g.save();g.translate(bx,y);g.rotate(Math.PI/4);g.shadowColor=hits[r]?c:'#000';g.shadowBlur=hits[r]?18:4;const gg=g.createLinearGradient(-12,-12,12,12);gg.addColorStop(0,'#fff');gg.addColorStop(.4,c);gg.addColorStop(1,'#20002a');g.fillStyle=gg;g.fillRect(-12,-12,24,24);g.lineWidth=2;g.strokeStyle='#ffe28a';g.strokeRect(-12,-12,24,24);g.restore();
  g.save();g.font='16px '+FT;g.textAlign='center';g.textBaseline='middle';g.fillStyle='#fff';g.fillText(['II','I','III'][r],bx,y+1);g.restore()})}
 drawBottom(g,S,t);
 /* celebrations */
 const bt=t-bigWinAt;if(bt<3000){const k=Math.min(1,bt/260),sc=.55+.45*k+.04*Math.sin(t/70);g.save();g.translate(GX+CW*2.5,GY+CH*1.5);g.scale(sc,sc);g.globalAlpha=Math.min(1,(3000-bt)/400);
  g.save();g.globalCompositeOperation='lighter';g.rotate(t/1500);for(let q=0;q<16;q++){g.rotate(Math.PI/8);const rg=g.createLinearGradient(0,0,0,520);rg.addColorStop(0,'rgba(255,200,80,.35)');rg.addColorStop(1,'rgba(255,200,80,0)');g.fillStyle=rg;g.beginPath();g.moveTo(0,0);g.lineTo(-40,520);g.lineTo(40,520);g.closePath();g.fill()}g.restore();
  slab(g,bigWinAmt>=S.bet*50&&S.bet?'MEGA WIN':'BIG WIN',0,-40,120,goldG(g,-100,20),'#3a0000','center','#ff2a6a');num(g,bigWinAmt.toLocaleString(),0,64,86,goldG(g,30,100),'center','#ffb020');g.restore()}
 const ft=t-feverAt2;if(ft<2600){g.save();g.globalAlpha=Math.min(1,(2600-ft)/400);const fl=g.createLinearGradient(0,GY+CH*1.5-50,0,GY+CH*1.5+50);fl.addColorStop(0,'#fffbd0');fl.addColorStop(.5,'#ff9a00');fl.addColorStop(1,'#ff2a00');slab(g,'FEVER CHANCE!',GX+CW*2.5,GY+CH*1.5,100,fl,'#3a0000','center','#ff5a00');g.restore()}
 drawParts(g);
}
let btnDown='';
function drawBottom(g,S,t){
 const bonus=/BONUS/.test(S.small),winV=bonus?(parseInt(S.small.replace(/\D/g,''),10)||0):S.win;
 if(!S.game){navyBox(g,16,612,388,60,30);navyBox(g,412,612,368,60,30)}
 const yb=S.game?614:642;
 slab(g,'BET',40,yb,28,goldG(g,yb-14,yb+14),'#2a1000','left');num(g,S.bet.toLocaleString(),388,yb,38,'#ffd34a','right');
 slab(g,bonus?'BONUS':'WIN',436,yb,28,goldG(g,yb-14,yb+14),'#2a1000','left');
 if(winV)num(g,winV.toLocaleString(),764,yb,42,goldG(g,yb-20,yb+20),'right','#ffb020');else if(S.msg){g.save();g.globalAlpha=.65+.35*Math.sin(t/150);slab(g,S.msg,764,yb,24,'#ff9ad8','#2a0018','right');g.restore()}
 if(S.game){slab(g,'CREDIT',40,680,28,goldG(g,666,694),'#2a1000','left');num(g,S.credit.toLocaleString(),764,680,40,'#ffffff','right','#6ab0ff')}
 if(!S.game)return;
 bigButton(g,BTN_R.max,'#4a8cff','#0a2a8a','MAX',['MAX','BET'],btnDown==='max',22);
 bigButton(g,BTN_R.dbl,'#c04aff','#4a0a8a','DOUBLE',['DOUBLE','UP'],btnDown==='dbl',20);
 bigButton(g,BTN_R.take,'#3ad65a','#0a6a1a','TAKE',['TAKE'],btnDown==='take',26);
 bigButton(g,BTN_R.spin,'#ff4a3a','#9a0a0a','SPIN',['SPIN'],btnDown==='spin',40);
}
/* clicks on the remaster screen: big buttons and reel cells (HOLD) */
function remasterClick(x,y,isDown){
 for(const [k,[bx,by,bw,bh]] of Object.entries(BTN_R))if(x>=bx&&x<=bx+bw&&y>=by&&y<=by+bh){
  if(isDown){btnDown=k;if(k==='spin')down('start');else if(k==='take')down('take');else if(k==='dbl')pulse('double');else if(k==='max')maxBet()}
  return true}
 if(isDown&&x>=GX&&x<GX+CW*5&&y>=GY&&y<GY+CH*3){togglePick(Math.floor((x-GX)/CW));return true}
 return false}

const reelPrev=[];
/* ---------- casino sound (replaces the board's chip sound in Remaster) ---------- */
let sfx=null,spinNode=null,prevS=null,lastTickF=0,tickN=0;
function sfxInit(){if(!audio||sfx)return;const o=audio.createGain();o.gain.value=.55;const d=audio.createDelay(.5);d.delayTime.value=.12;const fb=audio.createGain();fb.gain.value=.12;const lp=audio.createBiquadFilter();lp.type='lowpass';lp.frequency.value=4200;
 o.connect(audio.destination);o.connect(d);d.connect(lp);lp.connect(fb);fb.connect(d);lp.connect(audio.destination);sfx=o}
function tone(f,dur,type='sine',vol=.2,when=0,glide=0){if(!sfx)return;const t=audio.currentTime+when,o=audio.createOscillator(),gn=audio.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(glide)o.frequency.exponentialRampToValueAtTime(glide,t+dur);
 gn.gain.setValueAtTime(0,t);gn.gain.linearRampToValueAtTime(vol,t+.008);gn.gain.exponentialRampToValueAtTime(.0005,t+dur);o.connect(gn).connect(sfx);o.start(t);o.stop(t+dur+.05)}
function bell(f,when=0,vol=.16){tone(f,1.1,'sine',vol,when);tone(f*2.76,.5,'sine',vol*.35,when);tone(f*5.4,.25,'sine',vol*.15,when)}
function noiseBuf(){const b=audio.createBuffer(1,audio.sampleRate,audio.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;return b}
function spinStart(){if(!sfx||spinNode)return;const n={next:audio.currentTime+.03,i:0,timer:0};spinNode=n;tone(392,.12,'triangle',.07,0,784);
 n.timer=setInterval(()=>{if(spinNode!==n)return;while(n.next<audio.currentTime+.1){const w=Math.max(0,n.next-audio.currentTime),k=n.i%4;
   tone(k===0?2093:k===2?1760:1568,.03,'square',.028,w);tone(k%2?1047:784,.05,'triangle',.05,w);n.next+=1/17;n.i++}},20)}
function spinStop(){if(!spinNode)return;clearInterval(spinNode.timer);spinNode=null}
function reelThunk(i){tone(150-i*8,.18,'sine',.35,0,60);tone(2400,.03,'square',.03)}
function winSound(n){const base=[523,659,784,1047,1319,1568];const k=Math.min(6,2+Math.floor(Math.log2(1+n)));for(let i=0;i<k;i++)bell(base[i],i*.09)}
function feverSound(){[392,523,659,784,1047,1319,1568,2093].forEach((f,i)=>{bell(f,i*.08,.14);tone(f/2,.4,'sawtooth',.03,i*.08)})}
/* ---------- FEVER CHANCE music (Remaster): 128 BPM casino dance loop, Am-F-C-G ---------- */
let mus=null,nbuf=null;
const mf=n=>440*Math.pow(2,(n-69)/12);
function mNoise(){if(!nbuf)nbuf=noiseBuf();return nbuf}
function mOsc(type,f,t,d,vol,f2,filt){const o=audio.createOscillator(),gn=audio.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);
 gn.gain.setValueAtTime(vol,t);gn.gain.exponentialRampToValueAtTime(.0008,t+d);let n=o;if(filt){const lp=audio.createBiquadFilter();lp.type='lowpass';lp.frequency.setValueAtTime(filt,t);lp.Q.value=4;o.connect(lp);n=lp}n.connect(gn).connect(mus.gain);o.start(t);o.stop(t+d+.02)}
function mHit(t,d,vol,type,freq){const s=audio.createBufferSource();s.buffer=mNoise();const f=audio.createBiquadFilter();f.type=type;f.frequency.value=freq;const gn=audio.createGain();gn.gain.setValueAtTime(vol,t);gn.gain.exponentialRampToValueAtTime(.0008,t+d);s.connect(f).connect(gn).connect(mus.gain);s.start(t,Math.random()*.5);s.stop(t+d+.02)}
function musicStart(){if(!sfx||mus||!audio)return;mus={gain:audio.createGain(),next:audio.currentTime+.08,i:0,timer:0};mus.gain.gain.setValueAtTime(0,audio.currentTime);mus.gain.gain.linearRampToValueAtTime(.42,audio.currentTime+1);mus.gain.connect(sfx);
 const step=60/128/4,CH=[[57,60,64],[53,57,60],[48,52,55],[55,59,62]],BASS=[0,0,12,0,0,12,0,7];
 mus.timer=setInterval(()=>{if(!mus)return;while(mus.next<audio.currentTime+.15){const t=mus.next,s=mus.i%16,ch=CH[Math.floor(mus.i/16)%4];
   if(s%4===0)mOsc('sine',160,t,.22,.9,38);
   if(s===4||s===12){mHit(t,.14,.5,'bandpass',1600);mHit(t+.012,.1,.3,'bandpass',1200)}
   if(s%2===1)mHit(t,.045,.16,'highpass',8000);if(s%4===2)mHit(t,.12,.1,'highpass',6500);
   mOsc('sawtooth',mf(ch[0]-24+BASS[s%8]),t,step*.9,.22,0,520);
   if(s%2===0)mOsc('square',mf(ch[(s/2)%3]+(s>=8?24:12)),t,step*1.7,.07,0,2600);
   if(s===0)ch.forEach(n=>mOsc('sawtooth',mf(n+12),t,step*14,.035,0,1800));
   mus.next+=step;mus.i++}},25)}
function musicStop(){if(!mus)return;const m=mus;mus=null;clearInterval(m.timer);try{m.gain.gain.cancelScheduledValues(audio.currentTime);m.gain.gain.setTargetAtTime(0,audio.currentTime,.25);setTimeout(()=>m.gain.disconnect(),1500)}catch(_){}}
function sfxWatch(){if(!audio||audio.state!=='running')return;sfxInit();const m=M.mem,S={busy:busyReels(),cnt:[...m.slice(0xf20a,0xf20f)],win:bcd3(m[0xf8a5],m[0xf8a6],m[0xf8a7]),credit:bcd3(m[0xf800],m[0xf801],m[0xf802]),bet:m[0xf8a1],hold:m[0xf26c],fever:m[0xf2bc],msg:bigText(28)};
 const P=prevS;prevS=S;if(!P)return;
 if(S.busy&&!P.busy)spinStart();
 S.cnt.forEach((v,i)=>{if(P.cnt[i]&&!v)reelThunk(i)});if(!S.busy&&P.busy)spinStop();
 if(S.win&&!P.win){winSound(S.win/Math.max(1,bcd(S.bet)));if(S.win>=10*Math.max(6,bcd(S.bet))){bigWinAt=performance.now();bigWinAmt=S.win;burst(70,640,330)}}
 if(S.credit>P.credit&&M.frame-lastTickF>=3){lastTickF=M.frame;tickN=(tickN+1)%24;tone(1400+tickN*40,.05,'triangle',.07)}
 if(S.bet!==P.bet)tone(880+bcd(S.bet)*8,.05,'triangle',.08);
 if(S.hold!==P.hold)tone(S.hold>P.hold?1046:660,.09,'square',.06);
 if(S.fever&&!P.fever){feverSound();feverAt2=performance.now();burst(90,640,120)}
 if(S.fever&&!mus)musicStart();if(!S.fever&&mus)musicStop();
 if(S.msg!==P.msg&&/LOST/.test(S.msg))[392,330,262].forEach((f,i)=>tone(f,.3,'triangle',.12,i*.12));
}

/* ---------- 128x jackpot: six double-up wins in a row (house rule, worked out in src/emu so the server agrees) ---------- */
let jpSeen=-1;
function jackpotFx(amount){
 let el=$('jp');
 if(!el){el=document.createElement('div');el.id='jp';el.setAttribute('role','status');el.innerHTML='<div class="jpbox"><b>JACKPOT</b><em>6연승 ×128</em><span></span></div>';document.body.append(el)}
 el.querySelector('span').textContent=amount.toLocaleString();
 el.classList.remove('on');void el.offsetWidth;el.classList.add('on');clearTimeout(el._t);el._t=setTimeout(()=>el.classList.remove('on'),5500);
 for(let i=0;i<70;i++){const c=document.createElement('i');c.className='jpcoin';c.style.left=(Math.random()*100)+'vw';
  c.style.animationDelay=(Math.random()*1.4).toFixed(2)+'s';c.style.animationDuration=(1.5+Math.random()*1.5).toFixed(2)+'s';el.append(c);setTimeout(()=>c.remove(),5000)}
 fanfare()}
function fanfare(){if(!audio||audio.state!=='running')return;const t0=audio.currentTime+.03,out=audio.createGain();out.gain.value=.2;out.connect(audio.destination);
 const note=(f,at,d,type='square',v=.5)=>{const o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.value=f;g.gain.setValueAtTime(0,t0+at);g.gain.linearRampToValueAtTime(v,t0+at+.012);g.gain.exponentialRampToValueAtTime(.001,t0+at+d);o.connect(g).connect(out);o.start(t0+at);o.stop(t0+at+d+.05)};
 [523,659,784,1047,784,1047,1319,1568].forEach((f,i)=>note(f,i*.09,.24));
 [1047,1319,1568,2093].forEach(f=>note(f,.78,1.8,'triangle',.32));
 for(let i=0;i<28;i++)note(1700+((i*367)%1500),1.05+i*.07,.13,'sine',.22)}

/* ---------- main loop (60 frames per second) ----------
   The board runs 60 frames a second whatever the screen does. Browsers time animation frames with a little jitter;
   counting that jitter as real time makes some screen frames run 2 board frames and the next none, and the reels
   judder. So the time per screen frame is taken as the screen's steady refresh interval (learned as it runs) unless
   a frame was really late, and a board frame may start up to 1.5 ms early. */
const FRAME=1000/60,EARLY=1.5;
let prev=0,lag=0,lastInfo=0,hz=0,cost=0,slowFor=0,lowPower=false;
function frameTime(t){const d=prev?t-prev:FRAME;prev=t;if(d>2&&d<40)hz=hz?hz*.97+d*.03:d;return Math.min(65,hz&&Math.abs(d-hz)<hz*.3?hz:d)}
/* a slow computer: when one screen frame keeps taking longer than the screen allows, draw the 3D room lighter */
function watchCost(t0){const c=performance.now()-t0;cost=cost*.95+c*.05;if(!lowPower&&cost>Math.max(10,(hz||FRAME)*.8)){if(++slowFor>90){lowPower=true;try{Arcade3D.setLowPower(true)}catch(_){}}}else slowFor=0;perf()}
function perf(){const el=$('perf');if(el&&!el.hidden)el.textContent=`${hz?Math.round(1000/hz):'-'}Hz · ${cost.toFixed(1)}ms${lowPower?' · 절전':''}`}
addEventListener('keydown',e=>{if(e.code==='KeyF'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){let el=$('perf');if(!el){el=document.createElement('div');el.id='perf';el.hidden=true;document.body.append(el)}el.hidden=!el.hidden;perf()}});
function loop(t){requestAnimationFrame(loop);const t0=performance.now();if(!M){const dt=frameTime(t);if(titleOn&&M2&&fg){lag=Math.min(65,lag+dt);let n=0;while(lag>=FRAME-EARLY){stepSides();lag-=FRAME;n++}if(n)drawSide()}watchCost(t0);return}
 lag=Math.min(65,lag+frameTime(t));let steps=0;
 while(lag>=FRAME-EARLY){if(view3d&&M2)stepSides();takeStep();applyInputs();M.step();trackCredit();trackReels();watchHold();if(mode==='classic')sonify(M.writes);else sfxWatch();lag-=FRAME;steps++}
 for(let k=0;maxRun&&k<12;k++){applyInputs();M.step();watchHold();steps++}
 if(turbo||heldFast()){for(let k=0;k<40&&counting();k++){applyInputs();M.step();trackCredit();if(mode!=='classic')sfxWatch();steps++}if(!counting())turbo=false}
 if(steps&&view3d&&M2)drawSide();
 if(steps){drawNative(M.mem);if(mode==='classic')present();else drawRemaster(t);if(t-lastInfo>250){lastInfo=t;const m=M.mem;$('info').textContent='CREDIT '+(parseInt((m[0xf800]*65536+m[0xf801]*256+m[0xf802]).toString(16),10)||0)+' · BET '+bcd(m[0xf8a1])}}
 if(M.jackpotAt>=0&&M.jackpotAt!==jpSeen){jpSeen=M.jackpotAt;jackpotFx(M.win)}
 if(steps&&M.frame%300<steps)saveNv();
 watchCost(t0);
}
requestAnimationFrame(loop);
ctx.fillStyle='#000';ctx.fillRect(0,0,1024,768);
