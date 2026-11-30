/* Garage N+1 — web pública de motos en venta + panel del equipo.
   Usa la misma base de datos (Supabase) que la app Beyond Roads. */
'use strict';

const SUPABASE_URL = 'https://mbzmrmpkrodlpebngvte.supabase.co';
const SUPABASE_KEY = 'sb_publishable_QEJFfsL8ZgMCZ2q_x9Gb-g_ZrNOJZNQ'; // clave pública (la seguridad la dan las reglas de la base)
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const KINDS = { deportiva: 'Deportiva', naked: 'Naked', aventura: 'Aventura', custom: 'Custom', cross: 'Cross / Enduro', scooter: 'Scooter', otra: 'Otra' };
const STATUS = { venta: 'En venta', reservada: 'Reservada', vendida: 'Vendida', borrador: 'Borrador (no se ve)' };
const HKINDS = { ingreso: 'Ingresó al garage', service: 'Service', aceite: 'Cambio de aceite', cubiertas: 'Cubiertas', rodada: 'Rodada', reparacion: 'Reparación', otro: 'Otro' };
const INSTAGRAM = 'https://www.instagram.com/_nmasuno';
const REDES = [
  { label: 'Instagram', url: INSTAGRAM, glyph: '\uF3F9' },
  { label: 'YouTube', url: 'https://youtube.com/@nmasun1', glyph: '\uF42C' },
  { label: 'TikTok', url: 'https://www.tiktok.com/@nmasun0', glyph: '\uF418' },
];
const ico = (glyph) => h('span', { class: 'ico', 'aria-hidden': 'true' }, glyph);

