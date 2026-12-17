# Builds ../index.html: copies build/base.html and applies every patch below in order.
import os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p=os.path.join(ROOT,'index.html');s=open(p).read()
def rep(a,b,cnt=1):
    global s
    assert s.count(a)==cnt,(s.count(a),a[:80]);s=s.replace(a,b)
rep('<div id="modes" hidden><button id="goC" type="button">클래식</button><button id="goR" type="button">리마스터</button></div>',
    '<div id="modes" hidden><button id="goC" type="button">클래식</button><button id="goR" type="button">리마스터</button><button id="goA" type="button">3D 오락실</button></div>')
rep('#goC{background:#2b2b2b!important;color:#f2f2f2!important;border-color:#8a8a8a!important}',
    '#goC{background:#2b2b2b!important;color:#f2f2f2!important;border-color:#8a8a8a!important}\n#goA{background:#ff5fa8!important;border-color:#ffc2df!important;color:#16070f!important}')
rep('</main>\n\n<!-- The MIT License','''</main>
<style>
#a3d{position:fixed;inset:0;z-index:60;background:#000;display:none}
body.a3d{overflow:hidden}body.a3d #a3d{display:block}
#a3d .hud{position:absolute;top:max(10px,env(safe-area-inset-top));right:max(10px,env(safe-area-inset-right));display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;max-width:calc(100% - 20px)}
#a3d .hud button{min-height:40px;padding:0 13px;border-radius:8px;border:1px solid #ffffff40;background:#0009;color:#f4efe6;font-size:14px;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
#a3d .tip{position:absolute;left:max(12px,env(safe-area-inset-left));bottom:max(10px,env(safe-area-inset-bottom));margin:0;padding:6px 10px;border-radius:8px;background:#0008;color:#d9d2c4;font-size:12.5px;line-height:1.5;max-width:min(560px,calc(100% - 24px));transition:opacity 1s}
#a3d .tip.fade{opacity:0}
#a3d .pad{position:absolute;left:50%;transform:translateX(-50%);bottom:max(8px,env(safe-area-inset-bottom));width:min(560px,calc(100% - 16px));display:none}
#a3d .pad .deck{grid-template-columns:repeat(7,minmax(0,1fr));margin:0;padding:10px 8px 8px;background:#0b0a0ad9;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
@media (pointer:coarse){#a3d .pad{display:block}#a3d .tip{display:none}}
#a3d.close .pad{display:block}
</style>
<div id="a3d" aria-label="3D 오락실 화면">
  <div class="hud"><button id="a3View" type="button">시점: 기본</button><button id="a3Back" type="button">2D 화면으로</button><button id="a3Coin" type="button">크레딧 +100</button><button id="a3Pay" type="button">배당표</button><button id="a3Snd" type="button">소리</button><button id="a3Full" type="button">전체 화면</button></div>
  <p class="tip" id="a3Tip">오른쪽 위 '시점' 버튼이나 V 키로 넓게·기본·가까이를 바꾸고, 마우스 휠로 그 사이를 부드럽게 오가요. 조작은 키보드 그대로예요(Enter 회전, Space TAKE, B BET, M MAX, 1~5 HOLD). 화면의 릴을 눌러도 HOLD돼요.</p>
  <div class="pad" id="a3Pad"></div>
</div>

<!-- The MIT License''')
s=s.replace('<button id="bBet" type="button" aria-label="BET">','<button id="bBet" type="button" aria-label="BET" data-n="1">',1)
s=s.replace('<button id="bTake" type="button" aria-label="TAKE SCORE">','<button id="bTake" type="button" aria-label="TAKE SCORE" data-n="2">',1)
s=s.replace('<button id="bDbl" type="button" aria-label="DOUBLE UP">','<button id="bDbl" type="button" aria-label="DOUBLE UP" data-n="3">',1)
s=s.replace('<button id="bBig" type="button" aria-label="BIG">','<button id="bBig" type="button" aria-label="BIG" data-n="4">',1)
s=s.replace('<button id="bSmall" type="button" aria-label="SMALL">','<button id="bSmall" type="button" aria-label="SMALL" data-n="5">',1)
s=s.replace('<button id="bGo" type="button" aria-label="START">','<button id="bGo" type="button" aria-label="START" data-n="6">',1)
assert s.count('data-n=')==6
s=s.replace('#bBet{background:#3d7fd8}','#a3d .pad .deck button[data-n]::after{content:attr(data-n);font:400 clamp(16px,3.4vw,24px)/1 "Russo One","Arial Black",sans-serif;color:#fff;text-shadow:0 1px 2px #0008}#a3d .pad #bTake[data-n]::after,#a3d .pad #bGo[data-n]::after{color:#1a1712;text-shadow:none}.deck button{display:grid;place-items:center}\n#bBet{background:#3d7fd8}',1)
rep("let mode='remaster';try{if(localStorage.getItem('s88mode')==='classic')mode='classic'}catch(_){}",
    "let mode='remaster',view3d=false,want3d=false;try{const v=localStorage.getItem('s88mode');if(v==='classic')mode='classic';if(v==='arcade'){mode='classic';want3d=true}}catch(_){}\nconst raw2=document.createElement('canvas');raw2.width=512;raw2.height=224;const rctx2=raw2.getContext('2d',{alpha:false}),rimg2=rctx2.createImageData(512,224),rout2=new Uint32Array(rimg2.data.buffer);let M2=null,sideTick=0;")
rep("if(mode==='classic'){rout.set(pix);rctx.putImageData(rimg,0,0);ctx.imageSmoothingEnabled=false;",
    "if(mode==='classic'){rout.set(pix);rctx.putImageData(rimg,0,0);if(view3d){if(window.Arcade3D)Arcade3D.frame();return}ctx.imageSmoothingEnabled=false;")
