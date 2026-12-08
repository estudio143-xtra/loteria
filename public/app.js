'use strict';
/* Mis décimos · Lotería de Navidad — PWA sin dependencias */

const $app = document.getElementById('app');
const S = {
  user: null, meta: null, tab: 'list',
  year: 0, activeYear: 0, years: [], tickets: null, ticketsYear: 0,
  stats: null, statsTab: 'mine', cmp: { a: 0, b: 0, scope: 'mine' }, cmpData: null,
  login: { mode: 'login', email: '' }, add: null, filter: { q: '', chip: 'all' }, muni: {}, locks: 0,
};
const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ---------- Iconos (SVG de trazo) ---------- */
const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/>',
  keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M3 3l18 18"/><path d="M10.6 6.1A10 10 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.6 7.6C3.9 9.3 2 12 2 12s3.6 6 10 6c1.4 0 2.7-.3 3.8-.8"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  chevron: '<path d="M6 9l6 6 6-6"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8"/><path d="M12 8c-1.5-3.5-5-4-5-1.8C7 8 9.5 8 12 8zm0 0c1.5-3.5 5-4 5-1.8C17 8 14.5 8 12 8z"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.8c1.9.7 3 2.4 3 5.2"/>',
  pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0V4zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M9.5 17h5"/>',
  pencil: '<path d="M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19l-4 1zM14 7l3 3"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M4 20h16"/>',
  logout: '<path d="M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M16 8l4 4-4 4M20 12H9"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  shield: '<path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6l8-3z"/><path d="M9 12l2.2 2.2L15 10.5"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  cards: '<rect x="3" y="7" width="14" height="12" rx="2"/><path d="M7 4h12a2 2 0 0 1 2 2v9"/>',
  chart: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5"/>',
  wallet: '<path d="M4 7a2 2 0 0 1 2-2h11v4"/><path d="M4 7v10a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1H6a2 2 0 0 1-2-2z"/><circle cx="16.5" cy="14" r="1"/>',
  sparkles: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z"/>',
  alert: '<path d="M12 4l9 16H3L12 4zM12 10v4M12 17h.01"/>',
  clover: '<circle cx="9" cy="9" r="3.2"/><circle cx="15" cy="9" r="3.2"/><circle cx="9" cy="15" r="3.2"/><circle cx="15" cy="15" r="3.2"/><path d="M12 12l5 8"/>',
  hash: '<path d="M5 9h14M5 15h14M10 4L8 20M16 4l-2 16"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  trend: '<path d="M4 17l5-5 4 4 7-8M15 8h5v5"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
};
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[n] || ''}</svg>`;

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2800);
}

async function api(route, { method = 'GET', json, form } = {}) {
  const opts = { method, credentials: 'same-origin', headers: { 'X-Requested-With': 'fetch' } };
  if (json !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(json); }
  if (form) opts.body = form;
  let res;
  try { res = await fetch('api.php?r=' + route, opts); }
  catch { return { ok: false, error: 'Sin conexión. Revisa tu internet e inténtalo de nuevo.', offline: true }; }
  let data = null;
  try { data = await res.json(); } catch { data = { ok: false, error: 'Respuesta inesperada del servidor.' }; }
  if (res.status === 401 && S.user) { S.user = null; render(); }
  return data;
}

/* ---------- Elementos visuales ---------- */
function emptyArt() {
  return `<svg class="art" viewBox="0 0 160 110" aria-hidden="true"><g transform="rotate(-9 80 60)"><rect x="20" y="30" width="118" height="62" rx="8" fill="#e4dcfb"/><rect x="20" y="30" width="16" height="62" rx="8" fill="#5a2ee0"/></g>
    <g transform="rotate(5 80 60)"><rect x="24" y="20" width="118" height="62" rx="8" fill="#ffffff" stroke="#d9d0fa"/><rect x="24" y="20" width="16" height="62" rx="8" fill="#6d3df0"/>
    ${[0, 1, 2, 3, 4].map(i => `<rect x="${52 + i * 17}" y="40" width="13" height="20" rx="3" fill="#fff" stroke="#cfc3fa"/>`).join('')}</g>
    </svg>`;
}
const donut = (pct, label, color = 'var(--accent)') => `<div class="donut-w"><div class="donut" style="--p:${pct};--c:${color}"><b>${pct}%</b></div><span>${label}</span></div>`;

/* ---------- Hojas modales y selector propio ---------- */
function lock(on) { S.locks += on ? 1 : -1; document.documentElement.classList.toggle('lock', S.locks > 0); }
function openSheet(html) {
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<div class="in">${html}</div>`;
  d.addEventListener('close', () => { lock(false); d.remove(); });
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  document.body.appendChild(d); lock(true); d.showModal();
  return d;
}
function confirmSheet(title, text, ok = 'Borrar') {
  return new Promise(res => {
    const d = openSheet(`<h3>${esc(title)}</h3><p class="muted" style="margin:8px 0 18px">${esc(text)}</p>
      <div class="grid2"><button class="btn sec" id="no">Cancelar</button><button class="btn danger" id="yes">${esc(ok)}</button></div>`);
    let v = false;
    $('#yes', d).onclick = () => { v = true; d.close(); };
    $('#no', d).onclick = () => d.close();
    d.addEventListener('close', () => res(v));
  });
}
function pickerHtml(id, label, { value = '', text = '', placeholder = 'Selecciona', disabled = false } = {}) {
  return `<div class="fld"><label>${label}</label><button type="button" class="picker" id="${id}" data-value="${esc(value)}" aria-haspopup="listbox" aria-expanded="false" ${disabled ? 'disabled' : ''}>
    <span class="pv ${text ? '' : 'ph'}">${esc(text || placeholder)}</span>${ic('chevron')}</button></div>`;
}
function setPicker(btn, value, text, placeholder) {
  btn.dataset.value = value;
  const pv = $('.pv', btn); pv.textContent = text || placeholder; pv.classList.toggle('ph', !text);
}
function openPicker(btn, { title, options, onPick, clearLabel }) {
  btn.setAttribute('aria-expanded', 'true');
  const cur = btn.dataset.value;
  const opts = clearLabel ? [{ v: '', l: clearLabel }, ...options] : options;
  const d = document.createElement('dialog'); d.className = 'sheet';
  d.innerHTML = `<div class="sh"><h3>${esc(title)}</h3><button type="button" class="x" aria-label="Cerrar">${ic('x')}</button></div>
    ${opts.length > 10 ? `<div class="sb"><div class="field has-lead"><span class="lead">${ic('search')}</span><input type="search" placeholder="Buscar…" autocomplete="off" aria-label="Buscar"></div></div>` : ''}
    <div class="list" role="listbox"></div>`;
  const list = $('.list', d);
  const paint = q => {
    const nq = norm(q || '');
    const idx = opts.map((o, i) => i).filter(i => !nq || norm(opts[i].l).includes(nq));
    if (nq) idx.sort((a, b) => norm(opts[b].l).startsWith(nq) - norm(opts[a].l).startsWith(nq));
    list.innerHTML = idx.length ? idx.map(i => `<button type="button" class="opt ${opts[i].v === cur ? 'on' : ''}" role="option" aria-selected="${opts[i].v === cur}" data-i="${i}">${esc(opts[i].l)}${opts[i].v === cur ? ic('check') : ''}</button>`).join('') : '<div class="none">Sin resultados</div>';
  };
  list.onclick = e => { const b = e.target.closest('.opt'); if (!b) return; const o = opts[+b.dataset.i]; d.close(); onPick(o); };
  $('.x', d).onclick = () => d.close();
  const s = $('input[type=search]', d); if (s) s.oninput = () => paint(s.value);
  d.addEventListener('close', () => { btn.setAttribute('aria-expanded', 'false'); lock(false); d.remove(); btn.focus(); });
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  document.body.appendChild(d); lock(true); d.showModal(); paint('');
  const on = $('.opt.on', list); if (on) on.scrollIntoView({ block: 'center' });
  if (s && matchMedia('(min-width:900px)').matches) s.focus();
}

/* ---------- Sorteos y años ---------- */
function drawInfo(year = S.year) {
  const active = year === S.activeYear;
  const date = active ? S.meta.draw_date : `${year}-12-22`;
  const d = new Date(date + 'T09:00:00');
  const days = Math.ceil((d - new Date()) / 86400000);
  const dateTxt = d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  let big, text, ringBig, ringSmall = 'días';
  if (!active || days < 0) { big = 'Celebrado'; text = `Sorteo de Navidad ${year}`; ringBig = '✓'; ringSmall = ''; }
  else if (days > 1) { big = `${days} días`; text = 'para el Sorteo de Navidad'; ringBig = days; }
  else if (days === 1) { big = '¡Mañana!'; text = 'es el Sorteo de Navidad'; ringBig = 1; ringSmall = 'día'; }
  else { big = '¡Hoy!'; text = 'es el Sorteo de Navidad'; ringBig = 0; }
  const p = (!active || days < 0) ? 1 : Math.max(0, Math.min(1, 1 - Math.max(days, 0) / 30));
  return { days, date: dateTxt, big, text, ringBig, ringSmall, p };
}
const dotsFor = year => year === S.activeYear ? S.meta.draw_date.split('-').reverse().join(' · ') : `22 · 12 · ${year}`;
const yearOptions = () => (S.years.length ? S.years : [{ year: S.activeYear, n: 0 }]).map(y => ({ v: String(y.year), l: `${y.year}${y.n ? ` · ${y.n} ${y.n === 1 ? 'décimo' : 'décimos'}` : ''}` }));
function pickYear() {
  const btn = $('#yp'); if (!btn) return;
  openPicker(btn, { title: 'Sorteo', options: yearOptions(), onPick: o => { S.year = +o.v; S.tickets = null; S.stats = null; render(); } });
}