// ---------- utilidades ----------
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
const $main = document.getElementById('main');
const gs = (n) => (n == null ? null : 'Gs. ' + Number(n).toLocaleString('es-PY'));
const kmTxt = (n) => (n == null ? null : Number(n).toLocaleString('es-PY') + ' km');
const fecha = (d) => new Date(d + (d.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('es-PY', { day: 'numeric', month: 'short', year: 'numeric' });
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('on'), 2600);
}
const bikeSvg = () => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '1.4');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<circle cx="5" cy="16" r="3.2"/><circle cx="19" cy="16" r="3.2"/><path d="M8.2 16h5.3l3-6h-4l-2 3H7l-2-3"/><path d="M14 6h2.5l2.5 7"/>';
  return s;
};
const photoBox = (url, alt, badge) => h('div', { class: 'ph' }, url ? h('img', { src: url, alt, loading: 'lazy' }) : bikeSvg(), badge || null);
function statusBadge(s) {
  if (s === 'reservada') return h('span', { class: 'badge res' }, 'Reservada');
  if (s === 'vendida') return h('span', { class: 'badge sold' }, 'Vendida');
  if (s === 'borrador') return h('span', { class: 'badge draft' }, 'Borrador');
  return h('span', { class: 'badge' }, 'Historia N+1');
}
const DEF = {
  aviso: '',
  hero_titulo: 'Motos con historia.',
  hero_verde: 'Rutas sin fin.',
  hero_texto: 'Cada moto del garage N+1 viene con su historia: kilómetros, services y rodadas registradas por la comunidad.',
  cta_titulo: '¿Te gustó alguna?',
  cta_texto: 'Escribinos y te contamos todo sobre la moto. Te responde una persona del equipo N+1.',
  redes_texto: 'Rodadas, videos de las motos y novedades del garage',
  whatsapp: '',
};
let SETTINGS = null;
/** Textos y datos de la web que los administradores editan desde el panel */
async function settings() {
  if (SETTINGS) return SETTINGS;
  const { data } = await sb.from('garage_settings').select('key,value');
  SETTINGS = { ...DEF };
  for (const r of data || []) if (r.value !== '' || r.key === 'aviso' || r.key === 'whatsapp') SETTINGS[r.key] = r.value;
  return SETTINGS;
}
async function whatsapp() {
  return ((await settings()).whatsapp || '').replace(/\D/g, '');
}
function contactBtn(num, bike, cls = 'btn') {
  if (!num) return h('a', { class: cls, href: INSTAGRAM, target: '_blank', rel: 'noopener' }, ico('\uF3F9'), 'Consultar por Instagram');
  const msg = bike ? `Hola, me interesa la ${bike.brand} ${bike.model}${bike.year ? ' ' + bike.year : ''} del garage N+1` : 'Hola, quiero consultar por las motos del garage N+1';
  return h('a', { class: cls, href: `https://wa.me/${num}?text=${encodeURIComponent(msg)}`, target: '_blank', rel: 'noopener' }, ico('\uF425'), 'Consultar por WhatsApp');
}
/** Busca un video de YouTube en el texto (youtu.be, watch?v=, shorts, live) */
function youtubeId(text) {
  const m = (text || '').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:[^\s]*&)?v=|shorts\/|live\/|embed\/))([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}
const youtubeLink = (text) => ((text || '').match(/https?:\/\/(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\/[^\s]+/) || [])[0] || null;
/** Texto con los links convertidos en enlaces (sin HTML: seguro) */
function linkify(text) {
  const out = [];
  let last = 0;
  for (const m of text.matchAll(/https?:\/\/[^\s]+/g)) {
    out.push(text.slice(last, m.index));
    out.push(h('a', { href: m[0], target: '_blank', rel: 'noopener nofollow' }, m[0]));
    last = m.index + m[0].length;
  }
  out.push(text.slice(last));
  return out;
}
const setTitle = (t) => (document.title = t ? `${t} · Garage N+1` : 'Garage N+1 · Motos con historia');

// ---------- cuenta (cualquiera con cuenta de la app puede entrar) ----------
const ACC = { session: null, role: 'anon', name: '', favs: new Set() };
async function loadAccount() {
  const { data: { session } } = await sb.auth.getSession();
  ACC.session = session;
  ACC.role = 'anon';
  ACC.name = '';
  ACC.favs = new Set();
  if (session) {
    const [{ data: role }, { data: prof }, { data: favs }] = await Promise.all([
      sb.rpc('garage_my_role'),
      sb.from('profiles').select('name').eq('id', session.user.id).maybeSingle(),
      sb.from('garage_favorites').select('garage_bike_id'),
    ]);
    ACC.role = role || 'visitante';
    ACC.name = (prof?.name || session.user.email || '').split(' ')[0];
    for (const f of favs || []) ACC.favs.add(f.garage_bike_id);
  }
  renderAccount();
}
function renderAccount() {
  const slot = document.getElementById('acct');
  if (!slot) return;
  if (!ACC.session) return slot.replaceChildren(h('a', { class: 'btn small', href: '#/entrar' }, 'Entrar'));
  const team = ACC.role === 'admin' || ACC.role === 'equipo';
  slot.replaceChildren(
    h('a', { href: '#/favoritas', class: 'acct-link' }, h('span', { class: 'heart', 'aria-hidden': 'true' }, '♥'), ' Favoritas', ACC.favs.size ? ` (${ACC.favs.size})` : ''),
    team ? h('a', { href: '#/equipo', class: 'acct-link' }, ACC.role === 'admin' ? 'Panel admin' : 'Panel') : null,
    h('span', { class: 'acct-name' }, `Hola, ${ACC.name}`),
    h('button', { class: 'btn small ghost', onclick: logout }, 'Salir'));
}
async function toggleFav(b, btn) {
  if (!ACC.session) {
    toast('Entrá con tu cuenta de la app para guardar favoritas');
    location.hash = '#/entrar';
    return;
  }
  const on = ACC.favs.has(b.id);
  const { error } = on
    ? await sb.from('garage_favorites').delete().eq('garage_bike_id', b.id).eq('user_id', ACC.session.user.id)
    : await sb.from('garage_favorites').insert({ garage_bike_id: b.id });
  if (error) return toast('No se pudo guardar');
  on ? ACC.favs.delete(b.id) : ACC.favs.add(b.id);
  if (btn) btn.setAttribute('aria-pressed', String(!on));
  toast(on ? 'Quitada de tus favoritas' : 'Guardada en tus favoritas');
  renderAccount();
}
const favBtn = (b) => {
  const btn = h('button', { class: 'fav', type: 'button', 'aria-pressed': String(ACC.favs.has(b.id)), 'aria-label': `Guardar ${b.brand} ${b.model} en favoritas`, onclick: () => toggleFav(b, btn) }, '♥');
  return btn;
};

// ---------- inicio ----------
let filtro = 'todas';
async function viewHome(scrollTo) {
  setTitle();
  const [{ data: bikes, error }, num, S] = await Promise.all([
    sb.from('garage_bikes').select('id,brand,model,year,km,price_gs,kind,photos,status').neq('status', 'borrador').order('created_at', { ascending: false }),
    whatsapp(),
    settings(),
  ]);
  const enVenta = (bikes || []).filter((b) => b.status !== 'vendida');
  const vendidas = (bikes || []).filter((b) => b.status === 'vendida').slice(0, 8);
  const kinds = ['todas', ...new Set(enVenta.map((b) => b.kind))];
  const grid = h('div', { class: 'grid' });
  const pintar = () => {
    grid.replaceChildren();
    const lista = enVenta.filter((b) => filtro === 'todas' || b.kind === filtro);
    if (error) grid.append(h('div', { class: 'empty' }, h('h3', {}, 'No pudimos cargar las motos'), 'Revisá tu conexión y recargá la página.'));
    else if (!lista.length) grid.append(h('div', { class: 'empty', style: 'grid-column:1/-1' }, h('h3', {}, 'Muy pronto, nuevas motos'), 'El equipo de N+1 está preparando el garage. Seguinos en Instagram para enterarte primero.'));
    for (const b of lista) grid.append(card(b));
  };
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Filtrar por tipo' },
    kinds.length > 2 ? kinds.map((k) => h('button', { class: 'chip', 'aria-pressed': String(filtro === k), onclick: (e) => { filtro = k; chips.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c === e.currentTarget))); pintar(); } }, k === 'todas' ? 'Todas' : KINDS[k])) : null);
  pintar();
  $main.replaceChildren(
    S.aviso ? h('div', { class: 'aviso', role: 'note' }, h('div', { class: 'wrap' }, S.aviso)) : '',
    h('section', { class: 'hero' }, h('div', { class: 'wrap' },
      h('span', { class: 'tag' }, 'COMUNIDAD N+1 · PARAGUAY'),
      h('h1', {}, S.hero_titulo + ' ', h('em', {}, S.hero_verde)),
      h('p', {}, S.hero_texto),
      h('div', { class: 'row' }, h('a', { class: 'btn', href: '#/#motos' }, 'Ver motos en venta'), contactBtn(num, null, 'btn ghost')))),
    h('section', { class: 'sec', id: 'motos' }, h('div', { class: 'wrap' },
      h('div', { class: 'sec-head' }, h('div', {}, h('span', { class: 'kicker' }, 'EN VENTA AHORA'), h('h2', {}, 'El garage')), chips),
      grid)),
    vendidas.length ? h('section', { class: 'sec', id: 'vendidas' }, h('div', { class: 'wrap' },
      h('div', { class: 'sec-head' }, h('div', {}, h('span', { class: 'kicker' }, 'CONFIANZA'), h('h2', {}, 'Ya encontraron dueño'))),
      h('div', { class: 'sold-grid' }, vendidas.map((b) => h('div', { class: 'ph' }, b.photos[0] ? h('img', { src: b.photos[0], alt: `${b.brand} ${b.model} vendida`, loading: 'lazy' }) : bikeSvg(), h('b', {}, `${b.brand} ${b.model} · Vendida`)))))) : h('span', { id: 'vendidas' }),
    h('section', { class: 'sec' }, h('div', { class: 'wrap' }, h('div', { class: 'redes' },
      h('div', { class: 'redes-head' }, h('img', { src: 'logo.png', alt: 'N+1' }), h('div', {}, h('b', {}, 'Seguinos en redes'), h('span', {}, S.redes_texto))),
      h('div', { class: 'redes-grid' }, REDES.map((r) => h('a', { href: r.url, target: '_blank', rel: 'noopener', 'aria-label': `${r.label} de N+1` }, ico(r.glyph), r.label)))))),
    h('section', { class: 'cta', id: 'contacto' }, h('div', { class: 'wrap' },
      h('div', {}, h('h2', {}, S.cta_titulo), h('p', {}, S.cta_texto)),
      contactBtn(num, null, 'btn dark'))),
  );
  if (scrollTo) document.getElementById(scrollTo)?.scrollIntoView();
  else window.scrollTo(0, 0);
}
function card(b) {
  return h('div', { class: 'cardwrap' }, cardLink(b), favBtn(b));
}
function cardLink(b) {
  return h('a', { class: 'card', href: `#/moto/${b.id}`, 'aria-label': `${b.brand} ${b.model}, ver historia y precio` },
    photoBox(b.photos[0], `${b.brand} ${b.model}`, statusBadge(b.status)),
    h('div', { class: 'cbody' },
      h('div', { class: 'ctitle' }, h('h3', {}, `${b.brand} ${b.model}`), b.year ? h('span', { class: 'muted' }, b.year) : null),
      h('div', { class: 'pills' }, b.km != null ? h('span', {}, kmTxt(b.km)) : null, h('span', {}, KINDS[b.kind] || 'Moto')),
      h('div', { class: 'price' }, gs(b.price_gs) || 'Consultar precio')));
}

