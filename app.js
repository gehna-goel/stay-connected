/* STAY Connected: a mobile-first web app for international Stray Kids fans.
   No build step. Content lives in /data/*.json. User data is saved on the device (localStorage). */
(() => {
'use strict';

// ---------- Config ----------
const CONFIG = {
  // Set to "username/repo" so fan suggestions open a prefilled GitHub issue for review.
  repo: 'gehna-goel/stay-connected',
};

// ---------- Helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const enc = encodeURIComponent;
const app = $('#app');
const tabbar = $('#tabbar');
const overlay = $('#overlay');
const DAY = 86400000;

const KEY = 'stayconnected:v1';
const defaults = () => ({
  account: null, // { email, hash }
  session: false, guest: false, onboarded: false,
  profile: { displayName: '', handle: '', bio: '', lang: 'English', tz: guessTz(), translate: null, age: '', biases: [], addCal: null, stanSince: '', location: '' },
  watchlist: [], saved: [], rsvps: [], added: [], posts: [], likes: {}, replies: {}, checklists: {}, transcripts: {},
  cities: [], moments: [], lastVisit: null, prevVisit: null, notifications: false, notifSeen: 0, alerts: false, alerted: {},
});
function guessTz() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Seoul'; } catch { return 'Asia/Seoul'; } }
let S = load();
function load() { try { return Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { return defaults(); } }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { toast('Storage is full on this device'); } }
const P = () => S.profile;

let D = { content: null, schedule: [], updates: [], feed: [], feedUpdated: null };

async function getJSON(path, fallback) {
  try { const r = await fetch(path + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw 0; return await r.json(); }
  catch { return fallback; }
}

function hashStr(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }
const PALETTES = [['#2a0000', '#c00000'], ['#12002b', '#7a1fd1'], ['#00172b', '#1f7ad1'], ['#2b1400', '#d1781f'], ['#002b14', '#1fa86a'], ['#2b0020', '#d11f8a'], ['#1a1a1a', '#5a5a5a']];
// Player-style cover for videos and lives (no photos): series colour, badges and motion.
const SERIES = [
  [/SKZ ?CODE/i, 'SKZ CODE', '#003b3a', '#00a79d'], [/TALKER/i, 'SKZ-TALKER', '#2b1a00', '#e0a100'], [/SKZ-?PLAYER/i, 'SKZ-PLAYER', '#1a0033', '#8c3cf0'],
  [/SKZ-?RECORD/i, 'SKZ-RECORD', '#001a33', '#2f7de1'], [/M\/V|\bMV\b|Music Video/i, 'M/V', '#3a0000', '#e8150b'], [/Dance Practice/i, 'DANCE PRACTICE', '#0d1a00', '#6bbf2a'],
  [/Teaser|Trailer|Spoiler/i, 'TEASER', '#1a1a1a', '#7a7a7a'], [/Kids Room|KIDS SHOW|2 KIDS|1 KIDS/i, 'KIDS ROOM', '#33001f', '#e0479e'], [/\bLIVE\b|birthday/i, 'LIVE', '#330000', '#c00000'],
];
function seriesOf(title, kind) {
  for (const [re, name, a, b] of SERIES) if (re.test(title)) return { name, a, b };
  if (kind === 'live') return { name: 'LIVE', a: '#330000', b: '#c00000' };
  if (/#/.test(title)) return { name: 'SHORTS', a: '#2a0010', b: '#ff2d55' };
  return { name: 'VIDEO', a: '#07171f', b: '#3d5a6b' };
}
function videoCover({ title, kind = 'video', published, date }) {
  const clean = title.replace(/\s*#(?!\d)[^\s｜|]+/g, '').replace(/^\[[^\]]*\]\s*/, '').trim() || title;
  const sr = seriesOf(title, kind);
  const when = published || (date ? date + 'T12:00:00' : null);
  const isNew = when && Date.now() - new Date(when) < 2 * DAY;
  return `<div class="vcover" style="--a:${sr.a};--b:${sr.b}">
    <div class="vtop"><span class="chan"><i></i>Stray Kids</span>${kind === 'live' ? (isNew ? '<span class="vbadge live">● LIVE</span>' : '<span class="vbadge">REPLAY</span>') : isNew ? '<span class="vbadge">NEW</span>' : ''}</div>
    <div class="vmid"><span class="vseries">${esc(sr.name)}</span><div class="vtitle">${esc(Array.from(clean).slice(0, 60).join(''))}</div></div>
    <div class="vbar"><span class="vplay">${I.play}</span><div class="vprog"><i></i></div><span class="vtime">${when ? esc(timeAgo(when)) : ''}</span></div>
  </div>`;
}
function art(title, { kind = '', play = false, tall = false, image = '' } = {}) {
  const [a, b] = PALETTES[hashStr(title) % PALETTES.length];
  const short = title.replace(/["“”]/g, '').split(/[:|(]| - /)[0].trim(); const shortC = Array.from(short).slice(0, 28).join('');
  return `<div class="cover${tall ? ' tall' : ''}" style="background:linear-gradient(135deg,${a},${b})">
    ${image ? `<img src="${esc(image)}" alt="" loading="lazy">` : `<div class="art"><span>${esc(shortC)}</span></div>`}
    ${kind ? `<span class="kind">${esc(kind)}</span>` : ''}
    ${play ? `<div class="play">${I.play}</div>` : ''}
  </div>`;
}
function tileColor(t) { const c = ['#f0c04c', '#e89c8a', '#f497c6', '#8da2cc', '#a9cf6c', '#9fd3e8', '#c9a7f0', '#f7d774', '#ff8a80']; return c[hashStr(t) % c.length]; }

// ---------- Time ----------
function kstToDate(date, time) { return new Date(`${date}T${time || '00:00'}:00+09:00`); }
function fmt(d, opts) { try { return new Intl.DateTimeFormat('en-US', { timeZone: P().tz, ...opts }).format(d); } catch { return new Intl.DateTimeFormat('en-US', opts).format(d); } }
function localYMD(d) { const p = new Intl.DateTimeFormat('en-CA', { timeZone: P().tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); return p; }
function mdY(ymd) { const [y, m, d] = ymd.split('-'); return `${m}/${d}/${y}`; }
function niceDate(ymd) { const d = new Date(ymd + 'T12:00:00'); return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
function tzShort() { try { return new Intl.DateTimeFormat('en-US', { timeZone: P().tz, timeZoneName: 'short' }).formatToParts(new Date()).find(p => p.type === 'timeZoneName').value; } catch { return P().tz; } }
function todayYMD() { return localYMD(new Date()); }

// Expand schedule into dated occurrences for a given year range (local dates).
function occurrences(yearFrom, yearTo) {
  const out = [];
  for (const it of D.schedule) {
    const years = it.recurring === 'yearly' ? range(yearFrom, yearTo) : [null];
    for (const y of years) {
      const date = y ? `${y}${it.date.slice(4)}` : it.date;
      if (it.time) {
        const d = kstToDate(date, it.time);
        out.push({ ...it, local: localYMD(d), when: d, timeLabel: fmt(d, { hour: 'numeric', minute: '2-digit' }) + ' ' + tzShort(), kstLabel: it.time + ' KST' });
      } else out.push({ ...it, local: date, when: kstToDate(date, '12:00'), timeLabel: 'All day' });
    }
  }
  return out.filter(o => { const yy = +o.local.slice(0, 4); return yy >= yearFrom && yy <= yearTo; }).sort((a, b) => a.when - b.when);
}
function range(a, b) { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; }
const TYPE_COLOR = { event: 'var(--event)', show: 'var(--show)', release: 'var(--release)', anniversary: 'var(--anniversary)', misc: 'var(--misc)' };

// ---------- Icons ----------
const sv = (p, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}>${p}</svg>`;
const I = {
  home: sv('<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>'),
  lives: sv('<rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M10 8.5v5l4.5-2.5z" fill="currentColor"/><path d="M8 21h8"/>'),
  comeback: sv('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M15.5 6.5a6.5 6.5 0 0 1 2.5 3"/>'),
  events: sv('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  community: sv('<circle cx="9" cy="7.5" r="3.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M2.5 20c0-3.3 2.9-5.5 6.5-5.5s6.5 2.2 6.5 5.5zM15 14.8c3.6-.6 6.5 1 6.5 4.2H16"/>'),
  back: sv('<path d="M20 12H4m7-7-7 7 7 7"/>'),
  close: sv('<path d="M5 5l14 14M19 5 5 19"/>'),
  cal: sv('<rect x="3" y="4.5" width="18" height="16" rx="1"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>'),
  bookmark: sv('<path d="M6 3h12v18l-6-4-6 4z"/>'),
  bulb: sv('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/><path d="M12 7v4M10 9h4"/>'),
  search: sv('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>'),
  sort: sv('<path d="m7 9 5-5 5 5M7 15l5 5 5-5"/>'),
  play: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M7 4.5v15l12.5-7.5z"/></svg>',
  pin: sv('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  info: sv('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>', 'width="14" height="14"'),
  chat: sv('<path d="M4 4h16v12H9l-5 4z"/>'),
  user: sv('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>'),
  gear: sv('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  disc: sv('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 3a9 9 0 0 1 9 9"/>'),
  bell: sv('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>'),
  pen: sv('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
  heart: sv('<path d="M12 20s-8-4.7-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.3 12 20 12 20z"/>'),
  heartFill: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20s-8-4.7-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.3 12 20 12 20z"/></svg>',
  comment: sv('<path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20.5l1.6-5A8.5 8.5 0 1 1 21 11.5z"/>'),
  repost: sv('<path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/>'),
  share: sv('<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/>'),
  chev: sv('<path d="m9 6 6 6-6 6"/>'),
  left: sv('<path d="m15 6-6 6 6 6"/>'),
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  spotify: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#1ed760"/><path d="M6.5 9.5c3.8-1.1 8-.8 11 1M7.2 12.6c3-.8 6.4-.5 9 .9M8 15.5c2.3-.6 4.8-.4 6.8.7" stroke="#000" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>',
  youtube: '<svg viewBox="0 0 24 24"><rect x="1.5" y="5" width="21" height="14" rx="4" fill="#ff0000"/><path d="M10 9v6l5-3z" fill="#fff"/></svg>',
  apple: '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="5" fill="#fa2d48"/><path d="M15.5 6v8.2a2 2 0 1 1-1.2-1.8V8.4L10 9.3v6.2a2 2 0 1 1-1.2-1.8V7.5z" fill="#fff"/></svg>',
};

// ---------- UI primitives ----------
function toast(msg) { $$('.toast').forEach(t => t.remove()); const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; $('#phone').appendChild(t); setTimeout(() => t.remove(), 2200); }
function openOverlay(html, { sheet = false, onOpen } = {}) {
  overlay.innerHTML = html; overlay.hidden = false; overlay.classList.toggle('sheet-mode', sheet);
  overlay.onclick = e => { if (e.target === overlay || e.target.closest('[data-close]')) closeOverlay(); };
  onOpen && onOpen(overlay);
}
function closeOverlay() { overlay.hidden = true; overlay.innerHTML = ''; }
function info(title, body) { openOverlay(`<div class="pop" role="dialog"><div class="pop-h"><b>${esc(title)}</b><button data-close aria-label="Close">${I.close}</button></div>${body.split('\n').map(l => `<p>${esc(l)}</p>`).join('')}</div>`); }
function menu(title, options, current, onPick) {
  openOverlay(`<div class="menu" role="menu"><b>${esc(title)}</b>${options.map(o => `<button data-v="${esc(o.v)}" class="${o.v === current ? 'on' : ''}">${esc(o.label)}</button>`).join('')}</div>`, {
    onOpen: el => $$('[data-v]', el).forEach(b => b.onclick = () => { closeOverlay(); onPick(b.dataset.v); })
  });
}
const INFO = {
  bias: ["What's a bias?", 'A bias is your favorite member in a group, the one you connect with or admire most.\nPS: You can have more than one!'],
  comeback: ['What is a Comeback?', 'A comeback is when a K-pop group releases new music or an album. It’s a big celebration filled with new songs, videos, interviews and performances!'],
  streaming: ['What is Streaming and how to stream?', 'Streaming means playing an artist’s music or videos on official platforms like Spotify, Apple Music or YouTube.\nFans stream songs often to show support and help their favorite artists chart higher and win awards.'],
  voting: ['What is Voting?', 'Voting is how fans support their favorite artists in music shows, award shows, or online polls.\nEach vote helps Stray Kids win trophies, rankings, and fan-choice awards!'],
  milestones: ['What are Milestones?', 'Milestones are fan-made goals like reaching a certain number of views, streams, or votes. Fanbases usually set these goals based on the group’s past records, available bandwidth, and official stats to celebrate each achievement together!'],
};
const back = (fallback = '#/home') => `<button class="icon-btn" data-back="${fallback}" aria-label="Back">${I.back}</button>`;
const memberName = id => id === 'ot8' ? 'OT8' : (D.content.members.find(m => m.id === id) || {}).name || id;
const initials = s => (s || 'S').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
function isSaved(type, id) { return S.saved.some(x => x.type === type && x.id === id); }
function toggleSaved(item) {
  const i = S.saved.findIndex(x => x.type === item.type && x.id === item.id);
  if (i >= 0) { S.saved.splice(i, 1); toast('Removed from Saved'); } else { S.saved.unshift(item); toast('Saved'); }
  save();
}
function toggleIn(arr, v) { const i = arr.indexOf(v); i >= 0 ? arr.splice(i, 1) : arr.push(v); save(); return i < 0; }

// ---------- Tab bar ----------
const TABS = [['home', 'Home', I.home], ['lives', 'Lives', I.lives], ['comeback', 'Comeback', I.comeback], ['events', 'Events', I.events], ['community', 'Community', I.community]];
function renderTabs(active) {
  tabbar.innerHTML = TABS.map(([r, l, ic]) => `<a href="#/${r}" class="${active === r ? 'active' : ''}">${ic}<span>${l}</span></a>`).join('');
}

// ---------- Router ----------
const routes = [];
const route = (pattern, tab, fn) => routes.push({ re: new RegExp('^' + pattern.replace(/:(\w+)/g, '([^/]+)') + '$'), tab, fn });
let mapRefs = [];
let tick = null;
function go(h) { location.hash = h; }
function render() {
  mapRefs.forEach(m => { try { m.remove(); } catch {} }); mapRefs = [];
  clearInterval(tick);
  closeOverlay();
  const h = location.hash.replace(/^#/, '') || '/';
  if (h === '/' || h === '') return go(S.session || S.guest ? (S.onboarded || S.guest ? '/home' : '/onboarding/1') : '/splash');
  const needsAuth = !/^\/(splash|login|signup)/.test(h);
  if (needsAuth && !S.session && !S.guest) return go('/login');
  for (const r of routes) {
    const m = h.match(r.re);
    if (m) {
      tabbar.hidden = !r.tab; app.classList.toggle('has-tabs', !!r.tab);
      if (r.tab) renderTabs(r.tab);
      app.scrollTop = 0;
      r.fn(...m.slice(1).map(decodeURIComponent));
      return;
    }
  }
  go('/home');
}
window.addEventListener('hashchange', render);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-back]');
  if (b) { e.preventDefault(); history.length > 1 ? history.back() : go(b.dataset.back.replace('#', '')); return; }
  const pl = e.target.closest('[data-play]');
  if (pl) { e.preventDefault(); playVideo(pl.dataset.play, pl.dataset.title || ''); return; }
  const il = e.target.closest('[data-inline]');
  if (il) { e.preventDefault(); const t = D.content.lives.find(x => x.youtubeId === il.dataset.inline); inlinePlayer(il, il.dataset.inline, t ? t.title : ''); return; }
  const inf = e.target.closest('[data-info]');
  if (inf) { e.preventDefault(); const [t, body] = INFO[inf.dataset.info]; info(t, body); }
});
const view = html => { app.innerHTML = html; };

// ---------- Auth ----------
async function sha(s) {
  if (crypto.subtle) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  return String(hashStr(s));
}
route('/splash', null, () => {
  view(`<div class="splash"><div><h1>STAY Connected</h1><p>The easiest way to keep up with Stray Kids.</p></div></div>`);
  setTimeout(() => { if (location.hash === '#/splash') go(S.account ? '/login' : '/signup'); }, 1400);
});
function authScreen(mode) {
  const login = mode === 'login';
  view(`<div class="screen" style="min-height:100%;display:flex;flex-direction:column">
    <div class="brand">STAY<br>Connected</div><p class="small">The easiest way to keep up with Stray Kids.</p>
    <h1 class="center" style="margin-top:44px">${login ? 'Welcome back, STAY' : 'Join the STAYs'}</h1>
    <form id="auth" novalidate>
      <label class="lbl" for="em">Email</label><input class="field" id="em" type="email" autocomplete="email" required>
      <label class="lbl" for="pw">Password</label><input class="field" id="pw" type="password" autocomplete="${login ? 'current-password' : 'new-password'}" minlength="6" required>
      <div class="err" id="err"></div>
      <button class="btn primary block" style="margin-top:10px">${login ? 'Log In' : 'Sign Up'}</button>
    </form>
    <button class="btn outline block" id="guest" style="margin-top:14px">Browse as a guest</button>
    <div style="flex:1"></div>
    <p class="center small muted" style="margin-top:30px">${login ? 'Don’t have an account? <a class="red" href="#/signup" style="text-decoration:none">Sign up</a>' : 'Already have an account? <a class="red" href="#/login" style="text-decoration:none">Log in</a>'}</p>
    <p class="footer-note">Your account is saved on this device.</p>
  </div>`);
  $('#guest').onclick = () => { S.guest = true; S.session = false; save(); go('/home'); };
  $('#auth').onsubmit = async e => {
    e.preventDefault();
    const em = $('#em').value.trim().toLowerCase(), pw = $('#pw').value, err = $('#err');
    if (!/^\S+@\S+\.\S+$/.test(em)) return err.textContent = 'Enter a valid email.';
    if (pw.length < 6) return err.textContent = 'Password needs at least 6 characters.';
    const h = await sha(em + ':' + pw);
    if (login) {
      if (!S.account) return err.textContent = 'No account on this device yet. Sign up first.';
      if (S.account.email !== em || S.account.hash !== h) return err.textContent = 'Email or password is incorrect.';
      S.session = true; S.guest = false; save(); go(S.onboarded ? '/home' : '/onboarding/1');
    } else {
      if (S.account && S.account.email !== em && !confirm('This replaces the account saved on this device. Continue?')) return;
      S.account = { email: em, hash: h }; S.session = true; S.guest = false; save(); go('/onboarding/1');
    }
  };
}
route('/login', null, () => authScreen('login'));
route('/signup', null, () => authScreen('signup'));

// ---------- Onboarding ----------
const LANGS = ['English', 'Español', 'Português', 'Bahasa Indonesia', 'Filipino', 'ไทย', 'Tiếng Việt', '日本語', '中文', 'हिन्दी', 'Français', 'Deutsch', 'العربية'];
function tzList() { try { return Intl.supportedValuesOf('timeZone'); } catch { return ['Asia/Seoul', 'Asia/Kolkata', 'Asia/Tokyo', 'Asia/Manila', 'Asia/Jakarta', 'Europe/London', 'Europe/Paris', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'America/Sao_Paulo', 'Australia/Sydney']; } }
function obShell(n, inner, { complete = false } = {}) {
  view(`<div class="ob"><div class="step">Step ${n} of 5</div>${inner}<div class="grow"></div>
    <button class="btn primary block" id="next">${complete ? 'Complete' : 'Next'}</button>
    <a href="#" class="skip" id="skip">Skip</a></div>`);
  $('#skip').onclick = e => { e.preventDefault(); n < 5 ? go('/onboarding/' + (n + 1)) : finishOb(); };
}
function finishOb() { S.onboarded = true; save(); go('/home'); if (P().addCal) setTimeout(addToCalendarChoice, 300); }
route('/onboarding/:n', null, n => {
  n = +n; const p = P();
  if (n === 1) {
    obShell(1, `<h1>What should we call you?</h1><p class="small">Enter your display name</p>
      <label class="lbl" for="dn">Display Name</label><input class="field" id="dn" maxlength="30" value="${esc(p.displayName)}"><div class="err" id="err"></div>`);
    $('#next').onclick = () => { const v = $('#dn').value.trim(); if (!v) return $('#err').textContent = 'Add a name, or tap Skip.'; p.displayName = v; p.handle = p.handle || v.toLowerCase().replace(/[^a-z0-9]/g, '') + Math.floor(Math.random() * 90 + 10); save(); go('/onboarding/2'); };
  } else if (n === 2) {
    obShell(2, `<h1>Language &amp; Time Zone</h1><p class="small">Choose your preferred language for content subtitles and times for personalized content schedules.</p>
      <label class="lbl" for="lg">Primary Language</label><select class="field" id="lg">${LANGS.map(l => `<option ${l === p.lang ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <label class="lbl" for="tz">Timezone</label><select class="field" id="tz">${tzList().map(t => `<option ${t === p.tz ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <p class="small" style="margin:24px 0 10px">Would you be open to translate content from Korean for Global STAYs?</p>
      <button class="opt ${p.translate === true ? 'on' : ''}" data-t="1">Yes</button><button class="opt ${p.translate === false ? 'on' : ''}" data-t="0">No</button>`);
    $$('[data-t]').forEach(b => b.onclick = () => { $$('[data-t]').forEach(x => x.classList.remove('on')); b.classList.add('on'); p.translate = b.dataset.t === '1'; });
    $('#next').onclick = () => { p.lang = $('#lg').value; p.tz = $('#tz').value; save(); go('/onboarding/3'); };
  } else if (n === 3) {
    obShell(3, `<h1>Tell us about yourself</h1><p class="small">For safety and community guidelines, please tell us your age.</p>
      <label class="lbl" for="ag">Age</label><input class="field" id="ag" type="number" inputmode="numeric" min="1" max="120" value="${esc(p.age)}"><div class="err" id="err"></div>`);
    $('#next').onclick = () => { const v = +$('#ag').value; if (!v || v < 1 || v > 120) return $('#err').textContent = 'Enter your age, or tap Skip.'; p.age = v; save(); go('/onboarding/4'); };
  } else if (n === 4) {
    obShell(4, `<h1>Who’s your bias?</h1><div class="row-between small"><span>Optional, but we’re curious!</span><a href="#" data-info="bias" class="link-u small">${I.info} What’s a bias?</a></div>
      <div style="margin-top:28px">${D.content.members.map(m => `<button class="opt ${p.biases.includes(m.id) ? 'on' : ''}" data-b="${m.id}">${esc(m.name)}</button>`).join('')}</div>`, { complete: false });
    $('#next').textContent = 'Complete';
    $$('[data-b]').forEach(b => b.onclick = () => { b.classList.toggle('on', toggleIn(p.biases, b.dataset.b)); });
    $('#next').onclick = () => go('/onboarding/5');
  } else {
    obShell(5, `<h1>Do you want to add Stray Kids’ schedule to your calendar?</h1><div id="mcal" style="margin-top:10px"></div>
      <div class="btn-row"><button class="btn outline ${p.addCal === true ? 'primary' : ''}" data-c="1">Yes</button><button class="btn outline ${p.addCal === false ? 'primary' : ''}" data-c="0">No</button></div>`, { complete: true });
    const now = new Date(); calendar($('#mcal'), now.getFullYear(), now.getMonth(), { mini: true });
    $$('[data-c]').forEach(b => b.onclick = () => { $$('[data-c]').forEach(x => x.classList.remove('primary')); b.classList.add('primary'); p.addCal = b.dataset.c === '1'; save(); });
    $('#next').onclick = finishOb;
  }
});

// ---------- In-app YouTube player ----------
const ytId = link => { const m = String(link || '').match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : null; };
function embedSrc(id) { return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0&modestbranding=1`; }
function playVideo(id, title = '') {
  overlay.classList.remove('pop-mode');
  openOverlay(`<div class="player" role="dialog" aria-label="Video player"><div class="row-between" style="margin-bottom:10px"><b class="small" style="flex:1;padding-right:10px">${esc(title)}</b><button data-close aria-label="Close">${I.close}</button></div>
    <div class="frame"><iframe src="${embedSrc(id)}" title="${esc(title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
    <a class="link-u small" style="margin-top:12px" href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener">Not playing? Open on YouTube</a></div>`);
}
// Click-to-load inline player: shows our own card until the fan taps play.
function inlinePlayer(el, id, title) { el.outerHTML = `<div class="frame" style="margin:12px 0"><iframe src="${embedSrc(id)}" title="${esc(title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`; }

// ---------- Catch Up (Home) ----------
function allUpdates() {
  const manual = D.updates.map((u, i) => ({ ...u, id: 'u' + i + '-' + hashStr(u.title) }));
  const clean = t => t.replace(/\s*#(?!\d)[^\s｜|]+/g, '').trim() || t;
  const auto = D.feed.map(v => ({ kind: /live/i.test(v.title) ? 'live' : 'video', published: v.published, rawTitle: v.title, title: clean(v.title), source: 'YOUTUBE: ' + (v.channel || 'Stray Kids'), date: v.published.slice(0, 10), link: v.link, id: 'yt-' + v.id }));
  return [...auto, ...manual].sort((a, b) => b.date.localeCompare(a.date));
}
let homeState = { range: 'today', kind: 'all' };
route('/home', 'home', () => {
  if (!S.prevVisit || (S.lastVisit && Date.now() - S.lastVisit > 30 * 60000)) { S.prevVisit = S.lastVisit; }
  S.lastVisit = Date.now(); save();
  const today = todayYMD();
  const ranges = [['today', 'Today'], ['week', 'This Week'], ['since', 'Since Last Visit'], ['month', 'This Month'], ['all', 'All']];
  const inRange = u => {
    if (homeState.range === 'all') return true;
    if (homeState.range === 'today') return u.date === today;
    if (homeState.range === 'week') return (new Date(today) - new Date(u.date)) / DAY < 7;
    if (homeState.range === 'month') return u.date.slice(0, 7) === today.slice(0, 7);
    if (homeState.range === 'since') return S.prevVisit ? new Date(u.date + 'T23:59:59') >= new Date(S.prevVisit) : true;
  };
  const list = allUpdates().filter(inRange);
  const kinds = [['all', 'All'], ['post', 'Posts'], ['live', 'Lives'], ['video', 'Videos'], ['news', 'News']];
  const count = k => k === 'all' ? list.length : list.filter(u => u.kind === k).length;
  const shown = list.filter(u => homeState.kind === 'all' || u.kind === homeState.kind);
  const hello = P().displayName ? `Hi ${esc(P().displayName)}! ` : '';
  view(`<div class="screen">
    <div class="topbar"><h1>Catch Up</h1><div class="icons">${bellBtn()}<a class="icon-btn" href="#/schedule" aria-label="Schedule">${I.cal}</a><a class="icon-btn" href="#/discography" aria-label="Discography">${I.disc}</a><a class="icon-btn" href="#/profile?tab=saved" aria-label="Saved">${I.bookmark}</a></div></div>
    <p style="margin-bottom:14px">${hello}Catch up on all the Stray Kids content you might have missed</p>
    <div class="chips">${ranges.map(([v, l]) => `<button class="chip ${homeState.range === v ? 'active' : ''}" data-r="${v}">${l}</button>`).join('')}</div>
    <div class="counts">${kinds.map(([v, l]) => `<button class="count ${homeState.kind === v ? 'active' : ''}" data-k="${v}"><b>${count(v)}</b><span>${l}</span></button>`).join('')}</div>
    ${nextUp()}
    ${igStrip()}
    <div id="feed">${shown.length ? shown.slice(0, 30).map(updateCard).join('') : `<div class="empty"><b>You’re all caught up 🎉</b>Nothing new ${homeState.range === 'today' ? 'today' : 'here'}.<br><br><button class="btn outline sm" data-r="all">See all updates</button></div>`}</div>
    ${shown.length > 30 ? `<a class="text-link" href="#" id="more">Still catching up? View more</a>` : ''}
    <p class="footer-note">${D.feedUpdated ? 'YouTube uploads updated ' + timeAgo(D.feedUpdated) : 'New YouTube uploads appear here automatically.'}<br>Fan-made app. Not affiliated with JYP Entertainment.</p>
  </div>`);
  bindBell();
  $$('[data-r]').forEach(b => b.onclick = () => { homeState.range = b.dataset.r; render(); });
  $$('[data-k]').forEach(b => b.onclick = () => { homeState.kind = b.dataset.k; render(); });
  $('#more') && ($('#more').onclick = e => { e.preventDefault(); $('#feed').innerHTML = shown.map(updateCard).join(''); e.target.remove(); bindUpdateCards(); });
  bindUpdateCards();
});
function igStrip() {
  const accts = [{ name: 'Stray Kids', h: D.content.groupInstagram, c: '#e8150b' }, ...D.content.members.filter(m => m.instagram).map(m => ({ name: m.name, h: m.instagram, c: m.color }))];
  return `<div class="row-between" style="margin:2px 0 8px"><b style="font-size:15px">On Instagram</b><span class="tiny muted">Opens Instagram</span></div>
    <div class="ig-strip">${accts.map(a => `<a href="https://www.instagram.com/${a.h}/" target="_blank" rel="noopener" aria-label="${esc(a.name)} on Instagram"><span class="ig-ring"><span class="avatar" style="background:${a.c};width:52px;height:52px;margin:0;font-size:15px">${esc(initials(a.name))}</span></span><small>${esc(a.name)}</small></a>`).join('')}</div>`;
}
function nextUp() {
  const y = new Date().getFullYear();
  const up = occurrences(y, y + 1).filter(o => o.when > new Date(Date.now() - DAY / 2))[0];
  if (!up) return '';
  return `<a class="card" href="#/schedule" style="display:block;text-decoration:none;border-left:4px solid ${TYPE_COLOR[up.type]}"><div class="card-body" style="padding:14px 16px">
    <p class="tiny muted" style="letter-spacing:.6px">NEXT UP · IN YOUR TIME</p><h3 style="margin-top:4px">${esc(up.title)}</h3>
    <p class="small red" style="font-weight:600">${fmt(up.when, { weekday: 'short', month: 'short', day: 'numeric' })} · ${esc(up.timeLabel)}</p></div></a>`;
}
function timeAgo(iso) { const m = Math.round((Date.now() - new Date(iso)) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; if (m < 1440) return Math.round(m / 60) + 'h ago'; if (m < 43200) return Math.round(m / 1440) + 'd ago'; return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
function updateCard(u) {
  const kindLabel = { post: 'POST', live: 'LIVE', video: 'VIDEO', news: 'NEWS' }[u.kind] || '';
  const actions = u.kind === 'live' || u.kind === 'video'
    ? `<div class="btn-row auto"><button class="btn primary sm" data-open="${u.id}">${I.play.replace('fill="#fff"', 'fill="#fff" width="16" height="16"')} Watch Now</button><button class="btn grey sm ${isSaved('update', u.id) ? 'on' : ''}" style="width:44px;height:40px;font-size:24px" data-save="${u.id}" aria-label="Save">+</button></div>`
    : `<div class="btn-row auto">${/instagram\.com/.test(u.link || '') ? `<a class="btn outline sm" href="${esc(u.link)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">View on Instagram</a>` : ''}<button class="btn grey sm ${isSaved('update', u.id) ? 'on' : ''}" style="width:44px;height:40px;font-size:24px" data-save="${u.id}" aria-label="Save">+</button></div>`;
  const isVid = u.kind === 'live' || u.kind === 'video';
  return `<article class="card" data-open="${u.id}" style="cursor:pointer">${isVid && !u.image ? videoCover({ title: u.rawTitle || u.title, kind: u.kind, published: u.published, date: u.date }) : art(u.title, { kind: kindLabel, play: isVid, image: u.image })}
    <div class="card-body"><h3>${esc(u.title)}</h3><div class="card-meta">${esc(u.source || '')}</div><div class="card-date">${mdY(u.date)}</div>${actions}</div></article>`;
}
function bindUpdateCards() {
  const all = allUpdates();
  $$('[data-save]').forEach(b => b.onclick = e => { e.stopPropagation(); const u = all.find(x => x.id === b.dataset.save); toggleSaved({ type: 'update', id: u.id, title: u.title, link: u.link || '', liveId: u.liveId || '' }); b.classList.toggle('on', isSaved('update', u.id)); });
  $$('[data-open]').forEach(b => b.onclick = e => {
    e.stopPropagation(); const u = all.find(x => x.id === b.dataset.open); if (!u) return;
    const vid = ytId(u.link); if (u.liveId) go('/live/' + u.liveId); else if (vid) playVideo(vid, u.title); else if (u.link) window.open(u.link, '_blank', 'noopener'); else toast('More details coming soon');
  });
}

// ---------- Notifications ----------
function notifList() {
  const now = Date.now(), y = new Date().getFullYear(), out = [];
  occurrences(y, y + 1).forEach(o => {
    const t = o.when.getTime(), diff = t - now;
    if (diff > -3 * 3600000 && diff < 7 * DAY) {
      const day = o.local === todayYMD() ? 'Today' : fmt(o.when, { weekday: 'short', month: 'short', day: 'numeric' });
      out.push({ time: Math.min(now, t - 2 * DAY), text: `${o.type === 'release' ? 'Comeback: ' : ''}${o.title}`, sub: `${day} · ${o.timeLabel}`, href: o.type === 'release' ? '#/comeback' : '#/schedule' });
    }
  });
  D.feed.slice(0, 20).forEach(v => {
    const t = new Date(v.published).getTime();
    if (now - t < 7 * DAY) out.push({ time: t, text: 'New video: ' + v.title.replace(/\s*#(?!\d)[^\s｜|]+/g, '').trim(), sub: timeAgo(v.published), href: '#', play: v.id });
  });
  return out.sort((a, b) => b.time - a.time).slice(0, 15);
}
function unreadCount() { return notifList().filter(n => n.time > S.notifSeen).length; }
function bellBtn() { const n = unreadCount(); return `<button class="icon-btn bell" id="bell" aria-label="Notifications${n ? ', ' + n + ' unread' : ''}">${I.bell}${n ? `<span class="dot">${n > 9 ? '9+' : n}</span>` : ''}</button>`; }
function bindBell() { const b = $('#bell'); if (b) b.onclick = openNotifs; }
function openNotifs() {
  const list = notifList();
  overlay.classList.add('pop-mode');
  openOverlay(`<div class="notif" role="dialog" aria-label="Notifications"><div class="notif-h"><b>Notifications (${list.length})</b><button id="markall">Mark all as read</button></div>
    ${list.length ? list.map(n => `<a href="${esc(n.href)}" ${n.play ? `data-play="${n.play}" data-title="${esc(n.text.replace(/^New video: /, ''))}"` : ''} class="${n.time > S.notifSeen ? 'unread' : ''}">${esc(n.text)}<small>${esc(n.sub)}</small></a>`).join('') : '<div class="n">You’re all caught up. New lives, uploads and comebacks will show up here.</div>'}
    <div class="notif-foot"><span>Alert me before lives &amp; comebacks<br><span style="color:#888">Works while the app is open</span></span><button class="switch ${S.alerts ? 'on' : ''}" id="alertsw" aria-label="Toggle alerts" aria-pressed="${S.alerts}"></button></div></div>`, {
    onOpen: el => {
      $('#markall', el).onclick = () => { S.notifSeen = Date.now(); save(); closeOverlay(); render(); };
      $$('a', el).forEach(a => a.addEventListener('click', () => { S.notifSeen = Date.now(); save(); if (!a.dataset.play) setTimeout(closeOverlay, 0); }));
      $('#alertsw', el).onclick = async () => {
        if (!S.alerts && 'Notification' in window && Notification.permission !== 'granted') { const r = await Notification.requestPermission(); if (r !== 'granted') { toast('Allow notifications in your browser first'); return; } }
        S.alerts = !S.alerts; save(); $('#alertsw', el).classList.toggle('on', S.alerts); toast(S.alerts ? 'Alerts on' : 'Alerts off');
      };
    }
  });
}
const _close = closeOverlay;
closeOverlay = function () { overlay.classList.remove('pop-mode'); _close(); };
function alertLoop() {
  if (!S.alerts || !('Notification' in window) || Notification.permission !== 'granted') return;
  const y = new Date().getFullYear(), now = Date.now();
  occurrences(y, y + 1).forEach(o => {
    if (!o.time) return;
    const key = o.title + o.local, diff = o.when.getTime() - now;
    if (diff > 0 && diff < 60 * 60000 && !S.alerted[key]) {
      try { new Notification('STAY Connected', { body: `${o.title} starts at ${o.timeLabel}`, icon: 'assets/icon.svg' }); } catch {}
      S.alerted[key] = 1; save();
    }
  });
}

// ---------- Comeback countdown ----------
function nextRelease() { const y = new Date().getFullYear(); return occurrences(y, y + 1).find(o => o.type === 'release' && o.when > new Date()); }
function countdownCard() {
  const r = nextRelease();
  if (!r) return `<div class="countdown"><p class="tiny">NEXT COMEBACK</p><div class="count-title">No comeback announced yet</div><p class="small">Turn on alerts and we’ll count down the moment it’s announced.</p>
    <div class="btn-row auto"><button class="btn white sm" id="cd-alert">Get alerts</button><button class="btn ghost sm" id="cd-sug">Heard something?</button></div></div>`;
  return `<div class="countdown"><p class="tiny">COMING SOON</p><div class="count-title">${esc(r.title)}</div>
    <p class="small">${fmt(r.when, { weekday: 'long', month: 'long', day: 'numeric' })} · ${esc(r.timeLabel)}${r.kstLabel ? ' (' + r.kstLabel + ')' : ''}</p>
    <div class="timer" id="timer" data-t="${r.when.getTime()}"></div>
    <div class="btn-row auto">${r.link ? `<a class="btn white sm" href="${esc(r.link)}" target="_blank" rel="noopener">Pre-order now</a>` : ''}<button class="btn ghost sm" id="cd-cal">Remind me</button></div></div>`;
}
function bindCountdown() {
  const t = $('#timer');
  if (t) {
    const draw = () => { let ms = Math.max(0, +t.dataset.t - Date.now()); const d = Math.floor(ms / DAY); ms -= d * DAY; const h = Math.floor(ms / 3600000); ms -= h * 3600000; const m = Math.floor(ms / 60000); const s = Math.floor((ms - m * 60000) / 1000);
      t.innerHTML = [[d, 'DAYS'], [h, 'HRS'], [m, 'MIN'], [s, 'SEC']].map(([v, l]) => `<div><b>${String(v).padStart(2, '0')}</b><span>${l}</span></div>`).join(''); };
    draw(); tick = setInterval(draw, 1000);
  }
  $('#cd-alert') && ($('#cd-alert').onclick = openNotifs);
  $('#cd-sug') && ($('#cd-sug').onclick = () => suggestionSheet());
  $('#cd-cal') && ($('#cd-cal').onclick = () => { const r = nextRelease(); download('comeback.ics', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', `UID:${hashStr(r.title)}@stayconnected`, `DTSTART:${r.when.toISOString().replace(/[-:]/g, '').split('.')[0]}Z`, 'DURATION:PT1H', `SUMMARY:${r.title}`, 'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:Comeback in 30 minutes', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')); toast('Reminder added to your calendar'); });
}

// ---------- Schedule ----------
let calState = null;
const SCH_FILTERS = [['all', 'All'], ['tour', 'Tour'], ['show', 'Shows'], ['release', 'Releases'], ['anniversary', 'Anniversaries'], ['event', 'Events']];
const schMatch = f => o => f === 'all' || (f === 'tour' ? !!o.tour : o.type === f);
route('/schedule', null, () => {
  const now = new Date();
  calState = calState || { y: now.getFullYear(), m: now.getMonth(), sel: todayYMD(), f: 'all' };
  calState.f = calState.f || 'all';
  const years = range(now.getFullYear() - 2, now.getFullYear() + 1);
  view(`<div class="screen">
    <div class="backbar">${back('#/home')}<h1>Schedule</h1><a class="icon-btn" href="#/discography" aria-label="Discography">${I.disc}</a></div>
    <p style="font-size:16px">Keep up with Stray Kids schedule easily using this calendar! Times show in <b>${esc(tzShort())}</b>.</p>
    <button class="chip" style="background:none;font-size:22px;padding:12px 0" id="yr">${calState.y} ▾</button>
    <div class="chips" id="sf">${SCH_FILTERS.map(([k, l]) => `<button class="chip sq ${calState.f === k ? 'active' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
    <div class="months" id="months"></div>
    <div id="cal"></div>
    <div class="legend">${Object.entries({ E: 'event', S: 'show', R: 'release', A: 'anniversary', M: 'misc' }).map(([k, t]) => `<span><i style="background:${TYPE_COLOR[t]}">${k}</i>${t[0].toUpperCase() + t.slice(1)}</span>`).join('')}</div>
    <div id="daylist" class="day-list"></div>
    <p style="font-size:18px;margin:26px 0 10px">Add SKZ schedule to your calendar</p>
    <div class="btn-row" style="margin-top:0"><button class="btn outline sm" id="gcal">Google Calendar</button><button class="btn outline sm" id="acal">Apple Calendar</button></div>
  </div>`);
  const ym = () => `${calState.y}-${String(calState.m + 1).padStart(2, '0')}`;
  const draw = () => {
    const match = schMatch(calState.f), occ = occurrences(calState.y, calState.y).filter(match);
    const withItems = new Set(occ.map(o => +o.local.slice(5, 7) - 1));
    $('#months').innerHTML = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'].map((l, i) => `<button class="${i === calState.m ? 'on' : ''} ${withItems.has(i) ? 'has' : ''}" data-mo="${i}">${l}</button>`).join('');
    $$('[data-mo]').forEach(b => b.onclick = () => { calState.m = +b.dataset.mo; calState.sel = null; draw(); });
    calendar($('#cal'), calState.y, calState.m, { filter: match, onPick: d => { calState.sel = calState.sel === d ? null : d; draw(); }, sel: calState.sel, onNav: (y, m) => { calState.y = y; calState.m = m; calState.sel = null; draw(); } });
    $('#yr').textContent = calState.y + ' ▾';
    dayList(occ);
  };
  const row = o => `<div class="item"><i class="bar" style="background:${TYPE_COLOR[o.type]}"></i><div class="${o.when < now && o.local < todayYMD() ? 'past' : ''}"><p class="small muted">${fmt(o.when, { weekday: 'short', day: 'numeric', month: 'short' })}</p><b>${esc(o.title)}</b><p class="small muted">${o.venue ? esc(o.venue) + (o.city ? ', ' + esc(o.city) : '') + ' · ' : ''}${esc(o.timeLabel)}${o.kstLabel ? ' (' + o.kstLabel + ')' : ''}${o.members && o.members[0] !== 'ot8' ? ' · ' + o.members.map(memberName).join(', ') : ''}</p></div></div>`;
  const dayList = occ => {
    let items, label;
    if (calState.sel && calState.sel.startsWith(ym())) { items = occ.filter(o => o.local === calState.sel); label = niceDate(calState.sel); }
    else if (calState.f === 'tour') {
      const tours = [...new Set(occ.map(o => o.tour))];
      $('#daylist').innerHTML = tours.length ? tours.map(t => { const its = occ.filter(o => o.tour === t); return `<div class="tour-head"><p class="tiny muted">WORLD TOUR · ${its.length} SHOWS</p><h2>${esc(t)}</h2><p class="small muted">${niceDate(its[0].local)} – ${niceDate(its[its.length - 1].local)}</p></div>${its.map(row).join('')}`; }).join('') : `<p class="small muted" style="padding:12px 0">No tour dates in ${calState.y}. Try another year.</p>`;
      return;
    } else { items = occ.filter(o => o.local.startsWith(ym())); label = new Date(calState.y, calState.m, 1).toLocaleDateString('en-US', { month: 'long' }); }
    $('#daylist').innerHTML = `<p class="small muted" style="margin-top:6px">${label}</p>` + (items.length ? items.map(row).join('') : `<p class="small muted" style="padding:12px 0">Nothing scheduled. Know something we missed? <a href="#" class="red" id="sug">Suggest it</a></p>`);
    $('#sug') && ($('#sug').onclick = e => { e.preventDefault(); suggestionSheet(); });
  };
  $$('#sf [data-f]').forEach(b => b.onclick = () => {
    calState.f = b.dataset.f; calState.sel = null;
    if (calState.f !== 'all') { const first = occurrences(calState.y, calState.y).filter(schMatch(calState.f)).find(o => o.when >= now) || occurrences(calState.y, calState.y).filter(schMatch(calState.f))[0]; if (first) calState.m = +first.local.slice(5, 7) - 1; }
    $$('#sf [data-f]').forEach(x => x.classList.toggle('active', x === b)); draw();
  });
  $('#yr').onclick = () => menu('Year', years.map(y => ({ v: String(y), label: String(y) })), String(calState.y), v => { calState.y = +v; calState.sel = null; draw(); });
  $('#gcal').onclick = () => addToCalendar('google');
  $('#acal').onclick = () => addToCalendar('apple');
  draw();
});
function calendar(el, y, m, { mini = false, onPick, sel, onNav, filter } = {}) {
  const first = new Date(y, m, 1), start = (first.getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
  const occ = occurrences(y, y).filter(filter || (() => true)), byDay = {};
  occ.forEach(o => { (byDay[o.local] = byDay[o.local] || []).push(o); });
  const cells = [], today = todayYMD();
  const prevDays = new Date(y, m, 0).getDate();
  for (let i = 0; i < start; i++) cells.push({ d: prevDays - start + i + 1, out: true });
  for (let d = 1; d <= days; d++) cells.push({ d, ymd: `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}` });
  while (cells.length % 7) cells.push({ d: cells.length % 7, out: true, next: true });
  let n = 1; cells.forEach(c => { if (c.next) c.d = n++; });
  el.innerHTML = `<div class="cal"><div class="cal-head">${mini ? '<span></span>' : `<button data-nav="-1" aria-label="Previous month">${I.left}</button>`}<span>${first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</span>${mini ? '<span></span>' : `<button data-nav="1" aria-label="Next month">${I.chev}</button>`}</div>
    <div class="cal-grid">${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => `<div class="dow">${d}</div>`).join('')}
    ${cells.map(c => { const it = c.ymd && byDay[c.ymd]; const col = it ? TYPE_COLOR[it[0].type] : ''; return `<button class="cal-day ${c.out ? 'out' : ''} ${it ? 'has' : ''} ${c.ymd === today ? 'today' : ''} ${c.ymd && c.ymd === sel ? 'sel' : ''}" ${c.ymd ? `data-d="${c.ymd}"` : 'disabled'}><span style="${col ? 'background:' + col : ''}">${c.d}</span></button>`; }).join('')}</div></div>`;
  $$('[data-nav]', el).forEach(b => b.onclick = () => { let nm = m + +b.dataset.nav, ny = y; if (nm < 0) { nm = 11; ny--; } if (nm > 11) { nm = 0; ny++; } onNav && onNav(ny, nm); });
  onPick && $$('[data-d]', el).forEach(b => b.onclick = () => onPick(b.dataset.d));
}
function icsText() {
  const now = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//STAY Connected//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Stray Kids (STAY Connected)'];
  D.schedule.forEach((it, i) => {
    lines.push('BEGIN:VEVENT', `UID:sc-${i}-${hashStr(it.title + it.date)}@stayconnected`, `DTSTAMP:${now}`, `SUMMARY:${it.title.replace(/[,;]/g, '\\$&')}`);
    if (it.time) { const d = kstToDate(it.date, it.time).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'; lines.push(`DTSTART:${d}`, 'DURATION:PT1H'); }
    else { const d = it.date.replace(/-/g, ''); lines.push(`DTSTART;VALUE=DATE:${d}`); }
    if (it.recurring === 'yearly') lines.push('RRULE:FREQ=YEARLY');
    lines.push('END:VEVENT');
  });
  lines.push('END:VCALENDAR'); return lines.join('\r\n');
}
function download(name, text, type = 'text/calendar') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
function hostedIcs() { const base = location.href.split('#')[0].replace(/index\.html$/, ''); return /^https:/.test(base) && !/localhost|127\.0\.0\.1/.test(base) ? base + 'data/schedule.ics' : null; }
function addToCalendar(kind) {
  const url = hostedIcs();
  if (url && kind === 'google') { window.open('https://calendar.google.com/calendar/r?cid=' + enc(url.replace(/^https:/, 'webcal:')), '_blank', 'noopener'); return; }
  if (url && kind === 'apple') { location.href = url.replace(/^https:/, 'webcal:'); return; }
  download('stray-kids-schedule.ics', icsText()); toast('Calendar file downloaded');
}
function addToCalendarChoice() {
  openOverlay(`<div class="modal"><button class="close" data-close aria-label="Close">${I.close}</button><h2 style="margin:6px 0 16px">Add SKZ schedule</h2>
    <button class="btn primary block" id="g">Google Calendar</button><button class="btn outline block" id="a" style="margin-top:12px">Apple Calendar</button></div>`, {
    onOpen: el => { $('#g', el).onclick = () => { closeOverlay(); addToCalendar('google'); }; $('#a', el).onclick = () => { closeOverlay(); addToCalendar('apple'); }; }
  });
}

// ---------- Lives ----------
let livesState = { mode: 'all', value: null, q: '', asc: false };
route('/lives', 'lives', () => {
  const L = D.content.lives;
  const years = [...new Set(L.map(l => l.date.slice(0, 4)))].sort().reverse();
  const filtered = L.filter(l => {
    if (livesState.mode === 'year' && livesState.value) return l.date.startsWith(livesState.value);
    if (livesState.mode === 'member' && livesState.value) return l.members.includes(livesState.value);
    if (livesState.mode === 'other') return l.category === 'other';
    return true;
  }).filter(l => l.title.toLowerCase().includes(livesState.q.toLowerCase()))
    .sort((a, b) => livesState.asc ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date));
  const label = livesState.mode === 'year' && livesState.value ? livesState.value : livesState.mode === 'member' && livesState.value ? memberName(livesState.value) : null;
  view(`<div class="screen">
    <h1>Lives</h1>
    <div class="subhead"><p style="font-size:17px">Catch up on all the Stray Kids lives!</p><a class="skzlog-link" href="#/skzlog">SKZLOG</a></div>
    <div class="chips" style="align-items:center">
      <button class="chip ${livesState.mode === 'all' ? 'active' : ''}" data-m="all">All</button>
      <button class="chip ${livesState.mode === 'year' ? 'active' : ''}" data-m="year">${livesState.mode === 'year' && label ? label : 'By Year'}</button>
      <button class="chip ${livesState.mode === 'member' ? 'active' : ''}" data-m="member">${livesState.mode === 'member' && label ? label : 'By Member'}</button>
      <button class="chip ${livesState.mode === 'other' ? 'active' : ''}" data-m="other">Other</button>
      <button class="icon-btn" id="sort" aria-label="Sort by date" style="flex:none">${I.sort}</button>
    </div>
    <label class="search">${I.search}<input id="q" placeholder="Search by Title" value="${esc(livesState.q)}"></label>
    <p class="small muted" style="display:flex;gap:6px;align-items:flex-start;margin:-6px 0 14px">${I.info}<span>Showing YouTube lives only. Lives on Instagram and Fans aren’t included yet.</span></p>
    <div id="list">${filtered.length ? filtered.map(liveCard).join('') : '<div class="empty"><b>No lives found</b>Try another filter.</div>'}</div>
  </div>`);
  $$('[data-m]').forEach(b => b.onclick = () => {
    const m = b.dataset.m;
    if (m === 'year') return menu('Lives by Year', years.map(y => ({ v: y, label: y })), livesState.value, v => { livesState = { ...livesState, mode: 'year', value: v }; render(); });
    if (m === 'member') return menu('Lives by Member', D.content.members.map(x => ({ v: x.id, label: x.name })), livesState.value, v => { livesState = { ...livesState, mode: 'member', value: v }; render(); });
    if (m === 'all') return menu('All Lives', L.map(l => ({ v: l.id, label: l.title })), null, v => go('/live/' + v));
    livesState = { ...livesState, mode: m, value: null }; render();
  });
  $('#sort').onclick = () => { livesState.asc = !livesState.asc; toast(livesState.asc ? 'Oldest first' : 'Newest first'); render(); };
  $('#q').oninput = e => { livesState.q = e.target.value; const pos = e.target.selectionStart; render(); const q = $('#q'); q.focus(); q.setSelectionRange(pos, pos); };
});
const liveCard = l => `<a class="card" href="#/live/${l.id}" style="display:block;text-decoration:none">${videoCover({ title: l.title, kind: 'live', date: l.date })}
  <div class="card-body"><h3 style="font-size:19px">${esc(l.title)}</h3><div class="row-between"><span class="card-meta">${esc(l.source)}</span><span class="card-date" style="margin:0">${mdY(l.date)}</span></div></div></a>`;
const ytSearch = q => 'https://www.youtube.com/results?search_query=' + enc(q);
function liveScreen(id, mode) {
  const l = D.content.lives.find(x => x.id === id); if (!l) return go('/lives');
  const inList = S.watchlist.includes(id);
  const watchBtn = `<button class="btn outline block" id="wl" style="margin-top:14px">${inList ? 'Remove from Watchlist' : 'Add to Watchlist'}</button>`;
  if (mode === 'transcript') {
    const text = S.transcripts[id] ?? l.transcript ?? '';
    view(`<div class="screen"><div class="row-between" style="margin-bottom:12px"><button class="icon-btn" data-back="#/live/${id}" aria-label="Close">${I.close}</button><span class="small">${esc(l.title.replace(/^.*?"/, '').replace(/"$/, ''))}</span></div>
      <a class="video" ${l.youtubeId ? `href="#" data-inline="${l.youtubeId}"` : `href="${ytSearch('Stray Kids ' + l.title)}" target="_blank" rel="noopener"`} style="background:${art(l.title).match(/linear-gradient\([^)]*\)/)[0]}"><div class="play">${I.play}</div></a>
      <div class="row-between" style="margin:14px 0"><b class="red">Incorrect translations? Edit them easily</b><button class="link-u small" id="edit">Edit</button></div>
      ${text ? `<div class="transcript" id="tx">${esc(text)}</div>` : '<div class="empty"><b>No translation yet</b>Be the first to add one.</div>'}
      ${S.transcripts[id] ? '<button class="link-u small" id="reset" style="margin-top:16px">Reset to original</button>' : ''}</div>`);
    $('#edit').onclick = () => {
      let tx = $('#tx'); if (!tx) { $('.empty').outerHTML = '<div class="transcript" id="tx"></div>'; tx = $('#tx'); }
      const on = tx.getAttribute('contenteditable') === 'true';
      if (on) { S.transcripts[id] = tx.innerText; save(); tx.setAttribute('contenteditable', 'false'); $('#edit').textContent = 'Edit'; toast('Translation saved'); }
      else { tx.setAttribute('contenteditable', 'true'); tx.focus(); $('#edit').textContent = 'Save'; }
    };
    $('#reset') && ($('#reset').onclick = () => { delete S.transcripts[id]; save(); render(); });
    return;
  }
  const full = mode === 'full';
  const grad = art(l.title).match(/linear-gradient\([^)]*\)/)[0];
  view(`<div class="screen"><div class="backbar">${back('#/lives')}<h1>${full ? 'Full Live' : 'Live Recap'}</h1><span></span></div>
    <p class="small">${full ? 'Full ' : 'Here is a quick recap of '}${esc(l.title)}</p>
    <div class="row-between small" style="margin-top:14px"><span>Date: ${mdY(l.date)}</span><span>Duration: ${esc(full ? (l.duration || 'n/a') : (l.recapDuration || 'n/a'))}</span></div>
    <a class="video" ${full && l.youtubeId ? `href="#" data-inline="${l.youtubeId}"` : `href="${full ? ytSearch('Stray Kids ' + l.title) : '#/live/' + id + '/transcript'}" ${full ? 'target="_blank" rel="noopener"' : ''}`} style="background:${grad}"><div class="play">${I.play}</div></a>
    ${full ? '' : (l.keyMoments ? `<b>Key Moments:</b><ul class="bullets">${l.keyMoments.map(k => `<li>${esc(k)}</li>`).join('')}</ul>` : '<div class="empty"><b>Recap coming soon</b>Highlights for this live haven’t been added yet.</div>')}
    ${!full && (l.transcript || S.transcripts[id]) ? `<a class="link-u small" href="#/live/${id}/transcript" style="margin-bottom:14px">Read the English translation</a>` : ''}
    <a class="btn primary block" href="${full ? '#/live/' + id : '#/live/' + id + '/full'}" style="margin-top:10px">${full ? 'Watch Highlights' : 'Watch Full Live'}</a>
    ${full ? `<a class="btn outline block" href="${ytSearch('Stray Kids ' + l.title)}" target="_blank" rel="noopener" style="margin-top:14px">Open on YouTube</a>` : ''}
    ${watchBtn}</div>`);
  $('#wl').onclick = () => { const on = toggleIn(S.watchlist, id); toast(on ? 'Added to Watchlist' : 'Removed from Watchlist'); $('#wl').textContent = on ? 'Remove from Watchlist' : 'Add to Watchlist'; };
}
route('/live/:id', 'lives', id => liveScreen(id, 'recap'));
route('/live/:id/full', 'lives', id => liveScreen(id, 'full'));
route('/live/:id/transcript', null, id => liveScreen(id, 'transcript'));

// ---------- Comeback Hub ----------
let cbState = { filter: 'all', q: '', asc: false };
const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// Every release in the discography becomes a comeback card, merged with richer entries from content.comebacks.
function allComebacks() {
  const extra = D.content.comebacks || [];
  const fromDisc = D.content.discography.map(d => {
    const rich = extra.find(c => c.title.toLowerCase() === d.title.toLowerCase()) || {};
    return { id: slug(d.title), type: d.type, year: d.year, date: d.date, songs: d.songs, tracks: d.tracks, label: `${d.type} | ${d.year}${d.songs ? ` | ${d.songs} song${d.songs > 1 ? 's' : ''}` : ''}`, ...rich, title: d.title };
  });
  const others = extra.filter(c => !fromDisc.some(d => d.title.toLowerCase() === c.title.toLowerCase())).map(c => ({ type: 'Album', ...c }));
  return [...fromDisc, ...others].sort((a, b) => (b.year || +(b.label.match(/20\d\d/) || [0])[0]) - (a.year || +(a.label.match(/20\d\d/) || [0])[0]));
}
const CB_TYPES = [['all', 'All'], ['album', 'Albums'], ['ep', 'EPs'], ['single', 'Singles'], ['mixtape', 'Mixtapes']];
const cbMatch = (c, f) => f === 'all' || (f === 'mixtape' ? /mixtape/i.test(c.title) : (c.type || '').toLowerCase().includes(f) && !(f === 'album' && /mixtape/i.test(c.title)));
function justDropped() { return D.feed.filter(v => /M\/V|MV|Official Video/i.test(v.title) && Date.now() - new Date(v.published) < 30 * DAY).slice(0, 3); }
route('/comeback', 'comeback', () => {
  const C = allComebacks();
  const list = C.filter(c => cbMatch(c, cbState.filter)).filter(c => c.title.toLowerCase().includes(cbState.q.toLowerCase()));
  if (cbState.asc) list.reverse();
  const jd = justDropped();
  view(`<div class="screen">
    <div class="topbar"><h1>Comeback Hub</h1><div class="icons">${bellBtn()}<a class="icon-btn" href="#/schedule" aria-label="Schedule">${I.cal}</a><a class="icon-btn" href="#/discography" aria-label="Discography">${I.disc}</a><button class="icon-btn" id="sug" aria-label="Suggest an update">${I.bulb}</button></div></div>
    ${countdownCard()}
    ${jd.length ? `<h3 style="margin:4px 0 10px">Just dropped</h3>${jd.map(v => `<a class="list-card mini" style="text-decoration:none" href="#" data-play="${v.id}" data-title="${esc(v.title.replace(/\s*#(?!\d)[^\s｜|]+/g, ''))}"><div class="thumbbox" style="background:${tileColor(v.title)}">NEW M/V</div><div><h3>${esc(v.title.replace(/\s*#(?!\d)[^\s｜|]+/g, ''))}</h3><p class="small muted">${timeAgo(v.published)} · YouTube</p></div></a>`).join('')}` : ''}
    <div class="subhead"><a href="#" class="link-u" data-info="comeback">${I.info} What is a comeback?</a><a class="skzlog-link" href="#/skzlog">SKZLOG</a></div>
    <div class="chips" style="align-items:center">
      <button class="chip sq ${cbState.filter === 'all' ? 'active' : ''}" data-f="all">All${cbState.filter === 'all' ? ' <span class="x">✕</span>' : ''}</button>
      ${CB_TYPES.slice(1).map(([k, l]) => `<button class="chip sq ${cbState.filter === k ? 'active' : ''}" data-f="${k}">${l}</button>`).join('')}
      <button class="icon-btn" id="sort" aria-label="Reverse order" style="flex:none">${I.sort}</button>
    </div>
    <label class="search">${I.search}<input id="q" placeholder="Search" value="${esc(cbState.q)}"></label>
    ${list.map(c => `<a class="card" href="#/comeback/${c.id}" style="display:block;text-decoration:none">${art(c.title, { image: c.image })}<div class="card-body"><h3 style="font-size:22px">${esc(c.title)}</h3><div class="card-meta" style="font-size:15px">${esc(c.label)}</div></div></a>`).join('') || '<div class="empty"><b>No comebacks found</b></div>'}
  </div>`);
  $$('[data-f]').forEach(b => b.onclick = () => { cbState.filter = b.dataset.f; render(); });
  $('#sort').onclick = () => { cbState.asc = !cbState.asc; render(); };
  $('#q').oninput = e => { cbState.q = e.target.value; const pos = e.target.selectionStart; render(); const q = $('#q'); q.focus(); q.setSelectionRange(pos, pos); };
  $('#sug').onclick = () => suggestionSheet();
  bindBell(); bindCountdown();
});
function suggestionSheet(kind = 'schedule') {
  const chips = ['ot8', ...D.content.members.map(m => m.id)];
  openOverlay(`<div class="sheet" role="dialog"><div class="grab"></div><h1 class="center" style="font-size:28px">Suggestions</h1>
    <p class="small muted" style="margin:10px 0 6px">Suggest or tell us about any Stray Kids updates${kind === 'event' ? ' or fan events' : ''} that might be missing. Once confirmed, they’ll be posted on STAY Connected.</p>
    <form id="sf"><label class="lbl">Enter title</label><input class="field" name="title" required>
    <label class="lbl">Who’s schedule is this? (can select multiple)</label><div class="chips">${chips.map(c => `<button type="button" class="chip sq" data-mem="${c}">${esc(memberName(c))}</button>`).join('')}</div>
    <label class="lbl">Enter date and time of schedule</label><div class="btn-row" style="margin-top:0"><input class="field" type="date" name="date" style="flex:1"><input class="field" type="time" name="time" style="flex:1"></div>
    <label class="lbl">Enter location / channels</label><input class="field" name="where">
    <label class="lbl">Additional Information</label><textarea class="field" name="more"></textarea>
    <div class="err" id="err"></div><button class="btn outline block" style="margin-top:12px">Submit</button></form></div>`, {
    sheet: true, onOpen: el => {
      const mem = [];
      $$('[data-mem]', el).forEach(b => b.onclick = () => { b.classList.toggle('active', toggleIn(mem, b.dataset.mem)); });
      $('#sf', el).onsubmit = e => {
        e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
        if (!f.title.trim()) return $('#err', el).textContent = 'Add a title.';
        const body = `**Title:** ${f.title}\n**Members:** ${mem.map(memberName).join(', ') || 'n/a'}\n**Date / time (submitter's local time, ${P().tz}):** ${f.date || 'n/a'} ${f.time || ''}\n**Where:** ${f.where || 'n/a'}\n\n${f.more || ''}`;
        closeOverlay();
        if (CONFIG.repo) { window.open(`https://github.com/${CONFIG.repo}/issues/new?labels=suggestion&title=${enc('Suggestion: ' + f.title)}&body=${enc(body)}`, '_blank', 'noopener'); }
        toast('Thanks! Your suggestion was sent for review');
      };
    }
  });
}
route('/comeback/:id', 'comeback', id => {
  const c = allComebacks().find(x => x.id === id); if (!c) return go('/comeback');
  const st = c._f || 'all';
  const ck = S.checklists[id] || { items: c.checklist || ['Buy the album', 'Stream the MV on YouTube', 'Stream on Spotify', 'Vote on music shows'], done: [] };
  const show = s => st === 'all' || st === s;
  const q = 'Stray Kids ' + c.title;
  const v = (c.voting || ['idoki', 'idolchamp']).map(k => [k, D.content.votingApps[k]]);
  view(`<div class="screen">
    <div class="backbar">${back('#/comeback')}<h1>${esc(c.title)}</h1><span></span></div>
    <div class="chips">${[['all', 'All'], ['stream', 'Stream & Buy'], ['voting', 'Voting'], ['milestones', 'Milestones'], ['content', 'Content']].map(([k, l]) => `<button class="chip sq ${st === k ? 'active' : ''}" data-s="${k}">${l}${st === k && k === 'all' ? ' <span class="x">✕</span>' : ''}</button>`).join('')}</div>
    ${show('stream') ? `<div class="card">${art(c.title, { tall: true, image: c.image })}<div class="card-body"><h2>“${esc(c.title)}” out now!</h2><div class="card-meta">${(c.releaseDate || c.date) ? 'Release date: ' + (c.releaseDate || c.date).replace(/-/g, '') : c.year || ''}${c.songs ? ' | ' + c.songs + ' songs' : ''}</div>${c.tracks ? `<ol class="small" style="color:#ddd;margin:10px 0 0;padding-left:18px;line-height:1.6">${c.tracks.map(t => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}
      <a class="btn primary sm" style="margin-top:14px" target="_blank" rel="noopener" href="https://www.google.com/search?q=${enc(q + ' album buy official')}">Buy Now</a></div></div>
    <div class="list-card"><h2 style="color:#fff">Stream “${esc(c.title)}” now!</h2><div class="row-between"><span class="card-meta" style="margin:0">YouTube, Spotify: Stray Kids</span><span class="small">${c.releaseDate ? mdY(c.releaseDate) : ''}</span></div>
      <a href="#" class="link-u small" data-info="streaming" style="margin-top:12px">${I.info} What is streaming?</a>
      <div class="store-row"><a target="_blank" rel="noopener" href="https://open.spotify.com/search/${enc(q)}"><span class="logo">${I.spotify}</span>Spotify</a><a target="_blank" rel="noopener" href="${ytSearch(q)}"><span class="logo">${I.youtube}</span>Youtube</a><a target="_blank" rel="noopener" href="https://music.apple.com/search?term=${enc(q)}"><span class="logo">${I.apple}</span>Apple Music</a></div></div>` : ''}
    ${show('voting') ? `<div class="list-card"><h2 style="color:#fff">Voting</h2><a href="#" class="link-u small" data-info="voting">${I.info} What is voting?</a>
      ${v.map(([k, a]) => `<div class="vote"><div class="vlogo" style="background:${a.color}">${a.name.toUpperCase()}</div><div><b>${esc(a.name)}</b><p class="small" style="color:#ddd;margin-top:4px">${esc(a.desc)}</p></div><a class="btn outline xs" href="${a.guide ? '#/vote/' + k : a.url}" ${a.guide ? '' : 'target="_blank" rel="noopener"'}>View Guide</a></div>`).join('')}
      <button class="text-link" style="width:100%" id="vmore">View more</button></div>` : ''}
    ${show('milestones') ? `<div class="list-card"><h2 style="color:#fff">Milestones</h2><a href="#" class="link-u small" data-info="milestones">${I.info} What are milestones?</a>
      ${(c.milestones || []).map(ms => `<div style="margin-top:18px"><b>${esc(ms.label)}</b><div class="progress"><div style="width:${Math.min(100, ms.current / ms.goal * 100)}%"></div></div><span class="small">${ms.current}${ms.unit} / ${ms.goal}${ms.unit}</span></div>`).join('') || '<p class="small muted" style="margin-top:14px">No fan goals set for this era yet.</p>'}
      ${c.milestones ? `<p class="tiny muted" style="margin-top:12px">${c.milestonesAsOf ? 'Updated ' + niceDate(c.milestonesAsOf) : 'Example numbers. Fan goals are updated by the STAY Connected team.'}</p>` : ''}
      <a class="btn outline sm" style="margin-top:16px" target="_blank" rel="noopener" href="${ytSearch(q + ' MV')}">Contribute</a></div>
    <div class="list-card"><div class="row-between"><h2 style="color:#fff;margin:0">Your checklist</h2><button class="link-u small" id="ckedit">Edit</button></div>
      <p class="small" style="color:#ddd;margin:8px 0">Create your personal checklist to help Stray Kids succeed</p>
      <div id="ck">${ck.items.map((t, i) => `<label class="check ${ck.done.includes(i) ? 'done' : ''}"><input type="checkbox" data-i="${i}" ${ck.done.includes(i) ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div></div>` : ''}
    ${show('content') ? (c.content || []).map(t => `<a class="list-card mini" style="text-decoration:none" target="_blank" rel="noopener" href="${ytSearch('Stray Kids ' + t)}"><div class="thumbbox" style="background:${tileColor(t)}">${esc(t)}</div><h3 style="font-size:19px">${esc(t)}</h3></a>`).join('') || (st === 'content' ? '<div class="empty"><b>No content yet</b></div>' : '') : ''}
    <a class="text-link" href="#/lives">Still catching up? View more</a>
  </div>`);
  $$('[data-s]').forEach(b => b.onclick = () => { c._f = b.dataset.s; render(); });
  $('#vmore') && ($('#vmore').onclick = () => toast('More voting guides coming soon'));
  $$('#ck input').forEach(x => x.onchange = () => { const i = +x.dataset.i; ck.done = x.checked ? [...new Set([...ck.done, i])] : ck.done.filter(d => d !== i); S.checklists[id] = ck; save(); x.parentElement.classList.toggle('done', x.checked); if (ck.done.length === ck.items.length) toast('Checklist complete! STAY did that 💪'); });
  $('#ckedit') && ($('#ckedit').onclick = () => openOverlay(`<div class="sheet"><div class="grab"></div><h2>Edit checklist</h2><p class="small muted">One task per line.</p><textarea class="field" id="ckt" style="height:200px;margin-top:12px">${esc(ck.items.join('\n'))}</textarea><button class="btn primary block" id="cks" style="margin-top:14px">Save</button></div>`, {
    sheet: true, onOpen: el => $('#cks', el).onclick = () => { ck.items = $('#ckt', el).value.split('\n').map(s => s.trim()).filter(Boolean); ck.done = ck.done.filter(i => i < ck.items.length); S.checklists[id] = ck; save(); closeOverlay(); render(); }
  }));
});
route('/vote/:app', 'comeback', k => {
  const a = D.content.votingApps[k]; if (!a) return go('/comeback');
  view(`<div class="screen guide"><div class="backbar">${back('#/comeback')}<h1>${esc(a.name)} Voting</h1><span></span></div>
    <div class="mini" style="grid-template-columns:110px 1fr"><div class="thumbbox" style="background:${a.color}">${a.name.toUpperCase()}</div><div><h3>${esc(a.name)}</h3><p class="small" style="color:#ddd">${esc(a.desc)}</p><p class="small" style="color:#ddd;margin-top:6px">Guide by <a class="red" href="${a.guideUrl}" target="_blank" rel="noopener">${esc(a.guideCredit)}</a></p></div></div>
    ${a.guide.map(g => `<h4>${esc(g.h)}</h4><p>${esc(g.p)}</p>`).join('')}
    <a class="btn outline block" style="margin-top:24px" href="${a.guideUrl}" target="_blank" rel="noopener">Read the full guide</a>
    <a class="btn primary block" style="margin-top:12px" href="${a.url}" target="_blank" rel="noopener">Get ${esc(a.name)}</a></div>`);
});

// ---------- Events ----------
let evState = { filter: 'all' };
const isPast = e => e.date < todayYMD();
route('/events', 'events', () => {
  const E = D.content.events;
  const cities = [...new Set(E.map(e => e.city))];
  const list = E.filter(e => evState.filter === 'all' || e.type === evState.filter).filter(e => !S.cities.length || S.cities.includes(e.city))
    .sort((a, b) => (isPast(a) - isPast(b)) || a.date.localeCompare(b.date));
  view(`<div class="screen">
    <h1 style="font-size:24px">Events</h1>
    <div class="chips"><button class="chip sq ${evState.filter === 'all' ? 'active' : ''}" data-f="all">All${evState.filter === 'all' ? ' <span class="x">✕</span>' : ''}</button><button class="chip sq dot ${evState.filter === 'official' ? 'active' : ''}" style="--c:#f22" data-f="official">Official</button><button class="chip sq dot ${evState.filter === 'fan' ? 'active' : ''}" style="--c:var(--fan)" data-f="fan">Fan Organized</button></div>
    <div class="map" id="map">${S.cities.length ? '' : '<div class="hint">Select the locations you’re interested in attending</div>'}</div>
    <p class="small muted" style="margin:-4px 0 8px">Follow cities (${S.cities.length ? S.cities.length + ' saved' : 'tap to save'}):</p>
    <div class="chips city-chips">${cities.map(c => `<button class="chip sq ${S.cities.includes(c) ? 'on' : ''}" data-city="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    ${list.map(eventCard).join('') || '<div class="empty"><b>No events here yet</b>Know of one? Suggest it below.</div>'}
    <button class="btn outline block" id="sug" style="margin-top:6px">Suggest an event</button>
  </div>`);
  $$('[data-f]').forEach(b => b.onclick = () => { evState.filter = b.dataset.f; render(); });
  $$('[data-city]').forEach(b => b.onclick = () => { toggleIn(S.cities, b.dataset.city); render(); });
  $('#sug').onclick = () => suggestionSheet('event');
  bindEventButtons();
  mapIt($('#map'), E, { zoom: 1 });
});
function mapIt(el, events, { zoom = 13 } = {}) {
  if (!window.L || !el) return;
  try {
    const m = L.map(el, { zoomControl: false, attributionControl: true, scrollWheelZoom: false }).setView([events[0].lat, events[0].lng], zoom);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors', maxZoom: 19 }).addTo(m);
    const icon = L.divIcon({ className: '', html: `<div style="width:26px;height:26px;color:#c00000">${I.pin.replace('fill="none"', 'fill="#fff"')}</div>`, iconSize: [26, 26], iconAnchor: [13, 24] });
    const pts = events.map(e => { L.marker([e.lat, e.lng], { icon }).addTo(m).bindPopup(`<b>${esc(e.title)}</b><br>${esc(e.city)}`); return [e.lat, e.lng]; });
    if (pts.length > 1) m.fitBounds(pts, { padding: [30, 30] });
    mapRefs.push(m);
  } catch {}
}
function eventCard(e) {
  return `<div class="card" style="padding:20px"><span class="badge ${e.type}">${e.type === 'fan' ? 'Fan Organized' : 'Official'}</span>${isPast(e) ? '<span class="badge past">Past</span>' : ''}
    <a href="#/event/${e.id}" style="text-decoration:none"><h3 style="font-size:19px;margin-top:12px">${esc(e.title)}</h3></a>
    <div class="meta-line">${I.pin}${esc(e.city)}</div><div class="meta-line">${I.cal}${niceDate(e.date)}</div><p class="small" style="margin-top:8px">${esc(e.venue)}</p>
    <p class="small" style="margin-top:12px;color:#ddd">${esc(e.desc)}</p>
    <div class="btn-row auto">${e.type === 'official' ? `<a class="btn primary sm" target="_blank" rel="noopener" href="https://www.google.com/search?q=${enc(e.title + ' ' + e.city)}">Buy Now</a>` : ''}<button class="btn outline sm" data-rsvp="${e.id}">${S.rsvps.includes(e.id) ? 'Going ✓' : 'RSVP'}</button><button class="btn grey sm ${S.added.includes(e.id) ? 'on' : ''}" style="width:50px;height:40px;font-size:26px" data-add="${e.id}" aria-label="Save event">+</button></div></div>`;
}
function bindEventButtons() {
  $$('[data-rsvp]').forEach(b => b.onclick = () => rsvp(b.dataset.rsvp));
  $$('[data-add]').forEach(b => b.onclick = () => { const on = toggleIn(S.added, b.dataset.add); b.classList.toggle('on', on); toast(on ? 'Event saved' : 'Event removed'); });
}
function rsvp(id) {
  const e = D.content.events.find(x => x.id === id);
  if (S.rsvps.includes(id)) { if (confirm('Cancel your RSVP?')) { S.rsvps = S.rsvps.filter(x => x !== id); save(); render(); } return; }
  S.rsvps.push(id); save();
  openOverlay(`<div class="modal"><button class="close" data-close aria-label="Close">${I.close}</button><div class="check-big">${I.check}</div><h2 style="font-weight:500;font-size:22px">Congratulations!</h2>
    <p class="small" style="margin:8px 0 16px">You have successfully registered for the ${esc(e.title)} event!</p>
    <button class="btn primary block" id="tk">Download E-Ticket</button><button class="btn outline block" id="ics" style="margin-top:12px">Add to Calendar</button></div>`, {
    onOpen: el => { $('#tk', el).onclick = () => ticket(e); $('#ics', el).onclick = () => { download(e.id + '.ics', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', `UID:${e.id}@stayconnected`, `DTSTART;VALUE=DATE:${e.date.replace(/-/g, '')}`, `SUMMARY:${e.title}`, `LOCATION:${e.venue}, ${e.city}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')); toast('Added'); }; }
  });
  const btns = $$(`[data-rsvp="${id}"]`); btns.forEach(b => b.textContent = 'Going ✓');
}
function ticket(e) {
  const c = document.createElement('canvas'); c.width = 900; c.height = 420; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 900, 420); x.fillStyle = '#c00000'; x.fillRect(0, 0, 18, 420);
  x.fillStyle = '#e8150b'; x.font = '800 40px Inter, Arial'; x.fillText('STAY Connected', 60, 80);
  x.fillStyle = '#fff'; x.font = '700 44px Inter, Arial'; x.fillText(e.title, 60, 160);
  x.font = '400 28px Inter, Arial'; x.fillStyle = '#ddd'; x.fillText(`${niceDate(e.date)} · ${e.venue}`, 60, 215); x.fillText(e.city, 60, 255);
  x.fillText('Guest: ' + (P().displayName || 'STAY'), 60, 320);
  x.fillStyle = '#e8150b'; x.font = '700 26px monospace'; x.fillText('#' + hashStr(e.id + (S.account?.email || 'guest')).toString(36).toUpperCase().slice(0, 8), 60, 375);
  x.setLineDash([10, 10]); x.strokeStyle = '#555'; x.beginPath(); x.moveTo(690, 30); x.lineTo(690, 390); x.stroke();
  x.fillStyle = '#fff'; x.font = '700 30px Inter'; x.save(); x.translate(800, 210); x.rotate(-Math.PI / 2); x.textAlign = 'center'; x.fillText(e.type === 'fan' ? 'FAN EVENT' : 'OFFICIAL', 0, 10); x.restore();
  c.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `ticket-${e.id}.png`; a.click(); });
}
route('/event/:id', 'events', id => {
  const e = D.content.events.find(x => x.id === id); if (!e) return go('/events');
  view(`<div class="screen"><div class="backbar">${back('#/events')}<h1>${esc(e.title)}</h1><span></span></div>
    <span class="badge ${e.type}">${e.type === 'fan' ? 'Fan Organized' : 'Official'}</span>${isPast(e) ? '<span class="badge past">Past</span>' : ''}
    ${e.image ? `<img src="${esc(e.image)}" alt="" style="margin:12px 0;border-radius:4px">` : `<div class="event-flyer">${esc(e.title)}<br><span style="font-size:15px;font-weight:600;margin-top:10px;display:block">${niceDate(e.date)} · ${esc(e.venue)}</span></div>`}
    <div class="meta-line" style="font-size:16px">${I.pin}${esc(e.city)}</div><div class="meta-line" style="font-size:16px">${I.cal}${niceDate(e.date)}</div>
    <p style="margin-top:10px;font-weight:600">${esc(e.venue)}</p>${e.address ? `<p class="small muted">${esc(e.address)}</p>` : ''}
    <p style="margin-top:12px">${esc(e.desc)}</p>${e.host ? `<p class="small muted" style="margin-top:6px">Hosted by ${esc(e.host)}</p>` : ''}
    <h3 style="margin-top:18px">Location</h3><div class="map small" id="emap"></div>
    <a class="link-u small" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${enc((e.address || e.venue) + ', ' + e.city)}">Open in Maps</a>
    <div class="btn-row auto">${e.type === 'official' ? `<a class="btn primary sm" target="_blank" rel="noopener" href="https://www.google.com/search?q=${enc(e.title + ' ' + e.city)}">Buy Now</a>` : ''}<button class="btn outline sm" data-rsvp="${e.id}">${S.rsvps.includes(e.id) ? 'Going ✓' : 'RSVP'}</button><button class="btn grey sm ${S.added.includes(e.id) ? 'on' : ''}" style="width:50px;height:40px;font-size:26px" data-add="${e.id}" aria-label="Save event">+</button></div></div>`);
  bindEventButtons(); mapIt($('#emap'), [e], { zoom: 14 });
});

// ---------- Community ----------
function me() { return { name: P().displayName || 'STAY', handle: P().handle || 'stay' }; }
function avatarHtml(name, size = '') { return `<div class="avatar ${size}" style="background:${tileColor(name)}">${esc(initials(name))}</div>`; }
route('/community', 'community', () => {
  const posts = [...S.posts, ...D.content.seedPosts];
  const rs = S.rsvps.map(id => D.content.events.find(e => e.id === id)).filter(Boolean);
  view(`<div class="screen">
    <div class="topbar"><h1>Community</h1><div class="icons"><button class="icon-btn" id="msgs" aria-label="Messages">${I.chat}</button><a class="icon-btn" href="#/profile" aria-label="My profile">${I.user}</a></div></div>
    <div class="post composer">${avatarHtml(me().name)}<div><textarea id="compose" placeholder="Share an update..." maxlength="500"></textarea><div class="row-between" id="cbar" hidden><span class="tiny muted">Be kind. Moderated space.</span><button class="btn primary sm" id="postbtn">Post</button></div></div></div>
    ${rs.map(e => `<div class="post"><div class="head" style="grid-template-columns:52px 1fr">${avatarHtml(me().name)}<div><p>You RSVP’d to the <a class="red" style="font-weight:700;text-decoration:none" href="#/event/${e.id}">${esc(e.title)}</a></p></div></div></div>`).join('')}
    ${posts.map(postCard).join('')}
  </div>`);
  const ta = $('#compose');
  ta.oninput = () => { $('#cbar').hidden = !ta.value.trim(); };
  $('#postbtn').onclick = () => { const t = ta.value.trim(); if (!t) return; S.posts.unshift({ id: 'm' + Date.now(), mine: true, ...me(), text: t, time: new Date().toISOString(), likes: 0 }); save(); render(); toast('Posted'); };
  $('#msgs').onclick = () => toast('Small-group chats are coming soon');
  bindPosts();
});
function postCard(p) {
  if (p.kind === 'rsvp') { const e = D.content.events.find(x => x.id === p.event); return `<div class="post"><div class="head" style="grid-template-columns:52px 1fr">${avatarHtml(p.name)}<div><p>${esc(p.text)} <a class="red" style="font-weight:700;text-decoration:none" href="#/event/${e.id}">${esc(e.title)}</a></p><p class="small muted" style="margin-top:6px">${timeAgo(p.time)}</p></div></div></div>`; }
  const liked = !!S.likes[p.id], reps = S.replies[p.id] || [];
  return `<div class="post" data-post="${p.id}"><div class="head">${avatarHtml(p.name)}<div><p style="font-size:17px">${esc(p.name)}</p><p class="small muted">@${esc(p.handle)}</p></div><span class="small muted">${timeAgo(p.time)}</span></div>
    <p style="font-size:17px">${esc(p.text)}</p>
    <div class="actions"><button data-like="${p.id}" class="${liked ? 'liked' : ''}" aria-label="Like">${liked ? I.heartFill : I.heart}<span>${(p.likes || 0) + (liked ? 1 : 0) || ''}</span></button><button data-rep="${p.id}" aria-label="Reply">${I.comment}<span>${reps.length || ''}</span></button><button data-rp="${p.id}" aria-label="Repost">${I.repost}</button><button data-sh="${p.id}" aria-label="Share">${I.share}</button>${p.mine ? `<button data-del="${p.id}" style="margin-left:auto" class="small muted">Delete</button>` : ''}</div>
    ${reps.length ? `<div style="margin-top:12px;border-left:2px solid #444;padding-left:12px">${reps.map(r => `<p class="small" style="margin:6px 0"><b>${esc(r.name)}</b> ${esc(r.text)}</p>`).join('')}</div>` : ''}</div>`;
}
function bindPosts() {
  const all = [...S.posts, ...D.content.seedPosts];
  $$('[data-like]').forEach(b => b.onclick = () => { const id = b.dataset.like; S.likes[id] ? delete S.likes[id] : (S.likes[id] = 1); save(); render(); });
  $$('[data-rep]').forEach(b => b.onclick = () => openOverlay(`<div class="sheet"><div class="grab"></div><h2>Reply</h2><textarea class="field" id="rt" maxlength="300" style="margin-top:12px"></textarea><button class="btn primary block" id="rs" style="margin-top:12px">Reply</button></div>`, {
    sheet: true, onOpen: el => { $('#rt', el).focus(); $('#rs', el).onclick = () => { const t = $('#rt', el).value.trim(); if (!t) return; (S.replies[b.dataset.rep] = S.replies[b.dataset.rep] || []).push({ name: me().name, text: t }); save(); closeOverlay(); render(); }; }
  }));
  $$('[data-rp]').forEach(b => b.onclick = () => { const p = all.find(x => x.id === b.dataset.rp); S.posts.unshift({ id: 'm' + Date.now(), mine: true, ...me(), text: `🔁 @${p.handle}: ${p.text}`, time: new Date().toISOString(), likes: 0 }); save(); render(); toast('Reposted'); });
  $$('[data-sh]').forEach(b => b.onclick = async () => { const p = all.find(x => x.id === b.dataset.sh); const text = `${p.text} (via STAY Connected)`; try { if (navigator.share) await navigator.share({ text, url: location.href.split('#')[0] }); else { await navigator.clipboard.writeText(text); toast('Copied to clipboard'); } } catch {} });
  $$('[data-del]').forEach(b => b.onclick = () => { S.posts = S.posts.filter(p => p.id !== b.dataset.del); save(); render(); });
}

// ---------- Profile ----------
route('/profile', 'community', () => {
  const tab = (location.hash.match(/tab=(\w+)/) || [])[1] || S._ptab || 'watchlist';
  const p = P(), name = p.displayName || (S.guest ? 'Guest' : 'STAY');
  const lives = S.watchlist.map(id => D.content.lives.find(l => l.id === id)).filter(Boolean);
  const rsvpEvents = S.rsvps.map(id => D.content.events.find(e => e.id === id)).filter(Boolean).filter(e => !S._rf || e.type === S._rf);
  const savedEvents = S.added.map(id => D.content.events.find(e => e.id === id)).filter(Boolean);
  const body = {
    watchlist: lives.length ? lives.map(l => `<a class="list-row" href="#/live/${l.id}"><div class="thumbbox" style="background:${tileColor(l.title)}">LIVE</div><p style="font-size:17px">${esc(l.title)}</p></a>`).join('') : '<div class="empty"><b>Your watchlist is empty</b>Add lives from the Lives tab.</div>',
    rsvps: `<div class="row-between" style="margin-bottom:12px"><div class="chips" style="margin:0;padding:0"><button class="chip sq dot ${S._rf === 'official' ? 'active' : ''}" style="--c:#f22" data-rf="official">Official</button><button class="chip sq dot ${S._rf === 'fan' ? 'active' : ''}" style="--c:var(--fan)" data-rf="fan">Fan Organized</button></div></div>` + (rsvpEvents.length ? rsvpEvents.map(e => `<a class="rsvp-row" href="#/event/${e.id}" style="text-decoration:none"><i style="background:${e.type === 'fan' ? 'var(--fan)' : '#f22'}"></i><div><p style="font-size:18px">${esc(e.title)}</p><p style="font-size:16px;margin-top:6px">${e.date} - ${esc(e.city.split(',')[0])}</p></div></a>`).join('') : '<div class="empty"><b>No RSVPs yet</b>Find events near you in the Events tab.</div>'),
    saved: (S.saved.length || savedEvents.length) ? `<div class="grid2">${S.saved.map(s => `<a class="tile" href="${s.liveId ? '#/live/' + s.liveId : (s.link || '#')}" ${s.link && !s.liveId ? 'target="_blank" rel="noopener"' : ''}><div class="poster" style="background:${tileColor(s.title)};font-size:15px">${esc(s.title.slice(0, 40))}</div><p>${esc(s.title.slice(0, 30))}</p></a>`).join('')}${savedEvents.map(e => `<a class="tile" href="#/event/${e.id}"><div class="poster" style="background:${tileColor(e.title)};font-size:15px">${esc(e.title)}</div><p>${esc(e.city.split(',')[0])}</p></a>`).join('')}</div>` : '<div class="empty"><b>Nothing saved yet</b>Tap + on any Catch Up post or event.</div>',
  }[tab];
  view(`<div class="screen">
    <div class="backbar">${back('#/community')}<h1>My Profile</h1><a class="icon-btn" href="#/settings" aria-label="Settings">${I.gear}</a></div>
    <div class="profile-top">${avatarHtml(name)}<div><div class="row-between"><span style="font-size:30px">${esc(name)}☆</span><button class="icon-btn" id="edit" aria-label="Edit profile">${I.pen}</button></div><p class="muted" style="font-size:17px">@${esc(p.handle || 'stay')}</p><p style="margin-top:6px">${esc(p.bio || 'Add a bio')}${p.age ? ` | ${esc(p.age)}` : ''}${p.biases.length ? ' | ' + (p.biases.length === 8 ? 'ot8' : p.biases.map(memberName).join(', ')) + ' biased' : ''}</p></div></div>
    <div class="stats"><span><b>0</b> followers</span><span><b>0</b> following</span></div>
    <p style="font-size:18px">Stanning since: <b>${esc(p.stanSince || '—')}</b></p>
    <p style="font-size:18px;margin-top:14px">Favorite Moments</p>
    <div class="moments"><label aria-label="Add a moment">+<input type="file" accept="image/*" id="mom" hidden></label>${S.moments.map((m, i) => `<div><img src="${m}" alt="Favorite moment ${i + 1}" data-mi="${i}"></div>`).join('')}</div>
    <div class="tabs">${[['watchlist', 'Watchlist'], ['rsvps', 'RSVPs'], ['saved', 'Saved']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-t="${k}">${l}</button>`).join('')}</div>
    ${body}
    ${S.guest ? '<a class="btn primary block" href="#/signup" style="margin-top:16px">Create an account</a>' : ''}
  </div>`);
  $$('[data-t]').forEach(b => b.onclick = () => { S._ptab = b.dataset.t; history.replaceState(null, '', '#/profile'); render(); });
  $$('[data-rf]').forEach(b => b.onclick = () => { S._rf = S._rf === b.dataset.rf ? null : b.dataset.rf; render(); });
  $$('[data-mi]').forEach(im => im.onclick = () => { if (confirm('Remove this moment?')) { S.moments.splice(+im.dataset.mi, 1); save(); render(); } });
  $('#mom').onchange = e => { const f = e.target.files[0]; if (!f) return; shrink(f, 300).then(d => { S.moments.unshift(d); S.moments = S.moments.slice(0, 12); save(); render(); }); };
  $('#edit').onclick = editProfile;
});
function shrink(file, max) {
  return new Promise(res => { const img = new Image(); img.onload = () => { const r = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = img.width * r; c.height = img.height * r; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .8)); }; img.src = URL.createObjectURL(file); });
}
function editProfile() {
  const p = P();
  openOverlay(`<div class="sheet"><div class="grab"></div><h2>Edit profile</h2><form id="pf">
    <label class="lbl">Display name</label><input class="field" name="displayName" value="${esc(p.displayName)}" maxlength="30">
    <label class="lbl">Username</label><input class="field" name="handle" value="${esc(p.handle)}" maxlength="24">
    <label class="lbl">Bio</label><textarea class="field" name="bio" maxlength="140">${esc(p.bio)}</textarea>
    <label class="lbl">Stanning since</label><input class="field" name="stanSince" type="month" value="${esc(p.stanSinceRaw || '')}">
    <label class="lbl">Bias</label><div class="chips">${D.content.members.map(m => `<button type="button" class="chip sq ${p.biases.includes(m.id) ? 'active' : ''}" data-b="${m.id}">${esc(m.name)}</button>`).join('')}</div>
    <button class="btn primary block" style="margin-top:16px">Save</button></form></div>`, {
    sheet: true, onOpen: el => {
      $$('[data-b]', el).forEach(b => b.onclick = () => b.classList.toggle('active', toggleIn(p.biases, b.dataset.b)));
      $('#pf', el).onsubmit = e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); p.displayName = f.displayName.trim(); p.handle = f.handle.trim().replace(/^@/, '').replace(/\s/g, ''); p.bio = f.bio.trim(); if (f.stanSince) { p.stanSinceRaw = f.stanSince; p.stanSince = new Date(f.stanSince + '-01T12:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' }); } save(); closeOverlay(); render(); toast('Profile updated'); };
    }
  });
}

// ---------- Settings ----------
route('/settings', null, () => {
  const p = P();
  const row = (label, id, val) => `<button class="set-row" id="${id}"><span>${label}</span><span class="val">${val ? esc(val) : ''}${I.chev}</span></button>`;
  view(`<div class="screen"><div class="backbar">${back('#/profile')}<h1>Settings</h1><span></span></div>
    <div class="set-card">${row('<span style="font-size:20px">Account</span>', 's-acc', S.account ? S.account.email : 'Guest')}</div>
    <div class="set-card"><h3>Activity</h3>${row('Created Posts', 's-posts', String(S.posts.filter(x => x.mine).length))}${row('Likes', 's-likes', String(Object.keys(S.likes).length))}${row('Saved', 's-saved', String(S.saved.length + S.added.length))}${row('Translations Done', 's-tr', String(Object.keys(S.transcripts).length))}</div>
    <div class="set-card"><h3>Manage</h3>${row('Notification Settings', 's-not', S.notifications ? 'On' : 'Off')}${row('Manage blocked users', 's-block', '')}${row('Translation', 's-lang', p.lang)}${row('Timezone', 's-tz', tzShort())}${row('Location', 's-loc', p.location || 'Add')}</div>
    <div class="set-card"><h3>Customer Support</h3>${row('FAQs', 's-faq', '')}${row('Customer center', 's-cc', '')}${row('Terms and Conditions', 's-terms', '')}</div>
    <button class="btn outline block" id="logout">${S.guest ? 'Exit guest mode' : 'Log Out'}</button>
    <button class="link-u small" id="reset" style="margin:20px auto 0;display:block">Delete all my data on this device</button>
    <p class="footer-note">STAY Connected · Fan-made app, not affiliated with JYP Entertainment.</p></div>`);
  const pick = (title, opts, cur, fn) => menu(title, opts.map(o => ({ v: o, label: o })), cur, v => { fn(v); save(); render(); });
  $('#s-acc').onclick = () => S.account ? info('Account', `Signed in as ${S.account.email}.\nYour account and data are saved on this device.`) : go('/signup');
  $('#s-posts').onclick = () => go('/community');
  $('#s-likes').onclick = () => go('/community');
  $('#s-saved').onclick = () => { S._ptab = 'saved'; go('/profile'); };
  $('#s-tr').onclick = () => go('/lives');
  $('#s-not').onclick = async () => { if (!('Notification' in window)) return toast('Notifications aren’t supported here'); const r = await Notification.requestPermission(); S.notifications = r === 'granted'; save(); render(); toast(S.notifications ? 'Notifications on' : 'Notifications blocked in your browser'); };
  $('#s-block').onclick = () => info('Blocked users', 'You haven’t blocked anyone.');
  $('#s-lang').onclick = () => pick('Translation', LANGS, p.lang, v => p.lang = v);
  $('#s-tz').onclick = () => openOverlay(`<div class="sheet"><div class="grab"></div><h2>Timezone</h2><p class="small muted">All schedule times convert to this zone.</p><select class="field" id="tzs" style="margin-top:12px">${tzList().map(t => `<option ${t === p.tz ? 'selected' : ''}>${t}</option>`).join('')}</select><button class="btn primary block" id="tzok" style="margin-top:14px">Save</button></div>`, { sheet: true, onOpen: el => $('#tzok', el).onclick = () => { p.tz = $('#tzs', el).value; save(); closeOverlay(); render(); } });
  $('#s-loc').onclick = () => { const v = prompt('Your city (used to suggest nearby events)', p.location || ''); if (v !== null) { p.location = v.trim(); save(); render(); } };
  $('#s-faq').onclick = () => info('FAQs', 'Is this an official app? No. STAY Connected is a fan-made app.\nWhere is my data stored? On this device only.\nHow do schedule times work? Everything is entered in Korea time and converted to your timezone.\nHow do I suggest an update? Tap the lightbulb in the Comeback Hub.');
  $('#s-cc').onclick = () => suggestionSheet();
  $('#s-terms').onclick = () => info('Terms and Conditions', 'Be kind. No hate, harassment, spoilers without warning, or sharing of private information. Credit fan translators and artists. Official content belongs to its owners; STAY Connected links to official sources.');
  $('#logout').onclick = () => { S.session = false; S.guest = false; save(); go('/login'); };
  $('#reset').onclick = () => { if (confirm('This deletes your account, posts and saved items on this device. Continue?')) { localStorage.removeItem(KEY); S = load(); go('/splash'); } };
});

// ---------- SKZ Log ----------
let discState = { f: 'all', q: '', asc: false };
const SPOTIFY_ARTIST = '2dIgFjalVxs4ThymZ67YCE';
const spotifyEmbed = (type, id, h) => `<iframe class="spotify" style="border-radius:12px;width:100%;height:${h}px;border:0;margin:8px 0" src="https://open.spotify.com/embed/${type}/${id}?utm_source=stayconnected&theme=0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy" title="Spotify player"></iframe>`;
route('/discography', null, () => {
  const D0 = D.content.discography;
  const types = [['all', 'All'], ['album', 'Albums'], ['ep', 'EPs'], ['single', 'Singles'], ['mixtape', 'Mixtapes']];
  view(`<div class="screen"><div class="backbar">${back('#/home')}<h1>Discography</h1><span></span></div>
    <p class="small muted" style="margin-bottom:12px">${D0.length} releases since 2018. Tap a release to see its tracks or stream it.</p>
    <div class="spotify-box" id="spbox"><button class="btn primary block" id="sp-load">${I.spotify.replace('<svg', '<svg width="22" height="22"')} Listen to Stray Kids on Spotify</button></div>
    <div class="chips" style="align-items:center">${types.map(([k, l]) => `<button class="chip sq ${discState.f === k ? 'active' : ''}" data-f="${k}">${l}</button>`).join('')}<button class="icon-btn" id="dsort" aria-label="Reverse order" style="flex:none">${I.sort}</button></div>
    <label class="search">${I.search}<input id="q" placeholder="Search releases" value="${esc(discState.q)}"></label>
    <div class="list-card" id="dl"></div>
    <a class="text-link" href="#/schedule">See the Schedule</a></div>`);
  const open = new Set();
  const draw = () => {
    let list = D0.filter(d => discState.f === 'all' || (discState.f === 'mixtape' ? /mixtape/i.test(d.title) : d.type.toLowerCase().includes(discState.f) && !(discState.f === 'album' && /mixtape/i.test(d.title))))
      .filter(d => d.title.toLowerCase().includes(discState.q.toLowerCase()));
    if (discState.asc) list = [...list].reverse();
    let lastYear = null;
    $('#dl').innerHTML = list.length ? list.map(d => { const yr = d.year !== lastYear ? `<p class="tiny muted" style="margin:${lastYear ? 14 : 0}px 0 4px;letter-spacing:.6px">${d.year}</p>` : ''; lastYear = d.year;
      const id = slug(d.title);
      return `${yr}<div class="disc" data-d="${esc(d.title)}"><div class="thumb" style="background:${tileColor(d.title)}">${d.image ? `<img src="${esc(d.image)}" alt="" style="width:100%;height:100%;object-fit:cover">` : esc(d.title)}</div><div style="flex:1"><b>${esc(d.title)}</b><small>${esc(d.type)}, ${d.date ? niceDate(d.date) : d.year}${d.songs ? `, ${d.songs} song${d.songs > 1 ? 's' : ''}` : ''}</small>${open.has(d.title) ? `${d.spotifyId ? spotifyEmbed('album', d.spotifyId, 152) : ''}${d.tracks ? `<ol>${d.tracks.map(t => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}<div class="btn-row auto" style="margin-top:8px"><a class="btn outline xs" target="_blank" rel="noopener" href="https://open.spotify.com/search/${enc('Stray Kids ' + d.title)}">Spotify</a><a class="btn outline xs" target="_blank" rel="noopener" href="${ytSearch('Stray Kids ' + d.title)}">YouTube</a><a class="btn outline xs" href="#/comeback/${id}">Comeback page</a></div>` : ''}</div></div>`; }).join('') : '<div class="empty"><b>No releases found</b></div>';
    $$('#dl [data-d]').forEach(el => el.onclick = e => { if (e.target.closest('a')) return; const t = el.dataset.d; open.has(t) ? open.delete(t) : open.add(t); draw(); });
  };
  $$('[data-f]').forEach(b => b.onclick = () => { discState.f = b.dataset.f; $$('[data-f]').forEach(x => x.classList.toggle('active', x === b)); draw(); });
  $('#dsort').onclick = () => { discState.asc = !discState.asc; draw(); };
  $('#q').oninput = e => { discState.q = e.target.value; draw(); };
  $('#sp-load').onclick = () => { $('#spbox').innerHTML = spotifyEmbed('artist', SPOTIFY_ARTIST, 352); };
  draw();
});
route('/skzlog', null, () => {
  const c = D.content, a = c.about;
  view(`<div class="screen"><div class="backbar">${back('#/lives')}<h1>SKZLOG</h1><span></span></div>
    <div class="chips">${[['about', 'About'], ['members', 'Members'], ['disc', 'Discography'], ['content', 'Content']].map(([k, l]) => `<button class="chip" data-j="${k}">${l}</button>`).join('')}</div>
    <div class="cover" style="background:linear-gradient(135deg,#2a0000,#c00000);margin:0 0 16px;border-radius:6px"><div class="art"><span style="font-size:44px">STRAY KIDS</span></div></div>
    <div class="list-card" id="about"><h2>About Stray Kids</h2><p class="small">Name: ${esc(a.name)}<br>Debut: ${esc(a.debut)}<br>Fandom Name: ${esc(a.fandom)}<br>Light Stick: ${esc(a.lightstick)}</p></div>
    <div class="list-card"><h2>More Lore</h2><p class="small">${esc(a.lore)}</p></div>
    <div class="list-card" id="members"><h2>Members</h2><div class="members-grid">${c.members.map(m => `<a href="#/member/${m.id}"><div class="avatar" style="background:${m.color}">${esc(initials(m.name))}</div>${esc(m.name)}</a>`).join('')}</div></div>
    <div class="list-card" id="disc"><div class="row-between"><h2>Discography</h2><button class="icon-btn" id="dsort" aria-label="Reverse order">${I.sort}</button></div><div id="dl"></div></div>
    <div class="list-card" id="content"><h2>Content</h2>${c.contentCategories.map(k => `<a class="disc" style="text-decoration:none" href="#/content/${k.id}"><div class="thumb" style="background:${tileColor(k.title)};width:56px;height:56px">${esc(k.title)}</div><div><b>${esc(k.title)}</b><small>${esc(k.count)}</small></div></a>`).join('')}</div></div>`);
  let asc = false; const open = new Set(['DO IT']);
  const drawD = () => {
    const list = asc ? [...c.discography].reverse() : c.discography;
    $('#dl').innerHTML = list.map(d => `<div class="disc" data-d="${esc(d.title)}"><div class="thumb" style="background:${tileColor(d.title)}">${esc(d.title)}</div><div><b>${esc(d.title)}</b><small>${esc(d.type)}, ${d.date ? niceDate(d.date) : d.year}${d.songs ? `, ${d.songs} song${d.songs > 1 ? 's' : ''}` : ''}</small>${open.has(d.title) && d.tracks ? `<ol>${d.tracks.map(t => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}</div></div>`).join('');
    $$('[data-d]').forEach(el => el.onclick = () => { const t = el.dataset.d; const d = c.discography.find(x => x.title === t); if (d.tracks) { open.has(t) ? open.delete(t) : open.add(t); drawD(); } else window.open('https://open.spotify.com/search/' + enc('Stray Kids ' + t), '_blank', 'noopener'); });
  };
  drawD();
  $('#dsort').onclick = () => { asc = !asc; drawD(); };
  $$('[data-j]').forEach(b => b.onclick = () => $('#' + b.dataset.j).scrollIntoView({ behavior: 'smooth' }));
});
route('/member/:id', null, id => {
  const m = D.content.members.find(x => x.id === id); if (!m) return go('/skzlog');
  const bd = new Date(m.birthday + 'T12:00');
  view(`<div class="screen"><div class="backbar">${back('#/skzlog')}<h1 style="text-transform:uppercase">${esc(m.name)}</h1><span></span></div>
    <div style="display:grid;grid-template-columns:150px 1fr;gap:16px;align-items:start">
      <div class="poster" style="aspect-ratio:3/4;border-radius:2px;display:grid;place-items:center;font-size:44px;font-weight:800;color:#111;background:${m.color}">${esc(initials(m.name))}</div>
      <div style="font-weight:600;line-height:1.9">${esc(m.name)} (${esc(m.korean)})<br>Birth name: ${esc(m.birthName)}<br>${m.role ? esc(m.role) + '<br>' : ''}Unit: ${esc(m.unit)}<br>🎂 ${bd.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}<br>${m.zodiac ? 'Zodiac: ' + esc(m.zodiac) + '<br>' : ''}${m.instagram ? `IG: <a href="https://www.instagram.com/${m.instagram}/" target="_blank" rel="noopener">${esc(m.instagram)}</a>` : ''}</div>
    </div>
    ${m.facts.length ? `<h3 style="margin-top:20px">Fun facts about ${esc(m.name)}:</h3><ul class="bullets">${m.facts.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : `<p class="small muted" style="margin-top:20px">More about ${esc(m.name)} coming soon. <a href="#" class="red" id="sug">Suggest a fun fact</a></p>`}
    <div class="list-card" style="margin-top:20px"><h2 style="color:#ddd;font-size:22px">Learn more about other members</h2><div class="members-grid" style="margin-top:14px">${D.content.members.filter(x => x.id !== id).map(x => `<a href="#/member/${x.id}"><div class="avatar" style="background:${x.color}">${esc(initials(x.name))}</div>${esc(x.name)}</a>`).join('')}</div></div></div>`);
  $('#sug') && ($('#sug').onclick = e => { e.preventDefault(); suggestionSheet(); });
});
route('/content/:id', null, id => {
  const cat = D.content.contentCategories.find(k => k.id === id) || { title: 'Content' };
  const items = id === 'originals' ? D.content.originals : [];
  view(`<div class="screen"><div class="backbar">${back('#/skzlog')}<h1 style="text-transform:uppercase">${esc(cat.title)}</h1><span></span></div>
    ${id === 'originals' ? '<p class="small" style="margin-bottom:14px">Stray Kids’ original shows and series</p>' : ''}
    ${items.length ? `<div class="grid2">${items.map(t => `<a class="tile" target="_blank" rel="noopener" href="${ytSearch('Stray Kids ' + t)}"><div class="poster" style="background:${tileColor(t)}">${esc(t)}</div><p>${esc(t)}</p></a>`).join('')}</div>` : `<div class="empty"><b>Coming soon</b>We’re still building this list. <a href="#" class="red" id="sug">Suggest content</a></div>`}</div>`);
  $('#sug') && ($('#sug').onclick = e => { e.preventDefault(); suggestionSheet(); });
});

// ---------- Boot ----------
(async function boot() {
  const [content, schedule, updates, feed] = await Promise.all([
    getJSON('data/content.json', null), getJSON('data/schedule.json', { items: [] }), getJSON('data/updates.json', { items: [] }), getJSON('data/feed.json', { items: [] }),
  ]);
  if (!content) { app.innerHTML = '<div class="splash"><div><h1>STAY Connected</h1><p>Couldn’t load content. Check your connection and refresh.</p></div></div>'; return; }
  D = { content, schedule: schedule.items || [], updates: updates.items || [], feed: feed.items || [], feedUpdated: feed.updated };
  render();
})();
})();