/* ---------- Réplica de décimo ---------- */
function decimoHtml(t, o = {}) {
  const num = t.number || '';
  const year = t.draw_year || S.activeYear;
  const digits = [0, 1, 2, 3, 4].map(i => `<span class="dg ${num[i] ? '' : 'e'}">${num[i] || '·'}</span>`).join('');
  const amt = (t.amount !== '' && t.amount != null && !isNaN(+t.amount) && +t.amount > 0) ? +t.amount : null;
  const tags = [], tg = (icon, txt, cls = '') => tags.push(`<span class="d-tag ${cls}" title="${esc(txt)}">${ic(icon)}<em>${esc(txt)}</em></span>`);
  if (t.verified) tg('check', 'Verificado', 'ok');
  if (t.bought_by) tg('wallet', 'Compra: ' + t.bought_by);
  if (t.held_by) tg('user', 'Lo tiene ' + t.held_by);
  if (t.gift_from) tg('gift', 'Regalo de ' + t.gift_from);
  if (t.shared_with && amt !== null && amt < 20) tg('users', 'Con ' + t.shared_with);
  const where = [t.bought_at, t.locality, t.province_name].filter(Boolean).join(' · ');
  if (where) tg('pin', where);
  const pz = S.prizeMap && S.prizeMap[t.id], won = pz && pz.state === 'won';
  const attrs = o.static ? '' : `tabindex="0" role="button" data-id="${t.id}" aria-label="Décimo ${esc(num)}"`;
  return `<article class="decimo ${o.lg ? 'lg' : ''} ${o.static ? 'static' : ''} ${won ? 'won' : ''}" ${attrs}>
    ${won ? `<div class="d-win">${ic('trophy')}¡Premio! ${eur.format(pz.prize)}${pz.provisional ? ' · provisional' : ''}</div>` : ''}
    <div class="d-stub"><span>Décimo · Navidad ${esc(year)}</span></div>
    <div class="d-body">
      <div class="d-head"><span class="d-kicker" title="${esc(t.notes || 'Sorteo Extraordinario de Navidad')}">${esc(t.notes || 'Sorteo Extraordinario de Navidad')}</span><span class="d-date">${dotsFor(year)}</span></div>
      <div class="d-num" aria-label="Número ${esc(num)}">${digits}</div>
      <div class="d-meta"><div><small>Serie</small><b>${esc(t.series || '—')}</b></div><div><small>Fracción</small><b>${esc(t.fraction || '—')}</b></div>${amt !== null ? `<div class="d-stamp"><small>Juego</small><b>${eur.format(amt)}</b></div>` : ''}</div>
      <div class="d-tags">${tags.join('')}</div>
    </div></article>`;
}

/* ---------- Estructura común ---------- */
const PINCH = `<defs>
    <radialGradient id="wd" cx=".32" cy=".28" r=".95"><stop offset="0" stop-color="#f0cf9a"/><stop offset=".5" stop-color="#cf9a5a"/><stop offset="1" stop-color="#8f5a2a"/></radialGradient></defs>
    <circle cx="89" cy="30" r="14.5" fill="url(#wd)"/>
    <path d="M78 24c6-4 14-3 19 2M77.5 31c8-3 16-2 22 2M79 38c6-2 12-1 17 2" fill="none" stroke="#8f5a2a" stroke-width=".9" stroke-linecap="round" opacity=".55"/>
    <ellipse cx="83" cy="23.5" rx="4.5" ry="2.6" fill="#fff" opacity=".4" transform="rotate(-30 83 23.5)"/>
    <path d="M-8 6C26 4 54 12 75.5 23.5" fill="none" stroke="#d99a6b" stroke-width="11.5" stroke-linecap="round"/>
    <path d="M-8 6C26 4 54 12 75.5 23.5" fill="none" stroke="#f4c9a4" stroke-width="9.5" stroke-linecap="round"/>
    <path d="M-8 54C26 56 54 48 75.5 36.5" fill="none" stroke="#d99a6b" stroke-width="11.5" stroke-linecap="round"/>
    <path d="M-8 54C26 56 54 48 75.5 36.5" fill="none" stroke="#f4c9a4" stroke-width="9.5" stroke-linecap="round"/>
    <ellipse cx="70" cy="21.2" rx="3.4" ry="2" fill="#fbe4d0" transform="rotate(26 70 21.2)"/>`;
function logoSvg() {
  return `<svg class="logo-svg" viewBox="0 0 108 60" role="img" aria-label="Mis décimos">${PINCH}</svg>`;
}
const NAV = [['list', 'cards', 'Mis décimos'], ['stats', 'chart', 'Estadísticas'], ['account', 'user', 'Cuenta']];
function shell(title, sub, inner, { year = false } = {}) {
  const initial = (S.user?.email || '?')[0].toUpperCase();
  const pill = year ? `<button class="yearpill" id="yp" data-value="${S.year}" aria-haspopup="listbox" aria-expanded="false" aria-label="Cambiar de año">${ic('calendar')}${S.year}${ic('chevron')}</button>` : '';
  $app.innerHTML = `<div class="layout">
    <aside class="side">
      <div class="brand"><img class="brand-logo" src="icons/logo-uncut.svg" alt="Uncut Makers"></div>
      <button class="btn" data-tab="add" style="margin-bottom:10px">${ic('plus')} Añadir décimo</button>
      ${NAV.map(([k, i, l]) => `<button class="navbtn ${S.tab === k ? 'on' : ''}" data-tab="${k}">${ic(i)}${l}</button>`).join('')}
      <div class="grow"></div><div class="who">${esc(S.user?.email || '')}</div>
    </aside>
    <div class="main">
      <header class="page-head"><div><img class="head-logo" src="icons/logo-uncut.svg" alt="Uncut Makers"><h1>${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>
        <div class="acts-r">${pill}<button class="avatar" data-tab="account" aria-label="Cuenta">${esc(initial)}</button></div></header>
      <main class="content">${inner}</main>
    </div>
    <nav class="tabbar" aria-label="Navegación">
      <button class="tab ${S.tab === 'list' ? 'on' : ''}" data-tab="list">${ic('cards')}Décimos</button>
      <button class="fab" data-tab="add" aria-label="Añadir décimo">${ic('plus')}</button>
      <button class="tab ${S.tab === 'stats' ? 'on' : ''}" data-tab="stats">${ic('chart')}Estadísticas</button>
    </nav></div>`;
  $$('[data-tab]').forEach(b => b.onclick = () => go(b.dataset.tab));
  if (year) $('#yp').onclick = pickYear;
  window.scrollTo(0, 0);
  const sc = $('.content'); if (sc) sc.scrollTop = 0;
  countUp($app);
  if (S.scrollTo) { const el = document.getElementById(S.scrollTo); if (el) { S.scrollTo = null; setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120); } }
}
function countUp(root = document) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  $$('.kpi .v', root).forEach(el => {
    const txt = el.textContent, m = txt.match(/[\d.,]+/);
    if (!m) return;
    const dec = (m[0].split(',')[1] || '').length, target = parseFloat(m[0].replace(/\./g, '').replace(',', '.'));
    if (!isFinite(target) || target === 0) return;
    const t0 = performance.now(), dur = 900;
    const f = n => n.toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const tick = now => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = txt.replace(m[0], f(target * e));
      if (k < 1) requestAnimationFrame(tick); else el.textContent = txt;
    };
    requestAnimationFrame(tick);
  });
}
function pushTab(tab) { if (history.state?.tab !== tab) history.pushState({ tab }, '', '#' + tab); }
window.addEventListener('popstate', e => {
  if (!S.user || !e.state?.tab || e.state.tab === S.tab) return;
  S.tab = e.state.tab;
  if (S.tab === 'add' && !S.add) S.add = { step: 'choose' };
  render();
});
function go(tab) {
  if (tab !== S.tab) pushTab(tab);
  S.tab = tab;
  if (tab === 'add') { S.add = { step: 'choose' }; if (S.year !== S.activeYear) { S.year = S.activeYear; S.tickets = null; S.stats = null; } }
  render();
}
function render() {
  if (!S.meta) { $app.innerHTML = '<div class="spin"></div>'; return; }
  if (!S.user) return viewLogin();
  ({ list: viewList, add: viewAdd, stats: viewStats, account: viewAccount }[S.tab] || viewList)();
}

function wirePw(root) {
  $$('.field input[type=password]', root).forEach(inp => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'trail'; b.setAttribute('aria-label', 'Mostrar contraseña'); b.innerHTML = ic('eye');
    b.onclick = () => { const show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; b.innerHTML = ic(show ? 'eyeoff' : 'eye'); b.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña'); };
    inp.parentElement.appendChild(b);
  });
}
const pwField = (id, label, auto, ph = '') => `<div class="fld"><label for="${id}">${label}</label>
  <div class="field has-lead has-trail"><span class="lead">${ic('lock')}</span><input id="${id}" type="password" autocomplete="${auto}" maxlength="72" placeholder="${ph}"></div></div>`;

/* ---------- Acceso ---------- */
const authHero = () => `<section class="auth-hero">
      <div class="lg"><span class="logo-chip"><img src="icons/logo-uncut.svg" alt="Uncut Makers"></span></div>
      <h1>Tus décimos de Navidad, siempre a mano</h1>
      <p>Guárdalos con una foto o a mano, descubre curiosidades de tus números y compara tu jugada año tras año.</p>
      ${decimoHtml({ number: '22122', series: '012', fraction: '3', amount: 5, draw_year: S.activeYear }, { static: true })}
    </section>`;

/* Recuperar contraseña: pedir enlace y crear una contraseña nueva */
function viewRecover() {
  const L = S.login, reset = L.mode === 'reset';
  $app.innerHTML = `<div class="auth">${authHero()}<section class="auth-panel"><div class="card">
    <h2>${reset ? 'Crea una contraseña nueva' : 'Recuperar contraseña'}</h2>
    <p class="muted" style="margin:0">${reset ? 'Elige una contraseña de al menos 8 caracteres.' : 'Escribe tu correo y te enviaremos un enlace para crear una contraseña nueva.'}</p>
    <form id="f" novalidate>
      ${reset ? pwField('pw', 'Contraseña nueva', 'new-password') : `<div class="fld"><label for="email">Correo electrónico</label>
        <div class="field has-lead"><span class="lead">${ic('mail')}</span><input id="email" type="email" inputmode="email" autocomplete="email" value="${esc(L.email)}" placeholder="tucorreo@ejemplo.com"></div></div>`}
      <div class="err" id="err" role="alert"></div><div class="notice ok hidden" id="okmsg">${ic('check')}<span></span></div>
      <button class="btn" id="go">${reset ? 'Guardar y entrar' : 'Enviar enlace'}</button>
    </form>
    <p class="center" style="margin:10px 0 0"><button class="linkbtn" id="back" type="button">Volver a entrar</button></p>
  </div></section></div>`;
  wirePw($app);
  const err = m => $('#err').textContent = m;
  $('#back').onclick = () => { S.login = { mode: 'login', email: '' }; history.replaceState(null, '', location.pathname + location.search); render(); };
  $('#f').onsubmit = async e => {
    e.preventDefault(); err(''); $('#go').disabled = true;
    if (reset) {
      const password = $('#pw').value;
      if (password.length < 8) { err('La contraseña debe tener al menos 8 caracteres.'); $('#go').disabled = false; return; }
      const r = await api('auth/reset', { method: 'POST', json: { token: L.token, password } });
      if (!r.ok) { err(r.error); $('#go').disabled = false; return; }
      history.replaceState(null, '', location.pathname + location.search);
      S.user = { email: r.email }; S.login = { mode: 'login', email: '' }; S.tab = 'list'; history.replaceState({ tab: 'list' }, '', '#list'); S.year = S.activeYear; S.tickets = null; S.stats = null;
      await loadTickets(S.year); render(); toast('Contraseña cambiada'); return;
    }
    const email = $('#email').value.trim();
    if (!email) { err('Introduce tu correo.'); $('#go').disabled = false; return; }
    const r = await api('auth/forgot', { method: 'POST', json: { email } });
    if (!r.ok) { err(r.error); $('#go').disabled = false; return; }
    const m = $('#okmsg'); $('span', m).textContent = r.message; m.classList.remove('hidden');
  };
}