// ---------- detalle ----------
async function viewBike(id) {
  const [{ data: b }, { data: hist }, { data: stats }, num] = await Promise.all([
    sb.from('garage_bikes').select('*').eq('id', id).maybeSingle(),
    sb.from('garage_history').select('*').eq('garage_bike_id', id).order('happened_on', { ascending: false }),
    sb.rpc('garage_app_stats', { p_garage_bike: id }),
    whatsapp(),
  ]);
  if (!b) {
    setTitle('Moto no encontrada');
    $main.replaceChildren(h('div', { class: 'wrap' }, h('a', { class: 'back', href: '#/' }, '← Volver al garage'), h('div', { class: 'empty' }, h('h3', {}, 'Esta moto ya no está publicada'), 'Mirá las otras motos del garage.')));
    return;
  }
  setTitle(`${b.brand} ${b.model}`);
  const main = photoBox(b.photos[0], `${b.brand} ${b.model}`, statusBadge(b.status));
  const thumbs = h('div', { class: 'thumbs' });
  b.photos.forEach((u, i) => thumbs.append(h('button', { 'aria-label': `Ver foto ${i + 1}`, 'aria-current': String(i === 0), onclick: (e) => {
    main.querySelector('img').src = u;
    thumbs.querySelectorAll('button').forEach((x) => x.setAttribute('aria-current', String(x === e.currentTarget)));
  } }, h('img', { src: u, alt: '', loading: 'lazy' }))));
  const st = Array.isArray(stats) ? stats[0] : stats;
  const services = (hist || []).filter((x) => ['service', 'aceite', 'cubiertas', 'reparacion'].includes(x.kind)).length;
  $main.replaceChildren(h('div', { class: 'wrap' },
    h('a', { class: 'back', href: '#/' }, '← Volver al garage'),
    h('div', { class: 'detail' },
      h('div', { class: 'gal' }, main, b.photos.length > 1 ? thumbs : null),
      h('div', { class: 'info' },
        h('span', { class: 'kicker' }, (KINDS[b.kind] || 'Moto').toUpperCase() + (b.year ? ' · ' + b.year : '')),
        h('h1', {}, `${b.brand} ${b.model}`),
        h('p', { class: 'price' }, b.status === 'vendida' ? 'Vendida' : gs(b.price_gs) || 'Consultar precio'),
        h('div', { class: 'stats' },
          b.km != null ? h('div', { class: 'stat' }, h('b', {}, Number(b.km).toLocaleString('es-PY')), h('span', {}, 'km')) : null,
          h('div', { class: 'stat' }, h('b', {}, String(services)), h('span', {}, services === 1 ? 'service registrado' : 'services registrados')),
          st && Number(st.rides) > 0 ? h('div', { class: 'stat' }, h('b', {}, String(st.rides)), h('span', {}, 'rodadas con N+1')) : null),
        b.description ? h('p', { class: 'desc' }, linkify(b.description)) : null,
        h('div', { class: 'row' },
          b.status !== 'vendida' ? contactBtn(num, b) : null,
          (() => { const f = favBtn(b); f.classList.add('inline'); return f; })(),
          youtubeLink(b.description) ? h('a', { class: 'btn ghost', href: youtubeLink(b.description), target: '_blank', rel: 'noopener' }, ico('\uF42C'), 'Ver en YouTube') : null))),
    youtubeId(b.description) ? h('div', { class: 'video' }, h('iframe', { src: `https://www.youtube-nocookie.com/embed/${youtubeId(b.description)}?rel=0`, title: `Video de la ${b.brand} ${b.model}`, loading: 'lazy', allow: 'accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' })) : null,
    h('section', { class: 'hist', 'aria-labelledby': 'h-hist' },
      h('h2', { id: 'h-hist' }, 'La historia de la moto'),
      hist && hist.length ? h('ol', { class: 'tl' }, hist.map((x, i) => h('li', {},
        h('span', { class: 'dot' + (i === 0 ? ' full' : '') }),
        h('div', {}, h('b', {}, x.title), h('small', {}, [fecha(x.happened_on), x.km != null ? kmTxt(x.km) : null, x.note || null].filter(Boolean).join(' · '))))))
        : h('p', { class: 'muted' }, 'El equipo todavía no cargó la historia de esta moto.'))));
  window.scrollTo(0, 0);
}

