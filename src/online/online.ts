/* Login and ranking window. Talks to /api (Vercel Functions); stays out of the way where there is no server. */
import type {PlayLog} from '../emu/seoul88';

type Session = {log: PlayLog; claim: {score: number; credits: number; hash: string}};
type Me = {user: {id: number; name: string} | null; providers: string[]};
type Board = {top: {rank: number; name: string; score: number; me: boolean}[]; mine: {score: number; rank: number} | null};

declare global { interface Window { __s88log?: () => Session | null | undefined } }

const LOGIN: Record<string, {label: string; cls: string}> = {
  kakao: {label: '카카오로 로그인', cls: 'kakao'},
  google: {label: 'Google로 로그인', cls: 'google'},
};
const MAX_MIN = 60;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
  const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e;
};

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(path, {credentials: 'same-origin', ...init});
  const body = await r.json().catch(() => null) as (T & {error?: string}) | null;
  if (!r.ok) throw new Error(body?.error ?? '서버에 연결하지 못했어요.');
  return body as T;
}

const dlg = el('dialog', 'rank');
dlg.setAttribute('aria-label', '랭킹');
document.body.append(dlg);
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
dlg.addEventListener('keydown', e => e.stopPropagation());

async function render() {
  dlg.replaceChildren();
  const head = el('div', 'rhead');
  head.append(el('h2', '', 'RANKING'), el('p', 'rsub', '넣은 크레딧을 뺀 순수익 최고 기록'));
  const close = el('button', 'rx', '닫기'); close.type = 'button'; close.onclick = () => dlg.close();
  head.append(close);
  const me = el('div', 'rme'), list = el('ol', 'rlist'), msg = el('p', 'rmsg');
  dlg.append(head, me, msg, list);

  let who: Me;
  try { who = await api<Me>('/api/auth/me'); }
  catch { msg.textContent = '랭킹 서버에 연결할 수 없어요. 배포된 사이트에서만 쓸 수 있어요.'; return; }

  if (!who.user) {
    if (!who.providers.length) me.append(el('p', '', '로그인이 아직 설정되지 않았어요.'));
    for (const p of who.providers) {
      const a = el('a', 'login ' + (LOGIN[p]?.cls ?? ''), LOGIN[p]?.label ?? p);
      a.href = '/api/auth/' + p;
      /* log in in a small window so the game in progress keeps running; plain navigation if popups are blocked */
      a.onclick = e => { if (window.open(a.href, 's88login', 'width=480,height=720')) { e.preventDefault(); msg.textContent = '로그인 창에서 계속해 주세요.'; } };
      me.append(a);
    }
  } else {
    const name = el('p', 'rname'); name.append(el('b', '', who.user.name), ' 님');
    const out = el('button', 'rlink', '로그아웃'); out.type = 'button';
    out.onclick = async () => { await api('/api/auth/logout', {method: 'POST'}).catch(() => {}); render(); };
    name.append(out);
    const s = window.__s88log?.(), mins = s ? Math.floor(s.log.frames / 3600) : 0;
    const now = el('p', 'rnow', s ? `이번 판: ${mins}분째 · 순수익 최고 ${s.claim.score.toLocaleString()}점` : '게임을 시작하면 이번 판 점수를 등록할 수 있어요.');
    const send = el('button', 'rsend', '이번 판 점수 등록'); send.type = 'button';
    send.disabled = !s || s.claim.score <= 0 || mins >= MAX_MIN;
    if (s && mins >= MAX_MIN) now.textContent += ` · ${MAX_MIN}분이 넘은 판은 등록할 수 없어요 (새로고침하면 새 판)`;
    send.onclick = async () => {
      const cur = window.__s88log?.(); if (!cur) return;
      send.disabled = true; msg.textContent = '서버가 이번 판을 처음부터 다시 돌려 확인하고 있어요...';
      try {
        const r = await api<{score: number; rank: number}>('/api/runs', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(cur)});
        await load(list, me); msg.textContent = `등록했어요! ${r.score.toLocaleString()}점, ${r.rank}위`;
      } catch (e) { msg.textContent = (e as Error).message; send.disabled = false; }
    };
    me.append(name, now, send);
  }
  await load(list, me);
}

async function load(list: HTMLOListElement, me: HTMLElement) {
  try {
    const b = await api<Board>('/api/runs');
    list.replaceChildren();
    if (!b.top.length) list.append(el('li', 'empty', '아직 등록된 기록이 없어요. 첫 번째 주인공이 되어 보세요!'));
    for (const r of b.top) {
      const li = el('li', r.me ? 'mine' : '');
      li.append(el('span', 'rk', String(r.rank)), el('span', 'nm', r.name), el('span', 'sc', r.score.toLocaleString()));
      list.append(li);
    }
    me.querySelector('.rbest')?.remove();
    if (b.mine) me.append(el('p', 'rbest', `내 최고 ${b.mine.score.toLocaleString()}점 · ${b.mine.rank}위`));
  } catch (e) { list.replaceChildren(el('li', 'empty', (e as Error).message)); }
}