function viewLogin() {
  if (S.login.mode === 'forgot' || S.login.mode === 'reset') return viewRecover();
  const L = S.login, reg = L.mode === 'register';
  $app.innerHTML = `<div class="auth">
    ${authHero()}
    <section class="auth-panel">
      <div class="seg"><button data-m="login" class="${reg ? '' : 'on'}">Entrar</button><button data-m="register" class="${reg ? 'on' : ''}">Crear cuenta</button></div>
      <div class="card">
        <h2>${reg ? 'Crea tu cuenta' : 'Bienvenido de nuevo'}</h2>
        <p class="muted" style="margin:0">${reg ? 'Solo necesitas un correo y una contraseña.' : 'Entra con tu correo y contraseña.'}</p>
        <form id="f" novalidate>
          <div class="fld"><label for="email">Correo electrónico</label>
            <div class="field has-lead"><span class="lead">${ic('mail')}</span><input id="email" type="email" inputmode="email" autocomplete="email" value="${esc(L.email)}" placeholder="tucorreo@ejemplo.com"></div></div>
          ${pwField('pw', reg ? 'Contraseña <small>(mínimo 8 caracteres)</small>' : 'Contraseña', reg ? 'new-password' : 'current-password')}
          ${reg ? `<label class="check"><input type="checkbox" id="consent">
            <span>Soy mayor de 18 años y acepto la <a href="privacidad.html" target="_blank" rel="noopener">política de privacidad</a> y el <a href="aviso-legal.html" target="_blank" rel="noopener">aviso legal</a>.</span></label>
            <div class="notice">${ic('info')}<span>Si olvidas la contraseña, podrás crear una nueva con un enlace que te enviaremos al correo.</span></div>` : ''}
          <div class="err" id="err" role="alert"></div>
          <button class="btn" id="go">${reg ? 'Crear cuenta' : 'Entrar'}</button>
        </form>
        ${reg ? '' : '<p class="center" style="margin:6px 0 0"><button class="linkbtn" id="forgot" type="button">¿Has olvidado la contraseña?</button></p>'}
      </div>
      <p class="legal"><a href="privacidad.html">Privacidad</a> · <a href="aviso-legal.html">Aviso legal</a></p>
    </section></div>`;
  wirePw($app);
  const err = m => $('#err').textContent = m;
  $$('[data-m]').forEach(b => b.onclick = () => { S.login = { mode: b.dataset.m, email: $('#email').value.trim() }; render(); });
  if ($('#forgot')) $('#forgot').onclick = () => { S.login = { mode: 'forgot', email: $('#email').value.trim() }; render(); };
  $('#f').onsubmit = async e => {
    e.preventDefault(); err('');
    const email = $('#email').value.trim(), password = $('#pw').value;
    if (!email || !password) return err('Introduce tu correo y tu contraseña.');
    if (reg && password.length < 8) return err('La contraseña debe tener al menos 8 caracteres.');
    if (reg && !$('#consent').checked) return err('Debes aceptar la política de privacidad para continuar.');
    $('#go').disabled = true;
    const r = await api(reg ? 'auth/register' : 'auth/login', { method: 'POST', json: { email, password, consent: reg ? true : undefined } });
    if (!r.ok) { err(r.error); $('#go').disabled = false; return; }
    S.user = { email: r.email }; S.login = { mode: 'login', email: '' }; S.tab = 'list'; history.replaceState({ tab: 'list' }, '', '#list'); S.year = S.activeYear; S.tickets = null; S.stats = null;
    await loadTickets(S.year); render();
  };
}

/* ---------- Mis décimos ---------- */
async function loadTickets(year = S.year) {
  const r = await api('tickets&year=' + year);
  if (r.ok) { S.tickets = r.items; S.ticketsYear = r.year; S.years = r.years; S.activeYear = r.active_year; }
  else { S.tickets = []; S.ticketsYear = year; }
}
const kpi = (icon, label, value, foot = '', color = 'g', act = '') => `<div class="card kpi ${color}${act ? ' linky' : ''}"${act ? ` data-kgo="${act}" role="button" tabindex="0"` : ''}><div class="ico">${ic(icon)}</div><div class="lb">${label}</div><div class="v">${value}</div>${foot ? `<div class="ft">${foot}</div>` : ''}</div>`;

async function viewList() {
  if (S.tickets === null || S.ticketsYear !== S.year) {
    shell('Mis décimos', '', '<div class="stack"><div class="skel"></div><div class="skel"></div></div>', { year: true });
    await loadTickets(S.year);
  }
  const T = S.tickets, di = drawInfo(), isActive = S.year === S.activeYear;
  const total = T.reduce((a, t) => a + t.amount, 0);
  const ends = new Set(T.map(t => t.number.slice(-1))).size;
  const gifts = T.filter(t => t.gift_from).length;
  const others = S.years.filter(y => y.year < S.activeYear && y.n > 0 && y.year !== S.year);
  const canImport = isActive && S.years.some(y => y.year < S.activeYear && y.n > 0);
  const C = 276.46;
  const body = T.length ? `
    <div class="toolbar"><h2>Tu colección</h2>
      ${canImport ? `<button class="btn sec sm" id="imp">${ic('copy')} Importar de otro año</button>` : ''}</div>
    <div class="filters"><div class="chips" id="chips">${[['all', 'Todos'], ['gift', 'Regalados'], ['shared', 'Compartidos'], ['photo', 'Con foto']].map(([k, l]) => `<button class="chip ${S.filter.chip === k ? 'on' : ''}" data-c="${k}">${l}</button>`).join('')}</div>
      <div class="field has-lead search"><span class="lead">${ic('search')}</span><input id="q" type="search" inputmode="numeric" placeholder="Buscar número…" value="${esc(S.filter.q)}" aria-label="Buscar número"></div></div>
    <div class="decimos" id="grid" style="margin-top:18px"></div>` : `
    <div class="card empty" style="margin-top:14px">${emptyArt()}<b>${isActive ? 'Tu lista de ' + S.year + ' está vacía' : 'No hay décimos en ' + S.year}</b>
      <p>${isActive ? 'Añade tu primer décimo con la cámara o escribiendo el número.' : 'Aquí no guardaste ningún décimo.'}</p>
      ${isActive ? `<div class="grid2" style="max-width:420px;margin:0 auto"><button class="btn sm" data-tab="add">${ic('plus')} Añadir décimo</button>
        ${canImport ? `<button class="btn sec sm" id="imp">${ic('copy')} Importar de otro año</button>` : ''}</div>` : ''}</div>`;
  shell('Mis décimos', isActive ? 'Sorteo de Navidad ' + S.year : 'Lista de ' + S.year, `
    <div id="prizeBox"></div>
    ${isActive ? '' : `<div class="banner"><span>Estás viendo la lista de ${S.year}. Los años anteriores solo se pueden consultar o borrar.</span><button class="btn sm green" id="back">Ir a ${S.activeYear}</button></div>`}
    <div class="bento">
      <section class="card hero span2"><div><span class="pill">${ic('calendar')} ${esc(di.date)}</span><h2>${esc(di.big)}</h2><p>${esc(di.text)}</p></div>
        <div class="ring" aria-hidden="true"><svg viewBox="0 0 100 100"><circle class="tr" cx="50" cy="50" r="44" fill="none" stroke-width="9"/><circle class="pg" cx="50" cy="50" r="44" fill="none" stroke-width="9" stroke-dasharray="${C}" stroke-dashoffset="${(C * (1 - di.p)).toFixed(1)}"/></svg>
        <div class="in"><div><b>${di.ringBig}</b><br><small>${di.ringSmall}</small></div></div></div></section>
      ${kpi('cards', 'Décimos', T.length, '', 'g', T.length ? 'list' : '')}${kpi('wallet', 'Jugado', eur.format(total), '', 'y')}
      ${kpi('hash', 'Terminaciones', ends, '', 'b', T.length ? 'ends' : '')}${kpi('gift', 'Regalados', gifts, '', 'r', gifts ? 'gifts' : '')}
    </div>${body}`, { year: true });
  $$('[data-tab="add"]', $('.content')).forEach(b => b.onclick = () => go('add'));
  if ($('#back')) $('#back').onclick = () => { S.year = S.activeYear; S.tickets = null; S.stats = null; render(); };
  if ($('#imp')) $('#imp').onclick = openImport;
  clearTimeout(S.pzT); S.repaint = null; checkPrizes();
  $$('[data-kgo]').forEach(k => {
    const run = () => {
      const a = k.dataset.kgo;
      if (a === 'ends') { S.statsTab = 'mine'; S.scrollTo = 'card-endings'; return go('stats'); }
      S.filter.q = ''; S.filter.chip = a === 'gifts' ? 'gift' : 'all';
      if (a === 'gifts') { S.scrollTo = 'grid'; return viewList(); }
      $$('#chips .chip').forEach(c => c.classList.toggle('on', c.dataset.c === 'all')); $('#q').value = '';
      if (S.repaint) S.repaint();
      $('#grid').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    k.onclick = run; k.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); run(); } };
  });
  if (T.length) {
    const paint = () => {
      const q = S.filter.q.replace(/\D/g, '');
      const list = T.filter(t => (!q || t.number.includes(q)) && ({ all: true, gift: !!t.gift_from, shared: t.amount < 20, photo: !!t.photo_id }[S.filter.chip]));
      $('#grid').innerHTML = list.length ? list.map(t => decimoHtml(t)).join('') : `<div class="card empty" style="grid-column:1/-1"><b>Sin resultados</b><p>Prueba con otro filtro.</p></div>`;
    };
    paint(); S.repaint = paint;
    $('#q').oninput = e => { S.filter.q = e.target.value; paint(); };
    $('#chips').onclick = e => { const b = e.target.closest('.chip'); if (!b) return; S.filter.chip = b.dataset.c; $$('#chips .chip').forEach(c => c.classList.toggle('on', c === b)); paint(); };
    $('#grid').onclick = e => { const d = e.target.closest('.decimo'); if (d) openTicket(+d.dataset.id); };
    $('#grid').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { const d = e.target.closest('.decimo'); if (d) { e.preventDefault(); openTicket(+d.dataset.id); } } };
  }
}