// ---------- panel del equipo ----------
let ME = null;
async function viewTeam() {
  setTitle('Equipo');
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return loginForm();
  ME = session.user;
  const { data: team } = await sb.rpc('garage_team_list');
  const mine = (team || []).find((t) => t.user_id === ME.id);
  if (!mine) {
    $main.replaceChildren(h('div', { class: 'wrap panel' }, h('div', { class: 'box' },
      h('h2', {}, 'Este panel es solo para el equipo del garage'),
      h('p', { class: 'muted' }, `Entraste como ${ME.email}. Podés guardar motos en tus favoritas. Si sos del equipo, pedile a un administrador que te sume con este correo.`),
      h('div', { class: 'row' }, h('a', { class: 'btn small', href: '#/' }, 'Ver motos'), h('a', { class: 'btn small ghost', href: '#/favoritas' }, 'Mis favoritas')))));
    return;
  }
  const { data: bikes } = await sb.from('garage_bikes').select('id,brand,model,year,price_gs,status,photos,updated_at').order('updated_at', { ascending: false });
  const isAdmin = mine.is_admin;
  const sections = [
    h('div', { class: 'sec-head' }, h('div', {}, h('span', { class: 'kicker' }, isAdmin ? 'PANEL DE ADMINISTRACIÓN' : 'PANEL DEL EQUIPO'), h('h2', { style: 'font-size:34px' }, `Hola, ${mine.name || ME.email}`)),
      h('div', { class: 'row' }, h('a', { class: 'btn', href: '#/equipo/moto/nueva' }, '+ Cargar moto'), h('button', { class: 'btn ghost small', onclick: logout }, 'Cerrar sesión'))),
    isAdmin ? h('nav', { class: 'chips', 'aria-label': 'Secciones del panel' },
      [['p-motos', 'Motos'], ['p-textos', 'Textos de la web'], ['p-equipo', 'Equipo']].map(([id, t]) => h('button', { class: 'chip', type: 'button', onclick: () => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }) }, t))) : null,
    h('div', { class: 'box', id: 'p-motos' }, h('h2', {}, `Motos del garage (${(bikes || []).length})`),
      bikes && bikes.length ? h('div', { class: 'list' }, bikes.map((b) => {
        const st = h('select', { 'aria-label': `Estado de ${b.brand} ${b.model}`, class: 'mini', onchange: async () => {
          const { error } = await sb.from('garage_bikes').update({ status: st.value }).eq('id', b.id);
          toast(error ? 'No se pudo cambiar el estado' : `${b.brand} ${b.model}: ${STATUS[st.value]}`);
        } }, Object.entries(STATUS).map(([k, v]) => h('option', { value: k, selected: b.status === k }, v)));
        return h('div', { class: 'item wrapit' },
          h('div', { class: 'thumb' }, b.photos[0] ? h('img', { src: b.photos[0], alt: '' }) : bikeSvg()),
          h('div', { class: 'grow' }, h('b', {}, `${b.brand} ${b.model}${b.year ? ' ' + b.year : ''}`), h('span', { class: 'muted' }, gs(b.price_gs) || 'sin precio')),
          st,
          h('a', { class: 'btn small ghost', href: `#/equipo/moto/${b.id}` }, 'Editar'),
          b.status !== 'borrador' ? h('a', { class: 'btn small ghost', href: `#/moto/${b.id}`, target: '_blank' }, 'Ver') : null,
          isAdmin ? h('button', { class: 'btn small danger', onclick: () => deleteBike(b) }, 'Borrar') : null);
      }))
        : h('p', { class: 'muted' }, 'Todavía no hay motos. Tocá "Cargar moto" para publicar la primera.')),
  ];
  if (isAdmin) sections.push(await textsBox(), teamBox(team));
  else sections.push(h('p', { class: 'muted' }, 'Para borrar motos o cambiar los textos de la web, pedíselo a un administrador.'));
  $main.replaceChildren(h('div', { class: 'wrap panel' }, sections));
}
/** Borra la moto, su historia y sus fotos (solo administradores) */
async function deleteBike(b) {
  if (!confirm(`¿Borrar para siempre la ${b.brand} ${b.model}?\n\nSe borran también sus fotos y su historia. No se puede deshacer.\nSi solo querés ocultarla, cambiá el estado a "Borrador".`)) return;
  const paths = (b.photos || []).map((u) => u.split('/object/public/garage/')[1]).filter(Boolean).map(decodeURIComponent);
  const { error } = await sb.from('garage_bikes').delete().eq('id', b.id);
  if (error) return toast('No se pudo borrar');
  if (paths.length) await sb.storage.from('garage').remove(paths);
  toast('Moto borrada');
  if (location.hash.startsWith('#/equipo/moto/')) location.hash = '#/equipo';
  else viewTeam();
}
function loginForm(next = '#/equipo') {
  const err = h('p', { class: 'err', role: 'alert' });
  const email = h('input', { type: 'email', required: true, autocomplete: 'email', id: 'l-email' });
  const pass = h('input', { type: 'password', required: true, autocomplete: 'current-password', id: 'l-pass' });
  const btn = h('button', { class: 'btn', type: 'submit' }, 'Entrar');
  const form = h('form', { class: 'box form', style: 'max-width:440px', onsubmit: async (e) => {
    e.preventDefault();
    err.textContent = '';
    btn.setAttribute('aria-busy', 'true');
    const { error } = await sb.auth.signInWithPassword({ email: email.value.trim(), password: pass.value });
    btn.removeAttribute('aria-busy');
    if (error) return (err.textContent = error.message.includes('Invalid') ? 'Correo o contraseña incorrectos.' : 'No se pudo entrar. Probá de nuevo.');
    await loadAccount();
    toast(`¡Hola, ${ACC.name}!`);
    if (location.hash === next) route(); else location.hash = next;
  } },
    h('h2', { class: 'full' }, 'Entrar con tu cuenta N+1'),
    h('p', { class: 'muted full', style: 'margin:0' }, 'Usá el mismo correo y contraseña de la app N+1. ¿No tenés cuenta? Bajate la app y registrate.'),
    h('label', { class: 'full', for: 'l-email' }, 'Correo', email),
    h('label', { class: 'full', for: 'l-pass' }, 'Contraseña', pass),
    err, h('div', { class: 'full' }, btn));
  $main.replaceChildren(h('div', { class: 'wrap panel' }, form));
}
async function logout() {
  await sb.auth.signOut();
  await loadAccount();
  location.hash = '#/';
}
async function textsBox() {
  SETTINGS = null;
  const S = await settings();
  const fields = [
    ['aviso', 'Aviso arriba de todo (vacío = no se muestra)', 'text', 'Ej.: Este sábado rodada abierta desde el garage'],
    ['hero_titulo', 'Título principal', 'text'],
    ['hero_verde', 'Título en verde', 'text'],
    ['hero_texto', 'Texto de la portada', 'area'],
    ['cta_titulo', 'Título del contacto', 'text'],
    ['cta_texto', 'Texto del contacto', 'area'],
    ['redes_texto', 'Texto de la sección de redes', 'text'],
    ['whatsapp', 'WhatsApp de contacto (con 595, sin el 0)', 'tel', '595981123456'],
  ];
  const inputs = {};
  const form = h('form', { class: 'box form', id: 'p-textos', onsubmit: async (e) => {
    e.preventDefault();
    const rows = fields.map(([k]) => ({ key: k, value: inputs[k].value.trim() }));
    const wa = rows.find((r) => r.key === 'whatsapp');
    wa.value = wa.value.replace(/\D/g, '');
    if (wa.value && (wa.value.length < 10 || !wa.value.startsWith('595'))) return toast('El WhatsApp va con el código de país: 595 y el número sin el 0');
    for (const r of rows) if (!r.value && r.key !== 'aviso' && r.key !== 'whatsapp') r.value = DEF[r.key];
    const { error } = await sb.from('garage_settings').upsert(rows);
    if (error) return toast('No se pudo guardar');
    SETTINGS = null;
    toast('Textos guardados: ya se ven en la web');
    viewTeam();
  } },
    h('h2', { class: 'full' }, 'Textos de la web'),
    h('p', { class: 'muted full', style: 'margin:0' }, 'Lo que cambies acá se ve al instante en la web. Si dejás un campo vacío vuelve al texto original.'),
    fields.map(([k, label, type, ph]) => {
      const el = type === 'area' ? h('textarea', { id: 's-' + k, maxlength: 600 }) : h('input', { id: 's-' + k, maxlength: type === 'tel' ? 20 : 120, inputmode: type === 'tel' ? 'tel' : null, placeholder: ph || '' });
      el.value = S[k] || '';
      inputs[k] = el;
      return h('label', { class: type === 'area' || k === 'aviso' ? 'full' : '', for: 's-' + k }, label, el);
    }),
    h('div', { class: 'full row' }, h('button', { class: 'btn', type: 'submit' }, 'Guardar textos'), h('a', { class: 'btn ghost', href: '#/', target: '_blank' }, 'Ver la web')));
  return form;
}
function teamBox(team) {
  const email = h('input', { type: 'email', id: 't-email', placeholder: 'correo@ejemplo.com' });
  const asAdmin = h('input', { type: 'checkbox', id: 't-admin', style: 'min-height:auto;width:20px;height:20px' });
  return h('div', { class: 'box', id: 'p-equipo' }, h('h2', {}, 'Equipo'),
    h('p', { class: 'muted', style: 'margin:0 0 12px' }, 'Todos cargan y editan motos. Los administradores además borran motos, cambian los textos de la web y manejan el equipo.'),
    h('div', { class: 'list' }, (team || []).map((t) => h('div', { class: 'item wrapit' },
      h('div', { class: 'grow' }, h('b', {}, t.name || t.email), h('span', { class: 'muted' }, `${t.email}${t.is_admin ? ' · administrador' : ' · equipo'}`)),
      t.user_id !== ME.id ? h('button', { class: 'btn small ghost', onclick: async () => {
        if (!confirm(t.is_admin ? `¿Quitarle el permiso de administrador a ${t.name || t.email}?` : `¿Hacer administrador a ${t.name || t.email}? Va a poder borrar motos y cambiar la web.`)) return;
        const { error } = await sb.rpc('garage_team_set_admin', { p_user: t.user_id, p_admin: !t.is_admin });
        if (error) toast('No se pudo cambiar'); else viewTeam();
      } }, t.is_admin ? 'Quitar admin' : 'Hacer admin') : null,
      t.user_id !== ME.id ? h('button', { class: 'btn small danger', onclick: async () => {
        if (!confirm(`¿Quitar a ${t.name || t.email} del equipo?`)) return;
        const { error } = await sb.rpc('garage_team_remove', { p_user: t.user_id });
        if (error) toast('No se pudo quitar'); else viewTeam();
      } }, 'Quitar') : null))),
    h('form', { class: 'form', style: 'margin-top:14px', onsubmit: async (e) => {
      e.preventDefault();
      const { data, error } = await sb.rpc('garage_team_add', { p_email: email.value, p_admin: asAdmin.checked });
      if (error) return toast('No se pudo sumar');
      if (data === 'no_account') return toast('Ese correo no tiene cuenta en la app N+1. Que se registre primero.');
      toast('Sumado al equipo');
      viewTeam();
    } }, h('label', { for: 't-email' }, 'Sumar por el correo de su cuenta en la app', email),
      h('label', { for: 't-admin', class: 'check' }, asAdmin, 'Sumar como administrador'),
      h('div', { class: 'full' }, h('button', { class: 'btn small', type: 'submit' }, 'Sumar al equipo'))));
}

