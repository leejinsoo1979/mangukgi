/* Login, the player's own cabinet on the server, and the ranking. Talks to /api (Vercel Functions); stays out of
   the way where there is no server.
   Logged in, the game switches on with the account's saved board and saves it back by itself (every 2 minutes, and
   when the page is hidden or closed), so the credits follow the account to any device, like a game-portal account.
   The server replays every save before keeping it, and the ranking is each account's best verified winnings.
   Not logged in, the credits stay in this browser and nothing is ranked. */
import type {PlayLog, Snapshot} from '../emu/seoul88';

type Session = {log: PlayLog; claim: {score: number; credits: number; hash: string}};
type Me = {user: {id: number; name: string} | null; providers: string[]};
type Acct = {user: {id: number; name: string}; lease: string; snapshot: Snapshot | null; credits: number | null; peak: number | null};
type Board = {top: {rank: number; name: string; score: number; me: boolean}[]; mine: {score: number; credits: number; rank: number | null} | null};
type Saved = {credits: number; net: number; peak: number; rank: number};

declare global { interface Window { __s88log?: () => Session | null | undefined; __s88acct?: Promise<Acct | null>; __s88kind?: 'acct' | 'guest' } }

const LOGIN: Record<string, {label: string; cls: string}> = {
  kakao: {label: '카카오로 로그인', cls: 'kakao'},
  google: {label: 'Google로 로그인', cls: 'google'},
};
const SAVE_EVERY = 2 * 60 * 1000;
/** after this much play in one sitting the game saves and restarts itself (credits kept); the server takes up to 6 h */
const ROLL_FRAMES = 5 * 60 * 60 * 60;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
  const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e;
};

class ApiError extends Error { constructor(msg: string, readonly status: number) { super(msg); } }
async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(path, {credentials: 'same-origin', ...init});
  const body = await r.json().catch(() => null) as (T & {error?: string}) | null;
  if (!r.ok) throw new ApiError(body?.error ?? '서버에 연결하지 못했어요.', r.status);
  return body as T;
}

/* save state of the account board; lease: this device's claim on the board, handed out when it was loaded */
let lease = '', savedFrames = 0, savedAt = 0, saving: Promise<void> | null = null, blocked = '', last: Saved | null = null, lastErr = '';

/* who is playing, and their board: the game waits for this before it switches on */
window.__s88acct = (async () => {
  try {
    const me = await api<Me>('/api/auth/me');
    if (!me.user) return null;
    const b = await api<Omit<Acct, 'user'>>('/api/board');
    lease = b.lease;
    return {user: me.user, ...b};
  } catch { return null; }
})();

/* ---- saving the account board ---- */
const onAcct = () => window.__s88kind === 'acct';

async function saveNow(closing = false): Promise<void> {
  if (!onAcct() || blocked) return;
  if (saving) { if (!closing) await saving; return; }
  const s = window.__s88log?.();
  if (!s || s.log.frames <= savedFrames) return;
  const body = JSON.stringify({...s, lease}), frames = s.log.frames;
  saving = (async () => {
    try {
      /* a page being closed only gets to finish small requests (keepalive allows 64 KB) */
      last = await api<Saved>('/api/board', {method: 'POST', headers: {'content-type': 'application/json'}, body, keepalive: closing && body.length < 60000});
      savedFrames = frames; savedAt = Date.now(); lastErr = '';
      refreshStatus();
      if (frames > ROLL_FRAMES && !closing) { toast('오래 하셔서 크레딧을 저장하고 기판을 다시 켜요.'); setTimeout(() => location.reload(), 1500); }
    } catch (e) {
      const err = e as ApiError;
      lastErr = err.message;
      if (err.status === 409 || err.status === 413 || err.status === 401) {
        blocked = err.message;
        showBlocked(err.status === 401 ? '로그인이 풀렸어요. 다시 로그인하면 마지막으로 저장된 곳부터 이어서 해요.' : err.message);
      }
      refreshStatus();
    } finally { saving = null; }
  })();
  await saving;
}
setInterval(() => { saveNow(); }, SAVE_EVERY);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(true); });
addEventListener('pagehide', () => { saveNow(true); });

function showBlocked(text: string) {
  document.querySelector('.stoast.block')?.remove();
  const box = el('div', 'stoast block owner');
  const again = el('button', '', '새로고침'); again.type = 'button'; again.onclick = () => location.reload();
  box.append(el('p', '', '이 화면의 진행은 저장되지 않았어요.'), el('p', '', text), again);
  document.body.append(box);
}

addEventListener('s88boot', async e => {
  const acct = await window.__s88acct;
  if ((e as CustomEvent).detail === 'acct' && acct)
    toast(acct.snapshot ? `${acct.user.name} 님 계정 기판으로 이어서 해요 · 크레딧 ${acct.credits?.toLocaleString()}` : `${acct.user.name} 님 계정의 새 기판이에요. 크레딧은 자동으로 계정에 저장돼요.`);
});