/* ---------- Comprobación de premios (el día del sorteo y los 45 días siguientes) ---------- */
async function checkPrizes() {
  const box = $('#prizeBox'); if (!box || S.tab !== 'list') return;
  const r = await api('prizes');
  if (!r.ok || !r.open || r.year !== S.year || !$('#prizeBox')) return;
  S.prizes = r; S.prizeMap = Object.fromEntries(r.items.map(i => [i.id, i]));
  if (S.repaint) S.repaint();
  const hm = new Date(r.checked_at * 1000).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const prov = r.items.some(i => i.state === 'won' && i.provisional);
  let html;
  if (!r.items.length) html = '';
  else if (r.won) html = `<div class="card prize win"><div class="tr">${ic('trophy')}</div><div><h2>¡Te ha tocado!</h2><div class="amt">${eur.format(r.total)}</div>
      <div class="pl">${r.items.filter(i => i.state === 'won').map(i => `<span><b>${esc(i.number.slice(0, 2) + ' ' + i.number.slice(2))}</b> · ${eur.format(i.prize)}</span>`).join('')}</div>
      <p>${prov ? 'Resultado provisional hasta que se confirme la lista oficial. ' : ''}Para cobrar necesitas el décimo original.</p></div></div>`;
  else if (r.final) html = `<div class="card prize"><div class="tr">${ic('clover')}</div><div><h2>Sin premio esta vez</h2><p>Ninguno de tus ${r.items.length} décimos ha sido premiado. ¡Suerte el año que viene!</p></div></div>`;
  else html = `<div class="card prize"><div class="tr live">${ic('sparkles')}</div><div><h2>Comprobando tus décimos…</h2><p>El sorteo está en marcha o se están publicando los resultados. Se actualiza solo cada minuto · última comprobación ${hm}.</p></div></div>`;
  $('#prizeBox').innerHTML = html;
  clearTimeout(S.pzT);
  if (!r.final) S.pzT = setTimeout(checkPrizes, 60000);
}

/* ---------- Importar la lista de otro año ---------- */
async function openImport() {
  const srcYears = S.years.filter(y => y.year < S.activeYear && y.n > 0);
  if (!srcYears.length) return toast('No tienes décimos de años anteriores.');
  let from = srcYears[0].year, items = [];
  const d = openSheet(`
    <div class="row-between" style="margin-bottom:6px"><h3>Importar a la lista de ${S.activeYear}</h3><button class="x" id="x" aria-label="Cerrar">${ic('x')}</button></div>
    <p class="muted" style="margin:0 0 12px">Elige de qué año y qué décimos copiar. Se copian número, nombre, importe, con quién lo compartes y dónde lo compraste. <b>La serie y la fracción cambian cada año</b>, así que no se copian; tampoco la foto.</p>
    <div class="chips" id="yc" style="margin-bottom:12px">${srcYears.map(y => `<button class="chip ${y.year === from ? 'on' : ''}" data-y="${y.year}">${y.year} · ${y.n}</button>`).join('')}</div>
    <label class="check" style="margin:6px 0 10px"><input type="checkbox" id="all" checked><span><b>Seleccionar todos</b></span></label>
    <div id="il" style="max-height:38dvh;overflow:auto"><div class="spin"></div></div>
    <div class="err" id="err" role="alert"></div>
    <button class="btn" id="go">${ic('copy')} Importar</button>`);
  const upd = () => { const n = $$('#il input:checked', d).length; $('#go', d).innerHTML = `${ic('copy')} Importar ${n} ${n === 1 ? 'décimo' : 'décimos'}`; $('#go', d).disabled = !n; $('#all', d).checked = n === items.length && n > 0; };
  const load = async () => {
    $('#il', d).innerHTML = '<div class="spin"></div>';
    const r = await api('tickets&year=' + from);
    items = r.ok ? r.items : [];
    $('#il', d).innerHTML = items.map(t => {
      const where = [t.locality, t.province_name].filter(Boolean).join(' · ') || t.bought_at || '';
      return `<label class="imp"><input type="checkbox" value="${t.id}" checked><span class="n">${esc(t.number.slice(0, 2) + ' ' + t.number.slice(2))}</span><span class="m"><b>${eur.format(t.amount)}</b>${esc(where)}</span></label>`;
    }).join('') || '<p class="muted">No hay décimos.</p>';
    upd();
  };
  $('#x', d).onclick = () => d.close();
  $('#yc', d).onclick = e => { const b = e.target.closest('.chip'); if (!b) return; from = +b.dataset.y; $$('#yc .chip', d).forEach(c => c.classList.toggle('on', c === b)); load(); };
  $('#il', d).onchange = upd;
  $('#all', d).onchange = e => { $$('#il input', d).forEach(i => i.checked = e.target.checked); upd(); };
  $('#go', d).onclick = async () => {
    $('#go', d).disabled = true; $('#err', d).textContent = '';
    const ids = $$('#il input:checked', d).map(i => +i.value);
    const r = await api('tickets/import', { method: 'POST', json: { from_year: from, ids } });
    if (!r.ok) { $('#err', d).textContent = r.error; $('#go', d).disabled = false; return; }
    d.close(); S.year = S.activeYear; S.tickets = null; S.stats = null;
    toast(`Importados ${r.imported} ${r.imported === 1 ? 'décimo' : 'décimos'}${r.skipped ? ` (${r.skipped} ya estaban)` : ''}`);
    render();
  };
  load();
}

async function openTicket(id) {
  const t = S.tickets.find(x => x.id === id);
  if (!t) return;
  const where = [t.bought_at, t.locality, t.province_name].filter(Boolean).join(' · ');
  const d = openSheet(`
    <div class="row-between" style="margin-bottom:14px"><h3>Detalle del décimo</h3><button class="x" id="x" aria-label="Cerrar">${ic('x')}</button></div>
    ${t.photo_id ? `<img class="thumb" alt="Foto del décimo" src="api.php?r=photo&id=${t.photo_id}">` : ''}
    ${decimoHtml(t, { lg: true, static: true })}
    <div class="info">
      <div>${ic('wallet')}<span>Juegas <b>${eur.format(t.amount)}</b>${t.shared_with ? ' · compartido con ' + esc(t.shared_with) : ''}</span></div>
      ${t.bought_by ? `<div>${ic('wallet')}<span>Comprado por ${esc(t.bought_by)}</span></div>` : ''}
      ${t.held_by ? `<div>${ic('user')}<span>Lo tiene ${esc(t.held_by)}</span></div>` : ''}
      ${t.gift_from ? `<div>${ic('gift')}<span>Regalo de ${esc(t.gift_from)}</span></div>` : ''}
      ${where ? `<div>${ic('pin')}<span>${esc(where)}</span></div>` : ''}
      <div>${ic('calendar')}<span>Guardado el ${new Date(t.created_at).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}${t.method === 'import' ? ' · importado de otro año' : ''}</span></div>
    </div>
    <h3 style="font-size:1rem;margin-top:6px">Curiosidades del número</h3>
    <div id="ins"><div class="spin"></div></div>
    <p class="muted center" style="font-size:.78rem">Réplica ilustrativa y no oficial. El único documento válido es tu décimo original.</p>
    <div class="grid2" style="margin-top:14px"><button class="btn" id="edit">${ic('pencil')} Editar</button><button class="btn danger" id="del">${ic('trash')} Borrar</button></div>`);
  $('#x', d).onclick = () => d.close();
  $('#edit', d).onclick = () => {
    d.close();
    S.add = { step: 'form', editId: t.id, editYear: t.draw_year, manual: true, preview: t.photo_id ? 'api.php?r=photo&id=' + t.photo_id : null,
      data: { number: t.number, series: t.series, fraction: t.fraction, amount: t.amount, shared_with: t.shared_with, gift_from: t.gift_from, bought_by: t.bought_by, held_by: t.held_by,
        bought_at: t.bought_at, province: t.province, locality: t.locality, notes: t.notes } };
    pushTab('add'); S.tab = 'add'; render();
  };
  $('#del', d).onclick = async () => {
    if (!await confirmSheet('¿Borrar este décimo?', 'Se eliminará del listado y de las estadísticas. No se puede deshacer.')) return;
    const r = await api('tickets/delete', { method: 'POST', json: { id } });
    if (r.ok) { d.close(); S.tickets = null; S.stats = null; toast('Décimo borrado'); render(); } else toast(r.error);
  };
  const r = await api('insights&number=' + t.number);
  const box = $('#ins', d); if (box) box.innerHTML = r.ok ? insightsHtml(r.insights) : `<p class="err">${esc(r.error)}</p>`;
}

function insightsHtml(ins) {
  const note = ins.history_loaded ? '' : '<p class="muted" style="font-size:.82rem">El histórico de premios aún no está cargado: solo se muestran curiosidades del propio número.</p>';
  return ins.items.map(i => `<div class="ins ${esc(i.kind)}"><div class="e">${i.icon}</div><div class="t">${esc(i.text)}</div></div>`).join('') + note;
}

/* ---------- Añadir ---------- */
function viewAdd() {
  const A = S.add || (S.add = { step: 'choose' });
  if (!A.editId && !S.meta.entries_open) return shell('Añadir décimo', '', `<div class="card"><h2>Plazo cerrado</h2><p>Ya no se pueden añadir décimos a este sorteo.</p></div>`);
  ({ choose: addChoose, scanning: addScanning, rejected: addRejected, form: addForm, done: addDone }[A.step] || addChoose)();
}