rep("function setMode(v){if(v==='classic'&&M){try{spinStop()}catch(_){}try{musicStop()}catch(_){}}mode=v;fitCanvas();try{localStorage.setItem('s88mode',v)}catch(_){}$('bMode').textContent='화면: '+(v==='classic'?'클래식':'리마스터')}",
"""function setMode(v){const a=v==='arcade';if(a)v='classic';if(v==='classic'&&M){try{spinStop()}catch(_){}try{musicStop()}catch(_){}}mode=v;fitCanvas();try{localStorage.setItem('s88mode',a?'arcade':v)}catch(_){}
 $('bMode').textContent='화면: '+(a?'3D 오락실':v==='classic'?'클래식':'리마스터');if(a)enter3d();else if(view3d)exit3d()}
/* ---------- 3D arcade: sit in front of the middle cabinet; the cabinets either side run the board's idle screen ---------- */
let padHome=null;const VIEWN=['넓게','기본','가까이'];
function enter3d(){if(!window.Arcade3D){$('info').textContent='3D 화면을 불러오지 못했어요.';return}view3d=true;document.body.classList.add('a3d');
 if(!M2&&rom)M2=new Seoul88(rom[PARTS[0]]);
 const deck=document.querySelector('.deck');if(deck&&!padHome){padHome=deck.parentNode;$('a3Pad').appendChild(deck)}
 Arcade3D.start($('a3d'),raw,raw2,{view:v=>{$('a3d').classList.toggle('close',v===2);$('a3View').textContent='시점: '+VIEWN[v]},button:(k,d)=>{if(k==='bet'&&d&&!M)return;d?down(k):up(k)},screenTap:(x,y)=>{if(!M||y<60||y>186)return;for(let i=0;i<5;i++){const x0=(9+11*i)*8;if(x>=x0&&x<x0+80){togglePick(i);return}}}}).catch(e=>{$('info').textContent='3D 화면 오류: '+e.message;setMode('classic')});
 if(M&&fg){drawNative(M.mem);present()}
 setTimeout(()=>$('a3Tip').classList.add('fade'),9000)}
function exit3d(){view3d=false;document.body.classList.remove('a3d');try{Arcade3D.stop()}catch(_){}
 const deck=document.querySelector('.deck');if(deck&&padHome){padHome.insertBefore(deck,padHome.querySelector('.util'));padHome=null}
 if(M&&fg){drawNative(M.mem);mode==='classic'?present():drawRemaster(performance.now())}}
$('a3Back').onclick=()=>{setMode('classic');if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})};
const nextView=()=>{Arcade3D.nextView()};$('a3View').onclick=nextView;addEventListener('keydown',e=>{if(view3d&&e.code==='KeyV'&&!e.repeat&&!e.ctrlKey&&!e.metaKey)nextView()});$('a3Coin').onclick=()=>pulse('coin');$('a3Pay').onclick=()=>pulse('pay');$('a3Snd').onclick=()=>$('bSnd').click();
$('a3Full').onclick=()=>{const d=document;if(d.fullscreenElement)d.exitFullscreen().catch(()=>{});else{const el=$('a3d');if(el.requestFullscreen)el.requestFullscreen().catch(()=>{})}};
document.querySelectorAll('#a3d .hud button').forEach(b=>b.addEventListener('click',()=>b.blur()));""")
rep("$('bMode').onclick=()=>{setMode(mode==='classic'?'remaster':'classic');if(M){drawNative(M.mem);mode==='classic'?present():drawRemaster(performance.now())}};",
    "$('bMode').onclick=()=>{setMode(view3d?'classic':mode==='classic'?'remaster':'arcade');if(M&&!view3d){drawNative(M.mem);mode==='classic'?present():drawRemaster(performance.now())}};")
rep("$('pick').hidden=true;$('modes').hidden=false;$(mode==='classic'?'goC':'goR').focus()}",
    "$('pick').hidden=true;$('modes').hidden=false;$(want3d?'goA':mode==='classic'?'goC':'goR').focus()}")
rep("$('goR').onclick=()=>{setMode('remaster');boot(rom);soundOn()};",
    "$('goR').onclick=()=>{setMode('remaster');boot(rom);soundOn()};$('goA').onclick=()=>{boot(rom);setMode('arcade');soundOn()};")
rep("클래식은 원본 기판 화면과 소리 그대로, 리마스터는 라스베이거스 스타일 새 화면과 새 효과음이에요.",
    "클래식은 원본 기판 화면과 소리 그대로, 리마스터는 라스베이거스 스타일 새 화면과 새 효과음, 3D 오락실은 오락기 앞에 앉아 브라운관으로 하는 클래식이에요.")
rep("while(lag>=1000/60){takeStep();applyInputs();M.step();",
    "while(lag>=1000/60){if(view3d&&M2)M2.step();takeStep();applyInputs();M.step();")
rep(" if(steps){drawNative(M.mem);if(mode==='classic')present();",
    " if(steps&&view3d&&M2&&(sideTick++&1)){drawNative(M2.mem);rout2.set(pix);rctx2.putImageData(rimg2,0,0);Arcade3D.side()}\n if(steps){drawNative(M.mem);if(mode==='classic')present();")
# the 3D bundle goes in its own script before the app script
i=s.rindex('<script>')
s=s[:i]+'<script>/* 3D arcade view (three.js, MIT License, (c) 2010-2024 three.js authors) */\n'+open(os.path.join(ROOT,'arcade3d','dist','arcade3d.js')).read()+'\n</script>\n'+s[i:]
open(p,'w').write(s)
print('ok')

# ---------------- title screen: the 3D arcade behind a neon sign ----------------
s=open(p).read()
def rep(a,b,cnt=1):
    global s
    assert s.count(a)==cnt,(s.count(a),a[:80]);s=s.replace(a,b)
