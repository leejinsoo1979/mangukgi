/* 3D arcade view: the player sits on a stool in front of the middle cabinet of a row.
   The middle CRT shows the live game picture; the cabinets either side show the board's own idle screen.
   Cabinet and stool model + panel/marquee art: made by the owner of this project. */
import * as THREE from 'three';
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {BokehPass} from 'three/examples/jsm/postprocessing/BokehPass.js';
import {ShaderPass} from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import MODEL from './model.json';
import T17 from './t17.jpg';
import T18 from './t18.jpg';
import T19 from './t19.jpg';
import TAPE from './tape.png';

const PITCH = 0.709;            /* cabinet width, m */
const COUNT = 7, MID = 3;
const SCR_C = new THREE.Vector3(0, 1.0045, -0.485);   /* screen centre (cabinet space) */
const SCR_N = new THREE.Vector3(0, 0.654, 0.755).normalize();
const SCR_W = 0.515, SCR_H = 0.386;

let R, scene, cam, comp, bokeh, bloom, mainTex, sideTex, mainScr, sideScr, mainLight, sideLights = [], wrap, running = false, raf = 0;
let zoom = 1, zoomTo = 1, mx = 0, my = 0, smx = 0, smy = 0, t0 = performance.now(), mobile = false, hooks = {};
const avg = document.createElement('canvas'); avg.width = 4; avg.height = 2; const actx = avg.getContext('2d', {willReadFrequently: true});

async function gunzip(b64) {
  const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const s = new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer()).buffer;
}

function tex(url, srgb = true) {
  const t = new THREE.TextureLoader().load(url); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

/* ---- the CRT: curved glass, scanlines, aperture grille, glow, glass glare ---- */
const crtVS = `
attribute float aDim; attribute float aSlot; varying vec2 vUv; varying float vDim; varying float vSlot; varying vec3 vN; varying vec3 vV;
void main(){ vUv=uv; vDim=1.0; vSlot=0.;
 #ifdef USE_INSTANCING
  vDim=aDim; vSlot=aSlot; vec4 wp=modelMatrix*instanceMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix*instanceMatrix)*normal);
 #else
  vec4 wp=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal);
 #endif
 vV=normalize(cameraPosition-wp.xyz); gl_Position=projectionMatrix*viewMatrix*wp; }`;
const crtFS = `
uniform sampler2D map; uniform float uGain; uniform float uTime; uniform float uSlots; varying vec2 vUv; varying float vDim; varying float vSlot; varying vec3 vN; varying vec3 vV;
vec3 tap(vec2 q){ q.y=(clamp(q.y,.003,.997)+uSlots-1.-vSlot)/uSlots; return texture2D(map,q).rgb; }
vec2 bend(vec2 uv){ uv=uv*2.-1.; vec2 o=abs(uv.yx)/vec2(5.6,4.9); uv=uv+uv*o*o; return uv*.5+.5; }
void main(){
 vec2 uv=(bend(vUv)-.5)/.92+.5;
 vec2 e=smoothstep(vec2(0.),vec2(.006),uv)*smoothstep(vec2(0.),vec2(.006),1.-uv);
 float inside=e.x*e.y;
 vec3 c=vec3(0.);
 if(inside>0.){
  float px=1./512.;
  vec3 a=tap(uv), l=tap(uv-vec2(px*.8,0.)), r=tap(uv+vec2(px*.8,0.));
  c=a*.56+(l+r)*.22;
  float lum=max(c.r,max(c.g,c.b));
  float row=uv.y*224.; float fw=fwidth(row);
  float sl=clamp(.5+.5*cos(6.2831853*row),0.,1.);
  float scan=mix(.42,1.,pow(max(sl,1e-4),1.4)); scan=mix(scan,1.,clamp(lum*.28+fw*1.2,0.,1.));
  float cx=uv.x*1536.; float fx=fwidth(cx); float m=mod(floor(cx),3.);
  vec3 mask=m<1.?vec3(1.,.78,.78):(m<2.?vec3(.78,1.,.78):vec3(.78,.78,1.));
  mask=mix(mask,vec3(.92),clamp(fx*.9,0.,1.));
  vec2 d=uv-.5; float vig=clamp(1.-dot(d,d)*1.4,0.,1.);
  c*=scan*mask*vig*uGain*vDim*(1.+.012*sin(uTime*7.+uv.y*3.));
  c+=a*a*.06*uGain;
 }
 c*=inside;
 float fr=pow(max(1.-clamp(dot(vN,vV),0.,1.),1e-4),3.);
 float band=smoothstep(.07,0.,abs(vUv.x*.55+vUv.y-1.18))*.035+smoothstep(.045,0.,abs(vUv.x*.55+vUv.y-1.33))*.02;
 float spot=smoothstep(.42,0.,length((vUv-vec2(.2,.86))*vec2(1.,1.7)))*.03;
 float tube=(smoothstep(.012,0.,abs(vUv.y-.9+vUv.x*.035))*.05+smoothstep(.01,0.,abs(vUv.y-.83+vUv.x*.03))*.035)*smoothstep(.05,.25,vUv.x)*smoothstep(.95,.7,vUv.x);
 c+=vec3(.75,.82,.95)*(band+spot+tube+fr*.08)+vec3(.012,.013,.016);
 c=clamp(c,0.,16.); if(!(c.r>=0.&&c.g>=0.&&c.b>=0.)) c=vec3(0.);
 gl_FragColor=vec4(c,1.);
}`;
function crtMat(map, gain, slots = 1) {
  return new THREE.ShaderMaterial({uniforms: {map: {value: map}, uGain: {value: gain}, uTime: {value: 0}, uSlots: {value: slots}}, vertexShader: crtVS, fragmentShader: crtFS});
}
function crtGeo() {
  const g = new THREE.PlaneGeometry(SCR_W, SCR_H, 40, 30), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (SCR_W / 2), y = p.getY(i) / (SCR_H / 2); p.setZ(i, 0.013 * (1 - x * x * .6) * (1 - y * y * .6) - 0.004); }
  g.computeVertexNormals(); return g;
}
function screenMatrix(x) {
  const m = new THREE.Object3D(); m.position.copy(SCR_C).addScaledVector(SCR_N, 0.006); m.position.x += x;
  m.rotation.x = -Math.atan2(SCR_N.y, SCR_N.z); m.updateMatrix(); return m.matrix;
}