function addChoose() {
  shell('Añadir décimo', `Lista de ${S.activeYear} · elige cómo registrarlo`, `
    <div class="acts">
      <button class="act main" id="cam"><div class="ic">${ic('camera')}</div><div><b>Hacer una foto</b><span class="d">Lee el número y la serie automáticamente</span></div></button>
      <button class="act" id="up"><div class="ic">${ic('image')}</div><div><b>Subir una imagen</b><span class="d">Desde tu galería o un archivo</span></div></button>
      <button class="act" id="man"><div class="ic">${ic('keyboard')}</div><div><b>Escribir el número</b><span class="d">Serie y fracción son opcionales</span></div></button>
    </div>
    <input type="file" id="fcam" accept="image/*" capture="environment" class="hidden">
    <input type="file" id="fup" accept="image/*" class="hidden">
    <p class="muted center" style="margin-top:22px">Solo décimos del Sorteo Extraordinario de Navidad del ${esc(new Date(S.meta.draw_date + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }))}.</p>`);
  $('#cam').onclick = () => $('#fcam').click();
  $('#up').onclick = () => $('#fup').click();
  $('#man').onclick = () => { S.add = { step: 'form', data: {}, manual: true }; render(); };
  $('#fcam').onchange = $('#fup').onchange = e => { if (e.target.files[0]) startScan(e.target.files[0]); };
}

async function shrink(file, max = 1600) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
    return { blob, preview: URL.createObjectURL(blob) };
  } finally { URL.revokeObjectURL(url); }
}

/* ---------- Lectura local con Tesseract (en el navegador, sin coste de API) ---------- */
let tessWorker = null, tessCb = null;
function loadScript(src) {
  return new Promise((res, rej) => { const el = document.createElement('script'); el.src = src; el.onload = res; el.onerror = () => rej(new Error('script')); document.head.appendChild(el); });
}
async function getTess(onProgress) {
  tessCb = onProgress;
  if (tessWorker) return tessWorker;
  if (!window.Tesseract) await loadScript('vendor/tesseract/tesseract.min.js');
  const w = await Tesseract.createWorker('eng', 1, {
    workerPath: 'vendor/tesseract/worker.min.js', corePath: 'vendor/tesseract/core', langPath: 'vendor/tesseract/lang', gzip: true, workerBlobURL: false,
    logger: m => { if (tessCb && m.status === 'recognizing text') tessCb(Math.round(m.progress * 100)); },
  });
  tessWorker = w; return w;
}
async function prepImage(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(2.5, 2200 / Math.max(img.width, img.height));
    const mk = (filter) => { const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const x = c.getContext('2d', { willReadFrequently: true }); x.filter = filter; x.drawImage(img, 0, 0, c.width, c.height); return c; };
    const gray = mk('grayscale(1) contrast(1.5)');
    // binarización con umbral de Otsu
    const bin = mk('grayscale(1)'); const bx = bin.getContext('2d', { willReadFrequently: true });
    const id = bx.getImageData(0, 0, bin.width, bin.height), d = id.data, hist = new Array(256).fill(0);
    for (let n = 0; n < d.length; n += 4) hist[d[n]]++;
    const tot = d.length / 4; let sum = 0; for (let t = 0; t < 256; t++) sum += t * hist[t];
    let sB = 0, wB = 0, best = 0, th = 128;
    for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = tot - wB; if (!wF) break; sB += t * hist[t];
      const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF); if (v > best) { best = v; th = t; } }
    for (let n = 0; n < d.length; n += 4) { const v = d[n] > th ? 255 : 0; d[n] = d[n + 1] = d[n + 2] = v; }
    bx.putImageData(id, 0, 0);
    return { gray, bin };
  } finally { URL.revokeObjectURL(url); }
}
function parseDecimo(text) {
  const T = String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[|]/g, '1');
  const out = { number: null, series: null, fraction: null, lottery: 'ilegible', date: null };
  if (/NAVIDAD/.test(T)) out.lottery = 'navidad';
  else if (/NINO|EL NINO/.test(T)) out.lottery = 'nino';
  else if (/JUEVES|SABADO|LOTERIA NACIONAL.*(JUEVES|SABADO)/.test(T)) out.lottery = 'otro';
  let m = T.match(/(\d{1,2})\s*(?:DE\s+)?(ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SEPTIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE)\s*(?:DE\s+)?(\d{4})/);
  if (m) {
    const mm = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'].indexOf(m[2]) + 1;
    out.date = `${m[3]}-${String(mm).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  } else if ((m = T.match(/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})\b/))) {
    const y = m[3].length === 2 ? '20' + m[3] : m[3];
    out.date = `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  const near = T.match(/N[UO]?MERO\D{0,6}(\d{2}\s?\d{3})(?!\d)/);
  if (near) out.number = near[1].replace(/\s/g, '');
  m = T.match(/(\d{1,3})\s*[ªA°º]\s*SERIE/) || T.match(/SERIE\D{0,3}(\d{2,3})(?!\d)/); if (m) out.series = String(+m[1]);
  m = T.match(/(\d{1,2})\s*[ªA°º]\s*FRACCI[O0]N/) || T.match(/FRACCI[O0]N\D{0,3}(\d{1,2})(?!\d)/); if (m && +m[1] >= 1 && +m[1] <= 10) out.fraction = String(+m[1]);
  return out;
}
function validateLocal(r) {
  const draw = S.meta.draw_date, y = S.meta.draw_year;
  if (['nino', 'otro'].includes(r.lottery)) return { status: 'rejected', message: 'Este décimo no parece del Sorteo Extraordinario de Navidad.' };
  if (r.date && r.date !== draw) return { status: 'rejected', message: `La fecha del décimo (${r.date.split('-').reverse().join('/')}) no es la del sorteo de Navidad de ${y} (${draw.split('-').reverse().join('/')}).` };
  if (r.lottery === 'navidad' && r.date === draw && r.number) return { status: 'ok', message: null };
  return { status: 'unverified', message: `No he podido confirmar del todo que sea el sorteo de Navidad ${y}. Revisa los datos antes de guardar.` };
}
/* Candidatos de 5 cifras a partir de las palabras detectadas: gana el texto numérico más grande y seguro */
function numberCandidates(data, hMin = 0) {
  const out = new Map(), words = (data.words || []).filter(w => w.text && w.bbox && !/[\/>]/.test(w.text) && (w.bbox.y1 - w.bbox.y0) >= hMin);
  const add = (n, w, boost = 1) => { const h = w.bbox.y1 - w.bbox.y0, sc = h * Math.max(0.3, (w.confidence || 50) / 100) * boost; out.set(n, (out.get(n) || 0) + sc); };
  words.forEach((w, i) => {
    const dg = w.text.replace(/\D/g, '');
    if (dg.length === 5 && /^\D*\d{5}\D*$/.test(w.text.replace(/\s/g, ''))) add(dg, w);
    const nx = words[i + 1];
    if (nx && dg.length >= 2 && dg.length <= 3) {
      const d2 = nx.text.replace(/\D/g, ''), sameLine = Math.abs((nx.bbox.y0 + nx.bbox.y1) - (w.bbox.y0 + w.bbox.y1)) < (w.bbox.y1 - w.bbox.y0);
      if (sameLine && dg.length + d2.length === 5 && nx.text.replace(/\d/g, '').length <= 1) add(dg + d2, w, 0.8);
    }
  });
  return out;
}
/* Los décimos llevan impresa una línea de máquina: 5·102·6·0·F·SSS > 0·NNNNN·XXXX
   (sorteo 102, última cifra del año, fracción y serie, y el número). Es limpia y fácil de leer. */
function parseMachineLine(text, yearDigit) {
  const m = String(text).replace(/[^\d>]/g, '').match(/5(\d{3})(\d)0(\d)(\d{3})>?0(\d{5})(\d{4})/);
  if (!m || +m[2] !== yearDigit) return null;
  const fr = m[3] === '0' ? '10' : m[3];
  return { number: m[5], series: String(+m[4]) === '0' ? '' : String(+m[4]), fraction: fr, sorteo: m[1] };
}
async function stripCanvas(img, deg, y0, y1) {
  const rad = deg * Math.PI / 180, w = img.width, h = img.height;
  const cw = Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad)), ch = Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad));
  const k = Math.min(2, 2400 / cw);
  const r = document.createElement('canvas'); r.width = Math.round(cw * k); r.height = Math.round(ch * k);
  const x = r.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, r.width, r.height);
  x.translate(r.width / 2, r.height / 2); x.rotate(rad); x.scale(k, k); x.filter = 'grayscale(1) contrast(1.4)'; x.drawImage(img, -w / 2, -h / 2);
  const sy = Math.round(r.height * y0), sh = Math.round(r.height * (y1 - y0));
  const c = document.createElement('canvas'); c.width = r.width; c.height = sh; c.getContext('2d').drawImage(r, 0, sy, r.width, sh, 0, 0, r.width, sh);
  return c;
}
async function loadImg(blob) {
  const url = URL.createObjectURL(blob);
  try { return await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; }); }
  finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
}
async function ocrLocal(blob, onProgress) {
  const w = await getTess(onProgress);
  const img = await loadImg(blob);
  const yd = +String(S.meta.draw_year).slice(-1);
  // 1) línea de máquina: franjas horizontales de la mitad inferior, probando pequeños giros
  const ys = [0.7, 0.6, 0.5, 0.4], degs = [0, -5, 5, -10, 10];
  await w.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '0123456789>', preserve_interword_spaces: '0' });
  let step = 0, seen = '';
  for (const deg of degs) for (const y of ys) {
    if (onProgress) onProgress(Math.min(60, Math.round(60 * (++step) / (degs.length * ys.length))));
    const { data } = await w.recognize(await stripCanvas(img, deg, y, Math.min(1, y + 0.3)));
    seen += `[${deg}°/${y}] ${data.text.trim()}\n`;
    const ml = parseMachineLine(data.text, yd);
    if (ml) {
      const r = { number: ml.number, series: ml.series || null, fraction: ml.fraction, lottery: 'navidad', date: S.meta.draw_date };
      const ok = ml.sorteo === '102';
      await w.setParameters({ tessedit_char_whitelist: '' });
      return { read: r, raw: `Línea de máquina leída: ${ml.number} · serie ${ml.series} · fracción ${ml.fraction} · sorteo ${ml.sorteo}/${yd}`, status: ok ? 'ok' : 'unverified',
        message: ok ? null : `Leído de la línea impresa, pero el sorteo (${ml.sorteo}) no es el esperado. Revisa los datos.` };
    }
  }
  // 2) respaldo: lectura de texto completo (décimos digitales o sin línea de máquina)
  await w.setParameters({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: '', preserve_interword_spaces: '1' });
  const { gray, bin } = await prepImage(blob);
  const cand = new Map(); let raw = '';
  const run = async (canvas, digits) => {
    await w.setParameters({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: digits ? '0123456789' : '', preserve_interword_spaces: '1' });
    const { data } = await w.recognize(canvas);
    raw += '\n' + data.text;
    numberCandidates(data, gray.height * 0.035).forEach((v, k) => cand.set(k, (cand.get(k) || 0) + v));
  };
  await run(gray, false);
  await run(bin, false);
  await w.setParameters({ tessedit_char_whitelist: '' });
  const r = parseDecimo(raw);
  const near = String(raw).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().match(/N[UO]?MERO\D{0,6}(\d{2}\s?\d{3})(?!\d)/);
  if (near) { const n = near[1].replace(/\s/g, ''); cand.set(n, (cand.get(n) || 0) * 1.5 + 1); }
  const top = [...cand.entries()].sort((a, b) => b[1] - a[1])[0];
  if (top) r.number = top[0];
  return { read: r, raw: (raw.replace(/\n{2,}/g, '\n').trim() + '\n--- franjas ---\n' + seen).trim(), ...validateLocal(r) };
}