rep('<div id="a3d" aria-label="3D 오락실 화면">','''<div id="a3d" aria-label="3D 오락실 화면">
  <div id="title"><div class="tin">
    <div class="thead"><div class="oldsign" aria-hidden="true"><span class="k1">콤퓨타</span><span class="k2">전자오락실</span></div>
    <h1 class="neon">RETRO <b>ARCADE</b></h1>
    <p class="slogan">지능개발 · 두뇌훈련 · 신기종 입하</p></div>
    <div class="tfoot">
    <div class="tbox">
      <p id="tMsg">원본 기판 데이터(Seoul88 HTML 또는 seoul88.zip)를 넣으면 오락기에 불이 들어와요.</p>
      <label for="file" id="tPick" class="tbtn">원본 기판 넣기</label>
      <div id="tModes" hidden>
        <button type="button" class="ab" id="tC" style="--c:#e9e4d6"><i></i>클래식</button>
        <button type="button" class="ab" id="tR" style="--c:#f0c23a"><i></i>리마스터</button>
        <button type="button" class="ab" id="tA" style="--c:#ff4fa3"><i></i>3D 오락실</button>
      </div>
    </div>
    <p class="blink">INSERT COIN</p>
  </div></div></div>''')
rep("@media (pointer:coarse){#a3d .pad{display:block}#a3d .tip{display:none}}","""@media (pointer:coarse){#a3d .pad{display:block}#a3d .tip{display:none}}
#title{position:absolute;inset:0;display:none;background:linear-gradient(#000c,#0006 32%,#0000 50%,#0007 72%,#000d)}
body.title #title{display:grid}body.title #a3d .hud,body.title #a3d .tip,body.title #a3d .pad{display:none!important}
#title .tin{position:absolute;inset:0;text-align:center;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:clamp(18px,6vh,64px) 20px clamp(16px,4vh,40px)}
#title .thead,#title .tfoot{display:grid;justify-items:center;gap:clamp(10px,2vh,18px)}
#title .neon{margin:0;font:400 clamp(40px,8.6vw,112px)/1 "Russo One","Black Han Sans",sans-serif;letter-spacing:.06em;color:#ffe3f2;text-shadow:0 0 3px #fff,0 0 10px #ff4fa3,0 0 26px #ff4fa3,0 0 58px #ff2d8a,0 0 90px #ff2d8a88;animation:flick 6.5s infinite}
#title .neon b{font-weight:400;color:#e2fbff;text-shadow:0 0 3px #fff,0 0 10px #39d8ff,0 0 26px #39d8ff,0 0 58px #13b8ff,0 0 90px #13b8ff88;animation:flick2 8.3s infinite}
@keyframes flick{0%,17%,19.5%,21%,64%,100%{opacity:1}18%,20%{opacity:.3}65%{opacity:.75}}
@keyframes flick2{0%,40%,42%,100%{opacity:1}41%{opacity:.4}41.5%{opacity:.85}}
#title .oldsign{display:inline-flex;gap:.35em;align-items:center;padding:.16em .7em .1em;background:#fbf8f0;border-top:6px solid #1b3fa0;border-bottom:6px solid #1b3fa0;box-shadow:0 0 0 2px #b9b9bd,0 0 22px #fff4,0 10px 30px #000a;font:400 clamp(20px,3.6vw,40px)/1.1 "Black Han Sans",sans-serif}
#title .oldsign .k1{color:#1b3fa0}#title .oldsign .k2{color:#d7141d}
#title .slogan{margin:-2px 0 4px;font:400 clamp(14px,1.9vw,19px)/1.4 "Black Han Sans",sans-serif;letter-spacing:.12em;color:#ffe9a8;text-shadow:0 0 12px #ff9d0066}
#title .tags span{font:400 clamp(14px,1.9vw,19px)/1 "Black Han Sans",sans-serif;padding:7px 12px 6px;border-radius:6px;transform:rotate(var(--r,0deg));box-shadow:0 4px 12px #0008}
#title .tags .t1{background:#0f6b3a;color:#fff6d8;--r:-3deg;border:2px solid #fff6d8}
#title .tags .t2{background:#ffd34a;color:#1a1306;--r:2deg}
#title .tags .t3{background:#d7141d;color:#fff;--r:-1deg;border-radius:50px}
#title .tags .t4{background:#1b3fa0;color:#fff;--r:3deg}
#title .tsub{margin:0;font:400 clamp(9px,1.4vw,13px)/1.7 "Press Start 2P",monospace;color:#ffe9a8;text-shadow:0 0 10px #ffb84a}
#title .tbox{max-width:min(580px,92vw);display:grid;gap:14px;justify-items:center}
#tMsg{margin:0;color:#f1eadc;font-size:15px;line-height:1.6;text-shadow:0 1px 3px #000,0 0 12px #000}
#title .tbtn{min-height:48px;padding:0 24px;border-radius:10px;border:2px solid #ffe497;background:#edc969;color:#16150d;font-weight:800;font-size:16px;display:inline-grid;place-items:center;cursor:pointer}
#tModes{display:flex;gap:clamp(18px,4.5vw,44px);justify-content:center;flex-wrap:wrap}
#title [hidden]{display:none!important}
#title .ab{display:grid;justify-items:center;gap:10px;background:none;border:0;padding:0;color:#f4efe6;font:700 15px/1.2 system-ui,sans-serif;cursor:pointer}
#title .ab i{width:clamp(66px,9.5vw,92px);aspect-ratio:1;border-radius:50%;display:block;background:var(--c);border:6px solid #0b0b0d;box-shadow:0 7px 0 #000,inset 0 -9px 0 #0005,inset 0 6px 0 #fff8,0 0 26px var(--c);transition:transform .06s,box-shadow .06s}
#title .ab:hover i,#title .ab:focus-visible i{transform:translateY(3px);box-shadow:0 4px 0 #000,inset 0 -6px 0 #0005,inset 0 5px 0 #fff8,0 0 40px var(--c)}
#title .blink{margin:0;font:400 clamp(11px,1.6vw,15px) "Press Start 2P",monospace;color:#ffd34a;text-shadow:0 0 10px #ff9d00;animation:blink 1.1s steps(1) infinite}
@keyframes blink{50%{opacity:0}}
@media (prefers-reduced-motion:reduce){#title .neon,#title .neon b,#title .blink{animation:none}}""")
# graphics decoding split out of boot so the idle cabinets can light up before a game starts
rep("function boot(r){\n fg=decode(r[PARTS[1]]);reels=decode(r[PARTS[2]]);pal=[new Uint32Array(256),new Uint32Array(256)];\n for(let k=0;k<2;k++)for(let i=0;i<256;i++)pal[k][i]=0xff000000|(r[PARTS[3+3*k]][i]*17)|(r[PARTS[4+3*k]][i]*17<<8)|(r[PARTS[5+3*k]][i]*17<<16);\n cab=Uint32Array.from(pal[1],cabinet);M=new Seoul88",
    "function prep(r){if(fg)return;fg=decode(r[PARTS[1]]);reels=decode(r[PARTS[2]]);pal=[new Uint32Array(256),new Uint32Array(256)];\n for(let k=0;k<2;k++)for(let i=0;i<256;i++)pal[k][i]=0xff000000|(r[PARTS[3+3*k]][i]*17)|(r[PARTS[4+3*k]][i]*17<<8)|(r[PARTS[5+3*k]][i]*17<<16);\n cab=Uint32Array.from(pal[1],cabinet)}\nfunction boot(r){\n prep(r);M=new Seoul88")