/* ---- the room: wood floor, dark wall, neon line, a couple of signs ---- */
function woodTex() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d');
  for (let i = 0; i < 8; i++) {
    const y = i * 128, base = [62, 40, 28].map(v => v + (Math.sin(i * 12.9) * 9 | 0));
    g.fillStyle = `rgb(${base})`; g.fillRect(0, y, 1024, 128);
    for (let k = 0; k < 70; k++) { g.strokeStyle = `rgba(${k % 3 ? '20,10,6' : '120,80,50'},${.05 + (k % 5) * .02})`; g.lineWidth = 1 + (k % 4);
      const yy = y + 6 + (k * 37 % 116); g.beginPath(); g.moveTo(0, yy); for (let x = 0; x <= 1024; x += 64) g.lineTo(x, yy + Math.sin(x * .01 + k) * 3); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, y, 1024, 2); const cut = (i * 389) % 1024; g.fillRect(cut, y, 2, 128);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.anisotropy = 8; return t;
}
function wallTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#2c2430'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4000; i++) { const v = Math.random(); g.fillStyle = `rgba(${v > .5 ? '255,240,255' : '0,0,0'},${.02 + Math.random() * .03})`; g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
  for (let x = 0; x < 512; x += 64) { g.fillStyle = 'rgba(255,255,255,.025)'; g.fillRect(x, 0, 30, 512); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(8, 3); return t;
}
function signTex(lines, bg, fg, w = 512, h = 256, border) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h); if (border) { g.strokeStyle = border; g.lineWidth = 14; g.strokeRect(14, 14, w - 28, h - 28); }
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach(([txt, size, y]) => { g.font = `${size}px "Black Han Sans","Apple SD Gothic Neo","Malgun Gothic",sans-serif`; g.fillText(txt, w / 2, y); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/* ---- wear and tear: yellowed plastic, hand grime, scuffs, sticker residue; different on every cabinet ---- */
const NOISE = `
float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p*=2.03;a*=.5;}return s;}
float rbox(vec2 p,vec2 c,vec2 h,float n){vec2 d=abs(p-c)-h;return 1.-smoothstep(-.002,.004+n*.006,max(d.x,d.y));}`;
function age(mat, kind) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uKind = {value: kind};
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying float vSeed;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP=position; vSeed=0.;\n#ifdef USE_INSTANCING\nvSeed=float(gl_InstanceID);\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying float vSeed; uniform float uKind;' + NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 q=vOP+vec3(vSeed*3.17,vSeed*1.31,vSeed*2.71);
        float g=fbm(q*9.), g2=fbm(q*38.+7.), low=1.-smoothstep(.15,1.1,vOP.y);
        float dirt=clamp(g*.55+low*.45-.18,0.,1.);
        float scr=pow(clamp(1.-abs(fract(dot(vOP.xy,vec2(61.,7.))+vn(q*20.)*2.)-.5)*2.,0.,1.),40.)*step(.55,vn(q*6.+3.));
        if(uKind<.5){
          diffuseColor.rgb*=mix(vec3(.97,.95,.9),vec3(.86,.78,.62),clamp(g*1.25-.15,0.,1.));
          diffuseColor.rgb*=1.-dirt*.42-g2*.09; diffuseColor.rgb*=1.-smoothstep(.62,.9,fbm(q*22.+1.))*.22;
          float res=rbox(vOP.xy,vec2(-.18+fract(vSeed*.37)*.2,1.285),vec2(.07,.012),g2)*.6+rbox(vOP.xy,vec2(.12-fract(vSeed*.61)*.15,1.30),vec2(.045,.01),g2)*.45;
          res*=step(.2,vOP.z+.75)*step(vOP.z,-.62);
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.8,.75,.66)+vec3(.035),res);
          diffuseColor.rgb+=scr*.11; diffuseColor.rgb-=scr*step(.5,fract(vSeed*.7+q.x*3.))*.08;
        } else if(uKind<1.5){
          diffuseColor.rgb*=1.-g*.25; diffuseColor.rgb+=vec3(.05)*smoothstep(.6,1.,g2)*low;
        } else {
          float br=vn(vec3(vOP.x*900.,vOP.z*9.,vSeed));diffuseColor.rgb*=.8+br*.35;diffuseColor.rgb*=1.-dirt*.2;
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+(fbm(vOP*14.+vSeed)-.5)*.35+scr*-.2,.08,1.);`);
  };
  mat.customProgramCacheKey = () => 'age' + kind;
  return mat;
}

async function buildCabinets() {
  const buf = await gunzip(MODEL.data);
  const tx = {_17: tex(T17), _18: tex(T18), _19: tex(T19)};
  const std = (o) => new THREE.MeshPhysicalMaterial(Object.assign({roughness: .5}, o));
  const MAT = {
    FrontColor: age(std({color: '#ece5d5', roughness: .42, clearcoat: .3, clearcoatRoughness: .45}), 0),
    _14: age(std({color: '#d3ccbd', roughness: .5}), 0),
    _17: std({map: tx._17, roughness: .3, clearcoat: .6, clearcoatRoughness: .2}),
    Color_M07: age(std({color: '#141416', roughness: .6}), 1),
    _12: std({color: '#1b2150', roughness: .4}),
    _13: std({color: '#ff4a78', emissive: '#ff0a46', emissiveIntensity: 2.6, roughness: .35}),
    _19: std({color: '#d8d4cc', roughness: .5}),
    _18: std({map: tx._18, emissive: '#ffffff', emissiveMap: tx._18, emissiveIntensity: 1.25, roughness: .3}),
    _15: std({color: '#f3f3f0', roughness: .25, clearcoat: .8}),
    _16: std({color: '#1fae48', roughness: .25, clearcoat: .8}),
    Color_I06: std({color: '#d61b27', roughness: .25, clearcoat: .8}),
    Color_M04: std({color: '#c8cacc', metalness: 1, roughness: .25}),
    _20: std({color: '#a3a7ab', metalness: .9, roughness: .35}),
  };
  const STOOL = {Color_I06: std({color: '#c3121f', roughness: .42, clearcoat: .9, clearcoatRoughness: .25}), Color_A08: std({color: '#d9dcdf', metalness: 1, roughness: .18})};
  const cabM = [], stoolM = [];
  for (let i = 0; i < COUNT; i++) { const x = (i - MID) * PITCH; cabM.push(new THREE.Matrix4().makeTranslation(x, 0, 0));
    stoolM.push(new THREE.Matrix4().compose(new THREE.Vector3(x + (i === MID ? 0 : (i * 0.07 % 0.1) - 0.05), 0, 0.30 + (i === MID ? 0 : (i * 0.13 % 0.2))), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.3), new THREE.Vector3(1, 1, 1))); }
  /* the name label: a strip of masking tape with the name written in marker, stuck over the label slot */
  const tapeT = tex(TAPE); tapeT.wrapS = tapeT.wrapT = THREE.ClampToEdgeWrapping;
  const tape = new THREE.InstancedMesh(new THREE.PlaneGeometry(.198, .0655), new THREE.MeshStandardMaterial({map: tapeT, transparent: true, alphaTest: .05, roughness: .85, emissive: '#fffaf0', emissiveMap: tapeT, emissiveIntensity: .1}), COUNT);
  for (let i = 0; i < COUNT; i++) tape.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3((i - MID) * PITCH + (i % 2 ? .006 : -.004), 1.3585, -.7106), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -.012 + (i % 3) * .01), new THREE.Vector3(1, 1, 1)));
  tape.receiveShadow = true; scene.add(tape);
  /* the seams between neighbouring cabinets stay dark, as when real cabinets stand side by side */
  const prof = [[-.9, 0], [-.235, 0], [-.235, .5], [-.02, .52], [-.02, .735], [-.27, .83], [-.63, 1.16], [-.63, 1.32], [-.72, 1.33], [-.72, 1.49], [-.9, 1.49]];
  const seamS = new THREE.Shape(); prof.forEach(([z, y], k) => k ? seamS.lineTo(-z, y) : seamS.moveTo(-z, y));
  const seamG = new THREE.ExtrudeGeometry(seamS, {depth: .014, bevelEnabled: false}); seamG.rotateY(Math.PI / 2); seamG.translate(-.007, 0, 0);
  const seam = new THREE.InstancedMesh(seamG, new THREE.MeshStandardMaterial({color: '#0a0909', roughness: 1}), COUNT - 1);
  for (let i = 0; i < COUNT - 1; i++) seam.setMatrixAt(i, new THREE.Matrix4().makeTranslation((i - MID + .5) * PITCH, 0, 0));
  scene.add(seam);
  for (const h of MODEL.head) {
    const [part, name] = h.k.split('|');
    const g = new THREE.BufferGeometry();
    const P = new Int16Array(buf, h.op, h.c * 3), N = new Int8Array(buf, h.on, h.c * 3), U = new Float32Array(buf, h.ou, h.c * 2);
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P, v => v * 0.001), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    const mat = part === 'stool' ? STOOL[name] : MAT[name]; if (!mat) continue;
    const list = part === 'stool' ? stoolM : cabM;
    const im = new THREE.InstancedMesh(g, mat, list.length); list.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = true; im.receiveShadow = part !== 'stool'; scene.add(im);
  }
}

function buildRoom() {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 8), new THREE.MeshPhysicalMaterial({map: woodTex(), roughness: .42, clearcoat: .55, clearcoatRoughness: .35}));
  floor.rotation.x = -Math.PI / 2; floor.position.z = 2.5; floor.receiveShadow = true; scene.add(floor);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(12, 4), new THREE.MeshStandardMaterial({map: wallTex(), roughness: .85}));
  wall.position.set(0, 2, -0.93); wall.receiveShadow = true; scene.add(wall);
  /* neon strips along the wall, above the cabinets */
  const neon = (y, col, k) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.009, .009, 12, 8), new THREE.MeshBasicMaterial({color: new THREE.Color(col).multiplyScalar(k)}));
    m.rotation.z = Math.PI / 2; m.position.set(0, y, -0.9); scene.add(m); };
  neon(1.92, '#ff4fa3', 3.2); neon(1.86, '#39d8ff', 2.4);
  /* signs on the wall */
  const sign = (t, w, h, x, y, emi) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({map: t, emissive: emi ? '#ffffff' : '#000000', emissiveMap: emi ? t : null, emissiveIntensity: emi || 0, roughness: .6}));
    m.position.set(x, y, -0.92); scene.add(m); };
  sign(signTex([['18세 미만 출입금지', 92, 128]], '#f4efe6', '#c4161c', 768, 256, '#c4161c'), .62, .21, -1.2, 1.68);
  sign(signTex([['금 연', 120, 128]], '#f4efe6', '#1b1b1b', 512, 256, '#1b1b1b'), .34, .17, 1.15, 1.66);
  sign(signTex([['영업시간', 54, 70], ['AM 10:00 ~ PM 12:00', 52, 160]], '#1c2a5a', '#ffe9a8', 640, 256), .46, .18, 2.25, 1.67, .25);
  /* the old shop signs: a lit acrylic signboard and a slogan plate */
  const board = document.createElement('canvas'); board.width = 1536; board.height = 320; const bg2 = board.getContext('2d');
  bg2.fillStyle = '#fbf8f0'; bg2.fillRect(0, 0, 1536, 320); bg2.fillStyle = '#1b3fa0'; bg2.fillRect(0, 0, 1536, 34); bg2.fillRect(0, 286, 1536, 34);
  bg2.fillStyle = '#d7141d'; bg2.fillRect(0, 34, 1536, 8); bg2.fillRect(0, 278, 1536, 8);
  bg2.font = '210px "Black Han Sans","Apple SD Gothic Neo",sans-serif'; bg2.textAlign = 'center'; bg2.textBaseline = 'middle';
  { let fs = 210; const gap = 60; let w1, w2; do { bg2.font = `${fs}px "Black Han Sans","Apple SD Gothic Neo",sans-serif`; w1 = bg2.measureText('콤퓨타').width; w2 = bg2.measureText('전자오락실').width; fs -= 6; } while (w1 + w2 + gap > 1420 && fs > 60);
    const x0 = (1536 - (w1 + w2 + gap)) / 2; bg2.textAlign = 'left'; bg2.fillStyle = '#1b3fa0'; bg2.fillText('콤퓨타', x0, 172); bg2.fillStyle = '#d7141d'; bg2.fillText('전자오락실', x0 + w1 + gap, 172); }
  for (let i = 0; i < 2500; i++) { bg2.fillStyle = `rgba(90,70,30,${Math.random() * .05})`; bg2.fillRect(Math.random() * 1536, Math.random() * 320, 3, 3); }
  const bt = new THREE.CanvasTexture(board); bt.colorSpace = THREE.SRGBColorSpace; bt.anisotropy = 8;
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.5, .31, .07), [new THREE.MeshStandardMaterial({color: '#cfcfd2', metalness: .7, roughness: .35}), new THREE.MeshStandardMaterial({color: '#cfcfd2', metalness: .7, roughness: .35}),
    new THREE.MeshStandardMaterial({color: '#cfcfd2', metalness: .7, roughness: .35}), new THREE.MeshStandardMaterial({color: '#cfcfd2', metalness: .7, roughness: .35}),
    new THREE.MeshStandardMaterial({map: bt, emissive: '#ffffff', emissiveMap: bt, emissiveIntensity: .75, roughness: .3}), new THREE.MeshStandardMaterial({color: '#222'})]);
  box.position.set(0, 2.12, -0.885); box.visible = false; scene.add(box);
  sign(signTex([['지능개발', 104, 96], ['두뇌훈련 · 집중력 향상', 44, 190]], '#0f6b3a', '#fff6d8', 640, 256, '#fff6d8'), .48, .19, -2.3, 1.67, .2);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(12, 8), new THREE.MeshStandardMaterial({color: '#121014', roughness: 1}));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 2.7, 2.5); scene.add(ceil);
}

function buildLights() {
  scene.add(new THREE.HemisphereLight('#8c86ff', '#2a1b14', .18));
  const key = new THREE.SpotLight('#ffe2bf', 2.4, 6, .62, .55, 1.6); key.position.set(.25, 2.65, 1.15); key.target.position.set(0, .85, -.25);
  key.castShadow = true; key.shadow.mapSize.set(mobile ? 512 : 1024, mobile ? 512 : 1024); key.shadow.bias = -.0004; key.shadow.radius = 4; scene.add(key, key.target);
  for (const s of [-1, 1]) { const l = new THREE.SpotLight('#ffd6ae', 1.1, 6, .7, .7, 1.6); l.position.set(s * 2.1, 2.6, 1.0); l.target.position.set(s * 1.6, .8, -.3); scene.add(l, l.target); }
  const pink = new THREE.PointLight('#ff4fa3', .35, 3, 1.5); pink.position.set(0, 1.9, -0.75); scene.add(pink);
  mainLight = new THREE.PointLight('#9fd0ff', .2, 1.6, 1.4); mainLight.position.copy(SCR_C).addScaledVector(SCR_N, .32); scene.add(mainLight);
  for (const i of [-2, -1, 1, 2]) { const l = new THREE.PointLight('#9fd0ff', .1, 1.4, 1.5); l.position.copy(SCR_C).addScaledVector(SCR_N, .3); l.position.x += i * PITCH; scene.add(l); sideLights.push(l); }
}

function buildScreens(mainCanvas, sideCanvas) {
  const mk = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; return t; };
  mainTex = mk(mainCanvas); sideTex = mk(sideCanvas);
  const geo = crtGeo();
  mainScr = new THREE.Mesh(geo, crtMat(mainTex, 1.12)); mainScr.matrixAutoUpdate = false; mainScr.matrix.copy(screenMatrix(0)); scene.add(mainScr);
  sideScr = new THREE.InstancedMesh(geo, crtMat(sideTex, .95, 3), COUNT - 1);
  /* the side picture is three boards stacked in one canvas; neighbours never show the same board */
  const SLOT = [1, 2, 0, -1, 1, 2, 0], dims = [], slots = []; let k = 0;
  for (let i = 0; i < COUNT; i++) { if (i === MID) continue; sideScr.setMatrixAt(k++, screenMatrix((i - MID) * PITCH)); dims.push(.78 + ((i * 7) % 5) * .06); slots.push(SLOT[i]); }
  geo.setAttribute('aDim', new THREE.InstancedBufferAttribute(new Float32Array(dims), 1));
  geo.setAttribute('aSlot', new THREE.InstancedBufferAttribute(new Float32Array(slots), 1));
  scene.add(sideScr);
  const sh = new THREE.Shape(); sh.moveTo(-.30, -.235); sh.lineTo(.30, -.235); sh.lineTo(.30, .235); sh.lineTo(-.30, .235); sh.lineTo(-.30, -.235);
  const hw = .247, hh = .186, r = .04, hole = new THREE.Path();
  hole.moveTo(-hw + r, -hh); hole.lineTo(hw - r, -hh); hole.quadraticCurveTo(hw, -hh, hw, -hh + r); hole.lineTo(hw, hh - r); hole.quadraticCurveTo(hw, hh, hw - r, hh);
  hole.lineTo(-hw + r, hh); hole.quadraticCurveTo(-hw, hh, -hw, hh - r); hole.lineTo(-hw, -hh + r); hole.quadraticCurveTo(-hw, -hh, -hw + r, -hh); sh.holes.push(hole);
  const bg = new THREE.ExtrudeGeometry(sh, {depth: .004, bevelEnabled: true, bevelThickness: .003, bevelSize: .003, bevelSegments: 2, curveSegments: 10});
  bg.translate(0, 0, .013);
  const bez = new THREE.InstancedMesh(bg, age(new THREE.MeshPhysicalMaterial({color: '#141416', roughness: .5, clearcoat: .45, clearcoatRoughness: .4}), 1), COUNT);
  for (let i = 0; i < COUNT; i++) bez.setMatrixAt(i, screenMatrix((i - MID) * PITCH));
  bez.castShadow = true; bez.receiveShadow = true; scene.add(bez);
  const st = document.createElement('canvas'); st.width = 256; st.height = 96; const sg = st.getContext('2d');
  sg.fillStyle = '#f2c81e'; sg.fillRect(0, 0, 256, 96); sg.strokeStyle = '#1a1a1a'; sg.lineWidth = 4; sg.strokeRect(4, 4, 248, 88);
  sg.fillStyle = '#1a1a1a'; sg.beginPath(); sg.moveTo(48, 18); sg.lineTo(78, 74); sg.lineTo(18, 74); sg.closePath(); sg.fill(); sg.fillStyle = '#f2c81e'; sg.font = '900 40px sans-serif'; sg.textAlign = 'center'; sg.fillText('!', 48, 70);
  sg.fillStyle = '#1a1a1a'; sg.font = '900 30px "Black Han Sans",sans-serif'; sg.textAlign = 'left'; sg.fillText('주 의', 98, 40); sg.font = '700 14px sans-serif'; sg.fillText('고압 위험 · 뒤판 열지 마시오', 98, 66);
  sg.fillStyle = 'rgba(80,60,20,.18)'; for (let i = 0; i < 300; i++) sg.fillRect(Math.random() * 256, Math.random() * 96, 2, 2);
  const stT = new THREE.CanvasTexture(st); stT.colorSpace = THREE.SRGBColorSpace; stT.anisotropy = 8;
  const stick = new THREE.InstancedMesh(new THREE.PlaneGeometry(.085, .032), new THREE.MeshStandardMaterial({map: stT, roughness: .55}), COUNT);
  for (let i = 0; i < COUNT; i++) { const mm = new THREE.Matrix4().multiplyMatrices(screenMatrix((i - MID) * PITCH), new THREE.Matrix4().compose(new THREE.Vector3(.0 + (i % 2) * .01, .215, .0215), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (i % 3 - 1) * .02), new THREE.Vector3(1, 1, 1))); stick.setMatrixAt(i, mm); }
  scene.add(stick);
}

/* ---- control panel: six arcade buttons in a row, labels printed under them ---- */
const BTN = [{k: 'bet', l: 'BET 1', s: 'H1·LOW', c: '#5fb0ec'}, {k: 'max', l: 'BET 10', s: 'H2·HIGH', c: '#2a55b0'}, {k: 'take', l: 'HOLD 3', c: '#efeadf'}, {k: 'double', l: 'HOLD 4', c: '#e0559a'},
  {k: 'big', l: 'HOLD 5', c: '#e3392f'}, {k: 'small', l: 'DOUBLE', c: '#6cc04a'}, {k: 'start', l: 'START', s: 'TAKE', c: '#f2c230'}];
const NB = BTN.length, BX = i => -0.27 + i * 0.09, BY = 0.762, BZ = -0.13;
const caps = [], press = new Array(NB).fill(0), pressT = new Array(NB).fill(0);
function labelTex() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 80; const g = c.getContext('2d');
  BTN.forEach((b, i) => { const x = (BX(i) + .3) / .6 * 1024; g.fillStyle = '#ece6d6'; g.font = '700 27px "Russo One","Arial Black",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b.l, x, b.s ? 30 : 41);
    if (b.s) { g.font = '700 17px "Russo One","Arial Black",sans-serif'; g.fillStyle = '#a79f90'; g.fillText(b.s, x, 62); } });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function numTex(n, col) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const light = new THREE.Color(col).getHSL({}).l > .5;
  g.fillStyle = light ? 'rgba(20,18,16,.92)' : 'rgba(255,255,255,.95)'; g.font = '800 96px "Russo One","Arial Black",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function buildButtons() {
  const ringG = new THREE.CylinderGeometry(.032, .034, .008, 40); ringG.translate(0, .004, 0);
  const capG = new THREE.CylinderGeometry(.025, .026, .014, 40); capG.translate(0, .007, 0);
  const topG = new THREE.SphereGeometry(.025, 32, 10, 0, Math.PI * 2, 0, Math.PI / 2); topG.scale(1, .22, 1); topG.translate(0, .014, 0);
  const capGeo = mergeTwo(capG, topG);
  const ringM = new THREE.MeshPhysicalMaterial({color: '#0d0d0f', roughness: .3, clearcoat: .6});
  const rings = new THREE.InstancedMesh(ringG, ringM, COUNT * NB), side = new THREE.InstancedMesh(capGeo, new THREE.MeshPhysicalMaterial({color: '#ffffff', roughness: .25, clearcoat: .9, emissive: '#1a1a1a'}), (COUNT - 1) * NB);
  const plateG = new THREE.BoxGeometry(.64, .006, .125); plateG.translate(0, -.003, 0);
  const plate = new THREE.InstancedMesh(plateG, age(new THREE.MeshPhysicalMaterial({color: '#2a2b2e', roughness: .42, metalness: .75, clearcoat: .25}), 2), COUNT);
  const screwG = new THREE.CylinderGeometry(.0042, .0045, .002, 20); screwG.translate(0, .001, 0);
  const screws = new THREE.InstancedMesh(screwG, new THREE.MeshStandardMaterial({color: '#b9bbbe', metalness: 1, roughness: .32}), COUNT * 4);
  const lab = new THREE.InstancedMesh(new THREE.PlaneGeometry(.6, .047), new THREE.MeshStandardMaterial({map: labelTex(), transparent: true, roughness: .5}), COUNT);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), one = new THREE.Vector3(1, 1, 1);
  let r = 0, sd = 0;
  for (let c = 0; c < COUNT; c++) { const cx = (c - MID) * PITCH;
    plate.setMatrixAt(c, m.makeTranslation(cx, BY, BZ + .022));
    [[-.3, -.034], [.3, -.034], [-.3, .078], [.3, .078]].forEach(([dx, dz], k) => screws.setMatrixAt(c * 4 + k, m.compose(new THREE.Vector3(cx + dx, BY, BZ + dz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), c + k), one)));
    lab.setMatrixAt(c, m.compose(new THREE.Vector3(cx, BY + .0006, BZ + .052), q, one));
    for (let i = 0; i < NB; i++) { rings.setMatrixAt(r++, m.makeTranslation(cx + BX(i), BY, BZ));
      if (c === MID) { const mat = new THREE.MeshPhysicalMaterial({color: BTN[i].c, roughness: .22, clearcoat: 1, clearcoatRoughness: .1, emissive: BTN[i].c, emissiveIntensity: .18});
        const cap = new THREE.Mesh(capGeo, mat); cap.position.set(cx + BX(i), BY + .002, BZ); cap.castShadow = true; cap.userData.i = i; scene.add(cap); caps.push(cap);
      }
      else { side.setMatrixAt(sd, m.makeTranslation(cx + BX(i), BY + .002, BZ)); side.setColorAt(sd++, new THREE.Color(BTN[i].c)); } } }
  rings.receiveShadow = true; plate.receiveShadow = true; plate.castShadow = true; side.castShadow = true; scene.add(plate, screws, rings, side, lab);
}
function mergeTwo(a, b) {
  const A = a.toNonIndexed(), B = b.toNonIndexed(), g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) { const x = A.attributes[k].array, y = B.attributes[k].array, z = new Float32Array(x.length + y.length); z.set(x); z.set(y, x.length); g.setAttribute(k, new THREE.BufferAttribute(z, A.attributes[k].itemSize)); }
  return g;
}
const KEYBTN = {KeyB: 0, KeyM: 1, Space: 6, KeyT: 6, KeyD: 5, ArrowLeft: 1, ArrowRight: 0, Enter: 6, NumpadEnter: 6, Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Digit6: 5, Digit7: 6, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3, Numpad5: 4, Numpad6: 5, Numpad7: 6};
addEventListener('keydown', e => { const i = KEYBTN[e.code]; if (i !== undefined && running) { press[i] = 1; pressT[i] = performance.now(); } });
addEventListener('keyup', e => { const i = KEYBTN[e.code]; if (i !== undefined) { const held = performance.now() - pressT[i]; setTimeout(() => press[i] = 0, Math.max(0, 110 - held)); } });
function animButtons(t) {
  caps.forEach((cap, i) => { const down = press[i]; cap.position.y += ((BY + (down ? -.0045 : .002)) - cap.position.y) * .45;
    const idle = BTN[i].k === 'start' ? (Math.sin(t * .006) > 0 ? .5 : .12) : .2; cap.material.emissiveIntensity = down ? 2.2 : idle; });
}

/* ---- camera: seated, slight head movement; wheel/pinch leans in ---- */
/* three views: 0 wide (the row, stools, wall), 1 seated (default), 2 close to the glass */
const VIEWS = [{eye: new THREE.Vector3(0, 1.52, 1.85), aim: new THREE.Vector3(0, 0.80, -0.35), fov: 50, sway: .10},
  {eye: new THREE.Vector3(0, 1.40, 0.80), aim: new THREE.Vector3(0, 1.06, -0.50), fov: 52, sway: .06},
  {eye: new THREE.Vector3(0, 1.36, 0.02), aim: new THREE.Vector3(0, 0.978, -0.47), fov: 43, sway: .02}];
function placeCamera(t) {
  const a = cam.aspect, z = Math.max(0, Math.min(2, zoom)), i = Math.min(1, Math.floor(z)), f = z - i, A = VIEWS[i], B = VIEWS[i + 1];
  const eye = A.eye.clone().lerp(B.eye, f), aim = A.aim.clone().lerp(B.aim, f), fov = A.fov + (B.fov - A.fov) * f, sway = A.sway + (B.sway - A.sway) * f;
  /* narrow screens (portrait phones/tablets) sit further back so the whole cabinet face fits */
  const back = a < 1.3 ? Math.min(.9, (1.3 - a) * 1.05) * Math.max(0, 1 - Math.max(0, z - 1) * .6) : 0;
  eye.z += back; eye.y += back * .22;
  /* title screen: the camera glides slowly along the row; it settles into the seat when play starts */
  const dt = Math.min(.1, Math.max(0, (t - (lastT || t)) / 1000)); lastT = t; titleK += ((title ? 1 : 0) - titleK) * (1 - Math.exp(-dt / .55));
  if (titleK > .001) { const k = titleK * titleK * (3 - 2 * titleK), sx = Math.sin(t * .00011);
    eye.lerp(new THREE.Vector3(sx * 1.25, 1.52 + back * .3, 2.25 + back), k); aim.lerp(new THREE.Vector3(sx * .75, .98, -.5), k); }
  /* the view stays still during play: no sway, no mouse-follow */
  cam.position.copy(eye); cam.lookAt(aim);
  cam.fov = fov + (48 - fov) * titleK * titleK * (3 - 2 * titleK) + (a < 1 ? 6 : 0); cam.updateProjectionMatrix();
  if (bokeh) { bokeh.uniforms.focus.value = title ? 2.6 : cam.position.distanceTo(SCR_C); bokeh.uniforms.aperture.value = .0022 * Math.max(0, 1 - z) ; bokeh.enabled = !low && (z < .98 || titleK > .05); }
  const v = Math.round(zoomTo); if (v !== lastView) { lastView = v; if (hooks.view) hooks.view(v); }
}

function resize() {
  const w = wrap.clientWidth, h = wrap.clientHeight; R.setSize(w, h, false); comp.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix();
}

let frameN = 0, lastView = -1, title = false, titleK = 0, lastT = 0;
function tick(t) {
  if (!running) return; raf = requestAnimationFrame(tick);
  zoom += (zoomTo - zoom) * Math.min(1, .09 * Math.max(1, (t - (lastT || t)) / 16.7)); placeCamera(t); animButtons(t);
  if (frameN % 20 === 0) R.shadowMap.needsUpdate = true;
  /* steady frame rate first: if this computer cannot keep up, step the drawing down (sharpness, then glow and blur) */
  const fd = t - (pace.last || t); pace.last = t;
  if (t - t0 > 3000 && fd > 0 && !document.hidden) { pace.sum += Math.min(fd, 250); pace.n++; }
  if (pace.n >= 90 || (pace.n >= 8 && pace.sum > 2000)) { const avg = pace.sum / pace.n; pace.sum = pace.n = 0; if (avg > 21 && quality < 2) setQuality(quality + 1); }
  const s = (t - t0) / 1000; mainScr.material.uniforms.uTime.value = s; sideScr.material.uniforms.uTime.value = s;
  if (++frameN % 10 === 0) {
    /* the light falling on the panel follows what the screen shows */
    try { actx.drawImage(mainTex.image, 0, 0, 4, 2); const d = actx.getImageData(0, 0, 4, 2).data; let r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
      const n = d.length / 4, c = new THREE.Color(r / n / 255, g / n / 255, b / n / 255), lum = Math.max(.15, (c.r + c.g + c.b) / 3);
      mainLight.color.copy(c).multiplyScalar(1 / Math.max(.05, Math.max(c.r, c.g, c.b))); mainLight.intensity = .08 + lum * .45;
      actx.drawImage(sideTex.image, 0, 0, 4, 2); const e = actx.getImageData(0, 0, 4, 2).data; let sr = 0, sg = 0, sb = 0; for (let i = 0; i < e.length; i += 4) { sr += e[i]; sg += e[i + 1]; sb += e[i + 2]; }
      const sc = new THREE.Color(sr / n / 255, sg / n / 255, sb / n / 255), sl = (sc.r + sc.g + sc.b) / 3; sideLights.forEach(l => { l.color.copy(sc).multiplyScalar(1 / Math.max(.05, Math.max(sc.r, sc.g, sc.b))); l.intensity = .04 + sl * .25; });
    } catch (_) {}
  }
  comp.render();
}

const vignette = {uniforms: {tDiffuse: {value: null}, uTime: {value: 0}}, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'uniform sampler2D tDiffuse;uniform float uTime;varying vec2 vUv;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+uTime)*43758.5453);}void main(){vec4 c=texture2D(tDiffuse,vUv);vec2 d=vUv-.5;c.rgb*=1.-dot(d,d)*.9;c.rgb+=(h(vUv*731.)-.5)*.018;c.rgb=max(c.rgb,0.);gl_FragColor=c;}'};

export async function start(el, mainCanvas, sideCanvas, h = {}, opts = {}) {
  hooks = h; wrap = el; if (opts.title !== undefined) title = !!opts.title; if (title) titleK = 1;
  if (mainTex) { mainTex.image = mainCanvas; mainTex.needsUpdate = true; sideTex.image = sideCanvas; sideTex.needsUpdate = true; } mobile = matchMedia('(pointer:coarse)').matches || Math.min(screen.width, screen.height) < 700;
  if (!R) {
    R = new THREE.WebGLRenderer({antialias: false, powerPreference: 'high-performance'});
    R.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2)); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = true;
    R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.0; R.outputColorSpace = THREE.SRGBColorSpace;
    scene = new THREE.Scene(); scene.background = new THREE.Color('#07060a'); scene.fog = new THREE.FogExp2('#0b0910', .12);
    const pm = new THREE.PMREMGenerator(R); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .22;
    cam = new THREE.PerspectiveCamera(38, 16 / 9, .03, 30);
    try { await Promise.race([Promise.all(['400 40px "Black Han Sans"', '400 40px "Russo One"'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]); } catch (_) {}
    buildRoom(); buildLights(); buildScreens(mainCanvas, sideCanvas); buildButtons(); await buildCabinets();
    const rt = new THREE.WebGLRenderTarget(16, 16, {type: THREE.HalfFloatType, samples: mobile ? 0 : 4});
    comp = new EffectComposer(R, rt); comp.addPass(new RenderPass(scene, cam));
    bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), .28, .4, 1.0); comp.addPass(bloom);
    if (!mobile) { bokeh = new BokehPass(scene, cam, {focus: 1, aperture: .0022, maxblur: .005}); comp.addPass(bokeh); }
    const vg = new ShaderPass(vignette); comp.addPass(vg); comp.addPass(new OutputPass());
    const el2 = R.domElement; el2.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;aspect-ratio:auto;background:#000';
    el2.addEventListener('wheel', e => { e.preventDefault(); zoomTo = Math.max(0, Math.min(2, zoomTo + (e.deltaY > 0 ? -.25 : .25))); }, {passive: false});
    el2.addEventListener('pointermove', e => { const r = el2.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width * 2 - 1; my = (e.clientY - r.top) / r.height * 2 - 1; });
    el2.addEventListener('pointerleave', () => { mx = 0; my = 0; });
    let pinch = 0; const pts = new Map();
    el2.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1 && !title) { const b = pickButton(e); if (b >= 0) { press[b] = 1; pressT[b] = performance.now(); btnHeld = b; if (hooks.button) hooks.button(BTN[b].k, true); return; }
        const hit = pick(e); if (hit && hooks.screenTap) hooks.screenTap(hit.x, hit.y); } });
    el2.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoomTo = Math.max(0, Math.min(2, zoomTo + (d - pinch) / 200)); pinch = d; } });
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; if (btnHeld >= 0) { const b = btnHeld; btnHeld = -1; setTimeout(() => press[b] = 0, 90); if (hooks.button) hooks.button(BTN[b].k, false); } }; el2.addEventListener('pointerup', up); el2.addEventListener('pointercancel', up); addEventListener('pointerup', up); addEventListener('blur', () => up({pointerId: -1}));
    addEventListener('resize', () => { if (running) resize(); });
    if (window.ResizeObserver) new ResizeObserver(() => { if (running) resize(); }).observe(el);
  }
  el.prepend(R.domElement); running = true; resize(); requestAnimationFrame(() => running && resize()); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
}

let btnHeld = -1;
function pickButton(e) {
  const r = R.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam);
  const h = ray.intersectObjects(caps)[0]; return h ? h.object.userData.i : -1;
}
/* screen tap -> native 512x224 coordinates (undoing the glass curve) */
const ray = new THREE.Raycaster();
function pick(e) {
  const r = R.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam);
  const h = ray.intersectObject(mainScr)[0]; if (!h || !h.uv) return null;
  let u = h.uv.x * 2 - 1, v = h.uv.y * 2 - 1; const ox = Math.abs(v) / 5.6, oy = Math.abs(u) / 4.9; u += u * ox * ox; v += v * oy * oy;
  const U = (u * .5) / .92 + .5, V = (v * .5) / .92 + .5; return {x: U * 512, y: (1 - V) * 224};
}

export function setTitle(b) { title = !!b; }
export function stop() { running = false; cancelAnimationFrame(raf); if (R && R.domElement.parentNode) R.domElement.remove(); }
export function frame() { if (mainTex) mainTex.needsUpdate = true; }
export function side() { if (sideTex) sideTex.needsUpdate = true; }
export function setZoom(z) { zoomTo = z; }
export function setView(n) { zoomTo = n; return n; }
export function nextView() { zoomTo = (Math.round(zoomTo) + 1) % 3; return zoomTo; }
export function view() { return Math.round(zoomTo); }
export function isOn() { return running; }
/* lighter drawing for slow computers: 1x resolution, no depth blur, softer bloom */
let low = false, quality = 0;
const pace = {last: 0, sum: 0, n: 0};
/** 0 full, 1 lower resolution, 2 lowest resolution without glow and depth blur */
function setQuality(q) {
  quality = q; low = q >= 2;
  if (R) { R.setPixelRatio(q === 0 ? Math.min(devicePixelRatio, mobile ? 1.5 : 2) : q === 1 ? Math.min(devicePixelRatio, 1.25) : 1); if (running) resize(); }
  /* drop multisampling on the post-processing buffers (the costliest part at high resolution) */
  if (comp && q >= 1) for (const rt of [comp.renderTarget1, comp.renderTarget2]) if (rt.samples) { rt.samples = 0; rt.dispose(); }
  if (bloom) bloom.enabled = !low;
}
export function setLowPower(on) { if (on && quality < 2) setQuality(2); }
