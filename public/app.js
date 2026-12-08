'use strict';
/* Mis décimos · Lotería de Navidad — PWA sin dependencias */

const $app = document.getElementById('app');
const S = {
  user: null, meta: null, tickets: null, tab: 'list', stats: null, statsTab: 'mine',
  login: { mode: 'login', email: '' },
  add: null,
};
const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtNum = n => n.slice(0, 2) + ' ' + n.slice(2);
const $ = (sel, root = document) => root.querySelector(sel);

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2600);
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

/* ---------- Utilidades de fecha ---------- */
function countdown() {
  if (!S.meta) return '';
  const d = new Date(S.meta.draw_date + 'T09:00:00');
  const days = Math.ceil((d - new Date()) / 86400000);
  const dd = d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  if (days > 1) return `Faltan ${days} días · ${dd}`;
  if (days === 1) return `¡Mañana es el sorteo! · ${dd}`;
  if (days === 0 && new Date() < d) return `¡Hoy es el sorteo! · ${dd}`;
  return `Sorteo celebrado el ${dd}`;
}

/* ---------- Estructura común ---------- */
function shell(title, sub, inner, { nav = true } = {}) {
  const tabs = [['list', '🎟️', 'Mis décimos'], ['add', '＋', 'Añadir'], ['stats', '📊', 'Estadísticas'], ['account', '👤', 'Cuenta']];
  $app.innerHTML = `
    <header class="top"><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</header>
    <main class="wrap">${inner}</main>
    ${nav ? `<nav class="nav">${tabs.map(([k, ic, l]) =>
      `<button data-tab="${k}" class="${S.tab === k ? 'on' : ''} ${k === 'add' ? 'add' : ''}" aria-label="${l}"><span class="ic">${ic}</span>${k === 'add' ? '' : l}</button>`).join('')}</nav>` : ''}`;
  $app.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => go(b.dataset.tab));
  window.scrollTo(0, 0);
}
function go(tab) {
  S.tab = tab;
  if (tab === 'add') S.add = { step: 'choose' };
  render();
}

function render() {
  if (!S.meta) { $app.innerHTML = '<div class="spin"></div>'; return; }
  if (!S.user) return viewLogin();
  ({ list: viewList, add: viewAdd, stats: viewStats, account: viewAccount }[S.tab] || viewList)();
}

/* ---------- Acceso ---------- */
function viewLogin() {
  const L = S.login, reg = L.mode === 'register';
  const inner = `
    <div class="seg"><button data-m="login" class="${reg ? '' : 'on'}">Entrar</button><button data-m="register" class="${reg ? 'on' : ''}">Crear cuenta</button></div>
    <div class="card">
      <h2>${reg ? 'Crea tu cuenta' : 'Entra en tu cuenta'}</h2>
      <form id="f">
        <label for="email">Correo electrónico</label>
        <input id="email" type="email" inputmode="email" autocomplete="email" required value="${esc(L.email)}" placeholder="tucorreo@ejemplo.com">
        <label for="pw">Contraseña ${reg ? '<small>(mínimo 8 caracteres)</small>' : ''}</label>
        <input id="pw" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" required minlength="${reg ? 8 : 1}" maxlength="72">
        <label class="check" style="margin:8px 0 0"><input type="checkbox" id="show"><span>Mostrar contraseña</span></label>
        ${reg ? `<label class="check"><input type="checkbox" id="consent" required>
          <span>Soy mayor de 18 años y he leído y acepto la <a href="privacidad.html" target="_blank" rel="noopener">política de privacidad</a> y el <a href="aviso-legal.html" target="_blank" rel="noopener">aviso legal</a>.</span></label>
          <div class="notice">Por ahora <b>no se puede recuperar la contraseña</b>, así que guárdala bien. Una vez dentro podrás cambiarla desde Cuenta.</div>` : ''}
        <div class="err" id="err"></div>
        <button class="btn" id="go">${reg ? 'Crear cuenta' : 'Entrar'}</button>
      </form>
      ${reg ? '' : '<p class="center"><button class="linkbtn" id="forgot">¿Has olvidado la contraseña?</button></p>'}
    </div>`;
  shell('🎄 Mis décimos', 'Lotería de Navidad ' + S.meta.draw_year, inner + '<p class="legal"><a href="privacidad.html">Privacidad</a> · <a href="aviso-legal.html">Aviso legal</a></p>', { nav: false });
  const err = m => $('#err').textContent = m;
  $app.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { S.login = { mode: b.dataset.m, email: $('#email').value.trim() }; render(); });
  $('#show').onchange = e => { $('#pw').type = e.target.checked ? 'text' : 'password'; };
  if ($('#forgot')) $('#forgot').onclick = async () => { const r = await api('auth/forgot', { method: 'POST', json: { email: $('#email').value.trim() } }); err(r.error || ''); };
  $('#f').onsubmit = async e => {
    e.preventDefault(); err(''); $('#go').disabled = true;
    const email = $('#email').value.trim();
    const json = { email, password: $('#pw').value };
    if (reg) json.consent = $('#consent').checked;
    const r = await api(reg ? 'auth/register' : 'auth/login', { method: 'POST', json });
    if (!r.ok) { err(r.error); $('#go').disabled = false; return; }
    S.user = { email: r.email }; S.login = { mode: 'login', email: '' }; S.tab = 'list'; S.tickets = null; S.stats = null;
    await loadTickets(); render();
  };
}