/* ---- the ranking window ---- */
const dlg = el('dialog', 'rank');
dlg.setAttribute('aria-label', '랭킹');
document.body.append(dlg);
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
dlg.addEventListener('keydown', e => e.stopPropagation());

let statusEl: HTMLElement | null = null;
const ago = (t: number) => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? '방금' : `${m}분 전`; };
function refreshStatus() {
  if (!statusEl?.isConnected) return;
  const s = window.__s88log?.();
  if (!onAcct()) { statusEl.textContent = s ? '로그인 전에 하던 판이에요. 이 크레딧은 이 브라우저에만 남아요.' : ''; return; }
  const cr = s?.claim.credits ?? last?.credits;
  statusEl.textContent = blocked ? '저장 멈춤: ' + blocked
    : `크레딧 ${cr?.toLocaleString() ?? '-'} · ` + (savedAt ? `${ago(savedAt)} 저장됨` : '아직 저장 전') + (lastErr ? ` · 저장 실패: ${lastErr}` : '') + ' · 2분마다 자동 저장';
}

async function render() {
  dlg.replaceChildren();
  const head = el('div', 'rhead');
  head.append(el('h2', '', 'RANKING'), el('p', 'rsub', '계정별 순수익(딴 크레딧 − 넣은 크레딧) 최고 기록'));
  const close = el('button', 'rx', '닫기'); close.type = 'button'; close.onclick = () => dlg.close();
  head.append(close);
  const box = el('div', 'rme'), list = el('ol', 'rlist'), msg = el('p', 'rmsg');
  dlg.append(head, box, msg, list);

  let who: Me;
  try { who = await api<Me>('/api/auth/me'); }
  catch { msg.textContent = '랭킹 서버에 연결할 수 없어요. 배포된 사이트에서만 쓸 수 있어요.'; return; }

  if (!who.user) {
    box.append(el('p', 'rnow', '로그인하면 크레딧이 내 계정에 저장돼서 어느 기기에서든 이어서 하고, 랭킹에도 자동으로 올라가요.'));
    if (!who.providers.length) box.append(el('p', '', '로그인이 아직 설정되지 않았어요.'));
    for (const p of who.providers) {
      const a = el('a', 'login ' + (LOGIN[p]?.cls ?? ''), LOGIN[p]?.label ?? p);
      a.href = '/api/auth/' + p;
      /* log in in a small window; when it is done this page reloads onto the account's board */
      a.onclick = e => { if (window.open(a.href, 's88login', 'width=480,height=720')) { e.preventDefault(); msg.textContent = '로그인 창에서 계속해 주세요.'; } };
      box.append(a);
    }
  } else {
    const name = el('p', 'rname'); name.append(el('b', '', who.user.name), ' 님');
    const out = el('button', 'rlink', '로그아웃'); out.type = 'button';
    out.onclick = async () => { await saveNow(); await api('/api/auth/logout', {method: 'POST'}).catch(() => {}); location.reload(); };
    name.append(out);
    statusEl = el('p', 'rnow');
    box.append(name, statusEl);
    if (onAcct()) {
      const now = el('button', 'rsend', '지금 저장'); now.type = 'button';
      now.disabled = !!blocked;
      now.onclick = async () => {
        now.disabled = true; msg.textContent = '서버가 이번 판을 다시 돌려 확인하고 저장하는 중이에요...';
        await saveNow();
        msg.textContent = blocked || lastErr || (last ? `저장했어요 · 크레딧 ${last.credits.toLocaleString()} · 최고 ${last.peak.toLocaleString()}점` : '저장할 진행이 없어요.');
        now.disabled = !!blocked; await load(list, box);
      };
      box.append(now);
    } else if (window.__s88kind === 'guest') {
      const go = el('button', 'rsend', '내 계정 기판으로 하기'); go.type = 'button'; go.onclick = () => location.reload();
      box.append(go);
    }
    refreshStatus();
  }
  await load(list, box);
}

async function load(list: HTMLOListElement, box: HTMLElement) {
  try {
    const b = await api<Board>('/api/runs');
    list.replaceChildren();
    if (!b.top.length) list.append(el('li', 'empty', '아직 기록이 없어요. 로그인하고 첫 번째 주인공이 되어 보세요!'));
    for (const r of b.top) {
      const li = el('li', r.me ? 'mine' : '');
      li.append(el('span', 'rk', String(r.rank)), el('span', 'nm', r.name), el('span', 'sc', r.score.toLocaleString()));
      list.append(li);
    }
    box.querySelector('.rbest')?.remove();
    if (b.mine) box.append(el('p', 'rbest', b.mine.rank ? `내 최고 ${b.mine.score.toLocaleString()}점 · ${b.mine.rank}위` : '아직 넣은 것보다 딴 적이 없어서 랭킹 밖이에요.'));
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

/* the login window finished: switch this page onto the account's board (a guest board stays in this browser) */
addEventListener('message', e => {
  if (e.origin !== location.origin || !e.data?.s88login) return;
  if (e.data.s88login === 'ok') location.reload(); else openRanking();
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
  if (q !== 'ok') addEventListener('load', () => openRanking());
}