rep("$('pick').hidden=true;$('modes').hidden=false;$(want3d?'goA':mode==='classic'?'goC':'goR').focus()}",
    "$('pick').hidden=true;$('modes').hidden=false;$(want3d?'goA':mode==='classic'?'goC':'goR').focus();titleReady()}")
rep("(async()=>{const r=await recall();if(r)ready(r)})();","""/* ---------- title screen ---------- */
let titleOn=false;
function noBoard(){const g=rctx2;g.fillStyle='#04060f';g.fillRect(0,0,512,224);g.fillStyle='#1c2a66';for(let y=0;y<224;y+=4)g.fillRect(0,y,512,1);
 g.fillStyle='#ffd34a';g.font='16px "Press Start 2P",monospace';g.textAlign='center';g.fillText('NO BOARD',256,104);g.fillStyle='#8fa6ff';g.font='10px "Press Start 2P",monospace';g.fillText('PLEASE INSERT ORIGINAL DATA',256,134)}
function startTitle(){if(!window.Arcade3D)return;titleOn=true;document.body.classList.add('a3d','title');noBoard();
 Arcade3D.start($('a3d'),raw2,raw2,{},{title:true}).then(()=>{Arcade3D.frame();Arcade3D.side()}).catch(()=>leaveTitle());
 setTimeout(()=>{if(titleOn){noBoard();Arcade3D.frame();Arcade3D.side()}},1500)}
function leaveTitle(){if(!titleOn)return;titleOn=false;document.body.classList.remove('title','a3d');try{Arcade3D.stop()}catch(_){}}
function titleReady(){if(!titleOn)return;prep(rom);if(!M2)M2=new Seoul88(rom[PARTS[0]]);$('tPick').hidden=true;$('tModes').hidden=false;
 $('tMsg').textContent='어디서 하시겠어요?';try{document.activeElement&&document.activeElement.blur()}catch(_){}}
new MutationObserver(()=>{if(titleOn&&$('tModes').hidden&&$('lmsg').textContent)$('tMsg').textContent=$('lmsg').textContent}).observe($('lmsg'),{childList:true,characterData:true,subtree:true});
$('tC').onclick=()=>{leaveTitle();$('goC').click()};$('tR').onclick=()=>{leaveTitle();$('goR').click()};
$('tA').onclick=()=>{titleOn=false;document.body.classList.remove('title');Arcade3D.setTitle(false);$('goA').click()};
try{const t=document.createElement('canvas');if(window.Arcade3D&&(t.getContext('webgl2')||t.getContext('webgl')))startTitle()}catch(_){}
(async()=>{const r=await recall();if(r)ready(r)})();""")
rep("function loop(t){requestAnimationFrame(loop);if(!M){prev=t;return}",
    "function loop(t){requestAnimationFrame(loop);if(!M){if(titleOn&&M2&&fg){lag=Math.min(65,lag+(prev?t-prev:17));let n=0;while(lag>=1000/60){M2.step();lag-=1000/60;n++}if(n&&(sideTick++&1)){drawNative(M2.mem);rout2.set(pix);rctx2.putImageData(rimg2,0,0);Arcade3D.side();Arcade3D.frame()}}prev=t;return}")
open(p,'w').write(s)
print('title ok')

# ---------------- score taking: a short press takes at the board's own pace; only a held key speeds it up ----------------
s=open(p).read()
def rep(a,b,cnt=1):
    global s
    assert s.count(a)==cnt,(s.count(a),a[:80]);s=s.replace(a,b)
rep("if(k==='start'){enterHeld=true;","if(k==='start'){enterHeld=true;enterAt=performance.now();")
rep("if(k==='take'){takeHeld=true;","if(k==='take'){takeHeld=true;takeAt=performance.now();")
rep("if(turbo||takeHeld||enterHeld)","if(turbo||heldFast())")
rep("let enterHeld=false;","let enterHeld=false,enterAt=0,takeAt=0;const HOLD_MS=350;const heldFast=()=>{const n=performance.now();return (takeHeld&&n-takeAt>HOLD_MS)||(enterHeld&&n-enterAt>HOLD_MS)};")
open(p,'w').write(s)
print('take ok')