/* ---------- Mis décimos ---------- */
async function loadTickets() {
  const r = await api('tickets');
  S.tickets = r.ok ? r.items : [];
}

function ticketCard(t) {
  const tags = [];
  if (t.verified) tags.push('<span class="tag ok">✓ Verificado</span>');
  if (t.gift_from) tags.push(`<span class="tag">🎁 ${esc(t.gift_from)}</span>`);
  if (t.shared_with) tags.push(`<span class="tag">🤝 ${esc(t.shared_with)}</span>`);
  const where = [t.bought_at, t.locality, t.province_name].filter(Boolean).join(' · ');
  if (where) tags.push(`<span class="tag">📍 ${esc(where)}</span>`);
  return `<article class="card ticket" data-id="${t.id}">
    <div class="stub"><div class="num">${fmtNum(t.number)}</div>
      <div class="sf">${t.series ? 'Serie ' + esc(t.series) : ''}${t.series && t.fraction ? ' · ' : ''}${t.fraction ? 'Fracc. ' + esc(t.fraction) : ''}</div></div>
    <div class="info"><div class="amt">${eur.format(t.amount)}</div><div class="tags">${tags.join('')}</div></div></article>`;
}

async function viewList() {
  if (S.tickets === null) { shell('Mis décimos', countdown(), '<div class="spin"></div>'); await loadTickets(); }
  const T = S.tickets;
  const total = T.reduce((a, t) => a + t.amount, 0);
  const inner = T.length ? `
    <div class="sumbar"><div class="sum"><b>${T.length}</b><span>décimos</span></div>
      <div class="sum"><b>${eur.format(total).replace(/\s?€/, '')}€</b><span>jugados</span></div>
      <div class="sum"><b>${new Set(T.map(t => t.number.slice(-1))).size}</b><span>terminaciones</span></div></div>
    ${T.map(ticketCard).join('')}` : `
    <div class="empty"><div class="big">🎟️</div><p><b>Aún no has guardado ningún décimo</b></p>
      <p>Pulsa el botón rojo ＋ para añadir el primero con la cámara o a mano.</p></div>`;
  shell('Mis décimos', countdown(), inner);
  $app.querySelectorAll('.ticket').forEach(el => el.onclick = () => openTicket(+el.dataset.id));
}