// ---------- cargar / editar moto ----------
async function viewEditor(id) {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return loginForm();
  ME = session.user;
  let b = { brand: '', model: '', year: null, km: null, price_gs: null, kind: 'deportiva', description: '', photos: [], status: 'borrador', bike_id: null };
  if (id !== 'nueva') {
    const { data } = await sb.from('garage_bikes').select('*').eq('id', id).maybeSingle();
    if (!data) return toast('No se encontró la moto'), (location.hash = '#/equipo');
    b = data;
  }
  setTitle(id === 'nueva' ? 'Cargar moto' : `Editar ${b.brand} ${b.model}`);
  const { data: isAdmin } = await sb.rpc('is_garage_admin');
  const { data: myBikes } = await sb.from('bikes').select('id,brand,model').eq('user_id', ME.id);
  const f = {
    brand: h('input', { id: 'f-brand', required: true, maxlength: 40, value: b.brand, placeholder: 'Kawasaki' }),
    model: h('input', { id: 'f-model', required: true, maxlength: 60, value: b.model, placeholder: 'ZX-6R' }),
    year: h('input', { id: 'f-year', type: 'number', min: 1950, max: 2100, value: b.year ?? '' }),
    km: h('input', { id: 'f-km', type: 'number', min: 0, value: b.km ?? '' }),
    price: h('input', { id: 'f-price', type: 'number', min: 0, step: 1000, value: b.price_gs ?? '', placeholder: '45000000' }),
    kind: h('select', { id: 'f-kind' }, Object.entries(KINDS).map(([k, v]) => h('option', { value: k, selected: b.kind === k }, v))),
    status: h('select', { id: 'f-status' }, Object.entries(STATUS).map(([k, v]) => h('option', { value: k, selected: b.status === k }, v))),
    link: h('select', { id: 'f-link' }, h('option', { value: '' }, 'No vincular'), (myBikes || []).map((m) => h('option', { value: m.id, selected: b.bike_id === m.id }, `${m.brand} ${m.model}`))),
    desc: h('textarea', { id: 'f-desc', maxlength: 3000 }),
  };
  f.desc.value = b.description || '';
  let photos = [...(b.photos || [])];
  const photoWrap = h('div', { class: 'photos' });
  const drawPhotos = () => {
    photoWrap.replaceChildren(...photos.map((u, i) => h('div', { class: 'photo' },
      h('img', { src: u, alt: `Foto ${i + 1}` }),
      i === 0 ? h('span', { class: 'cover' }, 'Portada') : null,
      h('div', { class: 'tools' },
        i > 0 ? h('button', { type: 'button', onclick: () => { photos.unshift(...photos.splice(i, 1)); drawPhotos(); } }, 'Portada') : h('span'),
        h('button', { type: 'button', onclick: () => { photos.splice(i, 1); drawPhotos(); } }, 'Quitar')))));
  };
  drawPhotos();
  const fileIn = h('input', { type: 'file', accept: 'image/*', multiple: true, id: 'f-files', onchange: async () => {
    const files = [...fileIn.files].slice(0, 12 - photos.length);
    if (!files.length) return toast('Máximo 12 fotos');
    toast(`Subiendo ${files.length} foto${files.length > 1 ? 's' : ''}…`);
    for (const file of files) {
      try {
        const blob = await shrink(file);
        const path = `${ME.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        const { error } = await sb.storage.from('garage').upload(path, blob, { contentType: 'image/jpeg' });
        if (error) throw error;
        photos.push(sb.storage.from('garage').getPublicUrl(path).data.publicUrl);
        drawPhotos();
      } catch {
        toast('Una foto no se pudo subir');
      }
    }
    fileIn.value = '';
    toast('Fotos listas. Acordate de guardar.');
  } });
  const err = h('p', { class: 'err full', role: 'alert' });
  const save = h('button', { class: 'btn', type: 'submit' }, 'Guardar');
  const num = (el) => (el.value === '' ? null : Number(el.value));
  const form = h('form', { class: 'box form', onsubmit: async (e) => {
    e.preventDefault();
    err.textContent = '';
    const row = { brand: f.brand.value.trim(), model: f.model.value.trim(), year: num(f.year), km: num(f.km), price_gs: num(f.price), kind: f.kind.value, status: f.status.value, bike_id: f.link.value || null, description: f.desc.value.trim(), photos };
    if (!row.brand || !row.model) return (err.textContent = 'Falta la marca o el modelo.');
    save.setAttribute('aria-busy', 'true');
    const q = id === 'nueva' ? sb.from('garage_bikes').insert(row).select('id').single() : sb.from('garage_bikes').update(row).eq('id', id).select('id').single();
    const { data, error } = await q;
    save.removeAttribute('aria-busy');
    if (error) return (err.textContent = 'No se pudo guardar. Revisá los datos.');
    toast(row.status === 'borrador' ? 'Guardada como borrador (no se ve en la web)' : 'Moto publicada');
    if (id === 'nueva') location.hash = `#/equipo/moto/${data.id}`;
  } },
    h('h2', { class: 'full' }, id === 'nueva' ? 'Cargar moto' : `${b.brand} ${b.model}`),
    h('label', { for: 'f-brand' }, 'Marca', f.brand), h('label', { for: 'f-model' }, 'Modelo', f.model),
    h('label', { for: 'f-year' }, 'Año', f.year), h('label', { for: 'f-km' }, 'Kilómetros', f.km),
    h('label', { for: 'f-price' }, 'Precio en guaraníes', f.price), h('label', { for: 'f-kind' }, 'Tipo', f.kind),
    h('label', { for: 'f-status' }, 'Estado', f.status),
    h('label', { for: 'f-link' }, 'Vincular con tu moto en la app (suma sus rodadas)', f.link),
    h('label', { class: 'full', for: 'f-desc' }, 'Descripción (si pegás el link del video de YouTube, se muestra el video en la ficha)', f.desc),
    h('div', { class: 'full' }, h('label', { for: 'f-files' }, 'Fotos (hasta 12; la primera es la portada)', fileIn), h('div', { style: 'margin-top:10px' }, photoWrap)),
    err,
    h('div', { class: 'full row' }, save, h('a', { class: 'btn ghost', href: '#/equipo' }, 'Volver'), id !== 'nueva' && b.status !== 'borrador' ? h('a', { class: 'btn ghost', href: `#/moto/${id}`, target: '_blank' }, 'Ver en la web') : null,
      id !== 'nueva' && isAdmin ? h('button', { class: 'btn danger', type: 'button', onclick: () => deleteBike(b) }, 'Borrar moto') : null));
  const parts = [form];
  if (id !== 'nueva') parts.push(await historyBox(id));
  $main.replaceChildren(h('div', { class: 'wrap panel' }, parts));
  window.scrollTo(0, 0);
}
async function historyBox(gid) {
  const { data: hist } = await sb.from('garage_history').select('*').eq('garage_bike_id', gid).order('happened_on', { ascending: false });
  const kind = h('select', { id: 'h-kind' }, Object.entries(HKINDS).map(([k, v]) => h('option', { value: k }, v)));
  const title = h('input', { id: 'h-title', maxlength: 80, required: true, placeholder: 'Service completo' });
  const date = h('input', { id: 'h-date', type: 'date', value: new Date().toISOString().slice(0, 10), required: true });
  const km = h('input', { id: 'h-km', type: 'number', min: 0 });
  const note = h('input', { id: 'h-note', maxlength: 500, placeholder: 'Aceite, filtros y frenos' });
  kind.addEventListener('change', () => { if (!title.value) title.value = HKINDS[kind.value]; });
  let editing = null; // registro que se está corrigiendo
  const submit = h('button', { class: 'btn small', type: 'submit' }, 'Agregar a la historia');
  const cancel = h('button', { class: 'btn small ghost', type: 'button', hidden: true, onclick: () => viewEditor(gid) }, 'Cancelar');
  return h('div', { class: 'box' }, h('h2', {}, 'Historia de la moto'),
    h('div', { class: 'list' }, (hist || []).map((x) => h('div', { class: 'item wrapit' },
      h('div', { class: 'grow' }, h('b', {}, x.title), h('span', { class: 'muted' }, [fecha(x.happened_on), x.km != null ? kmTxt(x.km) : null, x.note || null].filter(Boolean).join(' · '))),
      h('button', { class: 'btn small ghost', onclick: () => {
        editing = x.id;
        kind.value = x.kind; title.value = x.title; date.value = x.happened_on; km.value = x.km ?? ''; note.value = x.note || '';
        submit.textContent = 'Guardar cambios';
        cancel.hidden = false;
        title.focus();
      } }, 'Editar'),
      h('button', { class: 'btn small danger', onclick: async () => {
        if (!confirm('¿Borrar este registro de la historia?')) return;
        const { error } = await sb.from('garage_history').delete().eq('id', x.id);
        if (error) toast('No se pudo borrar'); else viewEditor(gid);
      } }, 'Borrar')))),
    h('form', { class: 'form', style: 'margin-top:14px', onsubmit: async (e) => {
      e.preventDefault();
      const row = { kind: kind.value, title: title.value.trim() || HKINDS[kind.value], happened_on: date.value, km: km.value === '' ? null : Number(km.value), note: note.value.trim() };
      const { error } = editing ? await sb.from('garage_history').update(row).eq('id', editing) : await sb.from('garage_history').insert({ garage_bike_id: gid, ...row });
      if (error) return toast('No se pudo guardar');
      toast(editing ? 'Registro corregido' : 'Agregado a la historia');
      viewEditor(gid);
    } },
      h('label', { for: 'h-kind' }, 'Qué fue', kind), h('label', { for: 'h-title' }, 'Título', title),
      h('label', { for: 'h-date' }, 'Fecha', date), h('label', { for: 'h-km' }, 'Kilómetros en ese momento', km),
      h('label', { class: 'full', for: 'h-note' }, 'Detalle (opcional)', note),
      h('div', { class: 'full row' }, submit, cancel)));
}
/** Achica la foto antes de subirla (máx. 1600 px, JPEG) para que cargue rápido y no ocupe espacio */
function shrink(file) {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      c.toBlob((b) => (b ? ok(b) : fail(new Error('foto'))), 'image/jpeg', 0.82);
    };
    img.onerror = fail;
    img.src = URL.createObjectURL(file);
  });
}