# ---------------- six numbered buttons: keys 1-6 = buttons 1-6; on the HOLD screen buttons 1-5 are HOLD 1-5 ----------------
s=open(p).read()
def rep(a,b,cnt=1):
    global s
    assert s.count(a)==cnt,(s.count(a),a[:80]);s=s.replace(a,b)
rep("const BTN={bBet:'bet',bTake:'take',bDbl:'double',bBig:'big',bSmall:'small',bGo:'start'};\nfor(const [id,k] of Object.entries(BTN)){const el=$(id);\n el.addEventListener('pointerdown',e=>{e.preventDefault();try{el.setPointerCapture(e.pointerId)}catch(_){ }el.classList.add('on');down(k)});\n const rel=()=>{el.classList.remove('on');up(k)};['pointerup','pointercancel','lostpointercapture'].forEach(t=>el.addEventListener(t,rel));\n el.addEventListener('click',e=>{if(e.detail===0)pulse(k)})}",
"""const BTNK=['bet','take','double','big','small','start'];
/* what numbered button i (0-5) does right now: on the HOLD screen buttons 1-5 pick HOLD 1-5 */
function btnKey(i){return i<5&&holdable()?'h'+(i+1):BTNK[i]}
const BTN={bBet:0,bTake:1,bDbl:2,bBig:3,bSmall:4,bGo:5};
for(const [id,i] of Object.entries(BTN)){const el=$(id);let cur='';
 el.addEventListener('pointerdown',e=>{e.preventDefault();try{el.setPointerCapture(e.pointerId)}catch(_){ }el.classList.add('on');cur=btnKey(i);down(cur)});
 const rel=()=>{el.classList.remove('on');if(cur){up(cur);cur=''}};['pointerup','pointercancel','lostpointercapture'].forEach(t=>el.addEventListener(t,rel));
 el.addEventListener('click',e=>{if(e.detail===0){const k=btnKey(i);if(k[0]==='h')down(k);else pulse(k)}})}""")
rep("Digit1:'h1',Digit2:'h2',Digit3:'h3',Digit4:'h4',Digit5:'h5'};","};\nconst NUMK={Digit1:0,Digit2:1,Digit3:2,Digit4:3,Digit5:4,Digit6:5,Numpad1:0,Numpad2:1,Numpad3:2,Numpad4:3,Numpad5:4,Numpad6:5};const keyDown={};")
rep(" const k=KEYS[e.code];if(!k)return;e.preventDefault();if(!e.repeat)down(k)});",
    " let k=KEYS[e.code];if(!k&&NUMK[e.code]!==undefined)k=e.repeat&&keyDown[e.code]?keyDown[e.code]:btnKey(NUMK[e.code]);if(!k)return;e.preventDefault();if(!e.repeat){keyDown[e.code]=k;down(k)}});")
rep("addEventListener('keyup',e=>{const k=KEYS[e.code];if(!k)return;",
    "addEventListener('keyup',e=>{const k=keyDown[e.code]||KEYS[e.code];delete keyDown[e.code];if(!k)return;")
# 3D buttons follow the same rule
rep("button:(k,d)=>{if(k==='bet'&&d&&!M)return;d?down(k):up(k)},",
    "button:(k,d)=>{if(!M)return;const i=BTNK.indexOf(k);if(d){btn3d=btnKey(i);down(btn3d)}else if(btn3d){up(btn3d);btn3d=''}},")
rep("let padHome=null;","let padHome=null,btn3d='';")
# help text
rep("<kbd>Enter</kbd> 회전 · 멈춤 · 점수 받기(누르고 있으면 초고속) · <kbd>Space</kbd> TAKE · <kbd>B</kbd> BET · <kbd>M</kbd> MAX · <kbd>D</kbd> DOUBLE · <kbd>←</kbd> BIG · <kbd>→</kbd> SMALL · <kbd>1</kbd>~<kbd>5</kbd> HOLD",
    "<kbd>1</kbd> BET · <kbd>2</kbd> TAKE · <kbd>3</kbd> DOUBLE(홀짝) · <kbd>4</kbd> BIG · <kbd>5</kbd> SMALL · <kbd>6</kbd> START. HOLD 화면에서는 <kbd>1</kbd>~<kbd>5</kbd>가 HOLD 1~5 · <kbd>Enter</kbd> START · <kbd>Space</kbd> TAKE · <kbd>M</kbd> MAX · <kbd>D</kbd> DOUBLE · <kbd>←</kbd> BIG · <kbd>→</kbd> SMALL")
rep("조작은 키보드 그대로예요(Enter 회전, Space TAKE, B BET, M MAX, 1~5 HOLD). 화면의 릴을 눌러도 HOLD돼요.",
    "키보드 1 BET · 2 TAKE · 3 DOUBLE · 4 BIG · 5 SMALL · 6 START. HOLD 화면에서는 1~5가 HOLD예요. M은 MAX.")
open(p,'w').write(s)
print('keys ok')

# ---------------- early stop: leave each reel enough travel that the board's own result symbols scroll in (no visible swap) ----------------
s=open(p).read()
a="if(v){M.mem[0xf20a+i]=Math.min(v,2+k*2);k++}"
assert s.count(a)==1,s.count(a)
s=s.replace(a,"if(v){M.mem[0xf20a+i]=Math.min(v,6+k*2);k++}")
open(p,'w').write(s)
print('stop ok')

# ---------------- no accidental take: START right after the reels stop does not collect the win ----------------
s=open(p).read()
a="if(canScoreTake()&&!M.mem[0xf26c]){requestTake();return}"
assert s.count(a)==1,s.count(a)
s=s.replace(a,"if(canScoreTake()&&!M.mem[0xf26c]){if(M.frame-scrollAt>36)requestTake();return}")
open(p,'w').write(s)
print('guard ok')