async function startScan(file) {
  const token = {}; S.add = { step: 'scanning', token };
  render();
  let sh;
  try { sh = await shrink(file); } catch { S.add = { step: 'form', data: {}, manual: true, notice: 'No se pudo abrir la imagen. Introduce el número manualmente.' }; return render(); }
  const fd = new FormData(); fd.append('image', sh.blob, 'decimo.jpg');
  const r = await api('scan', { method: 'POST', form: fd });
  if (S.add.token !== token) return; // el usuario pasó a modo manual
  if (!r.ok) { S.add = { step: 'form', data: {}, manual: true, notice: r.error }; return render(); }
  if (r.status === 'rejected') { S.add = { step: 'rejected', message: r.message }; return render(); }
  if (!r.ocr && r.local) {
    // Sin proveedor de API en el servidor: leemos en el navegador con Tesseract
    try {
      const lr = await ocrLocal(sh.blob, pc => { const el = document.getElementById('scpct'); if (el) el.textContent = pc + ' %'; });
      if (S.add.token !== token) return;
      if (lr.status === 'rejected') { S.add = { step: 'rejected', message: lr.message }; return render(); }
      S.add = { step: 'form', photoId: r.photo_id, preview: sh.preview, ocrStatus: lr.status, manual: false, raw: lr.raw, notice: lr.read.number ? lr.message : 'No he podido leer el número con claridad. Escríbelo tú o prueba con otra foto.',
        data: { number: lr.read.number || '', series: lr.read.series || '', fraction: lr.read.fraction || '' } };
      return render();
    } catch (e) {
      if (S.add.token !== token) return;
      S.add = { step: 'form', photoId: r.photo_id, preview: sh.preview, manual: true, notice: 'No se pudo leer la imagen automáticamente. Introduce los datos a mano.', data: {} };
      return render();
    }
  }
  const rd = r.read || {};
  S.add = { step: 'form', photoId: r.photo_id, preview: sh.preview, ocrStatus: r.status || null, manual: !r.ocr, notice: r.message,
    data: { number: rd.number || '', series: rd.series || '', fraction: rd.fraction || '' } };
  if (r.ocr && !rd.number) S.add.notice = 'No he podido leer el número con claridad. Escríbelo tú o prueba con otra foto.';
  render();
}

function addScanning() {
  shell('Leyendo el décimo', 'Un momento…', `<div class="card scan"><div class="pulse">${ic('camera')}</div>
    <b>Reconociendo número y serie <span id="scpct"></span></b><p class="muted">Comprobando que es del sorteo de Navidad ${S.activeYear}.</p>
    <button class="linkbtn" id="man">Pasar a introducción manual</button></div>`);
  $('#man').onclick = () => { S.add = { step: 'form', data: {}, manual: true }; render(); };
}

function addRejected() {
  shell('Este décimo no vale', '', `<div class="notice bad">${ic('alert')}<span>${esc(S.add.message)}</span></div>
    <p class="muted">Solo se pueden guardar décimos del Sorteo Extraordinario de Navidad de ${S.activeYear}.</p>
    <div class="stack" style="max-width:420px"><button class="btn" id="again">${ic('camera')} Probar con otra foto</button>
    <button class="btn sec" id="man">${ic('keyboard')} Introducir el número manualmente</button></div>`);
  $('#again').onclick = () => { S.add = { step: 'choose' }; render(); };
  $('#man').onclick = () => { S.add = { step: 'form', data: {}, manual: true }; render(); };
}

async function muni(p) {
  if (S.muni[p]) return S.muni[p];
  const r = await api('municipios&p=' + p);
  return S.muni[p] = (r.ok ? r.items : []);
}

function addForm() {
  const A = S.add, D = A.data;
  D.amount ??= 20; D.province ??= ''; D.locality ??= '';
  const presets = [20, 10, 5, 2];
  const isPreset = presets.includes(+D.amount);
  const provs = S.meta.provinces.map(([v, l]) => ({ v, l }));
  const pname = () => (provs.find(p => p.v === D.province) || {}).l || '';
  shell(A.editId ? 'Editar décimo' : 'Datos del décimo', A.editId ? 'Sorteo de Navidad ' + A.editYear : (A.manual ? 'Introducción manual' : 'Revisa lo que he leído'), `
    ${A.notice ? `<div class="notice ${A.ocrStatus === 'ok' ? 'ok' : ''}">${ic('info')}<span>${esc(A.notice)}</span></div>` : ''}
    ${A.raw ? `<details class="diag"><summary>Ver lo que ha leído la cámara</summary><pre>${esc(A.raw)}</pre></details>` : ''}
    <form id="f" class="formgrid ${A.preview ? '' : 'solo'}" autocomplete="off" novalidate>
      ${A.preview ? `<div class="stack sticky"><img class="thumb" alt="Foto del décimo" src="${A.preview}" style="margin:0"><p class="muted center" style="margin:0;font-size:.8rem">${A.editId ? 'Foto guardada de este décimo.' : 'Revisa los datos leídos.'}</p></div>` : ''}
      <div class="stack">
        <div class="card"><h2>Décimo</h2>
          <div class="fld" style="margin-top:0"><label for="notes">Nombre del décimo <small>(opcional · sustituye al título del décimo)</small></label><div class="field"><input id="notes" type="text" maxlength="60" value="${esc(D.notes || '')}" placeholder="Ej.: El de la abuela, Peña del bar…"></div></div>
          <div class="fld"><label for="number">Número (5 cifras) *</label>
            <div class="field"><input id="number" class="big" type="text" inputmode="numeric" maxlength="5" placeholder="·····" value="${esc(D.number || '')}"></div></div>
          <div class="grid2"><div class="fld"><label for="series">Serie <small>(opcional)</small></label><div class="field"><input id="series" type="text" inputmode="numeric" maxlength="3" value="${esc(D.series || '')}"></div></div>
            <div class="fld"><label for="fraction">Fracción <small>(1–10)</small></label><div class="field"><input id="fraction" type="text" inputmode="numeric" maxlength="2" value="${esc(D.fraction || '')}"></div></div></div></div>
        <div class="card"><h2>¿Cuánto juegas? *</h2>
          <div class="chips" id="chips">${presets.map(p => `<button type="button" class="chip ${isPreset && +D.amount === p ? 'on' : ''}" data-v="${p}">${p} €</button>`).join('')}
            <button type="button" class="chip ${isPreset ? '' : 'on'}" data-v="other">Otro importe</button></div>
          <div class="fld ${isPreset ? 'hidden' : ''}" id="amtBox"><div class="field"><input id="amount" type="text" inputmode="decimal" placeholder="Importe en € (máximo 20)" value="${isPreset ? '' : esc(D.amount)}"></div></div>
          <div class="fld ${+D.amount < 20 ? '' : 'hidden'}" id="sharedBox"><label for="shared_with">Compartido con <small>(opcional)</small></label>
            <div class="field"><input id="shared_with" type="text" maxlength="80" value="${esc(D.shared_with || '')}" placeholder="Ej.: mi hermana, el trabajo…"></div></div></div>
        <div class="card"><h2>Origen</h2>
          <div class="grid2"><div class="fld" style="margin-top:0"><label for="bought_by">Comprado por <small>(opcional)</small></label><div class="field"><input id="bought_by" type="text" maxlength="80" value="${esc(D.bought_by || '')}"></div></div>
            <div class="fld" style="margin-top:0"><label for="gift_from">Regalado por <small>(opcional)</small></label><div class="field"><input id="gift_from" type="text" maxlength="80" value="${esc(D.gift_from || '')}"></div></div></div>
          <div class="fld"><label for="held_by">Lo tiene <small>(quién guarda el décimo)</small></label><div class="field"><input id="held_by" type="text" maxlength="80" value="${esc(D.held_by || '')}"></div></div>
          <div class="fld"><label for="bought_at">Dónde se compró <small>(opcional)</small></label><div class="field"><input id="bought_at" type="text" maxlength="120" value="${esc(D.bought_at || '')}" placeholder="Administración, bar, web…"></div></div>
          <div class="grid2">${pickerHtml('province', 'Provincia <small>(opcional)</small>', { value: D.province, text: pname(), placeholder: 'Selecciona provincia' })}
            ${pickerHtml('locality', 'Localidad <small>(opcional)</small>', { disabled: true, placeholder: 'Elige antes una provincia' })}</div>
</div>
        <div class="err" id="err" role="alert"></div>
        <button class="btn" id="save">${ic('check')} ${A.editId ? 'Guardar cambios' : 'Guardar décimo'}</button>
        ${A.photoId ? `<button type="button" class="btn ghost" id="manual">La lectura no es correcta: pasar a modo manual</button>` : ''}
        <button type="button" class="btn ghost" id="cancel">Cancelar</button>
      </div>
    </form>`);

  const pv = () => {};
  const read = () => Object.assign(D, {
    number: $('#number').value.replace(/\D/g, ''), series: $('#series').value.replace(/\D/g, ''), fraction: $('#fraction').value.replace(/\D/g, ''),
    shared_with: $('#shared_with').value, gift_from: $('#gift_from').value, bought_by: $('#bought_by').value, held_by: $('#held_by').value, bought_at: $('#bought_at').value, notes: $('#notes').value,
  });
  $$('#f input, #f textarea').forEach(el => el.addEventListener('input', () => { read(); pv(); }));
  $('#chips').onclick = e => {
    const b = e.target.closest('.chip'); if (!b) return;
    if (b.dataset.v === 'other') { D.amount = ''; $('#amtBox').classList.remove('hidden'); $('#amount').value = ''; $('#amount').focus(); }
    else { D.amount = +b.dataset.v; $('#amtBox').classList.add('hidden'); }
    $$('#chips .chip').forEach(c => c.classList.toggle('on', c === b));
    $('#sharedBox').classList.toggle('hidden', !(D.amount !== '' && +D.amount < 20)); pv();
  };
  $('#amount').addEventListener('input', e => {
    D.amount = e.target.value.replace(',', '.');
    $('#sharedBox').classList.toggle('hidden', !(D.amount !== '' && +D.amount > 0 && +D.amount < 20)); pv();
  });

  const refreshLocality = async () => {
    const btn = $('#locality'), p = D.province;
    if (!p) { setPicker(btn, '', '', 'Elige antes una provincia'); btn.disabled = true; return; }
    if (p === '98' || p === '99') { setPicker(btn, '', '', 'No aplica'); btn.disabled = true; return; }
    btn.disabled = true; setPicker(btn, '', '', 'Cargando…');
    const list = await muni(p);
    if (D.province !== p) return;
    if (!list.length) { setPicker(btn, '', '', 'Sin datos de localidades'); return; }
    btn.disabled = false; setPicker(btn, D.locality, D.locality, 'Selecciona localidad');
  };
  $('#province').onclick = e => openPicker(e.currentTarget, { title: 'Provincia', options: provs, clearLabel: 'Sin especificar', onPick: o => {
    D.province = o.v; D.locality = ''; setPicker($('#province'), o.v, o.v ? o.l : '', 'Selecciona provincia'); refreshLocality(); pv(); } });
  $('#locality').onclick = e => openPicker(e.currentTarget, { title: 'Localidad', options: (S.muni[D.province] || []).map(m => ({ v: m, l: m })), clearLabel: 'Sin especificar', onPick: o => {
    D.locality = o.v; setPicker($('#locality'), o.v, o.v, 'Selecciona localidad'); pv(); } });
  refreshLocality(); pv();

  $('#cancel').onclick = () => { if (A.editId) { S.add = null; pushTab('list'); S.tab = 'list'; } else S.add = { step: 'choose' }; render(); };
  if ($('#manual')) $('#manual').onclick = () => { read(); S.add = { step: 'form', data: { ...D, number: '' }, manual: true }; render(); };
  $('#f').onsubmit = async e => {
    e.preventDefault(); read(); $('#err').textContent = '';
    if (D.number.length !== 5) return $('#err').textContent = 'El número debe tener 5 cifras.';
    const amt = parseFloat(String(D.amount).replace(',', '.'));
    if (!(amt > 0 && amt <= 20)) return $('#err').textContent = 'Indica un importe mayor que 0 y de máximo 20 €.';
    $('#save').disabled = true;
    const r = await api('tickets', { method: 'POST', json: { ...D, id: A.editId || undefined, amount: amt, method: A.photoId ? 'scan' : 'manual', photo_id: A.photoId, ocr_status: A.ocrStatus } });
    if (!r.ok) { $('#err').textContent = r.error; $('#save').disabled = false; return; }
    S.tickets = null; S.stats = null; S.cmpData = null;
    if (A.editId) { S.add = null; pushTab('list'); S.tab = 'list'; S.year = r.ticket.draw_year; toast('Cambios guardados'); return render(); }
    S.add = { step: 'done', ticket: r.ticket, insights: r.insights };
    render();
  };
}