// ---------- mis favoritas ----------
async function viewFavs() {
  setTitle('Mis favoritas');
  if (!ACC.session) return loginForm('#/favoritas');
  const { data: favs } = await sb.from('garage_favorites').select('garage_bike_id, garage_bikes(id,brand,model,year,km,price_gs,kind,photos,status)').order('created_at', { ascending: false });
  const bikes = (favs || []).map((f) => f.garage_bikes).filter(Boolean);
  $main.replaceChildren(h('div', { class: 'wrap panel' },
    h('div', {}, h('span', { class: 'kicker' }, 'TU CUENTA'), h('h2', { style: 'font-size:34px' }, 'Mis favoritas')),
    bikes.length ? h('div', { class: 'grid' }, bikes.map(card))
      : h('div', { class: 'empty' }, h('h3', {}, 'Todavía no guardaste motos'), 'Tocá el corazón de una moto para tenerla a mano.')));
}

// ---------- rutas ----------
async function route() {
  const hash = location.hash || '#/';
  const [path, anchor] = hash.slice(1).split('#');
  const p = path.split('/').filter(Boolean);
  try {
    if (p[0] === 'moto' && p[1]) await viewBike(p[1]);
    else if (p[0] === 'equipo' && p[1] === 'moto' && p[2]) await viewEditor(p[2]);
    else if (p[0] === 'equipo') await viewTeam();
    else if (p[0] === 'entrar') ACC.session ? (location.hash = '#/') : loginForm('#/');
    else if (p[0] === 'favoritas') await viewFavs();
    else await viewHome(anchor);
  } catch (e) {
    console.error(e);
    $main.replaceChildren(h('div', { class: 'wrap panel' }, h('div', { class: 'empty' }, h('h3', {}, 'Algo salió mal'), 'Recargá la página en un momento.')));
  }
  $main.focus({ preventScroll: true });
}
// Intro: se puede saltar tocando o con una tecla; al terminar se saca de la página
(function intro() {
  const el = document.getElementById('intro');
  if (!el || document.documentElement.classList.contains('no-intro')) return el && el.remove();
  document.body.style.overflow = 'hidden';
  const end = () => {
    if (!el.isConnected) return;
    el.classList.add('gone');
    document.body.style.overflow = '';
    setTimeout(() => el.remove(), 320);
  };
  el.addEventListener('click', end);
  el.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') && end());
  el.addEventListener('animationend', (e) => e.target === el && e.animationName === 'i-out' && end());
  el.focus();
})();
window.addEventListener('hashchange', route);
loadAccount().finally(route);