# ---------------- the HOLD screen is never "spinning": START there always starts the re-spin ----------------
s=open(p).read()
a="const spinning=()=>M&&M.frame-scrollAt<4&&busyReels();"
assert s.count(a)==1,s.count(a)
s=s.replace(a,"const spinning=()=>M&&M.mem[0xf2ea]!==4&&M.frame-scrollAt<4&&busyReels();")
a="function earlyStop(){if(stopped)return;"
assert s.count(a)==1,s.count(a)
s=s.replace(a,"function earlyStop(){if(stopped||M.mem[0xf2ea]===4)return;")
open(p,'w').write(s)
print('hold ok')

s=open(p).read()
a="let titleOn=false;"
assert s.count(a)==1
s=s.replace(a,"let titleOn=false;window.__s88=()=>M&&{ea:M.mem[0xf2ea],hold:M.mem[0xf26c],win:M.mem[0xf8a5]|M.mem[0xf8a6]|M.mem[0xf8a7],bet:M.mem[0xf8a1].toString(16),pool:[0xf8c3,0xf8c4,0xf8c5].map(a=>M.mem[a].toString(16)).join('.'),keyin:[0xf817,0xf818,0xf819,0xf81a].map(a=>M.mem[a].toString(16)).join('.'),booked:!!M.booked,sc:[0,1,2,3,4].map(i=>M.mem[0xd009+11*i]).join()};")
open(p,'w').write(s)
# a win on screen is never the HOLD screen (the board keeps f2ea=4 while showing the score)
s=open(p).read()
a="function holdable(){return M&&(M.frame-holdSeen<150"
assert s.count(a)==1
s=s.replace(a,"const winOn=()=>M&&(M.mem[0xf8a5]|M.mem[0xf8a6]|M.mem[0xf8a7])!==0;\nfunction holdable(){return M&&(M.frame-holdSeen<150")
open(p,'w').write(s)

# MAX is the 7th button in the arcade too: 3D cap, zoom-in pad (marked M), keys M / 7
s=open(p).read()
def R(a,b):
    global s
    assert s.count(a)==1,a;s=s.replace(a,b)
R('<button id="bMax" type="button" aria-label="MAX BET"></button>','<button id="bMax" type="button" aria-label="MAX BET" data-n="M"></button>')
R("button:(k,d)=>{if(!M)return;const i=BTNK.indexOf(k);","button:(k,d)=>{if(!M)return;if(k==='max'){if(d)maxBet();return}const i=BTNK.indexOf(k);")
R("if(e.code==='KeyM'){e.preventDefault();maxBet();return}","if(e.code==='KeyM'||e.code==='Digit7'||e.code==='Numpad7'){e.preventDefault();if(!e.repeat)maxBet();return}")
s=s.replace("M은 MAX.","7 또는 M은 MAX(최대 베팅).").replace("<kbd>M</kbd> MAX ·","<kbd>7</kbd>/<kbd>M</kbd> MAX(최대 베팅) ·")
open(p,'w').write(s)
# ---- the 7-button layout the user described (positions 1-7, left to right) ----
# 1 sky blue: BET 1 / HOLD 1 / LOW in the double game
# 2 blue:     BET 10 / HOLD 2 / HIGH in the double game
# 3 white, 4 pink, 5 red: HOLD 3-5
# 6 green: DOUBLE (into the high/low game)
# 7 yellow (Enter): START / early stop / take the score
s=open(p).read()
def R(a,b):
    global s
    assert s.count(a)==1,a;s=s.replace(a,b)
R("function maxBet(){if(!M||maxRun||busyReels()||M.mem[0xf292]===2||M.mem[0xf292]===3)return;const cr=parseInt((M.mem[0xf800]*65536+M.mem[0xf801]*256+M.mem[0xf802]).toString(16),10)||0;maxRun={at:M.frame,still:M.frame,last:bcd(M.mem[0xf8a1]),cap:Math.min(60,bcd(M.mem[0xf8a1])+cr)}}",
  "function maxBet(n=60){if(!M||maxRun||busyReels()||M.mem[0xf292]===2||M.mem[0xf292]===3)return;const cr=parseInt((M.mem[0xf800]*65536+M.mem[0xf801]*256+M.mem[0xf802]).toString(16),10)||0,b=bcd(M.mem[0xf8a1]);maxRun={at:M.frame,still:M.frame,last:b,cap:Math.min(60,b+n,b+cr)}}")
R("const BTNK=['bet','take','double','big','small','start'];\n/* what numbered button i (0-5) does right now: on the HOLD screen buttons 1-5 pick HOLD 1-5 */\nfunction btnKey(i){return i<5&&holdable()?'h'+(i+1):BTNK[i]}\nconst BTN={bBet:0,bTake:1,bDbl:2,bBig:3,bSmall:4,bGo:5};",
  "const BTNK=['bet','max','take','double','big','small','start'];\n/* the double (high/low) game */\nconst dblOn=()=>M&&M.mem[0xf2ea]===10;\n/* what button i (0-6, left to right) does right now */\nfunction btnKey(i){if(!M)return '';\n if(i===6)return dblOn()?'take':'start';\n if(i===5)return 'double';\n if(dblOn())return i===0?'small':i===1?'big':'';\n if(i<5&&holdable())return 'h'+(i+1);\n if(winOn())return '';\n return i===0?'bet':i===1?'bet10':''}\nfunction pressBtn(k){if(!k)return;if(k==='bet10'){maxBet(10);return}down(k)}\nfunction releaseBtn(k){if(k&&k!=='bet10')up(k)}\nconst BTN={bBet:0,bMax:1,bTake:2,bDbl:3,bBig:4,bSmall:5,bGo:6};")