function addDone() {
  const { ticket: t, insights } = S.add;
  shell('¡Guardado!', 'Tu décimo ya está en la colección', `
    <div class="formgrid"><div class="stack"><div class="okmark" aria-hidden="true"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="23" fill="none"/><path d="M15 27l8 8 14-16" fill="none"/></svg></div>${decimoHtml(t, { lg: true, static: true })}
      <button class="btn" id="another">${ic('plus')} Añadir otro décimo</button><button class="btn sec" id="see">Ver mis décimos</button></div>
    <div class="card"><h2>${ic('sparkles')}Curiosidades de tu número</h2>${insightsHtml(insights)}</div></div>`);
  $('#another').onclick = () => { S.add = { step: 'choose' }; render(); };
  $('#see').onclick = () => go('list');
}

/* ---------- Estadísticas ---------- */
function bars(items) {
  if (!items || !items.length) return '<p class="muted">Aún no hay datos suficientes.</p>';
  const max = Math.max(...items.map(i => +i.n));
  return items.map(i => `<div class="bar"><div class="h"><span>${esc(i.t)}</span><span>${i.n}</span></div><div class="tk"><i style="width:${Math.max(5, 100 * i.n / max)}%"></i></div></div>`).join('');
}
function heat(endings) {
  const m = new Map((endings || []).map(e => [e.t, +e.n])), max = Math.max(1, ...m.values());
    return `<div class="vbars">${[...'0123456789'].map(d => { const n = m.get(d) || 0, h = Math.max(4, Math.round(150 * n / max));
    return `<div class="col ${n && n === max ? 'top' : ''}" tabindex="0" style="--h:${h}px" aria-label="Terminación ${d}: ${n}"><span class="tip">Acaba en ${d}: ${n}</span><div class="bar-v" style="height:${h}px"></div><span class="lbl">${d}</span></div>`; }).join('')}</div>`;
}
function heatOld(endings) {
  const m = new Map((endings || []).map(e => [e.t, +e.n])), max = Math.max(1, ...m.values());
  return `<div class="heat">${[...'0123456789'].map(d => { const n = m.get(d) || 0, p = n ? Math.round(20 + 70 * n / max) : 0;
    return `<div style="--p:${p}%" class="${p > 55 ? 'hi' : ''}"><b>${d}</b><small>${n ? n + (n === 1 ? ' décimo' : ' décimos') : '—'}</small></div>`; }).join('')}</div>`;
}
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
function statsTabs() {
  return `<div class="seg" style="max-width:480px">${[['mine', 'Mías'], ['comm', 'Comunidad'], ['cmp', 'Comparar años']].map(([k, l]) => `<button data-s="${k}" class="${S.statsTab === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
}
function bindStatsTabs() { $$('[data-s]').forEach(b => b.onclick = () => { S.statsTab = b.dataset.s; viewStats(); }); }

async function viewStats() {
  if (S.statsTab === 'cmp') return viewCompare();
  if (!S.stats || S.stats.year !== S.year) {
    shell('Estadísticas', '', statsTabs() + '<div class="stack"><div class="skel"></div><div class="skel"></div></div>', { year: true }); bindStatsTabs();
    const r = await api('stats&year=' + S.year);
    if (!r.ok) return shell('Estadísticas', '', `<p class="err">${esc(r.error)}</p>`, { year: true });
    S.stats = r;
  }
  const st = S.stats, m = st.mine, c = st.community, sm = st.summary.mine;
  let body;
  if (S.statsTab === 'mine') {
    body = m.n ? `<div class="bento">${kpi('cards', 'Décimos', m.n, '', 'g')}${kpi('wallet', 'Jugado', eur.format(m.total), '', 'y')}${kpi('sparkles', 'Importe medio', eur.format(sm.avg), 'por décimo', 'b')}${kpi('pin', 'Provincias', sm.provs, 'distintas', 'r')}</div>
      <div class="masonry" style="margin-top:14px">
        <div class="card"><h2>${ic('gift')}Cómo juegas</h2><div class="donuts">${donut(pct(sm.gifts, sm.n), 'Regalados', 'var(--accent)')}${donut(pct(sm.shared, sm.n), 'Compartidos', 'var(--gold)')}</div></div>
        <div class="card" id="card-endings"><h2>${ic('hash')}Tus terminaciones</h2>${heat(m.endings)}</div>
        ${m.provinces.length ? `<div class="card"><h2>${ic('pin')}Dónde has comprado</h2>${bars(m.provinces)}</div>` : ''}</div>`
      : `<div class="card empty">${emptyArt()}<b>Todavía no hay estadísticas de ${S.year}</b><p>Añade algún décimo para verlas aquí.</p></div>`;
  } else if (!c.visible) {
    body = `<div class="card"><h2>${ic('users')}Comunidad</h2><p>Para proteger el anonimato, las estadísticas de la comunidad aparecen cuando hay al menos <b>${c.k} personas</b> con décimos guardados en ${S.year}. Ahora hay ${c.users}.</p></div>`;
  } else {
    body = `<div class="bento">${kpi('users', 'Personas', c.users, '', 'g')}${kpi('cards', 'Décimos', c.tickets, '', 'b')}${kpi('wallet', 'Jugado', eur.format(c.total), 'media ' + eur.format(c.avg), 'y')}${kpi('gift', 'Regalados', c.gift_pct + '%', c.shared_pct + '% compartidos', 'r')}</div>
      <div class="masonry" style="margin-top:14px">
        <div class="card"><h2>${ic('hash')}Terminaciones más compradas</h2>${heat(c.endings1)}</div>
        <div class="card"><h2>${ic('sparkles')}Dos últimas cifras</h2>${bars(c.endings2.map(e => ({ t: 'Acaba en ' + e.t, n: +e.n })))}</div>
        <div class="card"><h2>${ic('cards')}Números más repetidos</h2>${bars(c.numbers.map(e => ({ t: e.t.slice(0, 2) + ' ' + e.t.slice(2), n: +e.n })))}</div>
        <div class="card"><h2>${ic('pin')}Provincias</h2>${bars(c.provinces)}</div>
        <div class="card"><h2>${ic('pin')}Localidades</h2>${bars(c.localities)}</div></div>
      <p class="muted center" style="margin-top:16px">Datos agregados y anónimos: solo se muestran grupos de al menos ${c.k} personas distintas.</p>`;
  }
  shell('Estadísticas', 'Sorteo de Navidad ' + S.year, statsTabs() + body, { year: true });
  bindStatsTabs();
}