async function openTicket(id) {
  const t = S.tickets.find(x => x.id === id);
  if (!t) return;
  const dlg = document.createElement('dialog');
  dlg.innerHTML = `<div class="in">
    ${t.photo_id ? `<img class="thumb" alt="Foto del décimo" src="api.php?r=photo&id=${t.photo_id}">` : ''}
    <div class="center"><div class="bignum">${fmtNum(t.number)}</div>
    <div class="muted">${t.series ? 'Serie ' + esc(t.series) : ''} ${t.fraction ? '· Fracción ' + esc(t.fraction) : ''}</div></div>
    <p><b>${eur.format(t.amount)}</b>${t.shared_with ? ' · compartido con ' + esc(t.shared_with) : ''}</p>
    ${t.gift_from ? `<p>🎁 Regalo de ${esc(t.gift_from)}</p>` : ''}
    ${t.bought_at || t.locality || t.province_name ? `<p>📍 ${esc([t.bought_at, t.locality, t.province_name].filter(Boolean).join(' · '))}</p>` : ''}
    ${t.notes ? `<p>📝 ${esc(t.notes)}</p>` : ''}
    <h2 style="font:700 1rem var(--serif);margin:14px 0 0">Curiosidades del número</h2>
    <div id="ins"><div class="spin"></div></div>
    <button class="btn sec" id="close" style="margin-top:12px">Cerrar</button>
    <button class="btn danger" id="del" style="margin-top:10px">Borrar este décimo</button></div>`;
  document.body.appendChild(dlg); dlg.showModal();
  dlg.onclose = () => dlg.remove();
  $('#close', dlg).onclick = () => dlg.close();
  $('#del', dlg).onclick = async () => {
    if (!confirm('¿Borrar este décimo? No se puede deshacer ni volver a añadir con otra foto distinta si ya ha pasado el plazo.')) return;
    const r = await api('tickets/delete', { method: 'POST', json: { id } });
    if (r.ok) { dlg.close(); S.tickets = S.tickets.filter(x => x.id !== id); S.stats = null; toast('Décimo borrado'); render(); } else toast(r.error);
  };
  const r = await api('insights&number=' + t.number);
  if ($('#ins', dlg)) $('#ins', dlg).innerHTML = r.ok ? insightsHtml(r.insights) : `<p class="err">${esc(r.error)}</p>`;
}

function insightsHtml(ins) {
  const note = ins.history_loaded ? '' : '<p class="muted">El histórico de premios todavía no está cargado; solo se muestran curiosidades del propio número.</p>';
  return ins.items.map(i => `<div class="ins ${esc(i.kind)}"><div class="i">${i.icon}</div><div class="t">${esc(i.text)}</div></div>`).join('') + note;
}

/* ---------- Añadir ---------- */
function viewAdd() {
  const A = S.add || (S.add = { step: 'choose' });
  if (!S.meta.entries_open) return shell('Añadir décimo', '', '<div class="card"><h2>Plazo cerrado</h2><p>Ya no se pueden añadir décimos: el sorteo de Navidad ' + S.meta.draw_year + ' ha comenzado.</p></div>');
  if (A.step === 'choose') return addChoose();
  if (A.step === 'scanning') return addScanning();
  if (A.step === 'rejected') return addRejected();
  if (A.step === 'form') return addForm();
  if (A.step === 'done') return addDone();
}