R("el.classList.add('on');cur=btnKey(i);down(cur)});","el.classList.add('on');cur=btnKey(i);pressBtn(cur)});")
R("const rel=()=>{el.classList.remove('on');if(cur){up(cur);cur=''}};","const rel=()=>{el.classList.remove('on');if(cur){releaseBtn(cur);cur=''}};")
R("el.addEventListener('click',e=>{if(e.detail===0){const k=btnKey(i);if(k[0]==='h')down(k);else pulse(k)}})}","el.addEventListener('click',e=>{if(e.detail===0){const k=btnKey(i);if(!k)return;if(k==='bet10')maxBet(10);else if(k[0]==='h')down(k);else pulse(k)}})}")
R("$('bMax').addEventListener('pointerdown',e=>{e.preventDefault();maxBet()});$('bMax').addEventListener('click',e=>{if(e.detail===0)maxBet()});\n","")
R(" if(k==='take'){takeHeld=true;"," if(k==='take'&&dblOn()){pulse('take');return}\n if(k==='take'){takeHeld=true;")
R("button:(k,d)=>{if(!M)return;if(k==='max'){if(d)maxBet();return}const i=BTNK.indexOf(k);if(d){btn3d=btnKey(i);down(btn3d)}else if(btn3d){up(btn3d);btn3d=''}},",
  "button:(k,d)=>{if(!M)return;const i=BTNK.indexOf(k);if(d){btn3d=btnKey(i);pressBtn(btn3d)}else if(btn3d){releaseBtn(btn3d);btn3d=''}},")
R("const KEYS={Space:'take',Enter:'start',NumpadEnter:'start',KeyB:'bet',","const KEYS={Space:'take',KeyB:'bet',")
R("const NUMK={Digit1:0,Digit2:1,Digit3:2,Digit4:3,Digit5:4,Digit6:5,Numpad1:0,Numpad2:1,Numpad3:2,Numpad4:3,Numpad5:4,Numpad6:5};",
  "const NUMK={Digit1:0,Digit2:1,Digit3:2,Digit4:3,Digit5:4,Digit6:5,Digit7:6,Numpad1:0,Numpad2:1,Numpad3:2,Numpad4:3,Numpad5:4,Numpad6:5,Numpad7:6,Enter:6,NumpadEnter:6};")
R("if(e.code==='KeyM'||e.code==='Digit7'||e.code==='Numpad7'){e.preventDefault();if(!e.repeat)maxBet();return}","if(e.code==='KeyM'){e.preventDefault();if(!e.repeat)maxBet();return}")
R("if(!k)return;e.preventDefault();if(!e.repeat){keyDown[e.code]=k;down(k)}});","if(!k){if(NUMK[e.code]!==undefined)e.preventDefault();return}e.preventDefault();if(!e.repeat){keyDown[e.code]=k;pressBtn(k)}});")
R("if(M&&e.target&&e.target.tagName==='BUTTON')e.preventDefault();up(k)});","if(M&&e.target&&e.target.tagName==='BUTTON')e.preventDefault();releaseBtn(k)});")
# labels
R('<button id="bBet" type="button" aria-label="BET" data-n="1"></button>BET</label>','<button id="bBet" type="button" aria-label="1: BET 1, HOLD 1, LOW" data-n="1"></button>BET 1<small>H1 · LOW</small></label>')
R('<button id="bMax" type="button" aria-label="MAX BET" data-n="M"></button>MAX</label>','<button id="bMax" type="button" aria-label="2: BET 10, HOLD 2, HIGH" data-n="2"></button>BET 10<small>H2 · HIGH</small></label>')
R('<button id="bTake" type="button" aria-label="TAKE SCORE" data-n="2"></button>TAKE</label>','<button id="bTake" type="button" aria-label="3: HOLD 3" data-n="3"></button>HOLD 3<small>&nbsp;</small></label>')
R('<button id="bDbl" type="button" aria-label="DOUBLE UP" data-n="3"></button>DOUBLE</label>','<button id="bDbl" type="button" aria-label="4: HOLD 4" data-n="4"></button>HOLD 4<small>&nbsp;</small></label>')
R('<button id="bBig" type="button" aria-label="BIG" data-n="4"></button>BIG</label>','<button id="bBig" type="button" aria-label="5: HOLD 5" data-n="5"></button>HOLD 5<small>&nbsp;</small></label>')
R('<button id="bSmall" type="button" aria-label="SMALL" data-n="5"></button>SMALL</label>','<button id="bSmall" type="button" aria-label="6: DOUBLE" data-n="6"></button>DOUBLE<small>홀짝</small></label>')
R('<button id="bGo" type="button" aria-label="START" data-n="6"></button>START</label>','<button id="bGo" type="button" aria-label="7: START, TAKE" data-n="7"></button>START<small>TAKE</small></label>')
R("#bBet{background:#3d7fd8}#bMax{background:#2f5fb0}","#bBet{background:#5fb0ec}#bMax{background:#2f5fb0}.deck label small{display:block;font:400 11px/1.2 system-ui,sans-serif;color:#9a9184;margin-top:2px;white-space:nowrap}")
R("#a3d .pad #bTake[data-n]::after,#a3d .pad #bGo[data-n]::after{color:#1a1712;text-shadow:none}","#a3d .pad #bTake[data-n]::after,#a3d .pad #bGo[data-n]::after,#a3d .pad #bBet[data-n]::after{color:#1a1712;text-shadow:none}")
HELP=("<kbd>1</kbd>~<kbd>7</kbd>은 버튼 순서 그대로예요. <kbd>1</kbd> BET 1 · <kbd>2</kbd> BET 10 · <kbd>6</kbd> DOUBLE(홀짝) · <kbd>7</kbd>/<kbd>Enter</kbd> START·멈춤·점수 먹기(누르고 있으면 초고속). "
      "HOLD 화면에서는 <kbd>1</kbd>~<kbd>5</kbd>가 HOLD 1~5, 홀짝에서는 <kbd>1</kbd> 낮음 · <kbd>2</kbd> 높음. <kbd>M</kbd> MAX(최대 베팅) · <kbd>Space</kbd> TAKE · <kbd>P</kbd> 배당표 · <kbd>0</kbd> 크레딧")