export function openRanking() { if (!dlg.open) dlg.showModal(); render(); }

/* a RANKING button next to the other buttons, in the 2D view and in the 3D arcade */
function addButton(parent: Element | null, before: Element | null = null) {
  if (!parent) return;
  const b = el('button', 'rankbtn', '랭킹'); b.type = 'button';
  b.onclick = () => { b.blur(); openRanking(); };
  parent.insertBefore(b, before);
}
addButton(document.querySelector('.util > div'), document.getElementById('bPay'));
addButton(document.querySelector('#a3d .hud'), document.getElementById('a3Pay'));
addEventListener('keydown', e => { if (e.code === 'KeyR' && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target instanceof HTMLInputElement)) openRanking(); });

addEventListener('message', e => {
  if (e.origin === location.origin && e.data?.s88login) { if (dlg.open) render(); else openRanking(); }
});

/* The owner's own devices.
   - The first browser that loads the board data on a fresh server stores it there and becomes the owner (it gets a
     token, kept in this browser only).
   - Any other device of the owner: open the site once with #admin=<token> (the owner's link). With no board data in
     that browser, it comes from the server, so the game starts without picking a file.
   Players without the token never receive the board data. */
const ADMIN_KEY = 's88admin';
const adm = location.hash.match(/^#admin=(.+)$/);
if (adm) { try { localStorage.setItem(ADMIN_KEY, decodeURIComponent(adm[1])); } catch {} history.replaceState(null, '', location.pathname + location.search); }
const adminToken = () => { try { return localStorage.getItem(ADMIN_KEY); } catch { return null; } };
const ownerLink = (t: string) => location.origin + '/#admin=' + encodeURIComponent(t);
const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };

let fromServer = false;
addEventListener('s88rom', async e => {
  if (fromServer) return;
  let token = adminToken();
  try {
    if (!token) { const st = await api<{claimable?: boolean}>('/api/rom'); if (!st.claimable) return; }
    else if (!adm) return;
    const set = (e as CustomEvent<Record<string, Uint8Array>>).detail;
    const parts = Object.fromEntries(Object.entries(set).map(([k, v]) => [k, b64(v)]));
    const r = await api<{adminToken: string | null}>('/api/rom', {method: 'POST', headers: {'content-type': 'application/json', ...(token ? {'x-admin-token': token} : {})}, body: JSON.stringify({parts})});
    if (r.adminToken) { token = r.adminToken; try { localStorage.setItem(ADMIN_KEY, token); } catch {} }
    showOwnerLink(token!, r.adminToken ? '이 기기를 주인으로 등록하고 원본을 내 서버에 보관했어요.' : '원본을 내 서버에 다시 보관했어요.');
  } catch { /* no server here (local file, artifact): nothing to do */ }
}, {once: true});

addEventListener('s88norom', async () => {
  const token = adminToken(); if (!token) return;
  try {
    const r = await api<{parts: Record<string, string> | null}>('/api/rom', {headers: {'x-admin-token': token}});
    if (!r.parts) { toast('서버에 보관된 원본이 아직 없어요. 원본 파일을 한 번 넣어 주세요.'); return; }
    const set = Object.fromEntries(Object.entries(r.parts).map(([k, v]) => [k, Uint8Array.from(atob(v), c => c.charCodeAt(0))]));
    fromServer = true;
    await (window as unknown as {__s88useRom: (p: Record<string, Uint8Array>) => Promise<void>}).__s88useRom(set);
  } catch (err) { toast('서버에서 원본을 받지 못했어요: ' + (err as Error).message); }
});

/** The owner's link for their other devices, with a copy button. */
function showOwnerLink(token: string, head: string) {
  const box = el('div', 'stoast owner');
  const link = ownerLink(token);
  const copy = el('button', '', '주소 복사'); copy.type = 'button';
  copy.onclick = async () => { try { await navigator.clipboard.writeText(link); copy.textContent = '복사했어요'; } catch { copy.textContent = '복사 안 됨'; } };
  const close = el('button', '', '닫기'); close.type = 'button'; close.onclick = () => box.remove();
  box.append(el('p', '', head), el('p', '', '폰·태블릿 같은 내 다른 기기에서는 아래 주소를 한 번 열면 파일 없이 바로 시작돼요. 다른 사람에게는 보내지 마세요.'), el('code', '', link), copy, close);
  document.body.append(box);
}

function toast(text: string) {
  const t = el('div', 'stoast', text); document.body.append(t);
  setTimeout(() => t.remove(), 6000);
}

/* back from a login page */
const q = new URLSearchParams(location.search).get('login');
if (q) {
  history.replaceState(null, '', location.pathname);
  if (q === 'ok') addEventListener('load', () => openRanking());
}