function addChoose() {
  shell('Añadir décimo', 'Sorteo de Navidad ' + S.meta.draw_year, `
    <div class="modes">
      <button class="mode" id="cam"><div class="ic">📷</div><div><b>Hacer una foto</b><span class="d">Reconoce el número y la serie automáticamente</span></div></button>
      <button class="mode" id="up"><div class="ic">🖼️</div><div><b>Subir una imagen</b><span class="d">Desde la galería o un archivo</span></div></button>
      <button class="mode" id="man"><div class="ic">⌨️</div><div><b>Introducir el número</b><span class="d">Escribe el número a mano (serie y fracción opcionales)</span></div></button>
    </div>
    <input type="file" id="fcam" accept="image/*" capture="environment" class="hidden">
    <input type="file" id="fup" accept="image/*" class="hidden">`);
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

async function startScan(file) {
  const token = {}; S.add = { step: 'scanning', token };
  render();
  let sh;
  try { sh = await shrink(file); } catch { S.add = { step: 'form', data: {}, manual: true, notice: 'No se pudo abrir la imagen. Introduce el número manualmente.' }; return render(); }
  const fd = new FormData(); fd.append('image', sh.blob, 'decimo.jpg');
  const r = await api('scan', { method: 'POST', form: fd });
  if (S.add.token !== token) return; // el usuario pasó a modo manual
  if (!r.ok) { S.add = { step: 'form', data: {}, manual: true, notice: r.error }; return render(); }
  if (r.status === 'rejected') { S.add = { step: 'rejected', message: r.message, read: r.read }; return render(); }
  const rd = r.read || {};
  S.add = { step: 'form', photoId: r.photo_id, preview: sh.preview, ocrStatus: r.status || null, manual: !r.ocr,
    notice: r.message, noticeBad: false, data: { number: rd.number || '', series: rd.series || '', fraction: rd.fraction || '' } };
  if (r.ocr && !rd.number) S.add.notice = 'No he podido leer el número con claridad. Escríbelo tú o prueba con otra foto.';
  render();
}

function addScanning() {
  shell('Leyendo el décimo…', '', `<div class="card center"><div class="spin"></div><p>Reconociendo número y serie y comprobando que es del sorteo de Navidad ${S.meta.draw_year}.</p>
    <button class="linkbtn" id="man">Pasar a introducción manual</button></div>`);
  $('#man').onclick = () => { S.add = { step: 'form', data: {}, manual: true }; render(); };
}

function addRejected() {
  shell('Este décimo no vale', '', `<div class="notice bad">${esc(S.add.message)}</div>
    <p class="muted">Solo se pueden guardar décimos del Sorteo Extraordinario de Navidad de ${S.meta.draw_year} (${new Date(S.meta.draw_date + 'T12:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}).</p>
    <button class="btn" id="again">Probar con otra foto</button>
    <button class="btn sec" id="man" style="margin-top:10px">Introducir el número manualmente</button>`);
  $('#again').onclick = () => { S.add = { step: 'choose' }; render(); };
  $('#man').onclick = () => { S.add = { step: 'form', data: {}, manual: true }; render(); };
}

async function addForm() {
  const A = S.add, D = A.data;
  D.amount ??= 20;
  const presets = [20, 10, 5, 2];
  const isPreset = presets.includes(+D.amount);
  const provs = S.meta.provinces;
  shell('Datos del décimo', A.manual ? 'Introducción manual' : 'Revisa lo leído', `
    ${A.preview ? `<img class="thumb" alt="Foto" src="${A.preview}">` : ''}
    ${A.notice ? `<div class="notice ${A.noticeBad ? 'bad' : ''}">${esc(A.notice)}</div>` : ''}
    <form id="f" class="card" autocomplete="off">
      <label for="number">Número (5 cifras) *</label>
      <input id="number" class="bignum" type="text" inputmode="numeric" maxlength="5" pattern="\\d{5}" required placeholder="·····" value="${esc(D.number || '')}">
      <div class="row"><div><label for="series">Serie <small>(opcional)</small></label><input id="series" type="text" inputmode="numeric" maxlength="3" value="${esc(D.series || '')}"></div>
        <div><label for="fraction">Fracción <small>(1–10, opcional)</small></label><input id="fraction" type="text" inputmode="numeric" maxlength="2" value="${esc(D.fraction || '')}"></div></div>
      <label>¿Cuánto juegas? *</label>
      <div class="chips" id="chips">${presets.map(p => `<button type="button" class="chip ${+D.amount === p && isPreset ? 'on' : ''}" data-v="${p}">${p} €</button>`).join('')}
        <button type="button" class="chip ${isPreset ? '' : 'on'}" data-v="other">Otro</button></div>
      <input id="amount" type="text" inputmode="decimal" class="${isPreset ? 'hidden' : ''}" style="margin-top:8px" placeholder="Importe en € (máx. 20)" value="${isPreset ? '' : esc(D.amount)}">
      <div id="sharedBox" class="${+D.amount < 20 ? '' : 'hidden'}"><label for="shared_with">Compartido con <small>(opcional)</small></label>
        <input id="shared_with" type="text" maxlength="80" value="${esc(D.shared_with || '')}" placeholder="Ej.: mi hermana, el trabajo…"></div>
      <label for="gift_from">Regalado por <small>(opcional)</small></label>
      <input id="gift_from" type="text" maxlength="80" value="${esc(D.gift_from || '')}">
      <label for="bought_at">Dónde se compró <small>(opcional)</small></label>
      <input id="bought_at" type="text" maxlength="120" value="${esc(D.bought_at || '')}" placeholder="Administración, bar, web…">
      <div class="row"><div><label for="province">Provincia <small>(opcional)</small></label>
        <select id="province"><option value="">—</option>${provs.map(([c, n]) => `<option value="${c}" ${D.province === c ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
        <div id="locBox" class="hidden"><label for="locality">Localidad <small>(opcional)</small></label><select id="locality"><option value="">—</option></select></div></div>
      <label for="notes">Observaciones <small>(opcional)</small></label>
      <textarea id="notes" maxlength="500">${esc(D.notes || '')}</textarea>
      <div class="notice">Una vez guardado, el décimo no se puede editar (solo borrar).</div>
      <div class="err" id="err"></div>
      <button class="btn" id="save">Guardar décimo</button>
    </form>
    ${A.photoId ? '<button class="linkbtn" id="manual">La lectura no es correcta: pasar a modo manual</button>' : ''}
    <button class="linkbtn" id="cancel">Cancelar</button>`);

  const read = () => ({
    number: $('#number').value.replace(/\D/g, ''), series: $('#series').value.replace(/\D/g, ''), fraction: $('#fraction').value.replace(/\D/g, ''),
    amount: D.amount, shared_with: $('#shared_with').value, gift_from: $('#gift_from').value, bought_at: $('#bought_at').value,
    province: $('#province').value, locality: $('#locality').value, notes: $('#notes').value,
  });
  const sync = () => Object.assign(D, read());
  $('#chips').onclick = e => {
    const b = e.target.closest('.chip'); if (!b) return;
    sync();
    if (b.dataset.v === 'other') { D.amount = ''; $('#amount').classList.remove('hidden'); $('#amount').focus(); }
    else { D.amount = +b.dataset.v; $('#amount').classList.add('hidden'); }
    document.querySelectorAll('#chips .chip').forEach(c => c.classList.toggle('on', c === b));
    $('#sharedBox').classList.toggle('hidden', !(D.amount !== '' && +D.amount < 20));
  };
  $('#amount').oninput = e => {
    D.amount = e.target.value.replace(',', '.');
    $('#sharedBox').classList.toggle('hidden', !(D.amount !== '' && +D.amount > 0 && +D.amount < 20));
  };
  const loadLoc = async () => {
    const p = $('#province').value; const box = $('#locBox'); const sel = $('#locality');
    sel.innerHTML = '<option value="">—</option>';
    if (!p || p === '98' || p === '99') { box.classList.add('hidden'); return; }
    const r = await api('municipios&p=' + p);
    if (!r.ok || !r.items.length) { box.classList.add('hidden'); return; }
    sel.innerHTML += r.items.map(m => `<option ${D.locality === m ? 'selected' : ''}>${esc(m)}</option>`).join('');
    box.classList.remove('hidden');
  };
  $('#province').onchange = () => { D.locality = ''; loadLoc(); };
  loadLoc();
  $('#cancel').onclick = () => { S.add = { step: 'choose' }; render(); };
  if ($('#manual')) $('#manual').onclick = () => { sync(); S.add = { step: 'form', data: { ...D, number: '' }, manual: true }; render(); };

  $('#f').onsubmit = async e => {
    e.preventDefault(); sync(); $('#err').textContent = '';
    if (D.number.length !== 5) return $('#err').textContent = 'El número debe tener 5 cifras.';
    const amt = parseFloat(String(D.amount).replace(',', '.'));
    if (!(amt > 0 && amt <= 20)) return $('#err').textContent = 'Indica un importe mayor que 0 y de máximo 20 €.';
    $('#save').disabled = true;
    const r = await api('tickets', { method: 'POST', json: { ...D, amount: amt, method: A.photoId ? 'scan' : 'manual', photo_id: A.photoId, ocr_status: A.ocrStatus } });
    if (!r.ok) { $('#err').textContent = r.error; $('#save').disabled = false; return; }
    S.tickets = null; S.stats = null;
    S.add = { step: 'done', ticket: r.ticket, insights: r.insights };
    render();
  };
}

function addDone() {
  const { ticket: t, insights } = S.add;
  shell('¡Guardado!', 'Tu décimo ya está en la lista', `
    <div class="card center"><div class="bignum">${fmtNum(t.number)}</div>
      <div class="muted">${t.series ? 'Serie ' + esc(t.series) : ''} ${t.fraction ? '· Fracción ' + esc(t.fraction) : ''}</div>
      <p><b>${eur.format(t.amount)}</b></p></div>
    <div class="card"><h2>Curiosidades de tu número</h2>${insightsHtml(insights)}</div>
    <button class="btn" id="another">Añadir otro décimo</button>
    <button class="btn sec" id="see" style="margin-top:10px">Ver mis décimos</button>`);
  $('#another').onclick = () => { S.add = { step: 'choose' }; render(); };
  $('#see').onclick = () => go('list');
}

/* ---------- Estadísticas ---------- */
function bars(items, wide) {
  if (!items || !items.length) return '<p class="muted">Aún no hay datos suficientes.</p>';
  const max = Math.max(...items.map(i => +i.n));
  return items.map(i => `<div class="bar ${wide ? 'wide' : ''}"><div class="l">${esc(i.t)}</div><div class="b"><i style="width:${Math.max(4, 100 * i.n / max)}%"></i></div><div class="n">${i.n}</div></div>`).join('');
}
async function viewStats() {
  if (!S.stats) { shell('Estadísticas', '', '<div class="spin"></div>'); const r = await api('stats'); if (!r.ok) return shell('Estadísticas', '', `<p class="err">${esc(r.error)}</p>`); S.stats = r; }
  const st = S.stats, m = st.mine, c = st.community;
  const seg = `<div class="seg"><button data-s="mine" class="${S.statsTab === 'mine' ? 'on' : ''}">Mías</button><button data-s="comm" class="${S.statsTab === 'comm' ? 'on' : ''}">Comunidad</button></div>`;
  let body;
  if (S.statsTab === 'mine') {
    body = m.n ? `<div class="card"><h2>Resumen</h2><p><b>${m.n}</b> décimos · <b>${eur.format(m.total)}</b> jugados</p></div>
      <div class="card"><h2>Tus terminaciones</h2>${bars(m.endings.map(e => ({ t: 'Acaba en ' + e.t, n: +e.n })))}</div>
      ${m.provinces.length ? `<div class="card"><h2>Dónde has comprado</h2>${bars(m.provinces, true)}</div>` : ''}`
      : '<div class="empty"><div class="big">📊</div><p>Añade algún décimo para ver tus estadísticas.</p></div>';
  } else if (!c.visible) {
    body = `<div class="card"><h2>Comunidad</h2><p>Para proteger el anonimato, las estadísticas de la comunidad se muestran cuando hay al menos <b>${c.k} personas</b> con décimos guardados. Ahora hay ${c.users}.</p></div>`;
  } else {
    body = `<div class="card"><h2>La app en cifras</h2><p><b>${c.users}</b> personas · <b>${c.tickets}</b> décimos · <b>${eur.format(c.total)}</b> jugados</p>
        <p class="muted">Media de ${eur.format(c.avg)} por décimo · ${c.shared_pct}% compartidos · ${c.gift_pct}% regalados</p></div>
      <div class="card"><h2>Terminaciones más compradas</h2>${bars(c.endings1.map(e => ({ t: 'Acaba en ' + e.t, n: +e.n })))}</div>
      <div class="card"><h2>Dos últimas cifras</h2>${bars(c.endings2.map(e => ({ t: 'Acaba en ' + e.t, n: +e.n })))}</div>
      <div class="card"><h2>Números más repetidos</h2>${bars(c.numbers.map(e => ({ t: fmtNum(e.t), n: +e.n })))}</div>
      <div class="card"><h2>Provincias donde más se compra</h2>${bars(c.provinces, true)}</div>
      <div class="card"><h2>Localidades</h2>${bars(c.localities, true)}</div>
      <p class="muted center">Datos agregados y anónimos. Solo se muestran grupos de al menos ${c.k} personas distintas.</p>`;
  }
  shell('Estadísticas', 'Sorteo de Navidad ' + S.meta.draw_year, seg + body);
  $app.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { S.statsTab = b.dataset.s; viewStats(); });
}

/* ---------- Cuenta ---------- */
function viewAccount() {
  shell('Cuenta', S.user.email, `
    <div class="card"><h2>Tus datos</h2>
      <button class="btn sec" id="exp">Descargar mis datos (JSON)</button>
      <button class="btn sec" id="out" style="margin-top:10px">Cerrar sesión</button></div>
    <div class="card"><h2>Cambiar contraseña</h2>
      <input id="pw0" type="password" autocomplete="current-password" placeholder="Contraseña actual" maxlength="72">
      <input id="pw1" type="password" autocomplete="new-password" placeholder="Nueva contraseña (mín. 8)" maxlength="72" style="margin-top:8px">
      <button class="btn sec" id="chg" style="margin-top:10px">Cambiar contraseña</button><div class="err" id="err0"></div></div>
    <div class="card"><h2>Borrar mi cuenta</h2><p class="muted">Elimina tu cuenta, tus décimos y tus fotos de forma definitiva.</p>
      <input id="conf" type="text" placeholder="Escribe BORRAR para confirmar" autocomplete="off">
      <button class="btn danger" id="del" style="margin-top:10px">Borrar cuenta y datos</button><div class="err" id="err"></div></div>
    <p class="legal"><a href="privacidad.html" target="_blank">Política de privacidad</a> · <a href="aviso-legal.html" target="_blank">Aviso legal</a></p>`);
  $('#chg').onclick = async () => {
    const r = await api('account/password', { method: 'POST', json: { current_password: $('#pw0').value, new_password: $('#pw1').value } });
    if (r.ok) { $('#pw0').value = $('#pw1').value = ''; $('#err0').textContent = ''; toast('Contraseña cambiada'); } else $('#err0').textContent = r.error;
  };
  $('#out').onclick = async () => { await api('auth/logout', { method: 'POST', json: {} }); S.user = null; S.tickets = null; S.stats = null; render(); };
  $('#exp').onclick = async () => {
    const r = await api('account/export');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' })); a.download = 'mis-datos-decimos.json'; a.click();
  };
  $('#del').onclick = async () => {
    if (!confirm('Se borrará tu cuenta y todos tus décimos. ¿Seguro?')) return;
    const r = await api('account/delete', { method: 'POST', json: { confirm: $('#conf').value.trim() } });
    if (r.ok) { S.user = null; S.tickets = null; S.stats = null; toast('Cuenta borrada'); render(); } else $('#err').textContent = r.error;
  };
}

/* ---------- Arranque ---------- */
(async function init() {
  render();
  const [meta, me] = await Promise.all([api('meta'), api('auth/me')]);
  if (!meta.ok) { $app.innerHTML = `<div class="wrap"><div class="card"><h2>No se pudo cargar la aplicación</h2><p>${esc(meta.error || '')}</p><button class="btn" onclick="location.reload()">Reintentar</button></div></div>`; return; }
  S.meta = meta; S.user = me.user || null;
  if (S.user) await loadTickets();
  render();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