i=s.find('<p class="note"><kbd>1</kbd> BET');j=s.find('</p>',i);assert i>0
s=s[:i]+'<p class="note">'+HELP+s[j:]
R("키보드 1 BET · 2 TAKE · 3 DOUBLE · 4 BIG · 5 SMALL · 6 START. HOLD 화면에서는 1~5가 HOLD예요. 7 또는 M은 MAX(최대 베팅).",
  "키보드 1~7은 버튼 순서 그대로: 1 BET 1 · 2 BET 10 · 6 DOUBLE · 7(Enter) START. HOLD 화면에서는 1~5가 HOLD, 홀짝에서는 1 낮음 · 2 높음.")
open(p,'w').write(s)
print('seven ok')
# ---- side cabinets: three attract boards, each at its own point in the cycle (screens no longer move in lockstep) ----
s=open(p).read()
def R(a,b,n=1):
    global s
    assert s.count(a)==n,(a,s.count(a));s=s.replace(a,b)
R("raw2.width=512;raw2.height=224;","raw2.width=512;raw2.height=672;")
R("let M2=null,sideTick=0;",
  "let M2=null,sideTick=0,M2s=[],sidePend=[],sideSlot=0;const raw2a=document.createElement('canvas');raw2a.width=512;raw2a.height=224;const rctxA=raw2a.getContext('2d',{alpha:false});\n"
  "/* each side board is switched on at a different moment; a board still catching up keeps its tube dark, like a machine warming up */\n"
  "function makeSides(){if(M2s.length||!rom)return;const r=Math.random;[0,1300+(r()*700|0),2900+(r()*900|0)].forEach(k=>{M2s.push(new Seoul88(rom[PARTS[0]]));sidePend.push(k)});M2=M2s[0]}\n"
  "function stepSides(){for(let k=0;k<M2s.length;k++){const m=M2s[k];m.step();for(let j=0;j<24&&sidePend[k]>0;j++,sidePend[k]--)m.step()}}\n"
  "function drawSide(){const k=sideSlot++%3,m=M2s[k];if(!m||sidePend[k]>0)return;drawNative(m.mem);rout2.set(pix);rctx2.putImageData(rimg2,0,k*224);if(k===2)rctxA.putImageData(rimg2,0,0);Arcade3D.side();if(titleOn&&k===2)Arcade3D.frame()}")
R(" if(!M2&&rom)M2=new Seoul88(rom[PARTS[0]]);\n"," makeSides();\n")
R("prep(rom);if(!M2)M2=new Seoul88(rom[PARTS[0]]);","prep(rom);makeSides();")
R("while(lag>=1000/60){M2.step();lag-=1000/60;n++}if(n&&(sideTick++&1)){drawNative(M2.mem);rout2.set(pix);rctx2.putImageData(rimg2,0,0);Arcade3D.side();Arcade3D.frame()}}",
  "while(lag>=1000/60){stepSides();lag-=1000/60;n++}if(n)drawSide()}")
R("while(lag>=1000/60){if(view3d&&M2)M2.step();","while(lag>=1000/60){if(view3d&&M2)stepSides();")
R(" if(steps&&view3d&&M2&&(sideTick++&1)){drawNative(M2.mem);rout2.set(pix);rctx2.putImageData(rimg2,0,0);Arcade3D.side()}\n"," if(steps&&view3d&&M2)drawSide();\n")
R("Arcade3D.start($('a3d'),raw2,raw2,{},{title:true})","Arcade3D.start($('a3d'),raw2a,raw2,{},{title:true})")
open(p,'w').write(s);print('sides ok')
# ---- machine books: a freshly wiped board has collected nothing, so its payout pool (f8c3, recomputed on every HOLD start as
# 50% of money keyed in minus credits held) stays 0 and the board loses every double-up on purpose. Seed the books like a cabinet
# that has been running in an arcade: 1,000,000 credits keyed in, and the pool that the board itself would compute from that.
s=open(p).read()
def R(a,b):
    global s
    assert s.count(a)==1,a;s=s.replace(a,b)
R("function applyInputs(){\n const f=M.frame;",
  "function applyInputs(){\n const f=M.frame;\n if(!M.booked&&f>40){M.booked=1;const z=a=>M.mem.slice(a,a+6).every(v=>!v);\n  if(z(0xf815)){[0,0,1,0,0,0].forEach((v,i)=>M.mem[0xf815+i]=v);if(z(0xf8c0))[0,0,0,0x49,0x70,0].forEach((v,i)=>M.mem[0xf8c0+i]=v)}}")
open(p,'w').write(s);print('books ok')
# ---- double-up difficulty: this board has DIPSW5 baked in as the constant 0xE6 (W-UP VERY DIFFICULT) at 0x1261 and 0x1880;
# the user asked for the middle setting, 0x66 = W-UP NORMAL (same as flipping DIPSW5 switches 7-8 on a real board)
s=open(p).read()
def R(a,b):
    global s
    assert s.count(a)==1,a;s=s.replace(a,b)
R("prep(r);M=new Seoul88(r[PARTS[0]]);","prep(r);M=new Seoul88(r[PARTS[0]]);if(M.mem[0x1261]===0xe6&&M.mem[0x1880]===0xe6){M.mem[0x1261]=0x66;M.mem[0x1880]=0x66}")
open(p,'w').write(s);print('wup normal ok')