/* ---------- Comparar años ---------- */
const MINE_METRICS = [['n', 'Décimos', 'cards', 'int'], ['total', 'Jugado', 'wallet', 'eur'], ['avg', 'Importe medio', 'sparkles', 'eur'], ['gifts', 'Regalados', 'gift', 'int'],
  ['shared', 'Compartidos', 'users', 'int'], ['ends', 'Terminaciones distintas', 'hash', 'int'], ['provs', 'Provincias distintas', 'pin', 'int']];
const COMM_METRICS = [['users', 'Personas', 'users', 'int'], ['n', 'Décimos', 'cards', 'int'], ['total', 'Jugado', 'wallet', 'eur'], ['avg', 'Importe medio', 'sparkles', 'eur'],
  ['gift_pct', 'Regalados', 'gift', 'pct'], ['shared_pct', 'Compartidos', 'users', 'pct']];
const fmtV = (k, v) => k === 'eur' ? eur.format(v) : k === 'pct' ? v + '%' : String(v);
function deltaChip(kind, a, b) {
  const diff = Math.round((a - b) * 100) / 100;
  if (!diff) return `<span class="delta">= igual</span>`;
  const sign = diff > 0 ? '+' : '−', abs = fmtV(kind, Math.abs(diff)).replace(/%$/, kind === 'pct' ? ' pp' : '');
  const rel = (kind !== 'pct' && b > 0) ? ` · ${diff > 0 ? '+' : '−'}${Math.round(Math.abs(diff) / b * 100)}%` : '';
  return `<span class="delta ${diff > 0 ? 'up' : 'down'}">${ic(diff > 0 ? 'up' : 'down')}${sign}${abs}${rel}</span>`;
}
function cmpRow([key, label, icon, kind], A, B, ya, yb) {
  const a = +A[key] || 0, b = +B[key] || 0, max = Math.max(a, b, 1);
  return `<div class="cmp-row"><div class="t"><span>${ic(icon)}${label}</span>${deltaChip(kind, a, b)}</div>
    <div class="cmp-bars"><div class="cmp-bar a"><span>${ya}</span><div class="tk"><i style="width:${Math.max(a ? 4 : 0, 100 * a / max)}%"></i></div><b>${fmtV(kind, a)}</b></div>
    <div class="cmp-bar b"><span>${yb}</span><div class="tk"><i style="width:${Math.max(b ? 4 : 0, 100 * b / max)}%"></i></div><b>${fmtV(kind, b)}</b></div></div></div>`;
}
async function viewCompare() {
  const avail = S.years.filter(y => y.n > 0 || y.year === S.activeYear).map(y => y.year);
  if (!avail.includes(S.cmp.a)) S.cmp.a = avail.includes(S.year) ? S.year : avail[0];
  if (!avail.includes(S.cmp.b) || S.cmp.b === S.cmp.a) S.cmp.b = avail.find(y => y !== S.cmp.a) || 0;
  const { a, b } = S.cmp;
  if (!b) {
    shell('Estadísticas', 'Comparar años', statsTabs() + `<div class="card empty">${emptyArt()}<b>Aún no hay con qué comparar</b><p>Cuando tengas décimos en dos sorteos distintos podrás ver las diferencias aquí.</p></div>`, { year: false });
    return bindStatsTabs();
  }
  const key = `${a}-${b}`;
  if (!S.cmpData || S.cmpData.key !== key) {
    shell('Estadísticas', 'Comparar años', statsTabs() + '<div class="stack"><div class="skel"></div><div class="skel"></div></div>'); bindStatsTabs();
    const r = await api(`stats&year=${a}&vs=${b}`);
    if (!r.ok) return shell('Estadísticas', '', `<p class="err">${esc(r.error)}</p>`);
    S.cmpData = { key, c: r.compare };
  }
  const { a: A, b: B } = S.cmpData.c;
  const scope = S.cmp.scope;
  let rows;
  if (scope === 'mine') rows = MINE_METRICS.map(m => cmpRow(m, A.mine, B.mine, a, b)).join('');
  else if (A.community && B.community) rows = COMM_METRICS.map(m => cmpRow(m, A.community, B.community, a, b)).join('');
  else rows = `<div class="notice">${ic('info')}<span>Aún no hay suficientes personas de la comunidad en ${A.community ? b : a} para comparar de forma anónima.</span></div>`;
  const dn = A.mine.n - B.mine.n, dt = Math.round((A.mine.total - B.mine.total) * 100) / 100;
  const headline = scope === 'mine' && !dn && !dt ? `En ${a} y en ${b} juegas exactamente lo mismo.` : scope === 'mine' ? `En ${a} juegas <b>${Math.abs(dn)} ${Math.abs(dn) === 1 ? 'décimo' : 'décimos'} ${dn >= 0 ? 'más' : 'menos'}</b> y <b>${eur.format(Math.abs(dt))} ${dt >= 0 ? 'más' : 'menos'}</b> que en ${b}.` : `Comparando la comunidad de ${a} con la de ${b}.`;
  shell('Estadísticas', 'Comparar años', `${statsTabs()}
    <div class="yrs"><button class="picker" id="ca" data-value="${a}">${a}${ic('chevron')}</button><span class="vs">frente a</span><button class="picker" id="cb" data-value="${b}">${b}${ic('chevron')}</button></div>
    <div class="seg" style="max-width:300px"><button data-sc="mine" class="${scope === 'mine' ? 'on' : ''}">Mis datos</button><button data-sc="comm" class="${scope === 'comm' ? 'on' : ''}">Comunidad</button></div>
    <div class="card"><p style="margin:0 0 16px;font-size:1.02rem">${headline}</p><div class="cmp">${rows}</div></div>`);
  bindStatsTabs();
  const opts = avail.map(y => ({ v: String(y), l: String(y) }));
  $('#ca').onclick = e => openPicker(e.currentTarget, { title: 'Año principal', options: opts, onPick: o => { S.cmp.a = +o.v; viewCompare(); } });
  $('#cb').onclick = e => openPicker(e.currentTarget, { title: 'Comparar con', options: opts, onPick: o => { S.cmp.b = +o.v; viewCompare(); } });
  $$('[data-sc]').forEach(x => x.onclick = () => { S.cmp.scope = x.dataset.sc; viewCompare(); });
}

/* ---------- Cuenta ---------- */
function viewAccount() {
  shell('Cuenta', 'Tus datos y tu seguridad', `
    <div class="cols2">
      <div class="stack">
        <div class="card"><div class="me"><div class="avatar">${esc(S.user.email[0].toUpperCase())}</div><div><b>${esc(S.user.email)}</b><span class="muted">La sesión se mantiene 30 días</span></div></div>
          <div class="grid2" style="margin-top:16px"><button class="btn sec" id="exp">${ic('download')} Mis datos</button><button class="btn sec" id="out">${ic('logout')} Cerrar sesión</button></div></div>
        <div class="card"><h2>${ic('lock')}Cambiar contraseña</h2>
          ${pwField('pw0', 'Contraseña actual', 'current-password')}${pwField('pw1', 'Nueva contraseña <small>(mínimo 8)</small>', 'new-password')}
          <div class="err" id="err0" role="alert"></div><button class="btn sec" id="chg">Cambiar contraseña</button></div>
      </div>
      <div class="stack">
        <div class="card"><h2>${ic('shield')}Privacidad</h2><p class="muted" style="margin-top:0">Consulta cómo tratamos tus datos y las condiciones de uso.</p>
          <p style="margin:0"><a href="privacidad.html" target="_blank" rel="noopener">Política de privacidad</a> · <a href="aviso-legal.html" target="_blank" rel="noopener">Aviso legal</a></p></div>
        <div class="card"><h2 style="color:var(--bad)">${ic('trash')}Borrar mi cuenta</h2><p class="muted" style="margin-top:0">Elimina tu cuenta, tus décimos de todos los años y tus fotos de forma definitiva.</p>
          <div class="fld" style="margin-top:0"><div class="field"><input id="conf" type="text" placeholder="Escribe BORRAR para confirmar" autocomplete="off"></div></div>
          <div class="err" id="err" role="alert"></div><button class="btn danger" id="del">Borrar cuenta y datos</button></div>
      </div>
    </div>`);
  wirePw($app);
  $('#chg').onclick = async () => {
    const r = await api('account/password', { method: 'POST', json: { current_password: $('#pw0').value, new_password: $('#pw1').value } });
    if (r.ok) { $('#pw0').value = $('#pw1').value = ''; $('#err0').textContent = ''; toast('Contraseña cambiada'); } else $('#err0').textContent = r.error;
  };
  $('#out').onclick = async () => { await api('auth/logout', { method: 'POST', json: {} }); S.user = null; S.tickets = null; S.stats = null; S.cmpData = null; S.prizeMap = null; S.prizes = null; render(); };
  $('#exp').onclick = async () => {
    const r = await api('account/export');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' })); a.download = 'mis-datos-decimos.json'; a.click();
  };
  $('#del').onclick = async () => {
    if ($('#conf').value.trim() !== 'BORRAR') return $('#err').textContent = 'Escribe BORRAR para confirmar.';
    if (!await confirmSheet('¿Borrar tu cuenta?', 'Se eliminarán tu cuenta, tus décimos de todos los años y tus fotos. No se puede deshacer.', 'Borrar todo')) return;
    const r = await api('account/delete', { method: 'POST', json: { confirm: 'BORRAR' } });
    if (r.ok) { S.user = null; S.tickets = null; S.stats = null; S.cmpData = null; toast('Cuenta borrada'); render(); } else $('#err').textContent = r.error;
  };
}

/* ---------- Arranque ---------- */
(async function init() {
  render();
  const [meta, me] = await Promise.all([api('meta'), api('auth/me')]);
  if (!meta.ok) { $app.innerHTML = `<div class="content"><div class="card"><h2>No se pudo cargar la aplicación</h2><p>${esc(meta.error || '')}</p><button class="btn" onclick="location.reload()">Reintentar</button></div></div>`; return; }
  const mt = location.hash.match(/^#reset=([a-f0-9]{64})$/);
  if (mt && !me.user) S.login = { mode: 'reset', email: '', token: mt[1] };
  S.meta = meta; S.user = me.user || null; S.year = S.activeYear = meta.draw_year;
  if (S.user) { await loadTickets(S.year); history.replaceState({ tab: S.tab }, '', '#' + S.tab); }
  render();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
