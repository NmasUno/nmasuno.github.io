/* Garage N+1 — marketplace de motos.
   N+1 publica sus motos y particulares venden las suyas con un proceso: datos y fotos →
   documentación privada → revisión del equipo → contrato firmado → publicada.
   Usa la misma base de datos (Supabase) que la app N+1. */
'use strict';

const SUPABASE_URL = 'https://mbzmrmpkrodlpebngvte.supabase.co';
const SUPABASE_KEY = 'sb_publishable_QEJFfsL8ZgMCZ2q_x9Gb-g_ZrNOJZNQ'; // clave pública (la seguridad la dan las reglas de la base)
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
// Enlace del correo "Cambiar contraseña" (sirve para la app y para la web)
let RECOVERY = /type=recovery/.test(location.hash) || new URLSearchParams(location.search).has('clave');
sb.auth.onAuthStateChange((event) => { if (event === 'PASSWORD_RECOVERY') { RECOVERY = true; setTimeout(() => route(), 0); } });

const KINDS = { deportiva: 'Deportiva', naked: 'Naked', aventura: 'Aventura', custom: 'Custom', cross: 'Cross / Enduro', scooter: 'Scooter', otra: 'Otra' };
const STATUS = {
  borrador: 'Borrador (no se ve)', revision: 'En revisión', contrato: 'Falta el contrato firmado', venta: 'En venta',
  reservada: 'Reservada', vendida: 'Vendida', rechazada: 'Con cambios pedidos', retirada: 'Retirada',
};
const PUBLIC = ['venta', 'reservada', 'vendida'];
const HKINDS = { ingreso: 'Ingresó al garage', service: 'Service', aceite: 'Cambio de aceite', cubiertas: 'Cubiertas', rodada: 'Rodada', reparacion: 'Reparación', otro: 'Otro' };
const DOCS = { cedula_verde: 'Cédula verde', habilitacion: 'Habilitación', titulo: 'Título / factura', contrato_firmado: 'Contrato firmado', comprobante_pago: 'Comprobante de pago', otro: 'Otro documento' };
const PLANS = { destacado: 'Destacada', fijado: 'Fijada arriba' };
const PLAN_INFO = { destacado: 'Aparece antes que las demás, con el sello ★', fijado: 'Queda primera de todo el garage' };
const PROMO_DAYS = [7, 15, 30];
// Accesorios: se publican y se venden por separado de la moto
const ACC_KINDS = { casco: 'Cascos', indumentaria: 'Indumentaria', escape: 'Escapes', equipaje: 'Baúles y equipaje', electronica: 'Electrónica y GPS', repuesto: 'Repuestos', acc_otro: 'Otros accesorios' };
const COND = { nuevo: 'Nuevo', usado: 'Usado' };
const isAcc = (b) => !!b && b.item_type === 'accesorio';
const itemName = (b) => (isAcc(b) ? `${b.model} (${b.brand})` : `${b.brand} ${b.model}`);
const FEES = { gratis: 'Publicación gratis', pendiente: 'Falta el pago de la publicación', pagado: 'Publicación paga', pro: 'Cuenta profesional' };
const numSet = (v) => { const n = Number(String(v || '').replace(/\D/g, '')); return n > 0 ? n : 0; };
const PRO_MONTHS = [1, 3, 6, 12];
// Comisión de N+1: condición para publicar en la web (todos los vendedores)
const pctTxt = (S) => (S.comision_pct ? `${String(S.comision_pct).replace('.', ',')}%` : 'la comisión vigente');
const commissionCheck = (S, what) => h('label', { class: 'full check', for: 'c-com' },
  h('input', { type: 'checkbox', id: 'c-com', class: 'cb', required: true }),
  h('span', {}, `Acepto que, si vendo ${what} a alguien que llegó por el Garage N+1, le pago a N+1 ${S.comision_pct ? 'una comisión del ' + pctTxt(S) : 'la comisión vigente'} del precio final de venta, y aviso la venta desde "Mis publicaciones". `, h('a', { href: '#/legal/terminos', target: '_blank' }, 'Ver términos'), '.'));
// Precio de una promoción: por día si el equipo cargó el precio diario; si no, los paquetes de 7, 15 y 30 días
function promoPrice(S, plan, days) {
  const perDay = numSet(S[`precio_${plan}_dia`]);
  if (perDay) return perDay * days;
  return numSet(S[`precio_${plan}_${days}`] || (days === 30 ? S[`precio_${plan}`] : ''));
}
const promoTxt = (S, plan, days) => `${PLANS[plan]} por ${days || 30} días${promoPrice(S, plan, days || 30) ? ' · ' + gs(String(promoPrice(S, plan, days || 30))) : ''}`;
const INSTAGRAM = 'https://www.instagram.com/_nmasuno';
const REDES = [
  { label: 'Instagram', url: INSTAGRAM, glyph: '' },
  { label: 'YouTube', url: 'https://youtube.com/@nmasun1', glyph: '' },
  { label: 'TikTok', url: 'https://www.tiktok.com/@nmasun0', glyph: '' },
];

// ---------- utilidades ----------
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false && c !== '') el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
const ico = (glyph) => h('span', { class: 'ico', 'aria-hidden': 'true' }, glyph);
const $main = document.getElementById('main');
const gs = (n) => (n == null ? null : 'Gs. ' + Number(n).toLocaleString('es-PY'));
const kmTxt = (n) => (n == null ? null : Number(n).toLocaleString('es-PY') + ' km');
const fecha = (d) => new Date(d + (d.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('es-PY', { day: 'numeric', month: 'short', year: 'numeric' });
const hoy = () => new Date().toISOString().slice(0, 10);
const enDias = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('on'), 3000);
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
const photoBox = (url, alt, ...badges) => h('div', { class: 'ph' }, url ? h('img', { src: url, alt, loading: 'lazy' }) : bikeSvg(), h('div', { class: 'badges' }, badges));
function badgesFor(b) {
  const out = [];
  const acc = isAcc(b);
  if (b.status === 'vendida') out.push(h('span', { class: 'badge sold' }, acc ? 'Vendido' : 'Vendida'));
  else if (b.status === 'reservada') out.push(h('span', { class: 'badge res' }, acc ? 'Reservado' : 'Reservada'));
  else if (!PUBLIC.includes(b.status)) out.push(h('span', { class: 'badge draft' }, STATUS[b.status]));
  if (b.status !== 'vendida' && b.featured === 'fijado') out.push(h('span', { class: 'badge pin' }, '★ Top'));
  else if (b.status !== 'vendida' && b.featured === 'destacado') out.push(h('span', { class: 'badge pin' }, acc ? '★ Destacado' : '★ Destacada'));
  out.push(h('span', { class: 'badge' }, b.owner_type !== 'particular' ? 'Garage N+1' : acc ? 'Revisado por N+1' : 'Verificada N+1'));
  return out;
}
/** Busca un video de YouTube en el texto (youtu.be, watch?v=, shorts, live) */
function youtubeId(text) {
  const m = (text || '').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:[^\s]*&)?v=|shorts\/|live\/|embed\/))([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}
// Video de presentación: Instagram, YouTube o TikTok -> datos para incrustar
function videoInfo(url) {
  if (!url) return null;
  let m = url.match(/instagram\.com\/(?:[\w.]+\/)?(reels?|p|tv)\/([\w-]+)/i);
  if (m) { const r = m[1].toLowerCase().startsWith('reel'); return { net: 'Instagram', icon: '\uf3f9', vertical: r, src: `https://www.instagram.com/${r ? 'reel' : 'p'}/${m[2]}/embed/`, url }; }
  const yt = youtubeId(url);
  if (yt) return { net: 'YouTube', icon: '\uf42c', vertical: /\/shorts\//.test(url), src: `https://www.youtube-nocookie.com/embed/${yt}?rel=0`, url };
  m = url.match(/tiktok\.com\/@[\w.-]+\/video\/(\d+)/i);
  if (m) return { net: 'TikTok', icon: '\uf418', vertical: true, src: `https://www.tiktok.com/embed/v2/${m[1]}`, url };
  if (/^https:\/\/([a-z0-9-]+\.)*tiktok\.com\//i.test(url)) return { net: 'TikTok', icon: '\uf418', vertical: true, src: null, url };
  return null;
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
const busy = (btn, on) => (on ? btn.setAttribute('aria-busy', 'true') : btn.removeAttribute('aria-busy'));

// ---------- ajustes que editan los administradores ----------
const DEF = {
  aviso: '',
  hero_titulo: 'No es suficiente ser bueno,',
  hero_verde: 'si puedes ser N+1.',
  hero_texto: 'Comprá y vendé motos con la confianza de N+1: cada publicación tiene su historia y su documentación verificada por el equipo.',
  cta_titulo: '¿Te gustó alguna?',
  cta_texto: 'Escribinos y te contamos todo sobre la moto. Te responde una persona del equipo N+1.',
  redes_texto: 'Rodadas, videos de las motos y novedades del garage',
  whatsapp: '',
  comision_pct: '',
  precio_destacado: '',
  precio_fijado: '',
  dias_destacado: '30',
  datos_transferencia: '',
  contrato_clausulas: '',
  contrato_aprobado: 'no',
  cotizacion_usd: '',
  app_play_url: '',
  app_ios_url: '',
};
let SETTINGS = null;
async function settings() {
  if (SETTINGS) return SETTINGS;
  const { data } = await sb.from('garage_settings').select('key,value');
  SETTINGS = { ...DEF };
  for (const r of data || []) if (r.value !== '' || ['aviso', 'whatsapp', 'cotizacion_usd', 'comision_pct', 'precio_destacado', 'precio_fijado', 'datos_transferencia', 'contrato_clausulas', 'empresa_nombre', 'empresa_ruc', 'empresa_domicilio', 'empresa_correo'].includes(r.key)) SETTINGS[r.key] = r.value;
  return SETTINGS;
}
async function whatsapp() {
  return ((await settings()).whatsapp || '').replace(/\D/g, '');
}
// Precio en guaraníes o en dólares, según cómo se publicó la moto
const priceTxt = (b) => (b.price_usd ? `USD ${Number(b.price_usd).toLocaleString('es-PY')}` : gs(b.price_gs));
const RATE = () => Number(String((SETTINGS && SETTINGS.cotizacion_usd) || '').replace(/\D/g, '')) || 0;
const accPrice = (b, a) => { const v = Number((b.accessory_prices || {})[a]); return Number.isFinite(v) && v > 0 ? v : 0; };
const accTotal = (b, acc) => acc.reduce((t, a) => t + accPrice(b, a), 0);
const usdN = (n) => Math.round(n).toLocaleString('es-PY');
const soldTxt = (b) => (b.sold_price_usd ? `USD ${Number(b.sold_price_usd).toLocaleString('es-PY')}` : gs(b.sold_price_gs));
// Precio publicado vs. precio final: muestra que el precio se puede negociar
const negotiated = (b) => b.status === 'vendida' && priceTxt(b) && soldTxt(b) && priceTxt(b) !== soldTxt(b);
const priceGs = (b) => b.price_gs || (b.price_usd ? b.price_usd * (RATE() || 7000) : null);
// Número de WhatsApp en formato internacional (595…) a partir de lo que cargó el vendedor (0981…)
function waNum(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = '595' + d.slice(1);
  else if (d.length === 9 && d.startsWith('9')) d = '595' + d;
  return d.length >= 11 ? d : '';
}
function contactBtn(num, bike, cls = 'btn', sellerPhone) {
  // Particulares: los interesados le escriben directo al vendedor (la venta la acuerda él)
  const direct = bike && bike.owner_type === 'particular' ? waNum(sellerPhone) : '';
  if (direct) num = direct;
  if (!num) return h('a', { class: cls, href: INSTAGRAM, target: '_blank', rel: 'noopener' }, ico(''), 'Consultar por Instagram');
  const msg = bike && isAcc(bike) ? `Hola, me interesa el accesorio ${itemName(bike)}${priceTxt(bike) ? ' (' + priceTxt(bike) + ')' : ''} que vi en el Garage N+1: ${shareUrl(bike)}` : bike ? `Hola, me interesa la ${bike.brand} ${bike.model}${bike.year ? ' ' + bike.year : ''}${priceTxt(bike) ? ' (' + priceTxt(bike) + ')' : ''} que vi en el Garage N+1: ${shareUrl(bike)}` : 'Hola, quiero consultar por las motos del garage N+1';
  return h('a', { class: cls, href: `https://wa.me/${num}?text=${encodeURIComponent(msg)}`, target: '_blank', rel: 'noopener', onclick: () => bike && track(bike.id, 'whatsapp') }, ico(''), direct ? 'Escribir al vendedor' : 'Consultar por WhatsApp');
}

// ---------- estadísticas y compartir ----------
function track(id, kind) {
  try {
    const key = `t:${kind}:${id}`;
    if (kind === 'view' && sessionStorage.getItem(key)) return; // una visita por sesión
    sessionStorage.setItem(key, '1');
  } catch (e) { /* sin almacenamiento: igual se registra */ }
  sb.rpc('garage_track', { p_bike: id, p_kind: kind }).then(() => {}, () => {});
}
const shareUrl = (b) => `${location.origin}/m/${b.id}`;
const shareText = (b) => `${isAcc(b) ? itemName(b) : b.brand + ' ' + b.model}${b.year ? ' ' + b.year : ''}${priceTxt(b) ? ' · ' + priceTxt(b) : ''} en el Garage N+1`;
async function shareBike(b) {
  const url = shareUrl(b), text = shareText(b);
  track(b.id, 'share');
  if (navigator.share) {
    try { await navigator.share({ title: `${b.brand} ${b.model} · Garage N+1`, text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const close = () => dlg.remove();
  const copy = async () => { try { await navigator.clipboard.writeText(url); toast('Link copiado'); } catch (e) { prompt('Copiá el link:', url); } close(); };
  const dlg = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Compartir moto', onclick: (e) => e.target === dlg && close() },
    h('div', { class: 'sheet-box' },
      h('b', {}, `Compartir ${b.brand} ${b.model}`),
      h('a', { class: 'btn', href: `https://wa.me/?text=${encodeURIComponent(text + ' ' + url)}`, target: '_blank', rel: 'noopener', onclick: close }, ico(''), 'Por WhatsApp'),
      h('a', { class: 'btn ghost', href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`, target: '_blank', rel: 'noopener', onclick: close }, 'Por Facebook'),
      h('button', { class: 'btn ghost', type: 'button', onclick: copy }, 'Copiar link'),
      h('button', { class: 'linkbtn', type: 'button', onclick: close }, 'Cerrar')));
  document.body.append(dlg);
}
const statsLine = (st) => st ? `${st.views} visitas (${st.views_7d} esta semana) · ${st.whatsapp} consultas por WhatsApp · ${st.shares} veces compartida · ${st.favs} en favoritas` : 'Todavía sin datos';

// ---------- cuenta (cualquiera con cuenta de la app puede entrar) ----------
const ACC = { session: null, role: 'anon', name: '', favs: new Set() };
const isTeam = () => ACC.role === 'admin' || ACC.role === 'equipo';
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
    ACC.fullName = prof?.name || session.user.email || '';
    ACC.name = ACC.fullName.split(' ')[0];
    for (const f of favs || []) ACC.favs.add(f.garage_bike_id);
  }
  renderAccount();
}
function renderAccount() {
  const slot = document.getElementById('acct');
  if (!slot) return;
  if (!ACC.session) return slot.replaceChildren(h('a', { class: 'acct-link', href: '#/vender' }, 'Vender'), h('a', { class: 'btn small', href: '#/entrar' }, 'Entrar'));
  slot.replaceChildren(...[
    h('a', { href: '#/vender', class: 'acct-link' }, 'Vender'),
    h('a', { href: '#/mis-motos', class: 'acct-link' }, 'Mis publicaciones'),
    h('a', { href: '#/favoritas', class: 'acct-link' }, h('span', { class: 'heart', 'aria-hidden': 'true' }, '♥'), ' Favoritas', ACC.favs.size ? ` (${ACC.favs.size})` : ''),
    isTeam() ? h('a', { href: '#/equipo', class: 'acct-link strong' }, ACC.role === 'admin' ? 'Panel admin' : 'Panel') : null,
    h('span', { class: 'acct-name' }, `Hola, ${ACC.name}`),
    h('button', { class: 'btn small ghost', onclick: logout }, 'Salir')].filter(Boolean));
}
async function logout() {
  await sb.auth.signOut();
  await loadAccount();
  location.hash = '#/';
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
const favBtn = (b, extra = '') => {
  const btn = h('button', { class: 'fav ' + extra, type: 'button', 'aria-pressed': String(ACC.favs.has(b.id)), 'aria-label': `Guardar ${b.brand} ${b.model} en favoritas`, onclick: () => toggleFav(b, btn) }, '♥');
  return btn;
};
const TERMS_VERSION = '2026-12-01';
const policiesCheck = (id) => h('label', { class: 'full check', for: id },
  h('input', { type: 'checkbox', id, class: 'cb', required: true }),
  h('span', {}, 'Leí y acepto los ', h('a', { href: '#/legal/terminos', target: '_blank', rel: 'noopener' }, 'Términos de servicio'), ' y la ', h('a', { href: '#/legal/privacidad', target: '_blank', rel: 'noopener' }, 'Política de privacidad'), ' de N+1.'));
const cleanDoc = (v) => v.replace(/[^0-9A-Za-z]/g, '').slice(0, 20);
function loginForm(next = location.hash || '#/', why = '', mode = 'login') {
  setTitle(mode === 'signup' ? 'Crear cuenta' : 'Entrar');
  const err = h('p', { class: 'err full', role: 'alert' });
  const tabs = h('div', { class: 'full tabs', role: 'tablist' },
    h('button', { type: 'button', role: 'tab', 'aria-selected': String(mode === 'login'), onclick: () => loginForm(next, why, 'login') }, 'Entrar'),
    h('button', { type: 'button', role: 'tab', 'aria-selected': String(mode === 'signup'), onclick: () => loginForm(next, why, 'signup') }, 'Crear cuenta'));
  const email = h('input', { type: 'email', required: true, autocomplete: 'email', id: 'l-email', maxlength: 120 });
  const pass = h('input', { type: 'password', required: true, minlength: mode === 'signup' ? 8 : null, autocomplete: mode === 'signup' ? 'new-password' : 'current-password', id: 'l-pass' });
  if (mode === 'login') {
    const btn = h('button', { class: 'btn', type: 'submit' }, 'Entrar');
    const form = h('form', { class: 'box form', style: 'max-width:480px;margin:0 auto;width:100%', onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = '';
      busy(btn, true);
      const { error } = await sb.auth.signInWithPassword({ email: email.value.trim(), password: pass.value });
      busy(btn, false);
      if (error) return (err.textContent = /confirm/i.test(error.message) ? 'Todavía no confirmaste tu correo. Revisá tu bandeja de entrada (y el spam).' : error.message.includes('Invalid') ? 'Correo o contraseña incorrectos.' : 'No se pudo entrar. Probá de nuevo.');
      await loadAccount();
      toast(`¡Hola, ${ACC.name}!`);
      if (location.hash === next) route(); else location.hash = next;
    } },
      h('h2', { class: 'full' }, 'Entrá a tu cuenta N+1'), tabs,
      h('p', { class: 'muted full', style: 'margin:0' }, why || '¿Ya usás la app N+1? Entrá con el mismo correo y contraseña. ¿Todavía no tenés cuenta? Tocá "Crear cuenta".'),
      h('label', { class: 'full', for: 'l-email' }, 'Correo', email),
      h('label', { class: 'full', for: 'l-pass' }, 'Contraseña', pass),
      err, h('div', { class: 'full row' }, btn, h('button', { class: 'linkbtn', type: 'button', onclick: async () => {
        const mail = email.value.trim();
        if (!/^\S+@\S+\.\S+$/.test(mail)) return (err.textContent = 'Escribí tu correo arriba y tocá de nuevo "¿Olvidaste tu contraseña?".');
        const { error } = await sb.auth.resetPasswordForEmail(mail, { redirectTo: `${location.origin}/?clave=1` });
        err.textContent = '';
        toast(error ? 'No se pudo enviar. Probá en unos minutos.' : `Te mandamos un enlace a ${mail} para crear una contraseña nueva.`);
      } }, '¿Olvidaste tu contraseña?')));
    $main.replaceChildren(h('div', { class: 'wrap panel' }, form));
    return;
  }
  const name = h('input', { id: 'r-name', required: true, minlength: 3, maxlength: 120, autocomplete: 'name', placeholder: 'Como figura en tu cédula' });
  const doc = h('input', { id: 'r-doc', required: true, minlength: 4, maxlength: 20, inputmode: 'numeric', placeholder: 'Ej.: 4567890' });
  const phone = h('input', { id: 'r-phone', type: 'tel', maxlength: 30, autocomplete: 'tel', placeholder: '0981 123 456' });
  const btn = h('button', { class: 'btn', type: 'submit' }, 'Crear mi cuenta');
  const form = h('form', { class: 'box form', style: 'max-width:560px;margin:0 auto;width:100%', onsubmit: async (e) => {
    e.preventDefault();
    err.textContent = '';
    if (!document.getElementById('r-terms').checked) return (err.textContent = 'Para crear la cuenta tenés que aceptar los Términos y la Política de privacidad.');
    if (cleanDoc(doc.value).length < 4) return (err.textContent = 'Revisá el número de cédula.');
    busy(btn, true);
    const { data, error } = await sb.auth.signUp({ email: email.value.trim(), password: pass.value, options: {
      emailRedirectTo: `${location.origin}/#/vendedor`,
      data: { name: name.value.trim(), doc_number: cleanDoc(doc.value), phone: phone.value.trim(), garage_terms: TERMS_VERSION },
    } });
    busy(btn, false);
    if (error) return (err.textContent = /registered|exists/i.test(error.message) ? 'Ese correo ya tiene cuenta. Tocá "Entrar".' : /password/i.test(error.message) ? 'La contraseña tiene que tener al menos 8 caracteres.' : 'No se pudo crear la cuenta. Probá de nuevo.');
    if (data.session) {
      await loadAccount();
      toast('¡Cuenta creada!');
      location.hash = '#/vendedor';
      return;
    }
    $main.replaceChildren(h('div', { class: 'wrap panel' }, h('div', { class: 'box', style: 'max-width:560px;margin:0 auto' },
      h('h2', {}, 'Revisá tu correo'),
      h('p', {}, `Te mandamos un enlace a ${email.value.trim()} para confirmar tu cuenta. Tocalo y después entrá con tu correo y contraseña.`),
      h('p', { class: 'muted' }, 'Si no lo ves en unos minutos, mirá en la carpeta de spam o promociones.'),
      h('a', { class: 'btn', href: '#/entrar-vender' }, 'Ir a entrar'))));
    window.scrollTo(0, 0);
  } },
    h('h2', { class: 'full' }, 'Creá tu cuenta N+1'), tabs,
    h('p', { class: 'muted full', style: 'margin:0' }, why || 'Con esta cuenta podés vender tu moto en el garage y usar la app N+1. Tus datos se usan para el contrato y para verificar tu identidad.'),
    h('label', { class: 'full', for: 'r-name' }, 'Nombre y apellido', name),
    h('label', { for: 'r-doc' }, 'Cédula de identidad N°', doc),
    h('label', { for: 'r-phone' }, 'Teléfono (opcional)', phone),
    h('label', { class: 'full', for: 'l-email' }, 'Correo', email),
    h('label', { class: 'full', for: 'l-pass' }, 'Contraseña (mínimo 8 caracteres)', pass),
    policiesCheck('r-terms'),
    err, h('div', { class: 'full' }, btn));
  $main.replaceChildren(h('div', { class: 'wrap panel' }, form));
}

// ---------- verificación de identidad del vendedor ----------
const ID_STATUS = { pendiente: 'Falta completar', enviada: 'En revisión por el equipo', aprobada: 'Identidad verificada', rechazada: 'Hay que corregir algo' };
const ID_PARTS = [
  ['id_front', 'Cédula: frente', 'Foto nítida del frente, con los 4 bordes visibles y sin reflejos.'],
  ['id_back', 'Cédula: dorso', 'Foto nítida del dorso, con los 4 bordes visibles.'],
  ['selfie', 'Selfie con tu cédula', 'Tu cara y la cédula (del lado de la foto) juntas en la misma imagen, bien iluminadas. Se usa solo para confirmar que sos el titular de la cédula.'],
];
async function mySeller() {
  if (!ACC.session) return null;
  const { data } = await sb.from('garage_sellers').select('*').eq('user_id', ACC.session.user.id).maybeSingle();
  return data;
}
const sellerReady = (sr) => !!sr && ['enviada', 'aprobada'].includes(sr.status);
const idBadge = (st) => h('span', { class: 'idst ' + (st || 'pendiente') }, ID_STATUS[st || 'pendiente']);
async function signedImg(path, alt) {
  if (!path) return h('div', { class: 'idph empty' }, 'Sin foto');
  const { data } = await sb.storage.from('garage-id').createSignedUrl(path, 300);
  return data ? h('a', { href: data.signedUrl, target: '_blank', rel: 'noopener', class: 'idph' }, h('img', { src: data.signedUrl, alt })) : h('div', { class: 'idph empty' }, 'No se pudo cargar');
}
async function viewVerify() {
  setTitle('Verificación de vendedor');
  if (!ACC.session) return loginForm('#/vendedor', 'Para vender tu moto, creá tu cuenta. Si ya usás la app N+1, tocá "Entrar" y usá esa misma cuenta.', 'signup');
  const uid = ACC.session.user.id;
  const sr = await mySeller();
  const err = h('p', { class: 'err full', role: 'alert' });
  const name = h('input', { id: 'v-name', required: true, minlength: 3, maxlength: 120, value: sr?.full_name || ACC.fullName || '' });
  const doc = h('input', { id: 'v-doc', required: true, minlength: 4, maxlength: 20, inputmode: 'numeric', value: sr?.doc_number || '' });
  const phone = h('input', { id: 'v-phone', type: 'tel', maxlength: 30, required: true, placeholder: '0981 123 456', value: sr?.phone || '' });
  const files = {};
  const slots = await Promise.all(ID_PARTS.map(async ([k, t, hint]) => {
    files[k] = h('input', { type: 'file', accept: 'image/*', id: 'v-' + k, class: 'vh' });
    const pick = h('span', { class: 'muted small' });
    files[k].addEventListener('change', () => { pick.textContent = files[k].files[0] ? `Elegida: ${files[k].files[0].name}` : ''; });
    return h('div', { class: 'idslot' }, h('b', {}, t), await signedImg(sr?.[k], t), h('small', { class: 'muted' }, hint),
      h('label', { class: 'btn small ghost', for: 'v-' + k }, sr?.[k] ? 'Cambiar foto' : 'Elegir o sacar foto'), files[k], pick);
  }));
  const btn = h('button', { class: 'btn', type: 'submit' }, sr && sr.status !== 'pendiente' ? 'Guardar cambios' : 'Enviar para verificar');
  const form = h('form', { class: 'box form', onsubmit: async (e) => {
    e.preventDefault();
    err.textContent = '';
    if (!sr?.terms_accepted_at && !document.getElementById('v-terms')?.checked) return (err.textContent = 'Tenés que aceptar los Términos y la Política de privacidad.');
    const row = { user_id: uid, full_name: name.value.trim(), doc_number: cleanDoc(doc.value), phone: phone.value.trim() };
    if (row.doc_number.length < 4) return (err.textContent = 'Revisá el número de cédula.');
    if (!waNum(row.phone)) return (err.textContent = 'Poné tu número de WhatsApp (ej.: 0981 123 456): los interesados te escriben ahí.');
    if (!sr?.terms_accepted_at) Object.assign(row, { terms_accepted_at: new Date().toISOString(), terms_version: TERMS_VERSION });
    busy(btn, true);
    try {
      const old = [];
      for (const [k] of ID_PARTS) {
        const f = files[k].files[0];
        if (!f) continue;
        if (!f.type.startsWith('image/')) throw new Error('Solo se aceptan fotos (JPG o PNG).');
        if (f.size > 15 * 1024 * 1024) throw new Error('Una de las fotos pesa más de 15 MB.');
        const blob = await shrink(f, 1800);
        const path = `${uid}/${k}-${Date.now()}.jpg`;
        const { error } = await sb.storage.from('garage-id').upload(path, blob, { contentType: 'image/jpeg' });
        if (error) throw new Error('No se pudo subir una foto. Probá de nuevo.');
        if (sr?.[k]) old.push(sr[k]);
        row[k] = path;
      }
      const missing = ID_PARTS.filter(([k]) => !(row[k] || sr?.[k])).map(([, t]) => t);
      const { error } = sr
        ? await sb.from('garage_sellers').update(row).eq('user_id', uid)
        : await sb.from('garage_sellers').insert(row);
      if (error) { console.error(error); throw new Error('No se pudieron guardar tus datos. Probá de nuevo. (' + (error.message || error.code) + ')'); }
      if (old.length) await sb.storage.from('garage-id').remove(old);
      toast(missing.length ? `Guardado. Falta: ${missing.join(', ')}` : 'Enviado: el equipo verifica tu identidad');
      viewVerify();
    } catch (ex) {
      err.textContent = ex.message || 'Algo salió mal. Probá de nuevo.';
    } finally {
      busy(btn, false);
    }
  } },
    h('h2', { class: 'full' }, 'Tus datos'),
    h('label', { class: 'full', for: 'v-name' }, 'Nombre y apellido (como en la cédula)', name),
    h('label', { for: 'v-doc' }, 'Cédula de identidad N°', doc),
    h('label', { for: 'v-phone' }, 'WhatsApp (los interesados en tus publicaciones te escriben acá)', phone),
    h('h2', { class: 'full', style: 'margin-top:8px' }, 'Fotos para verificar tu identidad'),
    h('div', { class: 'full idgrid' }, slots),
    !sr?.terms_accepted_at ? policiesCheck('v-terms') : h('p', { class: 'muted full small' }, `Aceptaste los Términos y la Política de privacidad el ${fecha(sr.terms_accepted_at.slice(0, 10))}.`),
    err, h('div', { class: 'full row' }, btn, sellerReady(sr) ? h('a', { class: 'btn ghost', href: '#/mis-motos/nueva' }, 'Cargar mi moto') : null));
  $main.replaceChildren(h('div', { class: 'wrap panel' },
    h('div', {}, h('span', { class: 'kicker' }, 'VENDÉ CON N+1'), h('h1', { class: 'page-title' }, 'Verificación de vendedor')),
    h('div', { class: 'box idhead' }, idBadge(sr?.status),
      h('p', { style: 'margin:0' }, sr?.status === 'aprobada' ? 'Tu identidad está verificada. Ya podés publicar tus motos.'
        : sr?.status === 'enviada' ? 'Recibimos tus datos. Mientras el equipo los revisa, ya podés cargar tu moto.'
        : sr?.status === 'rechazada' ? `El equipo pidió: ${sr.review_note || 'revisá tus fotos'}. Corregí y guardá de nuevo.`
        : sr ? 'Para vender en el garage necesitamos verificar que sos vos: tus datos, foto de tu cédula de los dos lados y una selfie con la cédula.'
        : 'Entraste con tu cuenta de la app N+1. Para vender, completá tus datos de vendedor y verificá tu identidad: foto de tu cédula de los dos lados y una selfie con la cédula.'),
      h('div', { class: 'idnote' },
        h('b', {}, 'Para qué usamos tus fotos'),
        h('ul', {},
          h('li', {}, 'La foto de tu cédula (frente y dorso) y la selfie con la cédula se usan únicamente para confirmar tu identidad: que sos la persona que figura en la cédula.'),
          h('li', {}, 'No se publican en la web, no se comparten con terceros y no se usan para publicidad ni para ningún otro fin.'),
          h('li', {}, 'Solo las ve el equipo de N+1 que verifica a los vendedores. Tu nombre y número de cédula se usan además para completar el contrato.'),
          h('li', {}, 'Podés pedir que las borremos cuando dejes de vender en el garage.')))),
    form));
  window.scrollTo(0, 0);
}
async function viewSellerReview(uid) {
  setTitle('Verificar vendedor');
  if (!ACC.session) return loginForm(location.hash);
  if (!isTeam()) return (location.hash = '#/equipo');
  const { data: sr } = await sb.from('garage_sellers').select('*').eq('user_id', uid).maybeSingle();
  if (!sr) return $main.replaceChildren(h('div', { class: 'wrap panel' }, h('div', { class: 'empty' }, h('h3', {}, 'No encontramos ese vendedor'))));
  const note = h('input', { id: 'sv-note', maxlength: 600, value: sr.review_note || '', placeholder: 'Ej.: la selfie está borrosa, sacala de nuevo con más luz' });
  const set = async (status) => {
    if (status === 'rechazada' && !note.value.trim()) return toast('Escribí qué tiene que corregir');
    const { error } = await sb.from('garage_sellers').update({ status, review_note: status === 'rechazada' ? note.value.trim() : '' }).eq('user_id', uid);
    toast(error ? 'No se pudo guardar' : status === 'aprobada' ? 'Identidad aprobada' : 'Se le pidieron cambios');
    viewSellerReview(uid);
  };
  const imgs = await Promise.all(ID_PARTS.map(async ([k, t]) => h('div', { class: 'idslot' }, h('b', {}, t), await signedImg(sr[k], t))));
  $main.replaceChildren(h('div', { class: 'wrap panel' },
    h('a', { class: 'back', href: '#/equipo' }, '← Volver al panel'),
    h('div', { class: 'box' },
      h('div', { class: 'row', style: 'justify-content:space-between' }, h('h2', { style: 'margin:0' }, sr.full_name || 'Sin nombre'), idBadge(sr.status)),
      h('p', {}, h('b', {}, 'C.I. N°: '), sr.doc_number || '—', h('br'), h('b', {}, 'Teléfono: '), sr.phone || '—', h('br'),
        h('b', {}, 'Aceptó las políticas: '), sr.terms_accepted_at ? `${fecha(sr.terms_accepted_at.slice(0, 10))} (versión ${sr.terms_version || '—'})` : 'No'),
      h('p', { class: 'muted small' }, 'Revisá que el nombre y el número coincidan con la cédula y que la cara de la selfie sea la misma de la foto de la cédula. Tocá una foto para verla grande.'),
      h('div', { class: 'idgrid' }, imgs),
      h('label', { for: 'sv-note', style: 'display:block;margin-top:14px' }, 'Nota para el vendedor (si hay que corregir algo)', note),
      h('div', { class: 'row', style: 'margin-top:12px' },
        h('button', { class: 'btn', onclick: () => set('aprobada') }, 'Aprobar identidad'),
        h('button', { class: 'btn ghost', onclick: () => set('rechazada') }, 'Pedir cambios')))));
  window.scrollTo(0, 0);
}

// ---------- inicio ----------
// Filtros del buscador (se mantienen mientras navegás)
const F = { q: '', brand: '', kind: '', price: '', year: '', km: '', sort: 'dest' };
const PRICE_OPTS = [['', 'Cualquier precio'], ['10000000', 'Hasta Gs. 10 millones'], ['20000000', 'Hasta Gs. 20 millones'], ['35000000', 'Hasta Gs. 35 millones'], ['50000000', 'Hasta Gs. 50 millones'], ['80000000', 'Hasta Gs. 80 millones']];
const YEAR_OPTS = [['', 'Cualquier año'], ['2022', '2022 o más nueva'], ['2020', '2020 o más nueva'], ['2018', '2018 o más nueva'], ['2015', '2015 o más nueva'], ['2010', '2010 o más nueva']];
const KM_OPTS = [['', 'Cualquier kilometraje'], ['5000', 'Hasta 5.000 km'], ['10000', 'Hasta 10.000 km'], ['20000', 'Hasta 20.000 km'], ['40000', 'Hasta 40.000 km']];
const SORT_OPTS = [['dest', 'Destacadas primero'], ['new', 'Más nuevas en el garage'], ['cheap', 'Precio: menor a mayor'], ['exp', 'Precio: mayor a menor'], ['km', 'Menos kilómetros'], ['year', 'Año más nuevo']];
const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function applyF(list) {
  const q = norm(F.q).split(/\s+/).filter(Boolean);
  const out = list.filter((b) => {
    const txt = norm(`${b.brand} ${b.model} ${b.year || ''} ${KINDS[b.kind] || ''}`);
    if (q.length && !q.every((w) => txt.includes(w))) return false;
    if (F.brand && norm(b.brand) !== F.brand) return false;
    if (F.kind && b.kind !== F.kind) return false;
    if (F.price && !(b.price_usd && !RATE()) && !(priceGs(b) && priceGs(b) <= Number(F.price))) return false;
    if (F.year && !(b.year && b.year >= Number(F.year))) return false;
    if (F.km && !(b.km != null && b.km <= Number(F.km))) return false;
    return true;
  });
  const P = (b) => priceGs(b) || Number.MAX_SAFE_INTEGER;
  const S = { dest: (a, b) => ORDER[a.featured] - ORDER[b.featured], new: (a, b) => (b.created_at || '').localeCompare(a.created_at || ''), cheap: (a, b) => P(a) - P(b), exp: (a, b) => (priceGs(b) || 0) - (priceGs(a) || 0), km: (a, b) => (a.km ?? 1e9) - (b.km ?? 1e9), year: (a, b) => (b.year || 0) - (a.year || 0) };
  return out.sort(S[F.sort] || S.dest);
}
const activeF = () => ['q', 'brand', 'kind', 'price', 'year', 'km'].filter((k) => F[k]).length;
function filterBar(list, onChange) {
  const brands = [...new Map(list.map((b) => [norm(b.brand), b.brand])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const kinds = [...new Set(list.map((b) => b.kind))];
  const sel = (key, label, opts) => h('label', { class: 'fsel' }, h('span', {}, label),
    h('select', { onchange: (e) => { F[key] = e.target.value; onChange(); } }, opts.map(([v, t]) => h('option', { value: v, selected: F[key] === v }, t))));
  const more = h('div', { class: 'fmore' + (activeF() > (F.q ? 1 : 0) || F.sort !== 'dest' ? ' open' : '') },
    sel('brand', 'Marca', [['', 'Todas las marcas'], ...brands]),
    sel('kind', 'Tipo', [['', 'Todos los tipos'], ...kinds.map((k) => [k, KINDS[k] || k])]),
    sel('price', 'Precio', PRICE_OPTS), sel('year', 'Año', YEAR_OPTS), sel('km', 'Kilómetros', KM_OPTS), sel('sort', 'Ordenar', SORT_OPTS));
  let t;
  const input = h('input', { type: 'search', placeholder: 'Marca o modelo (ej: Duke)', value: F.q, 'aria-label': 'Buscar motos', oninput: (e) => { clearTimeout(t); t = setTimeout(() => { F.q = e.target.value; onChange(); }, 200); } });
  const toggle = h('button', { class: 'btn small ghost', type: 'button', 'aria-expanded': String(more.classList.contains('open')), onclick: () => { more.classList.toggle('open'); toggle.setAttribute('aria-expanded', String(more.classList.contains('open'))); } }, 'Filtros');
  return h('div', { class: 'fbar' }, h('div', { class: 'fsearch' }, input, toggle), more);
}
function clearF() { Object.assign(F, { q: '', brand: '', kind: '', price: '', year: '', km: '', sort: 'dest' }); }
const ORDER = { fijado: 0, destacado: 1, ninguno: 2 };
const LIST_FIELDS = 'id,brand,model,year,km,price_gs,price_usd,kind,photos,status,featured,owner_type,buyer_public,sold_message,sold_price_gs,sold_price_usd,created_at,item_type,condition';
// Columnas públicas de una moto. Las internas (nota del equipo, comisión, comprador) solo llegan por garage_bike_private.
const BIKE_FIELDS = 'id,brand,model,year,km,price_gs,price_usd,kind,description,photos,status,bike_id,created_at,updated_at,sold_at,owner_type,seller_id,accessories,promo_requested,featured,featured_until,sold_message,video_url,accessory_photos,sold_price_gs,sold_price_usd,accessory_prices,buyer_public,promo_days,item_type,condition,fits,listing_fee,commission_accepted_at,sale_reported_at';
async function withPrivate(b) {
  if (!b || !ACC.session) return b;
  const { data } = await sb.rpc('garage_bike_private', { p_bike: b.id });
  const p = Array.isArray(data) ? data[0] : data;
  return p ? { ...b, ...p } : b;
}
async function getBike(id, priv) {
  const r = await sb.from('garage_bikes').select(BIKE_FIELDS).eq('id', id).maybeSingle();
  return { ...r, data: priv ? await withPrivate(r.data) : r.data };
}
// Banner con video corto de la comunidad N+1 (sin sonido, en bucle). Con "reducir movimiento" queda la imagen fija.
function heroVideo() {
  const narrow = window.matchMedia('(max-width: 700px)').matches;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const name = narrow ? 'hero3-vertical' : 'hero3-ancho';
  const v = h('video', { class: 'hero-vid', poster: `media/${name}.jpg`, playsinline: true, loop: true, preload: still ? 'none' : 'auto', 'aria-hidden': 'true', tabindex: '-1' });
  v.muted = true;
  v.defaultMuted = true;
  if (!still) {
    v.autoplay = true;
    v.src = `media/${name}.mp4`;
    v.play().catch(() => {});
  }
  return v;
}
// ---------- Inicio (diseño con portada de fotos) ----------
const EXT = { target: '_blank', rel: 'noopener' };
const igReel = (c) => `https://www.instagram.com/reel/${c}/`;
const isZx = (b) => /zx[\s-]?6r/i.test(String(b.model || ''));
// Capítulos y entrevistas publicados en Instagram: [código del reel, ...]
const CAPITULOS = [
  ['DgX6fyxBC9D', 'v1-ducati.jpg', 'Ducati Panigale roja rodando en la ruta', 'Capítulo', 'Ducati Panigale V4 R'],
  ['DgVZZqsBTJv', 'v2-m1000.jpg', 'BMW M 1000 RR rodando en la ruta', 'Comparativa', 'Aprilia RSV4 vs BMW M 1000 RR'],
  ['Df75itrzc_M', 'v3-re.jpg', 'Motociclista de pie junto a tres Royal Enfield', 'Capítulo', 'Royal Enfield'],
];
const ENTREVISTAS = [
  ['DgBCjkuBVvQ', 'KOVE', '625', 'Alfredo Muñoz', 'josealfredomunozbaez'],
  ['Df2auE1x7uG', 'Suzuki', 'GSX-R600', 'Eduardo Portillo', ''],
  ['DfsAIr7xgke', 'Suzuki', 'GSX-R750', 'David Parra', 'davidparra.coach'],
  ['Dfh1lieR46b', 'Honda', 'Transalp 750', 'Pelado en Moto', 'pelado_en_moto'],
  ['DfXr7eSxuHY', 'KOVE', '350RR', 'Katherin Riquelme', 'katherinriquelme'],
  ['DfNKhWqxcm3', 'BMW', 'S 1000 XR', 'Ever Ayala', 'everayala1'],
  ['DfDEspxR7yd', 'Voge', '800 Rally', 'Larissa Koenig', 'larikoenig29'],
  ['De4qvUSxJbR', 'Royal Enfield', 'Meteor 350', 'Pamela Machado', 'pamemachadom'],
  ['DeueOfGxICl', 'Buller', '200', '', '__diazz_11'],
  ['DekCOh1Rqw9', 'CFMoto', 'MT 650', 'Lore Alvarenga', 'alvalo_'],
  ['DeZ27NRpuFG', 'Suzuki', 'GSX-R1000R', 'Eduardo Vazquez', 'eduvaz54'],
  ['DeAN5wlpa4B', 'BMW', 'S 1000 RR', 'Nicolás Enciso', 'nicolasenciso94'],
  ['Dd1kgDmR8DS', 'Yamaha', 'Tracer', 'Ivan Rojas', 'ivan_rojmier'],
  ['DdNFZV2x57w', 'Yamaha', 'MT-09', 'Alisson', '_alisslramz_'],
  ['Dc4OTCGzJdC', 'Kawasaki', 'ZX-10R KRT', 'Christian Areco', 'chris_areco'],
  ['DcuBkeopofs', 'Triumph', 'Speed Triple 1050', 'Javier Pérez', ''],
  ['Dcl1wJWhGjV', 'Royal Enfield', 'Classic 500', 'Denis Galeano', ''],
  ['DczP6KAxNTU', 'Suzuki', 'GSX-R750 K1', 'David Gómez', 'david_g0mez_'],
];
const CULTURA = [
  ['01', 'k1-ruta.jpg', 'Motociclista acelerando en una deportiva blanca', 'En ruta', 'Las rodadas de la comunidad, en video.', INSTAGRAM + '/reels/'],
  ['02', 'k4-bonneville.jpg', 'Tanque con la bandera británica de una Triumph Bonneville en el taller', 'Restauraciones', 'La puesta a punto de una Triumph Bonneville.', '', 'Próximamente', 'restauraciones'],
  ['03', 'k5-dyno.jpg', 'BMW deportiva en un banco de pruebas', 'Banco de pruebas', 'Las motos, medidas en el banco.', igReel('DfILZ6YxZwB')],
  ['04', 'k3-buzo.jpg', 'Buzo negro con el logo N+1 y el eslogan en la espalda', 'Indumentaria', 'El buzo N+1, con el eslogan en la espalda.', '', 'Próximamente', 'indumentaria'],
];
const wrap = (...kids) => h('div', { class: 'wrap' }, ...kids);
const secHead = (kicker, title, ...extra) => h('div', { class: 'sec-head rv' }, h('div', {}, h('span', { class: 'kicker' }, kicker), h('h2', {}, title)), ...extra);
const tile = (href, img, alt, kids, attrs, vid) => h(href ? 'a' : 'div', { class: 'tile', href: href || null, ...(attrs || {}) },
  h('img', { src: img, alt, loading: 'lazy' }), vid ? loopVideo(vid, img, 'loop') : null, h('div', { class: 'sh', 'aria-hidden': 'true' }), kids);
const tileTx = (small, title, text) => h('div', { class: 'tx' }, small ? h('small', {}, small) : null, h('b', {}, title), text ? h('span', {}, text) : null);

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || !!(navigator.connection && navigator.connection.saveData);
/** Video corto, mudo y en bucle (se carga recién cuando hace falta) */
function loopVideo(src, poster, cls) {
  const v = h('video', { class: cls || null, poster, 'data-src': src, playsinline: true, loop: true, preload: 'none', 'aria-hidden': 'true', tabindex: '-1', disablepictureinpicture: true, draggable: 'false' });
  v.muted = true; v.defaultMuted = true;
  return v;
}
const playVideo = (v) => { if (v.dataset.src) { v.src = v.dataset.src; delete v.dataset.src; } v.play().catch(() => {}); };
/** Los videos de los cuadros se reproducen solo mientras están a la vista */
function watchVideos(root) {
  if (calm() || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.target.isConnected) return io.unobserve(e.target);
    if (e.isIntersecting) playVideo(e.target); else e.target.pause();
  }), { threshold: 0.25 });
  root.querySelectorAll('video.loop').forEach((v) => io.observe(v));
}
/** Reproduce un reel de Instagram sin salir de la web */
function reelBox(url, title) {
  const v = videoInfo(url);
  if (!v || !v.src) return window.open(url, '_blank', 'noopener');
  const esc = (e) => e.key === 'Escape' && close();
  const close = () => { dlg.remove(); document.removeEventListener('keydown', esc); };
  const dlg = h('div', { class: 'lb reel-lb', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, onclick: (e) => e.target === dlg && close() },
    h('button', { class: 'lb-close', type: 'button', 'aria-label': 'Cerrar', onclick: () => close() }, '×'),
    h('div', { class: 'reel-in' },
      h('iframe', { src: v.src, title, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true }),
      h('a', { class: 'btn small ghost', href: url, ...EXT }, ico(v.icon), 'Abrir en Instagram')));
  document.body.append(dlg);
  document.addEventListener('keydown', esc);
  dlg.querySelector('.lb-close').focus();
}
/** Formulario corto en una ventana (lo usan "Avisame cuando salga" y "¿Cuánto vale mi moto?") */
function formSheet(title, text, fields, send, doneMsg, sendLabel) {
  const esc = (e) => e.key === 'Escape' && close();
  const close = () => { dlg.remove(); document.removeEventListener('keydown', esc); };
  const trap = h('input', { name: 'web', tabindex: '-1', autocomplete: 'off', style: 'position:absolute;left:-9999px', 'aria-hidden': 'true' });
  const form = h('form', { class: 'form', onsubmit: async (e) => {
    e.preventDefault();
    if (trap.value) return close();
    const fd = new FormData(form);
    const btn = form.querySelector('button[type=submit]');
    busy(btn, true);
    const err = await send((k) => String(fd.get(k) || '').trim() || null);
    busy(btn, false);
    if (err) return toast(err);
    box.replaceChildren(h('b', {}, '¡Listo!'), h('p', { class: 'muted', style: 'margin:0 0 6px' }, doneMsg), h('button', { class: 'btn small', type: 'button', onclick: () => close() }, 'Cerrar'));
  } }, trap, fields,
    h('p', { class: 'muted full', style: 'margin:0;font-size:13px' }, 'Usamos tus datos solo para responderte. ', h('a', { href: '#/legal/privacidad', onclick: () => close() }, 'Política de privacidad'), '.'),
    h('div', { class: 'row full' }, h('button', { class: 'btn', type: 'submit' }, sendLabel || 'Enviar'), h('button', { class: 'btn ghost', type: 'button', onclick: () => close() }, 'Cancelar')));
  const box = h('div', { class: 'sheet-box wide' }, h('b', {}, title), text ? h('p', { class: 'muted', style: 'margin:0 0 6px' }, text) : null, form);
  const dlg = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, onclick: (e) => e.target === dlg && close() }, box);
  document.body.append(dlg);
  document.addEventListener('keydown', esc);
  form.querySelector('input:not([name=web])')?.focus();
}
const AVISOS = { app: 'la app N+1', indumentaria: 'la indumentaria N+1', restauraciones: 'la sección de restauraciones', ranking: 'el ranking de la comunidad' };
const fld = (name, label, attrs = {}, full) => h('label', { class: full ? 'full' : null }, label, h('input', { name, ...attrs }));
/** "Avisame cuando salga": deja el contacto para enterarse de un lanzamiento */
function notifyMe(topic) {
  formSheet('Avisame cuando salga', `Dejanos tu WhatsApp o tu correo y te avisamos apenas esté lista ${AVISOS[topic]}.`,
    [fld('contact', 'WhatsApp o correo', { required: true, minlength: 6, maxlength: 120, placeholder: '0981 123 456', autocomplete: 'tel' }, true), fld('name', 'Tu nombre (opcional)', { maxlength: 80, autocomplete: 'name' }, true)],
    async (v) => {
      if (!v('contact') || v('contact').length < 6) return 'Poné un WhatsApp o un correo';
      const { error } = await sb.from('web_waitlist').insert({ topic, name: v('name'), contact: v('contact') });
      return error && error.code !== '23505' ? 'No se pudo anotar. Probá de nuevo en un rato' : null;   // 23505 = ya estaba anotado
    }, 'Quedaste anotado. Te avisamos apenas salga.', 'Avisame');
}
/** "¿Cuánto vale mi moto?": el equipo responde por WhatsApp con un valor estimado */
function tasar() {
  const yr = new Date().getFullYear() + 1;
  formSheet('¿Cuánto vale mi moto?', 'Contanos qué moto tenés y el equipo N+1 te responde por WhatsApp con un valor estimado. Es gratis y sin compromiso.',
    [fld('brand', 'Marca', { required: true, minlength: 2, maxlength: 40, placeholder: 'Ej.: Honda' }), fld('model', 'Modelo', { required: true, maxlength: 60, placeholder: 'Ej.: CB 500 X' }),
      fld('year', 'Año', { type: 'number', min: 1950, max: yr, inputmode: 'numeric', placeholder: 'Ej.: 2021' }), fld('km', 'Kilómetros', { inputmode: 'numeric', maxlength: 9, placeholder: 'Ej.: 22.000' }),
      fld('city', 'Ciudad', { maxlength: 60 }), fld('name', 'Tu nombre', { maxlength: 80, autocomplete: 'name' }),
      fld('whatsapp', 'WhatsApp', { required: true, minlength: 6, maxlength: 30, inputmode: 'tel', placeholder: '0981 123 456', autocomplete: 'tel' }, true),
      h('label', { class: 'full' }, 'Estado y detalles (opcional)', h('textarea', { name: 'note', rows: 3, maxlength: 600, placeholder: 'Ej.: único dueño, services al día, escape cambiado, papeles en regla' }))],
    async (v) => {
      const year = v('year') ? Number(v('year')) : null, km = v('km') ? Number(v('km').replace(/\D/g, '')) : null;
      if (!v('brand') || !v('model') || !v('whatsapp')) return 'Poné la marca, el modelo y un WhatsApp';
      if (year && (year < 1950 || year > yr)) return 'Revisá el año de la moto';
      if (km != null && (!Number.isFinite(km) || km > 999999)) return 'Revisá los kilómetros';
      const { error } = await sb.from('garage_valuations').insert({ brand: v('brand'), model: v('model'), year, km, city: v('city'), note: v('note'), name: v('name'), whatsapp: v('whatsapp') });
      return error ? 'No se pudo enviar. Escribinos por WhatsApp' : null;
    }, 'Recibimos los datos de tu moto. Te escribimos por WhatsApp con el valor estimado.', 'Pedir el valor');
}
const reelClick = (code, title) => (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return; e.preventDefault(); reelBox(igReel(code), title); };

/** Portada: videos y fotos que pasan solos; se arrastra con el mouse o el dedo, con puntos y flechas */
function cover(slides) {
  const N = slides.length;
  const still = calm();
  const slide = (s, clone) => {
    const first = s === slides[0] && !clone;
    const media = s.vid && !still ? loopVideo(s.vid, s.img) : h('img', { src: first || clone ? s.img : null, 'data-src': first || clone ? null : s.img, alt: '', draggable: 'false', class: s.dyn ? 'kb' : null });
    if (s.pos) media.style.objectPosition = s.pos;
    return h('div', { class: 'cv-s' + (s.dyn ? ' dyn' : ''), 'aria-hidden': clone ? 'true' : null },
      media, h('div', { class: 'cv-shade', 'aria-hidden': 'true' }),
      h('div', { class: 'cv-tx' },
        h('span', { class: 'cv-e' }, s.eyebrow),
        h(first ? 'h1' : 'p', { class: 'cv-t' }, typeof s.title === 'function' ? s.title() : s.title),
        h('div', { class: 'cv-row' },
          s.soon ? h('span', { class: 'cv-soon' }, s.btn) : h('a', { class: 'cv-b', href: s.href, tabindex: clone ? '-1' : null, draggable: 'false' }, s.btn),
          s.more ? (clone ? h('span', { class: 'cv-b alt' }, s.more[0]) : h('button', { type: 'button', class: 'cv-b alt', onclick: s.more[1] }, s.more[0])) : null)));
  };
  const trk = h('div', { class: 'cv-trk' }, slides.map((s) => slide(s, false)), N > 1 ? slide(slides[0], true) : null);
  const cells = [...trk.children];
  const media = cells.map((c) => c.firstElementChild);
  let i = 0, wait = 0, drag = null, moved = 0, seen = true;
  const hold = () => { wait = Date.now() + 12000; };
  const dots = h('div', { class: 'cv-dots', role: 'group', 'aria-label': 'Portada' },
    slides.map((_, k) => h('button', { type: 'button', 'aria-label': `Ir a la portada ${k + 1} de ${N}`, onclick: () => { hold(); go(k); } })));
  const prep = (n) => { const m = media[n % cells.length]; if (m && m.tagName === 'IMG' && m.dataset.src) { m.src = m.dataset.src; delete m.dataset.src; } };
  const paint = () => {
    [...dots.children].forEach((d, k) => d.setAttribute('aria-current', String(k === i % N)));
    prep(i); prep(i + 1);
    cells.forEach((c, k) => {
      c.classList.toggle('on', k === i);
      const m = media[k];
      if (m.tagName !== 'VIDEO') return;
      if (k === i && seen && !document.hidden) playVideo(m); else m.pause();
    });
  };
  const set = (n, anim) => { trk.classList.toggle('now', !anim); trk.style.transform = `translateX(${-n * 100}%)`; };
  const jump = (k) => {   // salto sin animación entre la primera y su copia del final
    const a = media[i], b = media[k];
    if (a && b && a !== b && a.tagName === 'VIDEO' && b.tagName === 'VIDEO' && a.currentTime) { try { b.currentTime = a.currentTime; } catch (e) { /* aún sin cargar */ } }
    i = k; set(k, false); void trk.offsetWidth;
  };
  function go(n) {
    if (N < 2) return;
    if (n > N) { jump(0); n = 1; }
    if (n < 0) { jump(N); n = N - 1; }
    if (i === N && n < N - 1) jump(0);
    i = n; set(i, !still); paint();
    if (still && i === N) { jump(0); paint(); }
  }
  trk.addEventListener('transitionend', (e) => { if (e.target === trk && i === N) { jump(0); paint(); } });
  const arrows = h('div', { class: 'cv-arr' },
    h('button', { type: 'button', 'aria-label': 'Anterior', onclick: () => { hold(); go(i - 1); } }, '‹'),
    h('button', { type: 'button', 'aria-label': 'Siguiente', onclick: () => { hold(); go(i + 1); } }, '›'));
  const box = h('section', { class: 'cv', 'aria-label': 'Portada', onmouseenter: hold }, trk, N > 1 ? dots : null, N > 1 ? arrows : null);
  // Arrastrar con el mouse o con el dedo
  box.addEventListener('pointerdown', (e) => { if (N < 2 || e.button > 0 || e.target.closest('button')) return; drag = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false }; hold(); });
  box.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.on) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - drag.y)) return;
      drag.on = true;
      try { box.setPointerCapture(e.pointerId); } catch (err) { /* sin captura */ }
      box.classList.add('dragging');
      if (dx > 0 && i === 0) jump(N); else if (dx < 0 && i === N) jump(0);
    }
    trk.classList.add('now');
    trk.style.transform = `translateX(calc(${-i * 100}% + ${dx}px))`;
  });
  const drop = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, was = drag.on;
    drag = null; box.classList.remove('dragging');
    if (!was) return;
    moved = Date.now(); hold();
    if (e.type === 'pointerup' && Math.abs(dx) > Math.min(90, box.clientWidth * 0.14)) go(i + (dx < 0 ? 1 : -1)); else { set(i, !still); paint(); }
  };
  box.addEventListener('pointerup', drop);
  box.addEventListener('pointercancel', drop);
  box.addEventListener('click', (e) => { if (Date.now() - moved < 400) { e.preventDefault(); e.stopPropagation(); } }, true);
  box.addEventListener('dragstart', (e) => e.preventDefault());
  box.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') { hold(); go(i - 1); } else if (e.key === 'ArrowRight') { hold(); go(i + 1); } });
  if ('IntersectionObserver' in window) new IntersectionObserver((es) => { seen = es[0].isIntersecting; paint(); }, { threshold: 0.15 }).observe(box);
  paint();
  if (!still && N > 1) { const t = setInterval(() => { if (!box.isConnected) return clearInterval(t); if (document.hidden || !seen || drag || Date.now() < wait) return; go(i + 1); }, 6500); }
  return box;
}
/** Moto de N+1 en grande, con pestañas para elegir y su ficha corta */
function showcase(list, num, pick, onPick) {
  const b = list[Math.min(pick, list.length - 1)];
  const spec = (k, v, cls) => h('div', { class: cls || null }, h('span', {}, k), h('b', {}, v));
  const nf = b.photos.length;
  return [
    h('div', { class: 'gs-tabs', role: 'tablist', 'aria-label': 'Motos de N+1 en venta' },
      list.map((x, k) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(x === b), onclick: () => onPick(k) }, `${x.brand} ${x.model}`))),
    h('a', { class: 'gs-ph', href: `#/moto/${b.id}`, 'aria-label': `${b.brand} ${b.model}, ver detalles y fotos` },
      b.photos[0] ? h('img', { src: b.photos[0], alt: `${b.brand} ${b.model}` }) : bikeSvg(),
      h('div', { class: 'badges' }, badgesFor(b)),
      h('span', { class: 'gs-cap' }, nf > 1 ? `Garage N+1 · ${nf} fotos` : 'Garage N+1')),
    h('div', { class: 'gs-specs' },
      spec('Año', b.year || '—'), spec('Kilómetros', b.km != null ? Number(b.km).toLocaleString('es-PY') : '—'),
      spec('Tipo', KINDS[b.kind] || 'Moto'), spec('Precio', priceTxt(b) || 'Consultar', 'gs-pr')),
    h('div', { class: 'gs-act' }, h('a', { class: 'btn', href: `#/moto/${b.id}` }, 'Ver la moto'), contactBtn(num, b, 'btn ghost'), favBtn(b, ' inline')),
  ];
}
async function viewHome(scrollTo) {
  setTitle();
  const [{ data: bikes, error }, num, S, posts] = await Promise.all([
    sb.from('garage_bikes').select(LIST_FIELDS).in('status', PUBLIC).order('created_at', { ascending: false }),
    whatsapp(),
    settings(),
    latestPosts(3),
  ]);
  const [evs, wanted] = await Promise.all([loadEvents(), sb.rpc('list_bike_wanted').then((r) => r.data || [])]);
  const all = bikes || [];
  const enVenta = all.filter((b) => b.status !== 'vendida' && !isAcc(b)).sort((a, b) => ORDER[a.featured] - ORDER[b.featured]);
  const vendidas = all.filter((b) => b.status === 'vendida' && !isAcc(b)).slice(0, 8);
  const accs = all.filter((b) => isAcc(b) && b.status !== 'vendida').sort((a, b) => ORDER[a.featured] - ORDER[b.featured]);
  let accK = '';
  const gridAcc = h('div', { class: 'grid' });
  const accChips = h('div', { class: 'chips acc-chips', role: 'group', 'aria-label': 'Filtrar accesorios' });
  const pintarAcc = () => {
    const vis = accs.filter((b) => !accK || b.kind === accK);
    accChips.replaceChildren(...[['', 'Todos'], ...Object.entries(ACC_KINDS).filter(([k]) => accs.some((b) => b.kind === k))]
      .map(([k, t]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(accK === k), onclick: () => { accK = k; pintarAcc(); } }, t)));
    gridAcc.replaceChildren(...(vis.length ? vis.map(accCard) : [h('div', { class: 'empty slim', style: 'grid-column:1/-1' }, h('h3', {}, 'Todavía no hay accesorios en venta'), '¿Tenés un casco, un escape o un baúl que ya no usás? ', h('a', { href: '#/mis-motos/nueva-accesorio' }, 'Publicalo en el garage'), '.')]));
  };
  pintarAcc();
  const count = h('p', { class: 'fcount', 'aria-live': 'polite' });
  // Dos vitrinas: las motos propias de N+1 y las de vendedores (verificadas por N+1)
  const gridN1 = h('div', { class: 'grid' });
  const gridPart = h('div', { class: 'grid' });
  let pick = 0;
  const pintar = () => {
    const vis = applyF(enVenta);
    const n1 = vis.filter((b) => b.owner_type !== 'particular').sort((a, b) => isZx(b) - isZx(a));
    const part = vis.filter((b) => b.owner_type === 'particular');
    const nF = activeF();
    const limpiar = (t) => h('button', { class: 'linkbtn', type: 'button', onclick: () => { clearF(); viewHome('buscar'); } }, t);
    count.replaceChildren(nF ? `${vis.length} ${vis.length === 1 ? 'moto coincide' : 'motos coinciden'} con tu búsqueda · ` : `${enVenta.length} ${enVenta.length === 1 ? 'moto' : 'motos'} en venta`, nF ? limpiar('Limpiar filtros') : '');
    const noMatch = (who) => h('div', { class: 'empty slim', style: 'grid-column:1/-1' }, h('h3', {}, `Ninguna moto ${who} coincide`), 'Probá con otros filtros o ', limpiar('limpialos'), '.');
    // Sin filtros y con pocas motos propias, N+1 las muestra en grande (una por vez)
    const big = !error && !nF && n1.length > 0 && n1.length <= 6;
    gridN1.className = big ? 'gs' : 'grid';
    gridN1.replaceChildren(...(error ? [h('div', { class: 'empty', style: 'grid-column:1/-1' }, h('h3', {}, 'No pudimos cargar las motos'), 'Revisá tu conexión y recargá la página.')]
      : big ? showcase(n1, num, pick, (k) => { pick = k; pintar(); })
      : n1.length ? n1.map(card) : nF ? [noMatch('de N+1')] : [h('div', { class: 'empty slim', style: 'grid-column:1/-1' }, h('h3', {}, 'Muy pronto, las motos de N+1'), 'El garage N+1 va a publicar acá sus motos propias.')]));
    gridPart.replaceChildren(...(error ? [] : part.length ? part.map(card) : nF ? [noMatch('de vendedores')] : [h('div', { class: 'empty slim', style: 'grid-column:1/-1' }, h('h3', {}, 'Todavía no hay motos de vendedores'), '¿Querés vender la tuya? ', h('a', { href: '#/vender' }, 'Publicala con N+1'), '.')]));
  };
  const bar = filterBar(enVenta, () => pintar());
  pintar();
  // Portada
  const feat = enVenta.find((b) => isZx(b) && b.photos[0]) || enVenta.find((b) => b.owner_type !== 'particular' && b.photos[0]) || enVenta.find((b) => b.photos[0]);
  const V = 'media/p3/v/';
  const appOut = S.app_play_url || S.app_ios_url;
  const slides = [
    { img: V + 'c1.jpg', vid: V + 'c1.mp4', pos: '62% center', eyebrow: 'Comunidad N+1 · Paraguay', title: () => [S.hero_titulo + ' ', h('em', {}, S.hero_verde)], btn: 'Ver motos en venta', href: '#/#motos' },
    feat ? { dyn: true, img: feat.photos[0], eyebrow: `En venta${priceTxt(feat) ? ' · ' + priceTxt(feat) : ''}`, title: `${feat.brand} ${feat.model}`, btn: 'Ver la moto', href: `#/moto/${feat.id}` } : null,
    { img: V + 'c3.jpg', vid: V + 'c3.mp4', pos: '58% center', eyebrow: 'Vendé con N+1', title: '¿Tenés una moto para vender?', btn: 'Quiero vender mi moto', href: '#/vender', more: ['¿Cuánto vale mi moto?', () => tasar()] },
    { img: V + 'c4.jpg', vid: V + 'c4.mp4', pos: '62% center', eyebrow: 'Calendario motero · Paraguay', title: 'Rodá con la comunidad', btn: 'Ver rodadas y eventos', href: '#/#comunidad' },
    { img: V + 'c5.jpg', vid: V + 'c5.mp4', pos: '66% center', eyebrow: 'App N+1', title: 'Registrá tus rodadas', btn: appOut ? 'Descargar la app' : 'Próximamente', href: '#/#app', soon: !appOut, more: appOut ? null : ['Avisame cuando salga', () => notifyMe('app')] },
  ].filter(Boolean);
  // Comunidad: lo que viene del calendario de eventos
  const today = new Date().toISOString().slice(0, 10);
  const soon = evs.find((e) => e.kind === 'n1');
  const dom = evs.find((e) => e.kind === 'n1_domingo');
  const nEv = evs.filter((e) => e.kind !== 'n1' && e.kind !== 'n1_domingo' && (!e.starts_on || (e.ends_on || e.starts_on) >= today)).length;
  const sold3 = (b) => tile(`#/moto/${b.id}`, b.photos[0] || 'media/p3/bg-detalle.jpg', `${b.brand} ${b.model} vendida`,
    [h('span', { class: 'soon' }, 'Vendida'), tileTx(null, `${b.brand} ${b.model}`, negotiated(b) ? `${soldTxt(b)} · precio negociado` : thanks(b))]);
  $main.replaceChildren(h('div', { class: 'p3' },
    S.aviso ? h('div', { class: 'aviso', role: 'note' }, h('div', { class: 'wrap' }, S.aviso)) : '',
    cover(slides),
    h('section', { class: 'sec', id: 'buscar' }, wrap(
      secHead('Motos con historia', 'En el garage', h('a', { class: 'btn small ghost', href: '#/vender' }, 'Vender la mía')),
      h('p', { class: 'lead', style: 'margin:-12px 0 26px' }, S.hero_texto),
      bar, count)),
    h('section', { class: 'sec sub', id: 'motos' }, wrap(h('span', { class: 'kicker' }, 'Motos de N+1'), gridN1)),
    h('section', { class: 'sec sub', id: 'vendedores' }, wrap(h('span', { class: 'kicker' }, 'De vendedores · verificadas por N+1'), gridPart)),
    h('section', { class: 'sec', id: 'comunidad' }, wrap(
      secHead('Comunidad N+1 · Paraguay', 'Rodá con la comunidad'),
      h('div', { class: 'mz rv' },
        tile('#/#eventos', V + 't1.jpg', 'Motociclista en una BMW deportiva rodando por la ruta',
          tileTx(null, 'Rodadas y eventos', nEv ? `Calendario motero · ${nEv} ${nEv === 1 ? 'evento' : 'eventos'} en todo el país` : 'El calendario motero de Paraguay'), null, V + 't1.mp4'),
        tile('#/#eventos', V + 't2.jpg', 'Motociclista llegando a la estación Petromax, con palmeras de fondo',
          tileTx(dom ? (dom.status === 'proximamente' ? 'Próximamente · los domingos' : 'Todos los domingos') : 'Los domingos', dom ? dom.title : 'Juntadas N+1'), null, V + 't2.mp4'),
        tile('#/#eventos', V + 't3.jpg', 'Dos motos deportivas rodando juntas por la ruta',
          tileTx(soon ? `${soon.status === 'proximamente' ? 'Próximamente' : evWhen(soon)} · ${(soon.price_note || 'Con entrada').toLowerCase()}` : 'Comunidad', soon ? soon.title : 'Evento N+1'), null, V + 't3.mp4')),
      h('div', { class: 'mz-links rv' },
        h('a', { href: '#/#buscan' }, h('b', {}, 'Busco moto →'), h('span', {}, 'Publicá qué moto querés y cuánto pagarías.')),
        h('a', { href: '#/#accesorios' }, h('b', {}, 'Accesorios →'), h('span', {}, 'Vendé el casco, escape o baúl que ya no usás.')),
        h('a', { href: '#/#negocios' }, h('b', {}, 'Negocios moteros →'), h('span', {}, 'Poné tu taller o local en el mapa de la app.'))))),
    eventsSection(evs),
    h('section', { class: 'sec', id: 'capitulos' }, wrap(
      secHead('N+1 en video', 'Capítulos', h('a', { class: 'more', href: 'https://youtube.com/@nmasun1', ...EXT }, 'Ver el canal de YouTube →')),
      h('div', { class: 'caps rv' }, CAPITULOS.map(([c, img, alt, tag, name]) => tile(igReel(c), 'media/p3/' + img, alt, [h('span', { class: 'play', 'aria-hidden': 'true' }), tileTx(tag, name)], { ...EXT, onclick: reelClick(c, name) }))))),
    h('section', { class: 'sec', id: 'entrevistas' }, wrap(
      h('div', { class: 'sec-head rv' }, h('div', {},
        h('span', { class: 'kicker' }, `Entrevistas · ${ENTREVISTAS.length} motos`), h('h2', {}, 'Motos entrevistadas'),
        h('p', { class: 'lead' }, 'Cada moto tiene un dueño con algo para contar. Tocá una y mirá la entrevista acá mismo.'))),
      h('div', { class: 'ents rv' },
        ENTREVISTAS.map(([c, brand, model, name, handle]) => h('a', { class: 'ent', href: igReel(c), ...EXT, onclick: reelClick(c, `${brand} ${model}`), 'aria-label': `${brand} ${model}${name ? ' de ' + name : ''}, ver la entrevista` },
          h('div', { class: 'ent-ph' }, h('img', { src: `media/p3/e/${c}.jpg`, alt: '', loading: 'lazy' }), h('i', { 'aria-hidden': 'true' })),
          h('div', { class: 'ent-in' }, h('small', {}, brand), h('b', {}, model), name ? h('span', {}, name) : null, handle ? h('span', {}, '@' + handle) : null))),
        h('a', { class: 'ent-cta', href: INSTAGRAM, ...EXT },
          h('small', {}, 'Instagram · @_nmasuno'), h('b', {}, '¿Querés que entrevistemos tu moto?'),
          h('span', {}, 'Escribinos por Instagram y mirá ahí todas las entrevistas.'), h('em', {}, 'Ir al Instagram de N+1 →'))))),
    h('section', { class: 'sec', id: 'cultura' }, wrap(
      secHead('Cultura N+1', 'Más que un garage'),
      h('div', { class: 'cult rv' }, CULTURA.map(([n, img, alt, name, text, url, soonTag, topic]) => tile(url, 'media/p3/' + img, alt,
        [soonTag ? h('span', { class: 'soon' }, soonTag) : null, h('div', { class: 'tx' }, h('span', { class: 'num' }, n), h('hr'), h('b', {}, name), h('span', {}, text), topic ? h('span', { class: 'avis' }, 'Avisame cuando salga →') : null)],
        url ? EXT : topic ? { class: 'tile tap', role: 'button', tabindex: '0', onclick: () => notifyMe(topic), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); notifyMe(topic); } } } : null))))),
    h('section', { class: 'hist3' }, h('img', { src: 'media/p3/bg-detalle.jpg', alt: '', loading: 'lazy' }), h('div', { class: 'sh', 'aria-hidden': 'true' }), wrap(
      h('div', { class: 'rv' }, h('span', { class: 'kicker' }, 'Motos con historia'), h('h2', {}, 'Sabés qué comprás'),
        h('p', { class: 'lead' }, 'Cada moto del garage se publica con su historia, para que la conozcas bien antes de consultar.')),
      h('div', { class: 'steps3 rv' }, [['01', 'Ingreso al garage', 'Con fecha y kilómetros'], ['02', 'Revisada por el equipo N+1', 'Documentación verificada'], ['03', 'Accesorios incluidos', 'Con fotos puestos en la moto'], ['04', 'Fotos y video', 'Mirala bien antes de consultar']]
        .map(([n, t, d]) => h('div', {}, h('i', {}, n), h('b', {}, t), h('span', {}, d)))))),
    h('section', { class: 'sec', id: 'accesorios' }, wrap(
      secHead('De la comunidad · se venden por separado', 'Accesorios en venta', h('a', { class: 'btn small ghost', href: '#/mis-motos/nueva-accesorio' }, 'Vender un accesorio')),
      accs.length > 1 ? accChips : null,
      gridAcc)),
    buscanSection(wanted, num),
    negocioSection(num),
    posts.length ? h('section', { class: 'sec', id: 'novedades' }, wrap(
      secHead('Comunidad N+1', 'Novedades', h('a', { class: 'btn small ghost', href: '#/novedades' }, 'Ver todas')),
      h('div', { class: 'post-grid' }, posts.map(postCard)))) : h('span', { id: 'novedades' }),
    h('section', { class: 'sec', id: 'vendidas' }, wrap(h('div', { class: 'sell3' },
      h('div', { class: 'rv' },
        h('span', { class: 'kicker' }, 'Vendé con N+1'), h('h2', {}, '¿Tenés una moto para vender?'),
        h('p', {}, 'Publicala en el garage N+1: verificamos la documentación, la mostramos a toda la comunidad y te ayudamos a cerrar la venta.'),
        h('p', { class: 'mini' }, '¿No sabés cuánto pedir? Te pasamos un valor estimado, gratis.'),
        h('div', { class: 'row' }, h('a', { class: 'btn', href: '#/vender' }, 'Quiero vender mi moto'), h('button', { class: 'btn ghost', type: 'button', onclick: () => tasar() }, '¿Cuánto vale mi moto?'))),
      vendidas.length
        ? h('div', { class: 'rv' }, h('span', { class: 'kicker' }, 'Ya encontraron dueño'), h('div', { class: 'sold3' }, vendidas.slice(0, 4).map(sold3)))
        : h('div', { class: 'tile rv', style: 'aspect-ratio:3/2' }, h('img', { src: 'media/p3/x-palmeras.jpg', alt: 'Motociclista en una deportiva frente a la estación', loading: 'lazy' }))))),
    h('section', { class: 'sec', id: 'somos' }, wrap(h('div', { class: 'somos' },
      h('div', { class: 'rv' },
        h('span', { class: 'kicker' }, 'Comunidad N+1 · Paraguay'), h('h2', {}, 'Somos N+1'),
        h('p', { class: 'slogan' }, S.hero_titulo + ' ', h('em', {}, S.hero_verde)),
        h('p', { class: 'txt' }, 'Una comunidad de motociclistas de Paraguay: un garage para comprar y vender motos con historia, rodadas y eventos, y una app para registrarlo todo.'),
        h('p', { class: 'txt', style: 'font-size:15px;color:var(--muted)' }, 'Seguinos en redes · ', S.redes_texto),
        h('div', { class: 'redes3' }, REDES.map((r) => h('a', { href: r.url, ...EXT, 'aria-label': `${r.label} de N+1` }, ico(r.glyph), r.label)))),
      h('div', { class: 'tile rv' }, h('img', { src: 'media/p3/n1-moto.jpg', alt: 'Moto deportiva blanca, verde y negra con el logo N+1 Racing Team en el carenado', loading: 'lazy' }))))),
    appSection(S),
    h('section', { class: 'sec', id: 'ranking' }, wrap(h('div', { class: 'rank3' },
      h('div', { class: 'rv' },
        h('span', { class: 'kicker' }, 'Próximamente · desde la app N+1'), h('h2', {}, 'Ranking de la comunidad'),
        h('p', { class: 'lead' }, 'Quiénes hicieron más kilómetros en el mes y cuáles fueron las rodadas más largas, tomado directo de la app.'),
        h('button', { class: 'btn', type: 'button', style: 'margin-top:22px', onclick: () => notifyMe('ranking') }, 'Avisame cuando salga')),
      h('ol', { class: 'rank-list rv', 'aria-hidden': 'true' }, [1, 2, 3, 4, 5].map((n) => h('li', {}, h('i', {}, String(n)), h('span', { style: `width:${94 - n * 12}%` }), h('b', {}, '— km'))))))),
    h('section', { class: 'cta3', id: 'contacto' }, h('img', { src: 'media/p3/x-palmeras.jpg', alt: '', loading: 'lazy' }), h('div', { class: 'sh', 'aria-hidden': 'true' }), wrap(
      h('div', {}, h('h2', {}, S.cta_titulo), h('p', {}, S.cta_texto)),
      contactBtn(num, null, 'btn'))),
  ));
  watchVideos($main);
  if (scrollTo) document.getElementById(scrollTo)?.scrollIntoView();
  else window.scrollTo(0, 0);
}
// ---------- App N+1 y eventos del país ----------
const EV_KINDS = { n1: 'Evento N+1', n1_domingo: 'Juntada N+1', encuentro: 'Encuentro', track_day: 'Track day', picada: 'Picadas', competencia: 'Competencia', rodada: 'Rodada / tour', solidario: 'Solidario', otro: 'Otro' };
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
async function loadEvents() {
  const { data } = await sb.from('moto_events').select('*').in('status', ['publicado', 'proximamente']).order('starts_on', { ascending: true, nullsFirst: false }).order('created_at');
  return data || [];
}
function evWhen(e) {
  if (!e.starts_on) return e.when_text || 'Fecha a confirmar';
  const a = new Date(e.starts_on + 'T12:00:00');
  let t = `${a.getDate()} de ${MES[a.getMonth()]} ${a.getFullYear()}`;
  if (e.ends_on && e.ends_on !== e.starts_on) { const b = new Date(e.ends_on + 'T12:00:00'); t = `${a.getDate()} al ${b.getDate()} de ${MES[b.getMonth()]} ${b.getFullYear()}`; }
  return t + (e.start_time ? ` · ${e.start_time} h` : '');
}
function nextSundays(n) {
  const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  return Array.from({ length: n }, (_, i) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + i * 7));
}
const mapsQ = (q) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
function eventsSection(evs) {
  const today = new Date().toISOString().slice(0, 10);
  const soon = evs.find((e) => e.kind === 'n1');
  const dom = evs.find((e) => e.kind === 'n1_domingo');
  const rest = evs.filter((e) => e.kind !== 'n1' && e.kind !== 'n1_domingo' && (!e.starts_on || (e.ends_on || e.starts_on) >= today)).slice(0, 9);
  if (!soon && !dom && !rest.length) return h('span', { id: 'eventos' });
  return h('section', { class: 'sec', id: 'eventos' }, h('div', { class: 'wrap' },
    h('div', { class: 'sec-head' }, h('div', {}, h('span', { class: 'kicker' }, 'CALENDARIO MOTERO · PARAGUAY'), h('h2', {}, 'Eventos'))),
    h('div', { class: 'ev-top' },
      soon ? h('div', { class: 'ev-soon' },
        h('span', { class: 'ev-k' }, soon.status === 'proximamente' ? 'PRÓXIMAMENTE' : evWhen(soon)),
        h('h3', {}, soon.title),
        soon.description ? h('p', {}, soon.description) : null,
        h('span', { class: 'ev-tag' }, soon.price_note || 'Con entrada'),
        soon.url ? h('a', { class: 'btn small', href: soon.url, target: '_blank', rel: 'noopener' }, 'Entradas e info') : null) : null,
      dom ? h('div', { class: 'ev-dom' },
        h('span', { class: 'ev-k' }, dom.status === 'proximamente' ? 'PRÓXIMAMENTE' : 'TODOS LOS DOMINGOS'),
        h('h3', {}, dom.title),
        h('p', { class: 'muted' }, dom.status === 'proximamente' ? (dom.description || dom.place || '') : `${dom.place || 'Petromax Nueva Asunción'} · ${dom.start_time ? dom.start_time + ' h' : 'horario a confirmar'}`),
        dom.status === 'proximamente' ? null : h('div', { class: 'ev-sundays' }, nextSundays(4).map((d, i) => h('div', { class: i === 0 ? 'on' : '' }, h('small', {}, i === 0 ? 'ESTE DOM' : 'DOM'), h('b', {}, d.getDate()), h('small', {}, MES[d.getMonth()])))),
        h('a', { class: 'btn small ghost', href: mapsQ(dom.place || 'Petromax Nueva Asunción'), target: '_blank', rel: 'noopener' }, 'Cómo llegar')) : null),
    rest.length ? h('div', { class: 'ev-grid' }, rest.map((e) => h('div', { class: 'ev-card k-' + e.kind },
      h('span', { class: 'ev-k' }, (EV_KINDS[e.kind] || 'Evento').toUpperCase()),
      h('h3', {}, e.title),
      h('p', { class: 'ev-when' }, evWhen(e)),
      e.place || e.city ? h('p', { class: 'muted' }, [e.place, e.city].filter(Boolean).join(', ') + (e.organizer ? ' · ' + e.organizer : '')) : e.organizer ? h('p', { class: 'muted' }, e.organizer) : null,
      e.url ? h('a', { href: e.url, target: '_blank', rel: 'noopener' }, 'Más info →') : null))) : null,
    h('p', { class: 'muted', style: 'margin-top:14px' }, '¿Organizás un evento? Sugerilo desde la app N+1 (Comunidad › Eventos del país).')));
}
// ---------- Busco moto ----------
const budgetTxt = (w) => (w.budget_usd ? `hasta USD ${Number(w.budget_usd).toLocaleString('es-PY')}` : w.budget_gs ? `hasta Gs. ${Number(w.budget_gs).toLocaleString('es-PY')}` : '');
const daysAgo = (iso) => { const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000); return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`; };
function wantedCard(w, num, mine) {
  const ref = `${w.brand}${w.model ? ' ' + w.model : ''} ${budgetTxt(w)}`;
  return h('div', { class: 'want' },
    h('div', { class: 'want-who' }, w.avatar_url ? h('img', { src: w.avatar_url, alt: '' }) : h('span', { class: 'want-av' }, (w.name || 'M')[0]),
      h('div', {}, h('b', {}, mine ? 'Tu pedido' : `${w.name} busca`), h('small', { class: 'muted' }, [w.city, daysAgo(w.created_at)].filter(Boolean).join(' · ')))),
    h('h3', {}, `${w.brand} ${w.model || ''}`.trim(), w.year_min ? h('small', { class: 'muted' }, ` · ${w.year_min} o más nueva`) : null),
    h('p', { class: 'want-budget' }, budgetTxt(w)),
    w.note ? h('p', { class: 'muted' }, w.note) : null,
    mine ? h('button', { class: 'btn small ghost', type: 'button', onclick: async () => {
      if (!confirm('¿Cerrar este pedido? Deja de verse.')) return;
      const { error } = await sb.from('bike_wanted').update({ status: 'cerrada' }).eq('id', w.id);
      toast(error ? 'No se pudo cerrar' : 'Pedido cerrado');
      if (!error) route();
    } }, 'Ya la conseguí / cerrar')
      : h('div', { class: 'row' },
        h('a', { class: 'btn small', href: '#/vender' }, 'Tengo esta moto: publicarla'),
        num ? h('a', { class: 'btn small ghost', href: `https://wa.me/${num}?text=${encodeURIComponent(`Hola, tengo una moto para el pedido "${ref}" de ${w.name} en Busco moto del Garage N+1.`)}`, target: '_blank', rel: 'noopener' }, 'Avisar a N+1') : null));
}
function buscanSection(list, num) {
  return h('section', { class: 'sec', id: 'buscan' }, h('div', { class: 'wrap' },
    h('div', { class: 'sec-head' }, h('div', {}, h('span', { class: 'kicker' }, 'COMPRADORES DE LA COMUNIDAD'), h('h2', {}, 'Busco moto')),
      h('a', { class: 'btn small', href: '#/busco' }, 'Publicar lo que busco')),
    h('p', { class: 'muted', style: 'margin-top:-6px' }, 'Publicá qué moto querés y cuánto pagarías. Los que venden te encuentran, y apenas una moto así entra al garage te avisamos al celular.'),
    list.length ? h('div', { class: 'want-grid' }, list.slice(0, 9).map((w) => wantedCard(w, num, false)))
      : h('div', { class: 'empty slim' }, h('h3', {}, 'Todavía no hay pedidos'), '¿Buscás una moto? ', h('a', { href: '#/busco' }, 'Publicá lo que buscás'), '.')));
}
async function viewWanted() {
  setTitle('Busco moto');
  if (!ACC.session) return loginForm('#/busco', 'Entrá con tu cuenta de la app N+1 (o creá una) para publicar qué moto buscás. Te avisamos cuando aparezca.');
  const [{ data: all }, num] = await Promise.all([sb.rpc('list_bike_wanted'), whatsapp()]);
  const mine = (all || []).filter((w) => w.is_mine);
  const cur = h('select', { name: 'cur' }, h('option', { value: 'usd' }, 'Dólares (USD)'), h('option', { value: 'gs' }, 'Guaraníes (Gs.)'));
  const f = (name, label, attrs = {}) => h('label', {}, label, h('input', { name, ...attrs }));
  const form = h('form', { class: 'form', onsubmit: async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const v = (k) => String(fd.get(k) || '').trim();
    const amount = Number(v('amount').replace(/\D/g, ''));
    const year = v('year') ? Number(v('year')) : null;
    if (v('brand').length < 2) return toast('Escribí la marca');
    if (!amount) return toast('Escribí cuánto pagarías');
    if (year && (year < 1950 || year > 2100)) return toast('Revisá el año');
    const btn = form.querySelector('button[type=submit]');
    busy(btn, true);
    const { error } = await sb.from('bike_wanted').insert({ brand: v('brand'), model: v('model') || null, year_min: year, budget_usd: cur.value === 'usd' ? amount : null, budget_gs: cur.value === 'gs' ? amount : null, city: v('city') || null, note: v('note') || null });
    busy(btn, false);
    if (error) return toast(String(error.message).includes('row-level') ? 'Podés tener hasta 5 pedidos activos' : 'No se pudo publicar');
    toast('¡Publicado! Te avisamos cuando aparezca');
    location.hash = '#/#buscan';
  } },
    f('brand', 'Marca', { required: true, placeholder: 'Kawasaki', maxlength: 40 }), f('model', 'Modelo (opcional)', { placeholder: 'Ninja 650', maxlength: 60 }),
    f('year', 'Año mínimo (opcional)', { inputmode: 'numeric', placeholder: '2018', maxlength: 4 }), h('label', {}, 'Moneda', cur),
    f('amount', '¿Cuánto pagarías como máximo?', { required: true, inputmode: 'numeric', placeholder: '8000' }), f('city', 'Ciudad (opcional)', { maxlength: 60 }),
    h('label', { class: 'full' }, 'Algo más (opcional)', h('textarea', { name: 'note', rows: 3, maxlength: 500, placeholder: 'Ej.: pocos km, papeles al día, acepto permuta' })),
    h('p', { class: 'muted full', style: 'margin:0' }, 'Tu pedido se ve con tu primer nombre durante 60 días. Los vendedores te escriben por mensaje en la app N+1.'),
    h('div', { class: 'row full' }, h('button', { class: 'btn', type: 'submit' }, 'Publicar')));
  $main.replaceChildren(h('div', { class: 'wrap panel' },
    h('a', { class: 'back', href: '#/#buscan' }, '← Volver'),
    h('h1', {}, '¿Qué moto buscás?'),
    h('div', { class: 'box' }, form),
    mine.length ? h('div', { class: 'box' }, h('h2', {}, 'Tus pedidos'), h('div', { class: 'want-grid' }, mine.map((w) => wantedCard(w, num, true)))) : null));
  window.scrollTo(0, 0);
}

// ---------- Negocios moteros en el mapa ----------
function negocioSection(num) {
  const cat = h('select', { name: 'category' }, Object.entries(PARTNER_CATS).map(([k, v]) => h('option', { value: k }, v)));
  // Plan elegido: las dos tarjetas son opciones (Gratis viene marcada)
  let reach = 'cerca';
  const planOpt = (val, title, text, pro) => h('label', { class: 'plan' + (pro ? ' pro' : '') + (val === reach ? ' on' : '') },
    h('input', { type: 'radio', name: 'biz-plan', value: val, checked: val === reach, onchange: (e) => {
      reach = e.target.value;
      e.target.closest('.biz-plans').querySelectorAll('.plan').forEach((c) => c.classList.toggle('on', c.contains(e.target)));
    } }),
    h('b', {}, h('i', { class: 'plan-dot', 'aria-hidden': 'true' }), title), h('span', {}, text));
  const trap = h('input', { name: 'web', tabindex: '-1', autocomplete: 'off', style: 'position:absolute;left:-9999px', 'aria-hidden': 'true' });
  const f = (name, label, attrs = {}) => h('label', {}, label, h('input', { name, ...attrs }));
  const form = h('form', { class: 'form', onsubmit: async (e) => {
    e.preventDefault();
    if (trap.value) return;
    const fd = new FormData(form);
    const v = (k) => String(fd.get(k) || '').trim() || null;
    if (!v('business') || !v('whatsapp')) return toast('Poné el nombre del negocio y un WhatsApp');
    const btn = form.querySelector('button[type=submit]');
    busy(btn, true);
    const { error } = await sb.from('partner_requests').insert({ business: v('business'), category: cat.value, contact: v('contact'), whatsapp: v('whatsapp'), city: v('city'), address: v('address'), instagram: v('instagram'), wants_global: reach === 'global', note: v('note') });
    busy(btn, false);
    if (error) { console.error(error); return toast('No se pudo enviar. Escribinos por WhatsApp'); }
    form.replaceChildren(h('div', { class: 'empty slim full' }, h('h3', {}, '¡Listo! Recibimos tus datos'), 'Te escribimos por WhatsApp para cargar tu negocio en el mapa.'));
  } },
    trap,
    f('business', 'Nombre del negocio', { required: true, maxlength: 100 }), h('label', {}, 'Rubro', cat),
    f('contact', 'Tu nombre', { maxlength: 80 }), f('whatsapp', 'WhatsApp', { required: true, inputmode: 'tel', placeholder: '0981 123 456', maxlength: 30 }),
    f('city', 'Ciudad', { maxlength: 60 }), f('address', 'Dirección', { maxlength: 160 }),
    f('instagram', 'Instagram (opcional)', { placeholder: '@tunegocio', maxlength: 60 }),
    h('label', { class: 'full' }, 'Comentario (opcional)', h('textarea', { name: 'note', rows: 2, maxlength: 600, placeholder: 'Ej.: damos 10% a la comunidad N+1' })),
    h('div', { class: 'row full' }, h('button', { class: 'btn', type: 'submit' }, 'Quiero estar en el mapa'),
      num ? h('a', { class: 'btn ghost', href: `https://wa.me/${num}?text=${encodeURIComponent('Hola, tengo un negocio motero y quiero aparecer en el mapa de la app N+1.')}`, target: '_blank', rel: 'noopener' }, ico(''), 'Contactanos') : null));
  return h('section', { class: 'sec', id: 'negocios' }, h('div', { class: 'wrap' }, h('div', { class: 'bizbox' },
    h('div', { class: 'biz-info' },
      h('span', { class: 'kicker' }, 'NEGOCIOS MOTEROS'),
      h('h2', {}, '¿Tenés un negocio motero? Ponelo en el mapa'),
      h('p', {}, 'Talleres, lavaderos, repuestos, gomerías, indumentaria y más. Te mostramos en el mapa de la app N+1, con tu WhatsApp, cómo llegar y tu beneficio para la comunidad.'),
      h('p', { class: 'plan-q' }, 'Elegí tu plan:'),
      h('div', { class: 'biz-plans', role: 'radiogroup', 'aria-label': 'Plan para aparecer en el mapa' },
        planOpt('cerca', 'Gratis', 'Te ven los moteros que están a menos de 10 km de tu local.', false),
        planOpt('global', 'Todo el país', 'Aparecés destacado para todos, estén donde estén. Te pasamos el precio.', true))),
    form)));
}

function appSection(S) {
  const store = (url, label, sub) => url
    ? h('a', { class: 'store', href: url, target: '_blank', rel: 'noopener' }, h('small', {}, sub), h('b', {}, label))
    : h('span', { class: 'store soon', 'aria-disabled': 'true' }, h('small', {}, 'Próximamente en'), h('b', {}, label));
  return h('section', { class: 'sec', id: 'app' }, h('div', { class: 'wrap' }, h('div', { class: 'appbox' },
    h('div', {},
      h('span', { class: 'kicker' }, 'APP N+1'),
      h('h2', {}, 'Descargá la app de la comunidad'),
      h('p', {}, 'Registrá tus rodadas con velocidad, inclinación y recorrido, compartilas en tus historias, encontrá eventos, tu crew en el mapa, SOS y mucho más.'),
      h('div', { class: 'stores' }, store(S.app_play_url, 'Google Play', 'Disponible en'), store(S.app_ios_url, 'App Store', 'Descargala en')),
      S.app_play_url || S.app_ios_url ? null : h('button', { class: 'btn small', type: 'button', style: 'margin-top:16px', onclick: () => notifyMe('app') }, 'Avisame cuando salga')),
    h('img', { src: 'logo.png', alt: '', class: 'applogo' }))));
}
function card(b) {
  return h('div', { class: 'cardwrap' + (b.featured !== 'ninguno' && b.status !== 'vendida' ? ' featured' : '') },
    h('a', { class: 'card', href: `#/moto/${b.id}`, 'aria-label': `${b.brand} ${b.model}, ver detalles y precio` },
      photoBox(b.photos[0], `${b.brand} ${b.model}`, badgesFor(b)),
      h('div', { class: 'cbody' },
        h('div', { class: 'ctitle' }, h('h3', {}, `${b.brand} ${b.model}`), b.year ? h('span', { class: 'muted' }, b.year) : null),
        h('div', { class: 'pills' }, b.km != null ? h('span', {}, kmTxt(b.km)) : null, h('span', {}, KINDS[b.kind] || 'Moto')),
        h('div', { class: 'price' }, b.status === 'vendida' ? 'Vendida' : priceTxt(b) || 'Consultar precio'))),
    favBtn(b));
}
function accCard(b) {
  return h('div', { class: 'cardwrap' + (b.featured !== 'ninguno' && b.status !== 'vendida' ? ' featured' : '') },
    h('a', { class: 'card', href: `#/moto/${b.id}`, 'aria-label': `${itemName(b)}, ver detalles y precio` },
      photoBox(b.photos[0], b.model, badgesFor(b)),
      h('div', { class: 'cbody' },
        h('div', { class: 'ctitle' }, h('h3', {}, b.model), h('span', { class: 'muted' }, b.brand)),
        h('div', { class: 'pills' }, b.condition ? h('span', {}, COND[b.condition]) : null, h('span', {}, ACC_KINDS[b.kind] || 'Accesorio')),
        h('div', { class: 'price' }, b.status === 'vendida' ? 'Vendido' : priceTxt(b) || 'Consultar precio'))),
    favBtn(b));
}
function thanks(b) {
  if (b.buyer_public) return `¡Gracias ${b.buyer_public} por confiar en N+1!`;
  return '¡Gracias al nuevo dueño por confiar en N+1!';
}
function soldCard(b) {
  return h('a', { class: 'sold', href: `#/moto/${b.id}` },
    h('div', { class: 'ph' }, b.photos[0] ? h('img', { src: b.photos[0], alt: `${b.brand} ${b.model} vendida`, loading: 'lazy' }) : bikeSvg(), h('span', { class: 'stamp' }, 'VENDIDA')),
    h('div', { class: 'sold-body' }, h('b', {}, `${b.brand} ${b.model}`), h('span', {}, thanks(b)),
      negotiated(b) ? h('small', { class: 'sold-neg' }, h('s', {}, priceTxt(b)), ' → ', h('b', {}, soldTxt(b)), ' · precio negociado') : null));
}

// Visor de fotos a pantalla completa (accesorios)
function lightbox(photos, caption) {
  let i = 0;
  const prevFocus = document.activeElement;
  const img = h('img', { alt: caption });
  const count = h('span', { class: 'lb-count' });
  const show = () => { img.src = photos[i]; count.textContent = photos.length > 1 ? `${i + 1} / ${photos.length}` : ''; };
  const go = (d) => { i = (i + d + photos.length) % photos.length; show(); };
  const close = () => { document.removeEventListener('keydown', onKey); dlg.remove(); document.body.style.overflow = ''; prevFocus && prevFocus.focus && prevFocus.focus(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); };
  const multi = photos.length > 1;
  const closeBtn = h('button', { type: 'button', class: 'lb-close', 'aria-label': 'Cerrar', onclick: close }, '×');
  const dlg = h('div', { class: 'lb', role: 'dialog', 'aria-modal': 'true', 'aria-label': caption, onclick: (e) => e.target === dlg && close() },
    h('figure', {},
      h('div', { class: 'lb-stage' },
        multi ? h('button', { type: 'button', class: 'lb-nav prev', 'aria-label': 'Foto anterior', onclick: () => go(-1) }, '‹') : null,
        img,
        multi ? h('button', { type: 'button', class: 'lb-nav next', 'aria-label': 'Foto siguiente', onclick: () => go(1) }, '›') : null),
      h('figcaption', {}, h('b', {}, caption), count)),
    closeBtn);
  let x0 = null;
  img.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  img.addEventListener('touchend', (e) => { if (x0 == null || !multi) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1); x0 = null; });
  show();
  document.addEventListener('keydown', onKey);
  document.body.style.overflow = 'hidden';
  document.body.append(dlg);
  closeBtn.focus();
}

// ---------- ficha de la moto ----------
async function viewBike(id) {
  const [{ data: b }, { data: hist }, { data: stats }, { data: docs }, num, { data: pro }] = await Promise.all([
    getBike(id, false),
    sb.from('garage_history').select('*').eq('garage_bike_id', id).order('happened_on', { ascending: false }),
    sb.rpc('garage_app_stats', { p_garage_bike: id }),
    sb.rpc('garage_public_docs', { p_bike: id }),
    whatsapp(),
    sb.rpc('garage_seller_public', { p_bike: id }),
  ]);
  const sp = (Array.isArray(pro) ? pro[0] : pro) || null;
  if (!b) {
    setTitle('Moto no encontrada');
    $main.replaceChildren(h('div', { class: 'wrap' }, h('a', { class: 'back', href: '#/' }, '← Volver al garage'), h('div', { class: 'empty' }, h('h3', {}, 'Esta moto ya no está publicada'), 'Mirá las otras motos del garage.')));
    return;
  }
  if (isAcc(b)) return viewAccessory(b, num, sp);
  setTitle(`${b.brand} ${b.model}`);
  if (PUBLIC.includes(b.status)) track(b.id, 'view');
  const main = photoBox(b.photos[0], `${b.brand} ${b.model}`, badgesFor(b));
  const thumbs = h('div', { class: 'thumbs' });
  b.photos.forEach((u, i) => thumbs.append(h('button', { 'aria-label': `Ver foto ${i + 1}`, 'aria-current': String(i === 0), onclick: (e) => {
    main.querySelector('img').src = u;
    thumbs.querySelectorAll('button').forEach((x) => x.setAttribute('aria-current', String(x === e.currentTarget)));
  } }, h('img', { src: u, alt: '', loading: 'lazy' }))));
  const st = Array.isArray(stats) ? stats[0] : stats;
  const verified = (docs || []).map((d) => (typeof d === 'string' ? d : d.garage_public_docs || Object.values(d)[0]));
  const services = (hist || []).filter((x) => ['service', 'aceite', 'cubiertas', 'reparacion'].includes(x.kind)).length;
  const acc = (b.accessories || '').split('\n').map((x) => x.trim()).filter(Boolean);
  const notPublic = !PUBLIC.includes(b.status);
  const vid = videoInfo(b.video_url) || videoInfo(youtubeLink(b.description));
  const intro = vid ? h('section', { class: 'intro', id: 'presentacion', 'aria-labelledby': 'h-intro' },
    h('div', { class: 'intro-txt' },
      h('span', { class: 'kicker' }, 'PRESENTACIÓN'),
      h('h2', { id: 'h-intro' }, `Conocé la ${b.brand} ${b.model}`),
      h('p', {}, `Mirá la moto en video antes de consultar. Publicado en ${vid.net}.`),
      h('a', { class: 'btn ghost', href: vid.url, target: '_blank', rel: 'noopener' }, ico(vid.icon), `Ver en ${vid.net}`)),
    vid.src ? h('div', { class: 'video' + (vid.vertical ? ' vertical' : '') + (vid.net === 'Instagram' ? ' ig' : '') },
      h('iframe', { src: vid.src, title: `Video de la ${b.brand} ${b.model}`, loading: 'lazy', allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, scrolling: 'no', referrerpolicy: 'strict-origin-when-cross-origin' })) : null) : null;
  $main.replaceChildren(h('div', { class: 'wrap' },
    h('a', { class: 'back', href: '#/' }, '← Volver al garage'),
    notPublic ? h('div', { class: 'note' }, `Vista previa: esta moto todavía no se ve en la web (${STATUS[b.status]}).`) : null,
    b.status === 'vendida' ? h('div', { class: 'thanks' }, h('b', {}, 'VENDIDA'), h('span', {}, thanks(b)), b.sold_message ? h('small', {}, b.sold_message) : null) : null,
    h('div', { class: 'detail' },
      h('div', { class: 'gal' }, main, b.photos.length > 1 ? thumbs : null),
      h('div', { class: 'info' },
        h('span', { class: 'kicker' }, (KINDS[b.kind] || 'Moto').toUpperCase() + (b.year ? ' · ' + b.year : '')),
        h('h1', {}, `${b.brand} ${b.model}`),
        h('p', { class: 'price' }, b.status === 'vendida' ? (soldTxt(b) && !negotiated(b) ? `Vendida en ${soldTxt(b)}` : 'Vendida') : priceTxt(b) || 'Consultar precio'),
        negotiated(b) ? h('div', { class: 'neg' }, h('div', {}, h('span', {}, 'Precio publicado'), h('s', {}, priceTxt(b))), h('div', {}, h('span', {}, 'Precio final'), h('b', {}, soldTxt(b))), h('p', {}, 'En N+1 el precio se conversa: comprador y vendedor llegaron a un acuerdo. Si te interesa una moto, consultá sin compromiso.')) : null,
        h('div', { class: 'stats' },
          b.km != null ? h('div', { class: 'stat' }, h('b', {}, Number(b.km).toLocaleString('es-PY')), h('span', {}, 'km')) : null,
          services > 0 ? h('div', { class: 'stat' }, h('b', {}, String(services)), h('span', {}, services === 1 ? 'service registrado' : 'services registrados')) : null,
          st && Number(st.rides) > 0 ? h('div', { class: 'stat' }, h('b', {}, String(st.rides)), h('span', {}, 'rodadas con N+1')) : null),
        st && Number(st.km) > 0 ? h('div', { class: 'br-km' }, h('img', { src: 'icon.png', alt: '' }), h('div', {}, h('b', {}, `Esta moto rodó ${Number(st.km).toLocaleString('es-PY')} km con la app N+1`), h('span', {}, 'Kilómetros reales registrados por su dueño con la app de la comunidad N+1.'))) : null,
        verified.length ? h('div', { class: 'checks', 'aria-label': 'Documentación verificada por N+1' },
          h('b', {}, 'Documentación verificada por N+1'),
          h('ul', {}, verified.filter((k) => k !== 'contrato_firmado').map((k) => h('li', {}, '✓ ' + DOCS[k])), verified.includes('contrato_firmado') ? h('li', {}, '✓ Publicación con contrato firmado') : null)) : null,
        b.description ? h('p', { class: 'desc' }, linkify(b.description)) : null,
        sellerBox(b, sp),
        h('div', { class: 'row' },
          b.status !== 'vendida' ? contactBtn(num, b, 'btn', sp?.phone) : null,
          vid ? h('a', { class: 'btn ghost', href: '#presentacion', onclick: (e) => { e.preventDefault(); document.getElementById('presentacion').scrollIntoView({ behavior: 'smooth' }); } }, 'Ver presentación') : null,
          PUBLIC.includes(b.status) ? h('button', { class: 'btn ghost', type: 'button', onclick: () => shareBike(b) }, 'Compartir') : null,
          favBtn(b, 'inline')))),
    intro,
    acc.length ? h('section', { class: 'hist' }, h('h2', {}, 'Accesorios incluidos'),
      Object.keys(b.accessory_photos || {}).length ? h('p', { class: 'muted acc-hint' }, 'Tocá un accesorio marcado con foto para verlo en la moto.') : null,
      h('ul', { class: 'acc' }, acc.map((a) => {
        const ph = ((b.accessory_photos || {})[a] || []).filter((x) => typeof x === 'string' && /^https:\/\//.test(x));
        const pr = accPrice(b, a);
        const tag = pr ? h('em', { class: 'acc-price' }, `≈ USD ${usdN(pr)}`) : null;
        return h('li', {}, ph.length
          ? h('button', { type: 'button', class: 'acc-btn', 'aria-label': `Ver foto: ${a}`, onclick: () => lightbox(ph, a) },
              h('img', { src: ph[0], alt: '', loading: 'lazy' }), h('span', {}, a), tag, h('small', {}, ph.length > 1 ? `${ph.length} fotos` : 'Ver foto'))
          : h('span', { class: 'acc-plain' }, h('span', {}, a), tag));
      })),
      accTotal(b, acc) ? h('div', { class: 'acc-total' },
        h('div', {}, h('b', {}, 'Valor aproximado de los accesorios'), h('small', {}, 'Referencia de precio nuevo en el mercado (USD), sin envío, impuestos ni instalación. No se suma al precio de la moto.')),
        h('strong', {}, `≈ USD ${usdN(accTotal(b, acc))}`)) : null) : null,
    h('section', { class: 'hist', 'aria-labelledby': 'h-hist' },
      h('h2', { id: 'h-hist' }, 'La historia de la moto'),
      hist && hist.length ? h('ol', { class: 'tl' }, hist.map((x, i) => h('li', {},
        h('span', { class: 'dot' + (i === 0 ? ' full' : '') }),
        h('div', {}, h('b', {}, x.title), h('small', {}, [fecha(x.happened_on), x.km != null ? kmTxt(x.km) : null, x.note || null].filter(Boolean).join(' · '))))))
        : h('p', { class: 'muted' }, 'Todavía no hay registros en la historia de esta moto.'))));
  window.scrollTo(0, 0);
}

// ---------- ficha de un accesorio ----------
function gallery(b, alt) {
  const main = photoBox(b.photos[0], alt, badgesFor(b));
  const thumbs = h('div', { class: 'thumbs' });
  b.photos.forEach((u, i) => thumbs.append(h('button', { 'aria-label': `Ver foto ${i + 1}`, 'aria-current': String(i === 0), onclick: (e) => {
    main.querySelector('img').src = u;
    thumbs.querySelectorAll('button').forEach((x) => x.setAttribute('aria-current', String(x === e.currentTarget)));
  } }, h('img', { src: u, alt: '', loading: 'lazy' }))));
  return h('div', { class: 'gal' }, main, b.photos.length > 1 ? thumbs : null);
}
/** Quién vende: concesionaria (profesional) o particular; los particulares acuerdan la venta directamente */
function sellerBox(b, sp) {
  if (b.owner_type !== 'particular') return h('div', { class: 'seller-box' }, h('img', { src: 'icon.png', alt: '' }), h('div', {}, h('b', {}, 'Lo vende el Garage N+1'), h('span', {}, 'Del garage, con el respaldo de N+1.')));
  if (sp?.is_pro && sp.business_name) return h('a', { class: 'seller-box dealer', href: `#/concesionaria/${sp.seller_id}` },
    sp.business_logo ? h('img', { src: sp.business_logo, alt: '' }) : h('span', { class: 'dealer-ini', 'aria-hidden': 'true' }, sp.business_name.slice(0, 1).toUpperCase()),
    h('div', {}, h('b', {}, sp.business_name), h('span', {}, ['Concesionaria · Vendedor profesional', sp.business_city].filter(Boolean).join(' · ')), h('small', {}, 'Ver todas sus publicaciones ›')));
  return h('div', { class: 'seller-box' }, h('span', { class: 'dealer-ini', 'aria-hidden': 'true' }, '✓'),
    h('div', {}, h('b', {}, sp?.is_pro ? 'Vendedor profesional verificado por N+1' : 'Particular verificado por N+1'),
      h('span', {}, 'N+1 verificó su identidad y revisó la publicación. La venta la acuerdan directamente comprador y vendedor.')));
}
function viewAccessory(b, num, sp) {
  setTitle(itemName(b));
  if (PUBLIC.includes(b.status)) track(b.id, 'view');
  $main.replaceChildren(h('div', { class: 'wrap' },
    h('a', { class: 'back', href: '#/#accesorios' }, '← Volver a los accesorios'),
    !PUBLIC.includes(b.status) ? h('div', { class: 'note' }, `Vista previa: este accesorio todavía no se ve en la web (${STATUS[b.status]}).`) : null,
    b.status === 'vendida' ? h('div', { class: 'thanks' }, h('b', {}, 'VENDIDO'), h('span', {}, thanks(b))) : null,
    h('div', { class: 'detail' },
      gallery(b, b.model),
      h('div', { class: 'info' },
        h('span', { class: 'kicker' }, [(ACC_KINDS[b.kind] || 'Accesorio').toUpperCase(), b.condition ? COND[b.condition].toUpperCase() : null].filter(Boolean).join(' · ')),
        h('h1', {}, b.model),
        h('p', { class: 'muted', style: 'margin:0' }, `Marca: ${b.brand}`),
        h('p', { class: 'price' }, b.status === 'vendida' ? 'Vendido' : priceTxt(b) || 'Consultar precio'),
        b.fits ? h('div', { class: 'checks' }, h('b', {}, 'Compatible con'), h('p', { style: 'margin:6px 0 0' }, b.fits)) : null,
        b.description ? h('p', { class: 'desc' }, linkify(b.description)) : null,
        h('p', { class: 'muted small' }, 'Se vende por separado, sin moto.'),
        sellerBox(b, sp),
        h('div', { class: 'row' },
          b.status !== 'vendida' ? contactBtn(num, b, 'btn', sp?.phone) : null,
          PUBLIC.includes(b.status) ? h('button', { class: 'btn ghost', type: 'button', onclick: () => shareBike(b) }, 'Compartir') : null,
          favBtn(b, 'inline'))))));
  window.scrollTo(0, 0);
}

// ---------- planes y promoción ----------
/** Simulador de promoción (al estilo de "Promocionar" de Instagram): plan, días, vista previa, alcance y total */
async function promoSim(S, b, onRequest) {
  const { data } = await sb.rpc('garage_promo_reach');
  const r = (Array.isArray(data) ? data[0] : data) || { views_day: 0, listings: 0 };
  let plan = 'destacado';
  let days = 7;
  const MULT = { destacado: [1.8, 3], fijado: [3, 5] };
  const preview = h('div', { class: 'sim-preview' });
  const out = h('div', { class: 'sim-out', 'aria-live': 'polite' });
  const dayLbl = h('p', { class: 'sim-days' });
  const range = h('input', { type: 'range', min: 1, max: 30, step: 1, value: String(days), id: 'sim-days', oninput: () => { days = Number(range.value); draw(); } });
  const keys = Object.keys(PLANS);
  const planBtns = keys.map((k) => h('button', { type: 'button', class: 'sim-plan', 'aria-pressed': String(k === plan), onclick: () => { plan = k; draw(); } },
    h('b', {}, (k === 'fijado' ? '▲ ' : '★ ') + PLANS[k]), h('span', {}, PLAN_INFO[k])));
  const draw = () => {
    planBtns.forEach((el, i) => el.setAttribute('aria-pressed', String(keys[i] === plan)));
    dayLbl.replaceChildren(h('b', {}, `${days} ${days === 1 ? 'día' : 'días'}`), ` · termina el ${fecha(enDias(days))}`);
    const sample = { ...b, featured: plan, status: 'venta' };
    const c = (isAcc(sample) ? accCard : card)(sample);
    c.querySelectorAll('button').forEach((x) => x.remove());
    const a = c.querySelector('a');
    a.removeAttribute('href');
    a.setAttribute('aria-label', 'Vista previa de la publicación promocionada');
    preview.replaceChildren(h('span', { class: 'sim-cap' }, 'Así se ve en el garage'), c);
    const per = r.listings ? Number(r.views_day) / Math.max(1, r.listings) : 0;
    const lo = Math.round(per * MULT[plan][0] * days);
    const hi = Math.round(per * MULT[plan][1] * days);
    const price = promoPrice(S, plan, days);
    out.replaceChildren(
      h('div', { class: 'sim-kpi' }, h('span', {}, 'Alcance estimado'), h('b', {}, hi > 0 ? `${lo.toLocaleString('es-PY')} a ${hi.toLocaleString('es-PY')} visitas` : 'Todavía sin datos')),
      h('div', { class: 'sim-kpi' }, h('span', {}, 'Dónde aparece'), h('b', {}, plan === 'fijado' ? 'Primera de todo el garage' : 'Antes que las publicaciones normales, con el sello ★')),
      h('div', { class: 'sim-kpi total' }, h('span', {}, 'Total'), h('b', {}, price ? gs(String(price)) : 'A confirmar con el equipo')),
      ...(onRequest ? [h('button', { type: 'button', class: 'btn', onclick: () => onRequest(plan, days, price) }, 'Pedir esta promoción')] : []));
  };
  draw();
  return h('div', { class: 'sim' },
    h('div', { class: 'sim-ctrl' },
      h('span', { class: 'sim-step' }, '1. Elegí cómo destacar'), h('div', { class: 'sim-plans' }, planBtns),
      h('label', { class: 'sim-step', for: 'sim-days' }, '2. ¿Por cuántos días?'), range, dayLbl,
      h('span', { class: 'sim-step' }, '3. Resultado'), out,
      h('p', { class: 'muted small', style: 'margin:0' }, 'El alcance es una estimación con las visitas del garage de los últimos 30 días. No es una garantía.')),
    preview);
}
/** Los tres planes para vender, con sus precios */
function plansGrid(S) {
  const free = numSet(S.publicaciones_gratis) || 1;
  const pub = numSet(S.precio_publicacion);
  const pro = numSet(S.precio_pro_mes);
  const plan = (cls, tag, title, price, unit, items) => h('div', { class: 'plan-card ' + cls },
    h('span', { class: 'plan-tag' }, tag), h('h3', {}, title),
    h('p', { class: 'plan-price' }, price, unit ? h('small', {}, unit) : null),
    h('ul', {}, items.map((t) => h('li', {}, t))));
  return h('div', { class: 'plans-wrap' }, h('div', { class: 'plans' },
    plan('', 'PARA EMPEZAR', 'Gratis', 'Gs. 0', '', [free === 1 ? 'Tu primera publicación, gratis' : `Tus primeras ${free} publicaciones, gratis`, 'Motos o accesorios', 'Revisión del equipo de N+1']),
    plan('', 'CADA VEZ QUE QUIERAS', 'Publicación extra', pub ? gs(String(pub)) : 'A definir', pub ? ' por publicación' : '', ['Para cada publicación después de la gratis', 'Se paga por transferencia', 'Se publica al confirmar el pago']),
    plan('pro', 'PARA CONCESIONARIAS Y TIENDAS', 'Cuenta profesional', pro ? gs(String(pro)) : 'A definir', pro ? ' por mes' : '', ['Publicaciones sin límite', 'Página propia y sello "Vendedor profesional"', 'Con contrato firmado con N+1'])),
    h('p', { class: 'note', style: 'margin:12px 0 0' }, `En todos los planes, N+1 cobra ${S.comision_pct ? 'el ' + pctTxt(S) : 'una comisión'} del precio final solo si vendés. Es la condición para publicar en el garage.`));
}
/** Tu plan (en "Mis publicaciones"): cuántas gratis usaste y la cuenta profesional para concesionarias */
function planBox(S, sr, used, num) {
  const free = numSet(S.publicaciones_gratis) || 1;
  const pub = numSet(S.precio_publicacion);
  const proPrice = numSet(S.precio_pro_mes);
  const isPro = !!sr?.pro_until && sr.pro_until >= hoy();
  const uid = ACC.session.user.id;
  const head = h('div', {},
    h('span', { class: 'kicker' }, 'TU PLAN'),
    h('h2', { style: 'margin:4px 0 6px' }, isPro ? `Cuenta profesional${sr.business_name ? ' · ' + sr.business_name : ''}` : 'Gratis'),
    isPro ? h('p', { style: 'margin:0' }, `Publicaciones sin límite hasta el ${fecha(sr.pro_until)}. `, h('a', { href: `#/concesionaria/${uid}` }, 'Ver la página de tu concesionaria'), '.')
      : h('p', { style: 'margin:0' }, `Usaste ${Math.min(used, free)} de ${free} ${free === 1 ? 'publicación gratis' : 'publicaciones gratis'}.`,
        used >= free ? ` Cada publicación nueva cuesta ${pub ? gs(String(pub)) : 'un monto que te confirma el equipo'}.` : ''));
  if (!sr || !sellerReady(sr)) return h('div', { class: 'box plan-box' }, head, h('p', { class: 'muted', style: 'margin:0' }, '¿Tenés una concesionaria o tienda? Verificá tu identidad y después podés pedir la cuenta profesional.'));
  // 1) Datos de la concesionaria
  const bn = h('input', { id: 'pb-name', maxlength: 80, value: sr.business_name || '', placeholder: 'Ej.: Moto Center Asunción' });
  const bc = h('input', { id: 'pb-city', maxlength: 60, value: sr.business_city || '', placeholder: 'Ej.: Asunción' });
  const logoIn = h('input', { id: 'pb-logo', type: 'file', accept: 'image/*' });
  const saveBiz = h('button', { class: 'btn small', type: 'button', onclick: async () => {
    const row = { business_name: bn.value.trim() || null, business_city: bc.value.trim() || null };
    if (!row.business_name) return toast('Poné el nombre de tu concesionaria');
    busy(saveBiz, true);
    try {
      const f = logoIn.files[0];
      if (f) {
        const blob = await shrink(f, 600);
        const path = `${uid}/logo-${Date.now()}.jpg`;
        const { error } = await sb.storage.from('garage').upload(path, blob, { contentType: 'image/jpeg' });
        if (error) throw error;
        row.business_logo = sb.storage.from('garage').getPublicUrl(path).data.publicUrl;
      }
      const { error } = await sb.from('garage_sellers').update(row).eq('user_id', uid);
      if (error) throw error;
      toast('Datos de la concesionaria guardados');
      viewMyBikes();
    } catch {
      toast('No se pudieron guardar los datos');
    } finally {
      busy(saveBiz, false);
    }
  } }, 'Guardar datos');
  // 2) Contrato con N+1
  const ctrIn = h('input', { id: 'pb-ctr', type: 'file', accept: 'image/*,application/pdf', 'aria-label': 'Contrato firmado' });
  const upCtr = h('button', { class: 'btn small', type: 'button', onclick: async () => {
    const f = ctrIn.files[0];
    if (!f) return toast('Elegí el contrato firmado (foto o PDF)');
    if (f.size > 10 * 1024 * 1024) return toast('El archivo pesa más de 10 MB');
    busy(upCtr, true);
    try {
      const isPdf = f.type === 'application/pdf';
      const path = `${uid}/contrato-pro-${Date.now()}.${isPdf ? 'pdf' : 'jpg'}`;
      const { error } = await sb.storage.from('garage-id').upload(path, isPdf ? f : await shrink(f, 2200), { contentType: isPdf ? 'application/pdf' : 'image/jpeg' });
      if (error) throw error;
      const { error: e2 } = await sb.from('garage_sellers').update({ pro_contract: path, pro_contract_at: new Date().toISOString() }).eq('user_id', uid);
      if (e2) throw e2;
      toast('Contrato subido');
      viewMyBikes();
    } catch {
      toast('No se pudo subir el contrato');
    } finally {
      busy(upCtr, false);
    }
  } }, 'Subir contrato firmado');
  // 3) Pedido y pago
  const months = h('select', { id: 'pro-m', 'aria-label': 'Meses de cuenta profesional' }, PRO_MONTHS.map((m) => h('option', { value: m }, `${m} ${m === 1 ? 'mes' : 'meses'}${proPrice ? ' · ' + gs(String(proPrice * m)) : ''}`)));
  const ask = async (m) => {
    const { error } = await sb.from('garage_sellers').update({ pro_requested: m }).eq('user_id', uid);
    toast(error ? 'No se pudo enviar el pedido' : m ? 'Pedido enviado. Transferí y mandá el comprobante.' : 'Pedido cancelado');
    viewMyBikes();
  };
  const waMsg = (m) => `Hola, pedí la cuenta profesional del Garage N+1 por ${m} ${m === 1 ? 'mes' : 'meses'}${sr.business_name ? ' para ' + sr.business_name : ''}. Te mando el comprobante de la transferencia.`;
  const hasBiz = !!sr.business_name;
  const hasCtr = !!sr.pro_contract;
  const step = (n, title, done, ...body) => h('div', { class: 'pro-step' + (done ? ' done' : '') }, h('span', { class: 'num' }, done ? '✓' : String(n)), h('div', { class: 'grow' }, h('b', {}, title), ...body));
  return h('div', { class: 'box plan-box' + (isPro ? ' is-pro' : '') }, head,
    h('details', { class: 'pro-details', open: !!sr.pro_requested || (!isPro && (hasBiz || hasCtr)) },
      h('summary', {}, isPro ? 'Datos de tu concesionaria y renovación' : '¿Tenés una concesionaria? Cuenta profesional: publicaciones sin límite'),
      h('p', { class: 'muted' }, `La cuenta profesional es para concesionarias y tiendas: publicaciones sin límite, sello "Vendedor profesional" y una página propia en el garage${proPrice ? ', por ' + gs(String(proPrice)) + ' al mes' : ''}. Requiere un contrato con N+1.`),
      step(1, 'Datos de tu concesionaria', hasBiz,
        h('div', { class: 'form tight' }, h('label', { for: 'pb-name' }, 'Nombre', bn), h('label', { for: 'pb-city' }, 'Ciudad', bc),
          h('label', { class: 'full', for: 'pb-logo' }, `Logo (opcional)${sr.business_logo ? ' · ya cargado' : ''}`, logoIn), h('div', { class: 'full' }, saveBiz))),
      step(2, 'Contrato con N+1', hasCtr,
        h('p', { class: 'muted', style: 'margin:4px 0 8px' }, hasCtr ? `Subiste el contrato firmado el ${fecha(sr.pro_contract_at.slice(0, 10))}.` : 'Descargalo, imprimilo, firmalo y subilo escaneado o en foto.'),
        h('div', { class: 'row' }, h('a', { class: 'btn small ghost', href: '#/contrato-pro' }, 'Ver e imprimir el contrato'), ctrIn, upCtr)),
      step(3, isPro ? 'Renovar' : 'Pedir la cuenta y pagar', false,
        sr.pro_requested ? h('div', { class: 'note' },
          h('p', { style: 'margin:0 0 8px' }, `Pediste ${sr.pro_requested} ${sr.pro_requested === 1 ? 'mes' : 'meses'}${proPrice ? ' (' + gs(String(proPrice * sr.pro_requested)) + ')' : ''}. Transferí y mandanos el comprobante: el equipo la activa.`),
          S.datos_transferencia ? h('p', { style: 'white-space:pre-line;margin:0 0 8px' }, h('b', {}, 'Datos para transferir:\n'), S.datos_transferencia) : null,
          h('div', { class: 'row' },
            num ? h('a', { class: 'btn small', href: `https://wa.me/${num}?text=${encodeURIComponent(waMsg(sr.pro_requested))}`, target: '_blank', rel: 'noopener' }, ico('\uf425'), 'Mandar comprobante') : null,
            h('button', { class: 'btn small ghost', type: 'button', onclick: () => ask(null) }, 'Cancelar pedido')))
          : h('div', { class: 'row' }, months,
            h('button', { class: 'btn small', type: 'button', onclick: () => {
              if (!hasBiz || !hasCtr) return toast('Primero completá los datos de tu concesionaria y subí el contrato firmado');
              const m = Number(months.value);
              if (!confirm(`¿Pedir la cuenta profesional por ${m} ${m === 1 ? 'mes' : 'meses'}${proPrice ? ' (' + gs(String(proPrice * m)) + ')' : ''}? Después transferís y mandás el comprobante.`)) return;
              ask(m);
            } }, isPro ? 'Renovar' : 'Pedir cuenta profesional')))));
}
/** Aviso antes de cargar una publicación nueva: si es gratis o si se paga */
async function feeNotice(S, sr) {
  const { count } = await sb.from('garage_bikes').select('id', { count: 'exact', head: true }).eq('seller_id', ACC.session.user.id);
  const free = numSet(S.publicaciones_gratis) || 1;
  const pub = numSet(S.precio_publicacion);
  if (sr?.pro_until && sr.pro_until >= hoy()) return h('div', { class: 'note' }, 'Tenés cuenta profesional: esta publicación no tiene costo.');
  if ((count || 0) < free) return h('div', { class: 'note' }, 'Esta publicación es gratis.');
  return h('div', { class: 'note warn' }, `Ya usaste tu${free === 1 ? '' : 's'} ${free === 1 ? 'publicación gratis' : free + ' publicaciones gratis'}. Esta publicación cuesta ${pub ? gs(String(pub)) : 'un monto que te confirma el equipo'}: la podés cargar igual y se publica cuando el equipo confirme el pago. Con la `, h('a', { href: '#/mis-motos' }, 'cuenta profesional'), ' publicás sin límite.');
}
/** El vendedor avisó que vendió: cobrar la comisión y marcar como vendida (equipo) */
function saleBox(b) {
  if (!b.sale_reported_at || b.status === 'vendida' || b.owner_type !== 'particular') return null;
  const base = b.price_usd ? null : b.price_gs;
  const est = base && b.commission_pct != null ? Math.round((base * Number(b.commission_pct)) / 100) : null;
  return h('div', { class: 'box review' },
    h('h2', {}, 'El vendedor avisó que lo vendió'),
    h('p', {}, `Avisó el ${fecha(b.sale_reported_at.slice(0, 10))}. Comisión aceptada: ${b.commission_pct != null ? b.commission_pct + '% del precio final' : 'la vigente al publicar'}${est ? ` (≈ ${gs(String(est))} sobre el precio publicado)` : ''}.`),
    h('p', { class: 'muted' }, 'Coordiná el cobro con el vendedor. Después cargá abajo el precio final y pasá el estado a "Vendida".'));
}
/** Pago pendiente de una publicación (vendedor) */
function feeBox(S) {
  const pub = numSet(S.precio_publicacion);
  return h('div', { class: 'box review' },
    h('h2', {}, 'Falta el pago de la publicación'),
    h('p', {}, `Esta publicación cuesta ${pub ? gs(String(pub)) : 'un monto que te confirma el equipo'}. Transferí y subí el comprobante abajo, en Documentación, como "Comprobante de pago". El equipo la publica cuando lo confirme.`),
    S.datos_transferencia ? h('p', { style: 'white-space:pre-line;margin:0' }, h('b', {}, 'Datos para transferir:\n'), S.datos_transferencia) : null);
}

// ---------- vender mi moto ----------
async function viewSell() {
  setTitle('Vender con N+1');
  const [S, { data: sampleRows }] = await Promise.all([settings(), sb.from('garage_bikes').select(LIST_FIELDS).in('status', ['venta', 'reservada']).eq('item_type', 'moto').order('created_at', { ascending: false }).limit(1)]);
  const sample = sampleRows?.[0] || { id: 'demo', brand: 'Tu', model: 'moto', year: 2022, km: 8000, price_gs: 45000000, kind: 'deportiva', photos: [], status: 'venta', featured: 'ninguno', owner_type: 'particular', item_type: 'moto' };
  const steps = [
    ['Creá tu cuenta y verificá tu identidad', 'Creás tu cuenta (o entrás con la de la app N+1), aceptás nuestras políticas y subís tu cédula (frente y dorso) y una selfie con la cédula. La selfie es solo para confirmar que sos el titular de la cédula: no se publica ni se comparte.'],
    ['Cargá tu moto', 'Datos, precio, accesorios, fotos y, si tenés, el link de un video de Instagram, YouTube o TikTok. ¿Vendés solo un accesorio? También se puede, por separado.'],
    ['Subí la documentación', 'Cédula verde, habilitación y título o factura. Es privada: solo la ve el equipo de N+1.'],
    ['Revisión del equipo', 'Verificamos los datos y los papeles. Si falta algo, te avisamos en tu panel.'],
    ['¡Publicada!', `Tu moto aparece en el garage y los interesados te escriben directo a tu WhatsApp. La venta la acordás vos con el comprador; si se vende, le pagás a N+1 ${S.comision_pct ? 'el ' + pctTxt(S) : 'la comisión vigente'} del precio final.`],
  ];
  $main.replaceChildren(h('div', { class: 'wrap panel' },
    h('div', {}, h('span', { class: 'kicker' }, 'VENDÉ CON N+1'), h('h1', { class: 'page-title' }, 'Vendé tu moto con la confianza de N+1')),
    h('ol', { class: 'steps' }, steps.map(([t, d], i) => h('li', {}, h('span', { class: 'num' }, String(i + 1)), h('div', {}, h('b', {}, t), h('p', {}, d))))),
    h('div', { class: 'box' },
      h('h2', {}, 'Planes para vender'),
      h('p', { class: 'muted' }, 'La primera publicación es gratis. Después pagás por cada una o te hacés profesional y publicás sin límite.'),
      plansGrid(S)),
    h('div', { class: 'box' },
      h('h2', {}, 'Promocioná tu publicación (opcional)'),
      h('p', { class: 'muted' }, 'Cuando ya está publicada, podés pagar para que se vea primero. Probá cómo quedaría y cuánto cuesta:'),
      await promoSim(S, sample, null),
      h('p', { class: 'muted', style: 'margin:0' }, 'Se paga por transferencia y el equipo lo activa al confirmar el pago.')),
    h('div', { class: 'row' },
      ACC.session ? h('a', { class: 'btn', href: '#/vendedor' }, 'Empezar') : h('a', { class: 'btn', href: '#/registro-vender' }, 'Crear mi cuenta para vender'),
        ACC.session ? null : h('a', { class: 'btn ghost', href: '#/entrar-vender' }, 'Ya tengo cuenta'),
      ACC.session ? h('a', { class: 'btn ghost', href: '#/mis-motos/nueva-accesorio' }, 'Vender un accesorio') : null,
      ACC.session ? h('a', { class: 'btn ghost', href: '#/mis-motos' }, 'Mis publicaciones') : null)));
  window.scrollTo(0, 0);
}
const SELLER_STEPS = [
  ['Datos y fotos', (b) => true],
  ['Documentación', (b, docs) => docs.some((d) => d.kind === 'cedula_verde') && docs.some((d) => d.kind === 'habilitacion')],
  ['Revisión', (b) => ['venta', 'reservada', 'vendida'].includes(b.status)],
  ['Publicada', (b) => PUBLIC.includes(b.status)],
];
const ACC_STEPS = [
  ['Datos y fotos', () => true],
  ['Revisión', (b) => PUBLIC.includes(b.status)],
  ['Publicado', (b) => PUBLIC.includes(b.status)],
];
function nextStepText(b, docs) {
  const has = (k) => docs.some((d) => d.kind === k);
  if (b.listing_fee === 'pendiente' && !['vendida', 'retirada'].includes(b.status)) return has('comprobante_pago') ? 'Recibimos tu comprobante de pago. El equipo lo revisa.' : 'Falta el pago de la publicación: transferí y subí el comprobante en "Editar".';
  if (isAcc(b) && b.status === 'revision') return 'El equipo está revisando tu accesorio. Te avisamos acá.';
  if (isAcc(b) && b.status === 'vendida') return '¡Vendido! Gracias por confiar en N+1.';
  if (b.status === 'rechazada') return `El equipo pidió cambios: ${b.review_note || 'revisá los datos'}. Corregí y tocá "Volver a enviar".`;
  if (b.status === 'retirada') return 'La retiraste. Si querés volver a publicarla, tocá "Volver a enviar".';
  if (b.status === 'revision') return !has('cedula_verde') || !has('habilitacion') ? 'Subí la cédula verde y la habilitación para que el equipo pueda revisarla.' : 'El equipo está revisando tu moto. Te avisamos acá.';
  if (b.status === 'contrato') return has('contrato_firmado') ? 'Recibimos el contrato firmado. El equipo lo revisa y publica tu moto.' : 'Aprobada. Descargá el contrato, imprimilo, firmalo y subilo escaneado o en foto.';
  if (b.status === 'vendida') return '¡Vendida! Gracias por confiar en N+1.';
  if (b.promo_requested) return `Pediste que sea ${PLANS[b.promo_requested].toLowerCase()}: cuando el equipo confirme tu pago, se activa.`;
  return 'Tu moto está publicada. Los interesados te escriben directo a tu WhatsApp.';
}
async function viewMyBikes() {
  setTitle('Mis publicaciones');
  if (!ACC.session) return loginForm('#/mis-motos', 'Entrá con tu cuenta N+1 para ver tus publicaciones.');
  const [S, num] = await Promise.all([settings(), whatsapp()]);
  const { data: rows } = await sb.from('garage_bikes').select(BIKE_FIELDS).eq('seller_id', ACC.session.user.id).order('created_at', { ascending: false });
  const bikes = await Promise.all((rows || []).map(withPrivate));
  const ids = (bikes || []).map((b) => b.id);
  const [{ data: docs }, { data: stats }] = ids.length ? await Promise.all([sb.from('garage_docs').select('garage_bike_id,kind,verified').in('garage_bike_id', ids), sb.rpc('garage_stats')]) : [{ data: [] }, { data: [] }];
  const statOf = (id) => (stats || []).find((x) => x.garage_bike_id === id);
  const sr = await mySeller();
  const idBox = sr?.status === 'aprobada' ? null : h('div', { class: 'box idhead' }, idBadge(sr?.status),
    h('p', { style: 'margin:0' }, !sr || sr.status === 'pendiente' ? 'Para vender necesitás verificar tu identidad: tus datos, tu cédula de los dos lados y una selfie con la cédula.'
      : sr.status === 'rechazada' ? `El equipo pidió: ${sr.review_note || 'revisá tus fotos'}.` : 'El equipo está verificando tu identidad.'),
    h('a', { class: 'btn small', href: '#/vendedor' }, sr && sr.status !== 'pendiente' ? 'Ver mi verificación' : 'Verificar mi identidad'));
  $main.replaceChildren(h('div', { class: 'wrap panel' },
    h('div', { class: 'sec-head' }, h('div', {}, h('span', { class: 'kicker' }, 'TU CUENTA'), h('h1', { class: 'page-title' }, 'Mis publicaciones')),
      h('div', { class: 'row' }, h('a', { class: 'btn', href: '#/mis-motos/nueva' }, '+ Moto'), h('a', { class: 'btn ghost', href: '#/mis-motos/nueva-accesorio' }, '+ Accesorio'))),
    idBox,
    planBox(S, sr, (bikes || []).length, num),
    bikes && bikes.length ? bikes.map((b) => {
      const d = (docs || []).filter((x) => x.garage_bike_id === b.id);
      return h('div', { class: 'box sellcard' },
        h('div', { class: 'item' },
          h('div', { class: 'thumb' }, b.photos[0] ? h('img', { src: b.photos[0], alt: '' }) : bikeSvg()),
          h('div', { class: 'grow' }, h('b', {}, isAcc(b) ? itemName(b) : `${b.brand} ${b.model}${b.year ? ' ' + b.year : ''}`), h('span', { class: 'muted' }, `${isAcc(b) ? 'Accesorio · ' : ''}${STATUS[b.status]} · ${priceTxt(b) || 'sin precio'}${b.featured !== 'ninguno' ? ' · ★ ' + PLANS[b.featured] + (b.featured_until ? ' hasta ' + fecha(b.featured_until) : '') : ''}${b.listing_fee === 'pendiente' ? ' · pago pendiente' : ''}`))),
        h('ol', { class: 'stepper' }, (isAcc(b) ? ACC_STEPS : SELLER_STEPS).map(([t, ok]) => h('li', { class: ok(b, d) ? 'done' : '' }, t))),
        h('p', { class: 'next' }, nextStepText(b, d)),
        PUBLIC.includes(b.status) ? h('p', { class: 'muted small' }, 'Estadísticas: ' + statsLine(statOf(b.id))) : null,
        b.sale_reported_at && b.status !== 'vendida' ? h('p', { class: 'note', style: 'margin:0' }, `Avisaste que la vendiste el ${fecha(b.sale_reported_at.slice(0, 10))}. El equipo te contacta para la comisión${b.commission_pct != null ? ' (' + b.commission_pct + '% del precio final)' : ''} y la marca como vendida.`) : null,
        b.bike_id ? h('p', { class: 'muted small' }, 'Publicada desde la app N+1: los kilómetros que rodaste se muestran en la ficha.') : null,
        h('div', { class: 'row' },
          b.status !== 'vendida' ? h('a', { class: 'btn small', href: `#/mis-motos/${b.id}` }, isAcc(b) ? 'Editar' : 'Editar y documentos') : null,
          !isAcc(b) && b.status === 'contrato' ? h('a', { class: 'btn small ghost', href: `#/contrato/${b.id}` }, 'Ver contrato') : null,
          PUBLIC.includes(b.status) ? h('button', { class: 'btn small ghost', type: 'button', onclick: () => shareBike(b) }, 'Compartir') : null,
          PUBLIC.includes(b.status) ? h('a', { class: 'btn small ghost', href: `#/moto/${b.id}` }, 'Ver publicación') : h('a', { class: 'btn small ghost', href: `#/moto/${b.id}` }, 'Vista previa'),
          ['venta', 'reservada'].includes(b.status) && b.featured === 'ninguno' ? h('a', { class: 'btn small ghost', href: `#/mis-motos/${b.id}#destacar` }, '★ Destacar') : null,
          ['venta', 'reservada'].includes(b.status) && !b.sale_reported_at ? h('button', { class: 'btn small', type: 'button', onclick: async () => {
            if (!confirm(`¿Lo vendiste? Le avisamos al equipo de N+1 para coordinar la comisión${b.commission_pct != null ? ' (' + b.commission_pct + '% del precio final)' : ''} y marcarlo como vendido.`)) return;
            const { error } = await sb.from('garage_bikes').update({ sale_reported_at: new Date().toISOString() }).eq('id', b.id);
            toast(error ? 'No se pudo avisar' : 'Listo, el equipo ya sabe que lo vendiste'); viewMyBikes();
          } }, isAcc(b) ? 'Lo vendí' : 'La vendí') : null,
          ['rechazada', 'retirada'].includes(b.status) ? h('button', { class: 'btn small', onclick: async () => {
            const { error } = await sb.from('garage_bikes').update({ status: 'revision' }).eq('id', b.id);
            toast(error ? 'No se pudo enviar' : 'Enviada a revisión'); viewMyBikes();
          } }, 'Volver a enviar') : null,
          !['vendida', 'retirada'].includes(b.status) ? h('button', { class: 'btn small danger', onclick: async () => {
            if (!confirm(`¿Retirar ${isAcc(b) ? 'este accesorio' : 'tu moto'}? Deja de verse en la web. Después podés volver a enviarla.`)) return;
            const { error } = await sb.from('garage_bikes').update({ status: 'retirada' }).eq('id', b.id);
            toast(error ? 'No se pudo retirar' : 'Moto retirada'); viewMyBikes();
          } }, 'Retirar') : null));
    }) : h('div', { class: 'empty' }, h('h3', {}, 'Todavía no publicaste nada'), 'Tocá "+ Moto" o "+ Accesorio" para empezar. Tu primera publicación es gratis.')));
  window.scrollTo(0, 0);
}

// ---------- editor de moto (equipo o vendedor) ----------
async function viewEditor(id, mode) {
  const team = mode === 'team';
  const back = team ? '#/equipo' : '#/mis-motos';
  if (!ACC.session) return loginForm(location.hash);
  if (team && !isTeam()) return (location.hash = '#/mis-motos');
  if (id === 'nueva-accesorio') return viewAccEditor('nueva', mode);
  if (!team && id === 'nueva' && !sellerReady(await mySeller())) {
    toast('Antes de cargar tu moto, completá la verificación de vendedor');
    location.hash = '#/vendedor';
    return;
  }
  const me = ACC.session.user;
  let b = { brand: '', model: '', year: null, km: null, price_gs: null, kind: 'deportiva', description: '', accessories: '', photos: [], status: team ? 'borrador' : 'revision', bike_id: null, featured: 'ninguno', owner_type: team ? 'n1' : 'particular' };
  if (id !== 'nueva') {
    const { data } = await getBike(id, true);
    if (!data) return toast('No se encontró la moto'), (location.hash = back);
    b = data;
    if (isAcc(b)) return viewAccEditor(id, mode, b);
  }
  setTitle(id === 'nueva' ? 'Cargar moto' : `Editar ${b.brand} ${b.model}`);
  const S = await settings();
  const { data: myBikes } = team ? await sb.from('bikes').select('id,brand,model').eq('user_id', me.id) : { data: [] };
  const f = {
    brand: h('input', { id: 'f-brand', required: true, maxlength: 40, value: b.brand, placeholder: 'Kawasaki' }),
    model: h('input', { id: 'f-model', required: true, maxlength: 60, value: b.model, placeholder: 'ZX-6R' }),
    year: h('input', { id: 'f-year', type: 'number', min: 1950, max: 2100, value: b.year ?? '' }),
    km: h('input', { id: 'f-km', type: 'number', min: 0, value: b.km ?? '' }),
    price: h('input', { id: 'f-price', type: 'number', min: 0, step: 1, value: b.price_usd ?? b.price_gs ?? '', placeholder: '45000000', required: !team }),
    cur: h('select', { id: 'f-cur' }, h('option', { value: 'PYG', selected: !b.price_usd }, 'Guaraníes (Gs.)'), h('option', { value: 'USD', selected: !!b.price_usd }, 'Dólares (USD)')),
    kind: h('select', { id: 'f-kind' }, Object.entries(KINDS).map(([k, v]) => h('option', { value: k, selected: b.kind === k }, v))),
    desc: h('textarea', { id: 'f-desc', maxlength: 3000, placeholder: 'Estado, mantenimiento, motivo de venta…' }),
    video: h('input', { id: 'f-video', type: 'url', maxlength: 300, placeholder: 'https://www.instagram.com/reel/…' }),
    acc: h('textarea', { id: 'f-acc', maxlength: 1500, placeholder: 'Un accesorio por línea, por ejemplo:\nEscape deportivo\nCasco incluido\nBaúl trasero' }),
  };
  f.desc.value = b.description || '';
  f.video.value = b.video_url || '';
  f.acc.value = b.accessories || '';
  const t = team ? {
    status: h('select', { id: 'f-status' }, Object.entries(STATUS).map(([k, v]) => h('option', { value: k, selected: b.status === k }, v))),
    owner: h('select', { id: 'f-owner' }, h('option', { value: 'n1', selected: b.owner_type === 'n1' }, 'Moto de N+1'), h('option', { value: 'particular', selected: b.owner_type === 'particular' }, 'Moto de un particular')),
    featured: h('select', { id: 'f-feat' }, h('option', { value: 'ninguno' }, 'Normal'), Object.entries(PLANS).map(([k, v]) => h('option', { value: k, selected: b.featured === k }, v))),
    until: h('input', { id: 'f-until', type: 'date', value: b.featured_until || '' }),
    link: h('select', { id: 'f-link' }, h('option', { value: '' }, 'No vincular'), (myBikes || []).map((m) => h('option', { value: m.id, selected: b.bike_id === m.id }, `${m.brand} ${m.model}`))),
    note: h('input', { id: 'f-note', maxlength: 600, value: b.review_note || '', placeholder: 'Ej.: la foto de la cédula verde no se lee' }),
    commission: h('input', { id: 'f-com', type: 'number', min: 0, max: 100, step: 0.5, value: b.commission_pct ?? '' }),
    buyer: h('input', { id: 'f-buyer', maxlength: 60, value: b.buyer_name || '', placeholder: 'Nombre del comprador' }),
    consent: h('input', { id: 'f-consent', type: 'checkbox', checked: !!b.buyer_consent, class: 'cb' }),
    soldPrice: h('input', { id: 'f-soldprice', type: 'number', min: 0, step: 1, value: b.sold_price_usd ?? b.sold_price_gs ?? '', placeholder: 'Mismo tipo de moneda que el precio' }),
    soldMsg: h('input', { id: 'f-soldmsg', maxlength: 300, value: b.sold_message || '', placeholder: 'Ej.: ¡Que la disfrutes en muchas rodadas!' }),
    fee: feeSelect(b),
  } : null;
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
        const path = `${me.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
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
  const save = h('button', { class: 'btn', type: 'submit' }, id === 'nueva' ? (team ? 'Guardar' : 'Guardar y seguir con la documentación') : 'Guardar cambios');
  const num = (el) => (el.value === '' ? null : Number(el.value));
  const form = h('form', { class: 'box form', onsubmit: async (e) => {
    e.preventDefault();
    err.textContent = '';
    const row = { brand: f.brand.value.trim(), model: f.model.value.trim(), year: num(f.year), km: num(f.km), price_gs: f.cur.value === 'USD' ? null : num(f.price), price_usd: f.cur.value === 'USD' ? num(f.price) : null, kind: f.kind.value, description: f.desc.value.trim(), video_url: f.video.value.trim() || null, accessories: f.acc.value.trim(), photos };
    if (!row.brand || !row.model) return (err.textContent = 'Falta la marca o el modelo.');
    if (row.video_url && !videoInfo(row.video_url)) return (err.textContent = 'El link del video tiene que ser de Instagram, YouTube o TikTok (empieza con https://).');
    if (!team && !photos.length) return (err.textContent = 'Subí al menos una foto de la moto.');
    if (team) Object.assign(row, {
      status: t.status.value, owner_type: t.owner.value, featured: t.featured.value,
      featured_until: t.featured.value === 'ninguno' ? null : t.until.value || enDias(Number(S.dias_destacado) || 30),
      bike_id: t.link.value || b.bike_id || null, review_note: t.note.value.trim(), commission_pct: num(t.commission),
      buyer_name: t.buyer.value.trim() || null, buyer_consent: t.consent.checked, sold_message: t.soldMsg.value.trim(),
      sold_price_gs: f.cur.value === 'USD' ? null : num(t.soldPrice), sold_price_usd: f.cur.value === 'USD' ? num(t.soldPrice) : null,
      promo_requested: t.featured.value !== 'ninguno' ? null : b.promo_requested ?? null,
      listing_fee: t.fee.value,
    });
    else if (id === 'nueva') {
      if (!document.getElementById('c-com')?.checked) return (err.textContent = 'Para publicar tenés que aceptar la comisión de N+1 por la venta.');
      Object.assign(row, { seller_id: me.id, commission_accepted_at: new Date().toISOString() });
    }
    if (team && row.status === 'vendida' && row.buyer_name && !row.buyer_consent && !confirm('El nombre del comprador no se va a mostrar porque no marcaste que dio permiso. ¿Guardar igual?')) return;
    busy(save, true);
    const q = id === 'nueva' ? sb.from('garage_bikes').insert(row).select('id,status').single() : sb.from('garage_bikes').update(row).eq('id', id).select('id,status').single();
    const { data, error } = await q;
    busy(save, false);
    if (error) return (err.textContent = 'No se pudo guardar. Revisá los datos.');
    if (!team && id !== 'nueva' && b.status !== data.status && data.status === 'revision') toast('Guardado. Como cambiaste datos importantes, el equipo la vuelve a revisar.');
    else toast(id === 'nueva' && !team ? 'Moto cargada. Ahora subí la documentación.' : 'Guardado');
    if (id === 'nueva') location.hash = `${team ? '#/equipo/moto/' : '#/mis-motos/'}${data.id}`;
    else viewEditor(id, mode);
  } },
    h('h2', { class: 'full' }, id === 'nueva' ? 'Cargar moto' : `${b.brand} ${b.model}`),
    id !== 'nueva' ? h('p', { class: 'muted full', style: 'margin:0' }, `Estado: ${STATUS[b.status]}${b.review_note && !team ? ' · Nota del equipo: ' + b.review_note : ''}`) : null,
    h('label', { for: 'f-brand' }, 'Marca', f.brand), h('label', { for: 'f-model' }, 'Modelo', f.model),
    h('label', { for: 'f-year' }, 'Año', f.year), h('label', { for: 'f-km' }, 'Kilómetros', f.km),
    h('label', { for: 'f-price' }, 'Precio', f.price), h('label', { for: 'f-cur' }, 'Moneda', f.cur), h('label', { for: 'f-kind' }, 'Tipo', f.kind),
    h('label', { class: 'full', for: 'f-desc' }, 'Descripción', f.desc),
    h('label', { class: 'full', for: 'f-video' }, 'Video o historia de la moto (opcional): link de Instagram, YouTube o TikTok. Se muestra como presentación en la publicación.', f.video),
    h('label', { class: 'full', for: 'f-acc' }, 'Accesorios incluidos (uno por línea)', f.acc),
    h('div', { class: 'full' }, h('label', { for: 'f-files' }, 'Fotos (hasta 12; la primera es la portada)', fileIn), h('div', { style: 'margin-top:10px' }, photoWrap)),
    team ? [
      h('h3', { class: 'full sub' }, 'Solo equipo'),
      h('label', { for: 'f-status' }, 'Estado', t.status), h('label', { for: 'f-owner' }, 'De quién es', t.owner),
      h('label', { for: 'f-feat' }, 'Destacado', t.featured), h('label', { for: 'f-until' }, 'Destacada hasta', t.until),
      h('label', { for: 'f-fee' }, 'Cobro de la publicación', t.fee),
      h('label', { for: 'f-com' }, `Comisión de N+1 (%)${S.comision_pct ? ' · general: ' + S.comision_pct + '%' : ''}`, t.commission),
      h('label', { for: 'f-link' }, 'Vincular con tu moto en la app (suma sus rodadas)', t.link),
      h('label', { class: 'full', for: 'f-note' }, 'Nota para el vendedor (qué tiene que corregir)', t.note),
      h('h3', { class: 'full sub' }, 'Si se vendió'),
      h('label', { for: 'f-buyer' }, 'Comprador', t.buyer),
      h('label', { for: 'f-consent', class: 'check' }, t.consent, 'El comprador aceptó que se muestre su nombre'),
      h('label', { class: 'full', for: 'f-soldprice' }, 'Precio final de venta (opcional, en la misma moneda): si es distinto al publicado, la web muestra que se negoció', t.soldPrice),
      h('label', { class: 'full', for: 'f-soldmsg' }, 'Mensaje de agradecimiento (opcional)', t.soldMsg),
    ] : null,
    id === 'nueva' && !team ? commissionCheck(S, 'esta moto') : null,
    err,
    h('div', { class: 'full row' }, save, h('a', { class: 'btn ghost', href: back }, 'Volver'),
      id !== 'nueva' ? h('a', { class: 'btn ghost', href: `#/moto/${id}` }, PUBLIC.includes(b.status) ? 'Ver publicación' : 'Vista previa') : null,
      id !== 'nueva' && ACC.role === 'admin' ? h('button', { class: 'btn danger', type: 'button', onclick: () => deleteBike(b) }, 'Borrar moto') : null));
  const parts = [];
  if (id === 'nueva' && !team) parts.push(await feeNotice(S, await mySeller()));
  if (id !== 'nueva' && team && ['revision', 'contrato'].includes(b.status)) parts.push(await reviewBox(b));
  if (id !== 'nueva' && team && b.promo_requested) parts.push(promoAdminBox(b, S));
  if (id !== 'nueva' && team) parts.push(saleBox(b));
  if (id !== 'nueva' && !team && b.listing_fee === 'pendiente' && !['vendida', 'retirada'].includes(b.status)) parts.push(feeBox(S));
  parts.push(form);
  if (id !== 'nueva') {
    parts.push(await docsBox(b, team));
    if (!team && b.status === 'contrato') parts.push(h('div', { class: 'box' }, h('h2', {}, 'Contrato'), h('p', { class: 'muted' }, 'Descargalo, imprimilo, firmalo y subilo arriba como "Contrato firmado".'), h('a', { class: 'btn', href: `#/contrato/${b.id}` }, 'Ver e imprimir el contrato')));
    if (!team && ['venta', 'reservada'].includes(b.status)) parts.push(await promoSellerBox(b, S));
    parts.push(await historyBox(id, mode));
  }
  $main.replaceChildren(h('div', { class: 'wrap panel' }, parts));
  if (location.hash.endsWith('#destacar')) document.getElementById('destacar')?.scrollIntoView();
  else window.scrollTo(0, 0);
}
// ---------- editor de accesorio (equipo o vendedor) ----------
async function viewAccEditor(id, mode, b0) {
  const team = mode === 'team';
  const back = team ? '#/equipo' : '#/mis-motos';
  const sr = team ? null : await mySeller();
  if (!team && id === 'nueva' && !sellerReady(sr)) {
    toast('Antes de publicar, completá la verificación de vendedor');
    location.hash = '#/vendedor';
    return;
  }
  const me = ACC.session.user;
  const b = b0 || { brand: '', model: '', kind: 'casco', condition: 'usado', fits: '', price_gs: null, price_usd: null, description: '', photos: [], status: team ? 'borrador' : 'revision', featured: 'ninguno', owner_type: team ? 'n1' : 'particular', item_type: 'accesorio', listing_fee: 'gratis' };
  setTitle(id === 'nueva' ? 'Vender un accesorio' : `Editar ${b.model}`);
  const S = await settings();
  const f = {
    kind: h('select', { id: 'a-kind' }, Object.entries(ACC_KINDS).map(([k, v]) => h('option', { value: k, selected: b.kind === k }, v))),
    model: h('input', { id: 'a-model', required: true, maxlength: 60, value: b.model, placeholder: 'Ej.: Casco integral talle M' }),
    brand: h('input', { id: 'a-brand', required: true, maxlength: 40, value: b.brand, placeholder: 'Ej.: LS2' }),
    cond: h('select', { id: 'a-cond' }, Object.entries(COND).map(([k, v]) => h('option', { value: k, selected: (b.condition || 'usado') === k }, v))),
    fits: h('input', { id: 'a-fits', maxlength: 120, value: b.fits || '', placeholder: 'Ej.: Kawasaki Z900 2018-2023, o "universal"' }),
    price: h('input', { id: 'a-price', type: 'number', min: 0, step: 1, value: b.price_usd ?? b.price_gs ?? '', placeholder: '850000', required: !team }),
    cur: h('select', { id: 'a-cur' }, h('option', { value: 'PYG', selected: !b.price_usd }, 'Guaraníes (Gs.)'), h('option', { value: 'USD', selected: !!b.price_usd }, 'Dólares (USD)')),
    desc: h('textarea', { id: 'a-desc', maxlength: 3000, placeholder: 'Estado, talle, uso, qué incluye…' }),
  };
  f.desc.value = b.description || '';
  const t = team ? {
    status: h('select', { id: 'a-status' }, Object.entries(STATUS).filter(([k]) => k !== 'contrato').map(([k, v]) => h('option', { value: k, selected: b.status === k }, v))),
    owner: h('select', { id: 'a-owner' }, h('option', { value: 'n1', selected: b.owner_type === 'n1' }, 'De N+1'), h('option', { value: 'particular', selected: b.owner_type === 'particular' }, 'De un particular')),
    featured: h('select', { id: 'a-feat' }, h('option', { value: 'ninguno' }, 'Normal'), Object.entries(PLANS).map(([k, v]) => h('option', { value: k, selected: b.featured === k }, v))),
    until: h('input', { id: 'a-until', type: 'date', value: b.featured_until || '' }),
    note: h('input', { id: 'f-note', maxlength: 600, value: b.review_note || '', placeholder: 'Ej.: falta una foto de frente' }),
    fee: feeSelect(b),
  } : null;
  const photos = [...(b.photos || [])];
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
  const fileIn = h('input', { type: 'file', accept: 'image/*', multiple: true, id: 'a-files', onchange: async () => {
    const files = [...fileIn.files].slice(0, 8 - photos.length);
    if (!files.length) return toast('Máximo 8 fotos');
    toast(`Subiendo ${files.length} foto${files.length > 1 ? 's' : ''}…`);
    for (const file of files) {
      try {
        const blob = await shrink(file);
        const path = `${me.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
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
  const save = h('button', { class: 'btn', type: 'submit' }, id === 'nueva' ? (team ? 'Guardar' : 'Enviar a revisión') : 'Guardar cambios');
  const num = (el) => (el.value === '' ? null : Number(el.value));
  const form = h('form', { class: 'box form', onsubmit: async (e) => {
    e.preventDefault();
    err.textContent = '';
    const row = { item_type: 'accesorio', kind: f.kind.value, model: f.model.value.trim(), brand: f.brand.value.trim(), condition: f.cond.value, fits: f.fits.value.trim() || null,
      price_gs: f.cur.value === 'USD' ? null : num(f.price), price_usd: f.cur.value === 'USD' ? num(f.price) : null, description: f.desc.value.trim(), photos, year: null, km: null };
    if (!row.model || !row.brand) return (err.textContent = 'Falta el nombre o la marca.');
    if (!team && !(row.price_gs || row.price_usd)) return (err.textContent = 'Poné el precio.');
    if (!team && !photos.length) return (err.textContent = 'Subí al menos una foto.');
    if (team) Object.assign(row, {
      status: t.status.value, owner_type: t.owner.value, featured: t.featured.value,
      featured_until: t.featured.value === 'ninguno' ? null : t.until.value || enDias(30),
      review_note: t.note.value.trim(), listing_fee: t.fee.value,
      promo_requested: t.featured.value !== 'ninguno' ? null : b.promo_requested ?? null,
    });
    else if (id === 'nueva') {
      if (!document.getElementById('c-com')?.checked) return (err.textContent = 'Para publicar tenés que aceptar la comisión de N+1 por la venta.');
      Object.assign(row, { seller_id: me.id, commission_accepted_at: new Date().toISOString() });
    }
    busy(save, true);
    const q = id === 'nueva' ? sb.from('garage_bikes').insert(row).select('id,status').single() : sb.from('garage_bikes').update(row).eq('id', id).select('id,status').single();
    const { data, error } = await q;
    busy(save, false);
    if (error) return (err.textContent = 'No se pudo guardar. Revisá los datos.');
    if (!team && id !== 'nueva' && b.status !== data.status && data.status === 'revision') toast('Guardado. Como cambiaste datos importantes, el equipo lo vuelve a revisar.');
    else toast(id === 'nueva' && !team ? 'Accesorio enviado a revisión' : 'Guardado');
    if (id === 'nueva') location.hash = `${team ? '#/equipo/moto/' : '#/mis-motos/'}${data.id}`;
    else viewEditor(id, mode);
  } },
    h('h2', { class: 'full' }, id === 'nueva' ? 'Vender un accesorio' : itemName(b)),
    h('p', { class: 'muted full', style: 'margin:0' }, id === 'nueva' ? 'Se publica por separado, sin la moto. El equipo lo revisa antes de que se vea en la web.' : `Estado: ${STATUS[b.status]}${b.review_note && !team ? ' · Nota del equipo: ' + b.review_note : ''}`),
    h('label', { for: 'a-kind' }, 'Categoría', f.kind), h('label', { for: 'a-cond' }, 'Estado', f.cond),
    h('label', { for: 'a-model' }, 'Qué es', f.model), h('label', { for: 'a-brand' }, 'Marca', f.brand),
    h('label', { for: 'a-price' }, 'Precio', f.price), h('label', { for: 'a-cur' }, 'Moneda', f.cur),
    h('label', { class: 'full', for: 'a-fits' }, 'Compatible con (opcional)', f.fits),
    h('label', { class: 'full', for: 'a-desc' }, 'Descripción', f.desc),
    h('div', { class: 'full' }, h('label', { for: 'a-files' }, 'Fotos (hasta 8; la primera es la portada)', fileIn), h('div', { style: 'margin-top:10px' }, photoWrap)),
    team ? [
      h('h3', { class: 'full sub' }, 'Solo equipo'),
      h('label', { for: 'a-status' }, 'Estado', t.status), h('label', { for: 'a-owner' }, 'De quién es', t.owner),
      h('label', { for: 'a-feat' }, 'Destacado', t.featured), h('label', { for: 'a-until' }, 'Destacado hasta', t.until),
      h('label', { for: 'f-fee' }, 'Cobro de la publicación', t.fee),
      h('label', { class: 'full', for: 'f-note' }, 'Nota para el vendedor (qué tiene que corregir)', t.note),
    ] : null,
    id === 'nueva' && !team ? commissionCheck(S, 'este accesorio') : null,
    err,
    h('div', { class: 'full row' }, save, h('a', { class: 'btn ghost', href: back }, 'Volver'),
      id !== 'nueva' ? h('a', { class: 'btn ghost', href: `#/moto/${id}` }, PUBLIC.includes(b.status) ? 'Ver publicación' : 'Vista previa') : null,
      id !== 'nueva' && ACC.role === 'admin' ? h('button', { class: 'btn danger', type: 'button', onclick: () => deleteBike(b) }, 'Borrar') : null));
  const parts = [];
  if (id === 'nueva' && !team) parts.push(await feeNotice(S, sr));
  if (id !== 'nueva' && team && b.status === 'revision') parts.push(await accReviewBox(b));
  if (id !== 'nueva' && team && b.promo_requested) parts.push(promoAdminBox(b, S));
  if (id !== 'nueva' && team) parts.push(saleBox(b));
  if (id !== 'nueva' && !team && b.listing_fee === 'pendiente' && !['vendida', 'retirada'].includes(b.status)) parts.push(feeBox(S));
  parts.push(form);
  if (id !== 'nueva') {
    if (team || b.listing_fee === 'pendiente' || b.promo_requested) parts.push(await docsBox(b, team, ['comprobante_pago', 'otro']));
    if (!team && ['venta', 'reservada'].includes(b.status)) parts.push(await promoSellerBox(b, S));
  }
  $main.replaceChildren(h('div', { class: 'wrap panel' }, parts));
  if (location.hash.endsWith('#destacar')) document.getElementById('destacar')?.scrollIntoView();
  else window.scrollTo(0, 0);
}
/** Revisión de un accesorio (equipo): publicar o pedir cambios */
async function accReviewBox(b) {
  const { data: docs } = await sb.from('garage_docs').select('kind').eq('garage_bike_id', b.id);
  const setStatus = async (status, extra, msg) => {
    const { error } = await sb.from('garage_bikes').update({ status, ...extra }).eq('id', b.id);
    toast(error ? 'No se pudo cambiar' : msg);
    viewEditor(b.id, 'team');
  };
  const note = () => document.getElementById('f-note')?.value.trim() || '';
  return h('div', { class: 'box review' },
    h('h2', {}, 'Revisar este accesorio'),
    feeLine(b, (docs || []).some((d) => d.kind === 'comprobante_pago')),
    h('p', { class: 'muted' }, 'Revisá que las fotos y la descripción sean reales y que el precio esté cargado.'),
    h('div', { class: 'row' },
      h('button', { class: 'btn', onclick: () => {
        if (b.listing_fee === 'pendiente' && !confirm('Todavía no se confirmó el pago de esta publicación. ¿Publicar igual?')) return;
        setStatus('venta', { review_note: '' }, '¡Publicado en el garage!');
      } }, 'Publicar'),
      h('button', { class: 'btn ghost', onclick: () => {
        if (!note()) return toast('Escribí en "Nota para el vendedor" qué tiene que corregir');
        setStatus('rechazada', { review_note: note() }, 'Se le pidieron cambios al vendedor');
      } }, 'Pedir cambios')));
}
/** Aprobar / pedir cambios / publicar (equipo) */
async function reviewBox(b) {
  const [{ data: docs }, { data: idr }] = await Promise.all([
    sb.from('garage_docs').select('kind,verified').eq('garage_bike_id', b.id),
    sb.rpc('garage_seller_identity', { p_bike: b.id }),
  ]);
  const ident = (Array.isArray(idr) ? idr[0] : idr) || null;
  const idOk = b.owner_type !== 'particular' || ident?.status === 'aprobada';
  const S = await settings();
  const has = (k, v) => (docs || []).some((d) => d.kind === k && (!v || d.verified));
  const setStatus = async (status, extra = {}, msg) => {
    const { error } = await sb.from('garage_bikes').update({ status, ...extra }).eq('id', b.id);
    if (error) return toast('No se pudo cambiar');
    toast(msg);
    viewEditor(b.id, 'team');
  };
  const note = () => document.getElementById('f-note')?.value.trim() || '';
  const pct = b.commission_pct ?? (S.comision_pct ? Number(S.comision_pct) : null);
  return h('div', { class: 'box review' },
    h('h2', {}, b.status === 'revision' ? 'Revisar esta moto' : 'Esperando el contrato firmado'),
    b.owner_type === 'particular' ? h('p', { class: 'muted', style: 'margin:0 0 10px' }, `Vendedor particular: no firma contrato; ${b.commission_accepted_at ? 'aceptó la comisión' + (b.commission_pct != null ? ' del ' + b.commission_pct + '%' : '') + ' al publicar' : 'publicó desde la app (aceptó los términos del garage)'}. Al publicar, los interesados le escriben directo.`) : null,
    feeLine(b, has('comprobante_pago')),
    b.owner_type === 'particular' ? h('p', { class: 'idline' }, h('b', {}, 'Identidad del vendedor: '), idBadge(ident?.status), ident ? ` ${ident.full_name} · C.I. ${ident.doc_number || '—'} ` : ' (todavía no completó la verificación) ',
      b.seller_id ? h('a', { href: `#/equipo/vendedor/${b.seller_id}` }, 'Ver') : null) : null,
    h('ul', { class: 'acc' },
      h('li', {}, has('cedula_verde') ? '✓' : '✗', ' Cédula verde', has('cedula_verde', true) ? ' (verificada)' : ''),
      h('li', {}, has('habilitacion') ? '✓' : '✗', ' Habilitación', has('habilitacion', true) ? ' (verificada)' : ''),
      h('li', {}, has('titulo') ? '✓' : '–', ' Título / factura'),
      b.owner_type !== 'particular' ? h('li', {}, has('contrato_firmado') ? '✓' : '–', ' Contrato firmado (solo motos del garage N+1)', has('contrato_firmado', true) ? ' (verificado)' : '') : null),
    b.status === 'revision' && b.owner_type === 'particular' ? h('div', { class: 'row' },
      h('button', { class: 'btn', onclick: () => {
        if (!idOk && !confirm('La identidad del vendedor todavía no está aprobada. ¿Publicar igual?')) return;
        if (b.listing_fee === 'pendiente' && !confirm('Todavía no se confirmó el pago de esta publicación. ¿Publicar igual?')) return;
        setStatus('venta', { review_note: '' }, '¡Publicada en el garage!');
      } }, 'Aprobar y publicar'),
      h('button', { class: 'btn ghost', onclick: () => {
        if (!note()) return toast('Escribí en "Nota para el vendedor" qué tiene que corregir');
        setStatus('rechazada', { review_note: note() }, 'Se le pidieron cambios al vendedor');
      } }, 'Pedir cambios')) : null,
    b.status === 'revision' && b.owner_type !== 'particular' ? h('div', { class: 'row' },
      h('button', { class: 'btn', onclick: () => {
        if (!idOk && !confirm('La identidad del vendedor todavía no está aprobada. ¿Aprobar la moto igual?')) return;
        if (pct == null && !confirm('Todavía no cargaste la comisión (en Textos y venta, o en esta moto). El contrato va a salir con el porcentaje en blanco. ¿Seguir?')) return;
        setStatus('contrato', { commission_pct: pct, review_note: '' }, 'Aprobada: el vendedor ya puede descargar el contrato');
      } }, 'Aprobar y pedir contrato'),
      h('button', { class: 'btn ghost', onclick: () => {
        if (!note()) return toast('Escribí en "Nota para el vendedor" qué tiene que corregir');
        setStatus('rechazada', { review_note: note() }, 'Se le pidieron cambios al vendedor');
      } }, 'Pedir cambios')) : null,
    b.status === 'contrato' ? h('div', { class: 'row' },
      h('button', { class: 'btn', onclick: () => {
        if (!has('contrato_firmado')) return toast('Todavía no subió el contrato firmado');
        if (!has('contrato_firmado', true) && !confirm('El contrato firmado no está marcado como verificado. ¿Publicar igual?')) return;
        if (b.listing_fee === 'pendiente' && !confirm('Todavía no se confirmó el pago de esta publicación. ¿Publicar igual?')) return;
        setStatus('venta', {}, '¡Publicada en el garage!');
      } }, 'Publicar en el garage'),
      h('button', { class: 'btn ghost', onclick: () => {
        if (!note()) return toast('Escribí en "Nota para el vendedor" qué tiene que corregir');
        setStatus('rechazada', { review_note: note() }, 'Se le pidieron cambios al vendedor');
      } }, 'Pedir cambios')) : null);
}
/** Cobro de la publicación (equipo): estado y botón para confirmar el pago */
function feeLine(b, hasReceipt) {
  if (b.owner_type !== 'particular') return null;
  return h('div', { class: 'feeline' + (b.listing_fee === 'pendiente' ? ' warn' : '') },
    h('span', {}, h('b', {}, 'Publicación: '), FEES[b.listing_fee] || '—', b.listing_fee === 'pendiente' ? (hasReceipt ? ' · subió un comprobante' : ' · sin comprobante todavía') : ''),
    b.listing_fee === 'pendiente' ? h('button', { class: 'btn small', type: 'button', onclick: async () => {
      const { error } = await sb.from('garage_bikes').update({ listing_fee: 'pagado' }).eq('id', b.id);
      toast(error ? 'No se pudo' : 'Pago de la publicación confirmado');
      viewEditor(b.id, 'team');
    } }, 'Pago recibido') : null);
}
const feeSelect = (b) => h('select', { id: 'f-fee' }, Object.entries(FEES).map(([k, v]) => h('option', { value: k, selected: (b.listing_fee || 'gratis') === k }, v)));
/** Documentación privada: solo el vendedor y el equipo */
async function docsBox(b, team, only) {
  const { data: docs } = await sb.from('garage_docs').select('*').eq('garage_bike_id', b.id).order('created_at', { ascending: false });
  const kind = h('select', { id: 'd-kind' }, Object.entries(DOCS).filter(([k]) => !only || only.includes(k)).map(([k, v]) => h('option', { value: k }, v)));
  const file = h('input', { id: 'd-file', type: 'file', accept: 'image/*,application/pdf' });
  const up = h('button', { class: 'btn small', type: 'submit' }, 'Subir documento');
  return h('div', { class: 'box', id: 'documentos' },
    h('h2', {}, only ? 'Comprobantes' : 'Documentación'),
    h('p', { class: 'muted', style: 'margin:0 0 12px' }, only ? 'Subí acá el comprobante de la transferencia. Solo lo ven vos y el equipo de N+1.' : 'Es privada: solo la ven el vendedor y el equipo de N+1. En la publicación solo se muestra qué documentos verificó N+1, nunca los archivos.'),
    docs && docs.length ? h('div', { class: 'list' }, docs.map((d) => h('div', { class: 'item wrapit' },
      h('div', { class: 'grow' }, h('b', {}, DOCS[d.kind]), h('span', { class: 'muted' }, `${d.file_name || 'archivo'} · ${fecha(d.created_at)}${d.verified ? ' · ✓ verificado' : ''}`)),
      h('button', { class: 'btn small ghost', onclick: async () => {
        const { data, error } = await sb.storage.from('garage-docs').createSignedUrl(d.path, 120);
        if (error) return toast('No se pudo abrir');
        window.open(data.signedUrl, '_blank', 'noopener');
      } }, 'Ver'),
      team ? h('button', { class: 'btn small ghost', onclick: async () => {
        const { error } = await sb.from('garage_docs').update({ verified: !d.verified }).eq('id', d.id);
        toast(error ? 'No se pudo cambiar' : d.verified ? 'Verificación quitada' : 'Documento verificado');
        viewEditor(b.id, 'team');
      } }, d.verified ? 'Quitar verificación' : 'Verificar') : null,
      team || !d.verified ? h('button', { class: 'btn small danger', onclick: async () => {
        if (!confirm('¿Borrar este documento?')) return;
        await sb.storage.from('garage-docs').remove([d.path]);
        const { error } = await sb.from('garage_docs').delete().eq('id', d.id);
        toast(error ? 'No se pudo borrar' : 'Documento borrado');
        viewEditor(b.id, team ? 'team' : 'seller');
      } }, 'Borrar') : null)))
      : h('p', { class: 'muted' }, 'Todavía no hay documentos.'),
    h('form', { class: 'form', style: 'margin-top:14px', onsubmit: async (e) => {
      e.preventDefault();
      const fl = file.files[0];
      if (!fl) return toast('Elegí un archivo');
      if (fl.size > 10 * 1024 * 1024) return toast('El archivo pesa más de 10 MB');
      busy(up, true);
      try {
        const isPdf = fl.type === 'application/pdf';
        const blob = isPdf ? fl : await shrink(fl, 2200);
        const path = `${b.id}/${kind.value}-${Date.now()}.${isPdf ? 'pdf' : 'jpg'}`;
        const { error } = await sb.storage.from('garage-docs').upload(path, blob, { contentType: isPdf ? 'application/pdf' : 'image/jpeg' });
        if (error) throw error;
        const { error: e2 } = await sb.from('garage_docs').insert({ garage_bike_id: b.id, kind: kind.value, path, file_name: fl.name.slice(0, 120) });
        if (e2) throw e2;
        toast(`${DOCS[kind.value]} subido`);
        viewEditor(b.id, team ? 'team' : 'seller');
      } catch {
        toast('No se pudo subir el documento');
      } finally {
        busy(up, false);
      }
    } },
      h('label', { for: 'd-kind' }, 'Qué documento es', kind),
      h('label', { for: 'd-file' }, 'Archivo (foto o PDF, hasta 10 MB)', file),
      h('div', { class: 'full' }, up)));
}
/** El vendedor pide destacar su publicación */
async function promoSellerBox(b, S) {
  const pick = async (k, d, pr) => {
    if (!confirm(`¿Pedir ${PLANS[k]} por ${d} días${pr ? ' (' + gs(String(pr)) + ')' : ''}? Después transferís y subís el comprobante.`)) return;
    const { error } = await sb.from('garage_bikes').update({ promo_requested: k, promo_days: d }).eq('id', b.id);
    if (error) return toast('No se pudo pedir');
    toast('Pedido enviado. Ahora transferí y subí el comprobante.');
    viewEditor(b.id, 'seller');
  };
  return h('div', { class: 'box', id: 'destacar' },
    h('h2', {}, '★ Promocionar tu publicación'),
    b.featured !== 'ninguno' ? h('p', {}, `Tu publicación está ${PLANS[b.featured].toLowerCase()}${b.featured_until ? ' hasta el ' + fecha(b.featured_until) : ''}.`)
      : b.promo_requested ? [
        h('p', {}, `Pediste: ${promoTxt(S, b.promo_requested, b.promo_days)}. Subí el comprobante de la transferencia en Documentación ("Comprobante de pago") y el equipo lo activa.`),
        h('button', { class: 'btn small ghost', type: 'button', onclick: async () => {
          const { error } = await sb.from('garage_bikes').update({ promo_requested: null, promo_days: null }).eq('id', b.id);
          toast(error ? 'No se pudo' : 'Pedido cancelado'); viewEditor(b.id, 'seller');
        } }, 'Cambiar o cancelar el pedido'),
      ]
      : [
        h('p', { class: 'muted' }, 'Elegí el plan y por cuántos días querés que se vea primero. Vas a ver cómo queda, el alcance estimado y el total.'),
        await promoSim(S, b, pick),
      ],
    S.datos_transferencia ? h('div', { class: 'note', style: 'white-space:pre-line' }, h('b', {}, 'Datos para transferir:\n'), S.datos_transferencia) : null);
}
function promoAdminBox(b, S) {
  return h('div', { class: 'box review' },
    h('h2', {}, `El vendedor pidió: ${promoTxt(S, b.promo_requested, b.promo_days)}`),
    h('p', { class: 'muted' }, `Revisá el comprobante en Documentación. Al activar, dura ${b.promo_days || 30} días (hasta el ${fecha(enDias(b.promo_days || 30))}).`),
    h('div', { class: 'row' },
      h('button', { class: 'btn', onclick: async () => {
        const { error } = await sb.from('garage_bikes').update({ featured: b.promo_requested, featured_until: enDias(b.promo_days || 30), promo_requested: null, promo_days: null }).eq('id', b.id);
        toast(error ? 'No se pudo activar' : 'Destacado activado'); viewEditor(b.id, 'team');
      } }, 'Pago confirmado: activar'),
      h('button', { class: 'btn ghost', onclick: async () => {
        const { error } = await sb.from('garage_bikes').update({ promo_requested: null, promo_days: null }).eq('id', b.id);
        toast(error ? 'No se pudo' : 'Pedido descartado'); viewEditor(b.id, 'team');
      } }, 'Descartar pedido')));
}
async function historyBox(gid, mode) {
  const { data: hist } = await sb.from('garage_history').select('*').eq('garage_bike_id', gid).order('happened_on', { ascending: false });
  const kind = h('select', { id: 'h-kind' }, Object.entries(HKINDS).map(([k, v]) => h('option', { value: k }, v)));
  const title = h('input', { id: 'h-title', maxlength: 80, required: true, placeholder: 'Service completo' });
  const date = h('input', { id: 'h-date', type: 'date', value: hoy(), required: true });
  const km = h('input', { id: 'h-km', type: 'number', min: 0 });
  const note = h('input', { id: 'h-note', maxlength: 500, placeholder: 'Aceite, filtros y frenos' });
  kind.addEventListener('change', () => { if (!title.value) title.value = HKINDS[kind.value]; });
  let editing = null;
  const submit = h('button', { class: 'btn small', type: 'submit' }, 'Agregar a la historia');
  const cancel = h('button', { class: 'btn small ghost', type: 'button', hidden: true, onclick: () => viewEditor(gid, mode) }, 'Cancelar');
  return h('div', { class: 'box' }, h('h2', {}, 'Historia de la moto'),
    h('p', { class: 'muted', style: 'margin:0 0 12px' }, 'Services, cambios de aceite, cubiertas, rodadas… Todo suma confianza para el comprador.'),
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
        if (error) toast('No se pudo borrar'); else viewEditor(gid, mode);
      } }, 'Borrar')))),
    h('form', { class: 'form', style: 'margin-top:14px', onsubmit: async (e) => {
      e.preventDefault();
      const row = { kind: kind.value, title: title.value.trim() || HKINDS[kind.value], happened_on: date.value, km: km.value === '' ? null : Number(km.value), note: note.value.trim() };
      const { error } = editing ? await sb.from('garage_history').update(row).eq('id', editing) : await sb.from('garage_history').insert({ garage_bike_id: gid, ...row });
      if (error) return toast('No se pudo guardar');
      toast(editing ? 'Registro corregido' : 'Agregado a la historia');
      viewEditor(gid, mode);
    } },
      h('label', { for: 'h-kind' }, 'Qué fue', kind), h('label', { for: 'h-title' }, 'Título', title),
      h('label', { for: 'h-date' }, 'Fecha', date), h('label', { for: 'h-km' }, 'Kilómetros en ese momento', km),
      h('label', { class: 'full', for: 'h-note' }, 'Detalle (opcional)', note),
      h('div', { class: 'full row' }, submit, cancel)));
}
/** Borra la moto, su historia, sus fotos y documentos (solo administradores) */
async function deleteBike(b) {
  if (!confirm(`¿Borrar para siempre la ${b.brand} ${b.model}?\n\nSe borran también sus fotos, documentos e historia. No se puede deshacer.\nSi solo querés ocultarla, cambiá el estado a "Borrador" o "Retirada".`)) return;
  const { data: docs } = await sb.from('garage_docs').select('path').eq('garage_bike_id', b.id);
  const paths = (b.photos || []).map((u) => u.split('/object/public/garage/')[1]).filter(Boolean).map(decodeURIComponent);
  const { error } = await sb.from('garage_bikes').delete().eq('id', b.id);
  if (error) return toast('No se pudo borrar');
  if (paths.length) await sb.storage.from('garage').remove(paths);
  if (docs && docs.length) await sb.storage.from('garage-docs').remove(docs.map((d) => d.path));
  toast('Moto borrada');
  if (location.hash.startsWith('#/equipo/moto/')) location.hash = '#/equipo';
  else viewTeam();
}

// ---------- contrato imprimible ----------
const CONTRATO_BASE = `PRIMERA – OBJETO. EL VENDEDOR encarga a N+1 la publicación y promoción de la motocicleta descripta en este contrato en el sitio y las redes de N+1, con el fin de conseguir un comprador. N+1 actúa como intermediario y no es propietario de la motocicleta.
SEGUNDA – PRECIO Y COMISIÓN. El precio de publicación es el indicado en este contrato y puede cambiarse de común acuerdo. Si la motocicleta se vende a un comprador que llegó a través de N+1 (su sitio, sus redes o su equipo), EL VENDEDOR pagará a N+1 la comisión indicada sobre el precio final de venta, dentro de los 5 (cinco) días hábiles siguientes a la venta.
TERCERA – DECLARACIONES DEL VENDEDOR. EL VENDEDOR declara que es el titular de la motocicleta o que está autorizado a venderla; que la documentación que entregó (cédula verde, habilitación y demás) es auténtica y está vigente; y que la motocicleta está libre de deudas, prendas, embargos y denuncias. EL VENDEDOR responde por la veracidad de los datos publicados y por los vicios ocultos de la motocicleta.
CUARTA – OBLIGACIONES DE N+1. N+1 publicará la motocicleta, responderá consultas, coordinará visitas y pruebas con los interesados y verificará la documentación entregada. N+1 no garantiza la venta ni el estado mecánico de la motocicleta.
QUINTA – VENTAS FUERA DE N+1. Si dentro de los 60 (sesenta) días posteriores a retirar la publicación EL VENDEDOR vende la motocicleta a una persona que la conoció por medio de N+1, igualmente corresponde la comisión.
SEXTA – PUBLICACIÓN DESTACADA. Los pagos por destacar o fijar la publicación no son reembolsables y no forman parte de la comisión.
SÉPTIMA – DURACIÓN. Este contrato rige desde su firma hasta la venta de la motocicleta o hasta que cualquiera de las partes lo dé por terminado avisando por escrito, sin perjuicio de la cláusula quinta.
OCTAVA – DATOS PERSONALES. N+1 usará los datos y documentos del VENDEDOR solo para verificar la motocicleta y gestionar la venta, y no los publicará.
NOVENA – JURISDICCIÓN. Para cualquier diferencia, las partes se someten a los tribunales de la ciudad de Asunción, República del Paraguay.`;
const CONTRATO_PRO_BASE = `PRIMERA – OBJETO. N+1 brinda a EL PROFESIONAL un espacio en el Garage N+1 (nmasuno.com.py) para publicar las motocicletas y accesorios que comercializa, con una página propia de su concesionaria o tienda.
SEGUNDA – PLAN. EL PROFESIONAL puede publicar sin límite de cantidad mientras su cuenta profesional esté vigente. El precio mensual es el publicado en el sitio al momento de cada pago y se abona por adelantado por transferencia.
TERCERA – VENTAS Y COMISIÓN. Las ventas se acuerdan directamente entre EL PROFESIONAL y cada comprador; N+1 no es parte de esas operaciones y no responde por el estado, la documentación ni la entrega de lo vendido. Por cada unidad vendida a un comprador que llegó por el Garage N+1, EL PROFESIONAL paga a N+1 la comisión indicada en este contrato sobre el precio final, dentro de los 5 días hábiles de la venta, y avisa la venta desde su panel.
CUARTA – CONTENIDO. EL PROFESIONAL garantiza que lo que publica es real, de su propiedad o está autorizado a venderlo, y que los precios y fotos corresponden a cada unidad. N+1 puede revisar, pedir cambios, rechazar o retirar publicaciones que no cumplan los Términos de servicio.
QUINTA – DATOS. EL PROFESIONAL autoriza a N+1 a mostrar el nombre, el logo, la ciudad y el WhatsApp de la concesionaria en el sitio. Los datos personales se tratan según la Política de privacidad de N+1.
SEXTA – VIGENCIA. El contrato rige mientras la cuenta profesional esté paga. Si no se renueva, las publicaciones nuevas vuelven a cobrarse por unidad según el plan vigente.
SÉPTIMA – RESCISIÓN. Cualquiera de las partes puede terminar el contrato avisando por escrito. Los meses ya pagados no se reintegran, salvo lo previsto en la Política de reembolso.
OCTAVA – JURISDICCIÓN. Para cualquier controversia, las partes se someten a los tribunales ordinarios de la ciudad de Asunción, República del Paraguay.`;
async function viewProContract() {
  setTitle('Contrato de cuenta profesional');
  if (!ACC.session) return loginForm('#/contrato-pro', 'Entrá con tu cuenta para ver el contrato.');
  const [sr, S] = await Promise.all([mySeller(), settings()]);
  const draft = S.contrato_aprobado !== 'si';
  const clauses = (S.contrato_pro_clausulas || CONTRATO_PRO_BASE).split('\n').map((x) => x.trim()).filter(Boolean);
  const line = (label, value) => h('p', {}, h('b', {}, label + ': '), value || '______________________________');
  const proPrice = numSet(S.precio_pro_mes);
  $main.replaceChildren(h('div', { class: 'wrap panel' },
    h('div', { class: 'row noprint' }, h('button', { class: 'btn', onclick: () => window.print() }, 'Imprimir o guardar como PDF'), h('a', { class: 'btn ghost', href: '#/mis-motos' }, 'Volver')),
    h('p', { class: 'muted noprint' }, 'Imprimilo, completá los datos que faltan, firmalo y subilo en "Mis publicaciones" › Cuenta profesional.'),
    h('article', { class: 'contract' + (draft ? ' draft' : '') },
      draft ? h('div', { class: 'draft-mark' }, 'MODELO EN REVISIÓN LEGAL') : null,
      h('div', { class: 'c-head' }, h('img', { src: 'logo.png', alt: 'N+1' }), h('div', {}, h('b', {}, 'CONTRATO DE CUENTA PROFESIONAL'), h('span', {}, 'Garage N+1 · concesionarias y tiendas'))),
      h('p', {}, `En la ciudad de ______________, a los ____ días del mes de ______________ de ${new Date().getFullYear()}, entre N+1 (en adelante "N+1") y ${sr?.business_name || '______________________________'}, representada por ${sr?.full_name || '______________________________'} (en adelante "EL PROFESIONAL"), se celebra el presente contrato.`),
      h('h3', {}, 'Datos del profesional'),
      line('Concesionaria o tienda', sr?.business_name), line('Ciudad', sr?.business_city), line('RUC', ''), line('Representante', sr?.full_name), line('Cédula de identidad N°', sr?.doc_number), line('WhatsApp', sr?.phone),
      line('Precio mensual vigente', proPrice ? gs(String(proPrice)) : ''),
      line('Comisión de N+1 por venta', S.comision_pct ? `${pctTxt(S)} del precio final de venta` : ''),
      h('h3', {}, 'Cláusulas'),
      clauses.map((c) => h('p', { class: 'clause' }, c)),
      h('p', { class: 'clause' }, 'En prueba de conformidad, las partes firman dos ejemplares de un mismo tenor y a un solo efecto, indicando su aclaración y número de documento.'),
      h('div', { class: 'signs' },
        h('div', {}, h('i', { class: 'sigline' }), h('span', {}, h('b', {}, 'Firma del profesional')), h('span', {}, 'Aclaración: ', sr?.full_name ? h('u', {}, sr.full_name) : '______________________________'), h('span', {}, 'C.I. N°: ', sr?.doc_number ? h('u', {}, sr.doc_number) : '______________________')),
        h('div', {}, h('i', { class: 'sigline' }), h('span', {}, h('b', {}, 'Firma por N+1')), h('span', {}, 'Aclaración: ______________________________'), h('span', {}, 'C.I. N°: ______________________'))),
      h('p', { class: 'muted small' }, 'Fecha: ____ / ____ / ________'))));
  window.scrollTo(0, 0);
}
/** Página pública de una concesionaria con cuenta profesional */
async function viewDealer(uid) {
  const [{ data: d }, { data: rows }, num] = await Promise.all([
    sb.rpc('garage_dealer', { p_user: uid }),
    sb.from('garage_bikes').select(LIST_FIELDS).eq('seller_id', uid).in('status', ['venta', 'reservada']).order('created_at', { ascending: false }),
    whatsapp(),
  ]);
  const dl = (Array.isArray(d) ? d[0] : d) || null;
  if (!dl) {
    setTitle('Concesionaria');
    $main.replaceChildren(h('div', { class: 'wrap' }, h('a', { class: 'back', href: '#/' }, '← Volver al garage'), h('div', { class: 'empty' }, h('h3', {}, 'Esta página no está disponible'), 'Mirá las motos del garage.')));
    return;
  }
  setTitle(dl.business_name);
  const list = (rows || []).sort((a, b) => ORDER[a.featured] - ORDER[b.featured]);
  const wa = waNum(dl.phone) || num;
  $main.replaceChildren(h('div', { class: 'wrap panel' },
    h('a', { class: 'back', href: '#/' }, '← Volver al garage'),
    h('div', { class: 'dealer-head' },
      dl.business_logo ? h('img', { src: dl.business_logo, alt: `Logo de ${dl.business_name}` }) : h('span', { class: 'dealer-ini big', 'aria-hidden': 'true' }, dl.business_name.slice(0, 1).toUpperCase()),
      h('div', { class: 'grow' }, h('span', { class: 'kicker' }, ['CONCESIONARIA', dl.business_city ? dl.business_city.toUpperCase() : null].filter(Boolean).join(' · ')), h('h1', { class: 'page-title', style: 'margin:4px 0' }, dl.business_name),
        h('span', { class: 'pro-tag' }, 'Vendedor profesional verificado por N+1')),
      wa ? h('a', { class: 'btn', href: `https://wa.me/${wa}?text=${encodeURIComponent('Hola, vi su concesionaria en el Garage N+1 y quiero consultar.')}`, target: '_blank', rel: 'noopener' }, ico('\uf425'), 'Escribir por WhatsApp') : null),
    h('h2', {}, `En venta (${list.length})`),
    list.length ? h('div', { class: 'grid' }, list.map((b) => (isAcc(b) ? accCard(b) : card(b)))) : h('div', { class: 'empty slim' }, h('h3', {}, 'Por ahora no tiene publicaciones activas'))));
  window.scrollTo(0, 0);
}
async function viewContract(id) {
  setTitle('Contrato');
  if (!ACC.session) return loginForm(location.hash, 'Entrá con tu cuenta para ver el contrato.');
  const [{ data: b }, { data: sellerName }, S, { data: idr }] = await Promise.all([
    getBike(id, true),
    sb.rpc('garage_seller_name', { p_bike: id }),
    settings(),
    sb.rpc('garage_seller_identity', { p_bike: id }),
  ]);
  const ident = (Array.isArray(idr) ? idr[0] : idr) || null;
  const seller = ident?.full_name || sellerName;
  const ci = ident?.doc_number || '';
  if (!b) return $main.replaceChildren(h('div', { class: 'wrap panel' }, h('div', { class: 'empty' }, h('h3', {}, 'No encontramos el contrato'))));
  const pct = b.commission_pct ?? (S.comision_pct ? Number(S.comision_pct) : null);
  const draft = S.contrato_aprobado !== 'si';
  const clauses = (S.contrato_clausulas || CONTRATO_BASE).split('\n').map((x) => x.trim()).filter(Boolean);
  const line = (label, value) => h('p', {}, h('b', {}, label + ': '), value || '______________________________');
  $main.replaceChildren(h('div', { class: 'wrap panel' },
    h('div', { class: 'row noprint' }, h('button', { class: 'btn', onclick: () => window.print() }, 'Imprimir o guardar como PDF'), h('a', { class: 'btn ghost', href: isTeam() && b.seller_id !== ACC.session.user.id ? `#/equipo/moto/${id}` : `#/mis-motos/${id}` }, 'Volver')),
    h('p', { class: 'muted noprint' }, 'Imprimilo, completá tus datos a mano, firmalo y subilo escaneado o en foto como "Contrato firmado".'),
    h('article', { class: 'contract' + (draft ? ' draft' : '') },
      draft ? h('div', { class: 'draft-mark' }, 'MODELO EN REVISIÓN LEGAL') : null,
      h('div', { class: 'c-head' }, h('img', { src: 'logo.png', alt: 'N+1' }), h('div', {}, h('b', {}, 'CONTRATO DE PUBLICACIÓN E INTERMEDIACIÓN DE VENTA'), h('span', {}, 'Garage N+1 · nmasuno'))),
      h('p', {}, `En la ciudad de ______________, a los ____ días del mes de ______________ de ${new Date().getFullYear()}, entre N+1 (en adelante "N+1") y el/la Sr./Sra. ${seller || '______________________________'} (en adelante "EL VENDEDOR"), se celebra el presente contrato.`),
      h('h3', {}, 'Datos del vendedor'),
      line('Nombre y apellido', seller), line('Cédula de identidad N°', ci), line('Domicilio', ''), line('Teléfono', ''),
      h('h3', {}, 'Datos de la motocicleta'),
      line('Marca y modelo', `${b.brand} ${b.model}`), line('Año', b.year ? String(b.year) : ''), line('Kilometraje', b.km != null ? kmTxt(b.km) : ''),
      line('Chapa / N° de chasis', ''), line('Precio de publicación', priceTxt(b)),
      line('Comisión de N+1', pct != null ? `${pct}% del precio final de venta` : ''),
      line('Código de la publicación', b.id.slice(0, 8).toUpperCase()),
      h('h3', {}, 'Cláusulas'),
      clauses.map((c) => h('p', { class: 'clause' }, c)),
      h('p', { class: 'clause' }, 'En prueba de conformidad, las partes firman dos ejemplares de un mismo tenor y a un solo efecto, indicando su aclaración y número de documento.'),
      h('div', { class: 'signs' },
        h('div', {}, h('i', { class: 'sigline' }), h('span', {}, h('b', {}, 'Firma del vendedor')), h('span', {}, 'Aclaración: ', seller ? h('u', {}, seller) : '______________________________'), h('span', {}, 'C.I. N°: ', ci ? h('u', {}, ci) : '______________________')),
        h('div', {}, h('i', { class: 'sigline' }), h('span', {}, h('b', {}, 'Firma por N+1')), h('span', {}, 'Aclaración: ______________________________'), h('span', {}, 'C.I. N°: ______________________'))),
      h('p', { class: 'muted small' }, 'Fecha: ____ / ____ / ________'))));
  window.scrollTo(0, 0);
}


// ---------- políticas legales (mismo texto que en la app: tabla legal_docs) ----------
const LEGAL = [['terminos', 'Términos de servicio'], ['privacidad', 'Política de privacidad'], ['reembolso', 'Política de reembolso'], ['cookies', 'Política de cookies'], ['resenas', 'Política contra reseñas falsas']];
function mdInline(str) {
  return str.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((p) => (p.startsWith('**') && p.endsWith('**') ? h('strong', {}, p.slice(2, -2)) : p));
}
/** Markdown simple y seguro (sin HTML): títulos, listas, sublistas, tablas y negrita */
function renderMd(md) {
  const out = [];
  const lines = md.replace(/\r/g, '').split('\n');
  let para = [];
  let list = null;
  const flush = () => {
    if (para.length) out.push(h('p', {}, mdInline(para.join(' '))));
    para = [];
  };
  const endList = () => { list = null; };
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    if (!line) { flush(); endList(); continue; }
    if (line.startsWith('### ')) { flush(); endList(); out.push(h('h3', {}, mdInline(line.slice(4)))); continue; }
    if (line.startsWith('## ')) { flush(); endList(); out.push(h('h2', {}, mdInline(line.slice(3)))); continue; }
    if (line.startsWith('|')) {
      flush(); endList();
      const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const head = cells(line);
      const rows = [];
      while (i + 1 < lines.length && lines[i + 1].trim().startsWith('|')) {
        i++;
        if (/^\|?\s*:?-{2,}/.test(lines[i].trim())) continue;
        rows.push(cells(lines[i]));
      }
      out.push(h('div', { class: 'tscroll' }, h('table', { class: 'md-table' }, h('thead', {}, h('tr', {}, head.map((c) => h('th', {}, mdInline(c))))), h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c) => h('td', {}, mdInline(c)))))))));
      continue;
    }
    const li = /^(\s*)(?:[-*]|(\d+)\.)\s+(.*)$/.exec(raw);
    if (li) {
      flush();
      const ordered = !!li[2];
      const sub = li[1].length >= 2;
      if (sub && list && list.lastElementChild) {
        let inner = list.lastElementChild.querySelector('ul,ol');
        if (!inner) { inner = h(ordered ? 'ol' : 'ul'); list.lastElementChild.append(inner); }
        inner.append(h('li', {}, mdInline(li[3])));
      } else {
        if (!list || list.tagName !== (ordered ? 'OL' : 'UL')) { list = h(ordered ? 'ol' : 'ul'); out.push(list); }
        list.append(h('li', {}, mdInline(li[3])));
      }
      continue;
    }
    endList();
    para.push(line);
  }
  flush();
  return out;
}
// Completa los datos de la empresa en las políticas con lo cargado en el panel
function fillCompany(md, S) {
  const razon = [S.empresa_nombre, S.empresa_ruc ? `RUC ${S.empresa_ruc}` : ''].filter(Boolean).join(', ');
  return md.replaceAll('[RAZÓN SOCIAL Y RUC]', razon || '[RAZÓN SOCIAL Y RUC]')
    .replaceAll('[DIRECCIÓN]', S.empresa_domicilio || '[DIRECCIÓN]')
    .replaceAll('[CORREO DE CONTACTO]', S.empresa_correo || '[CORREO DE CONTACTO]');
}
async function companyFooter() {
  const S = await settings();
  const el = document.getElementById('empresa');
  if (!el) return;
  const parts = [S.empresa_nombre, S.empresa_ruc ? `RUC ${S.empresa_ruc}` : '', S.empresa_domicilio, S.empresa_correo].filter(Boolean);
  el.textContent = parts.join(' · ');
  el.hidden = !parts.length;
}
async function viewLegal(slug) {
  const [{ data: raw }, S] = await Promise.all([sb.from('legal_docs').select('slug,title,body,updated_at').eq('slug', slug).maybeSingle(), settings()]);
  const doc = raw ? { ...raw, body: fillCompany(raw.body, S) } : raw;
  setTitle(doc?.title || 'Políticas');
  $main.replaceChildren(h('div', { class: 'wrap panel legal' },
    h('nav', { class: 'chips', 'aria-label': 'Políticas' }, LEGAL.map(([k, t]) => h('a', { class: 'chip', href: `#/legal/${k}`, 'aria-current': k === slug ? 'page' : null }, t))),
    doc ? h('article', { class: 'box md' }, h('h1', { class: 'page-title' }, doc.title), renderMd(doc.body))
      : h('div', { class: 'empty' }, h('h3', {}, 'No encontramos esa política'))));
  window.scrollTo(0, 0);
}
// Eliminar la cuenta de la app N+1 desde la web (lo piden Google Play y la App Store)
async function viewDeleteAccount() {
  setTitle('Eliminar mi cuenta');
  const S = await settings();
  const mail = S.empresa_correo;
  const err = h('p', { class: 'err', role: 'alert' });
  const action = ACC.session
    ? h('div', { style: 'display:flex;flex-direction:column;gap:10px;align-items:flex-start' },
        h('p', { style: 'margin:0' }, 'Iniciaste sesión como ', h('strong', {}, ACC.session.user.email || 'tu cuenta'), '.'),
        h('button', { class: 'btn', style: 'background:#e5484d;border-color:#e5484d;color:#fff', onclick: async (e) => {
          if (!confirm('¿Eliminar tu cuenta de N+1 para siempre? Se borran tu perfil, tus motos, tus rodadas, tus publicaciones y tus mensajes. No se puede deshacer.')) return;
          e.currentTarget.disabled = true;
          const { error } = await sb.rpc('delete_my_account');
          if (error) { e.currentTarget.disabled = false; err.textContent = 'No se pudo eliminar la cuenta. Intentá de nuevo o escribinos.'; return; }
          await sb.auth.signOut();
          $main.replaceChildren(h('div', { class: 'wrap panel legal' }, h('article', { class: 'box md' }, h('h1', { class: 'page-title' }, 'Tu cuenta fue eliminada'), h('p', {}, 'Borramos tu cuenta y sus datos. Gracias por haber sido parte de N+1.'))));
        } }, 'Eliminar mi cuenta para siempre'), err)
    : h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap' }, h('button', { class: 'btn', onclick: () => loginForm('#/eliminar-cuenta', 'Entrá con el correo y la contraseña de tu cuenta de N+1 para eliminarla.') }, 'Entrar para eliminar mi cuenta'));
  $main.replaceChildren(h('div', { class: 'wrap panel legal' }, h('article', { class: 'box md' },
    h('h1', { class: 'page-title' }, 'Eliminar mi cuenta de N+1'),
    h('p', {}, 'Podés eliminar tu cuenta de la app N+1 cuando quieras, desde la app (Garage › Eliminar mi cuenta) o desde esta página.'),
    h('h3', {}, 'Qué se borra'),
    h('ul', {}, ['Tu perfil, foto y datos de contacto de emergencia', 'Tus motos, kilómetros, mantenimientos y gastos', 'Tus rodadas, récords, medallas y sellos', 'Tus publicaciones, guías, comentarios, estrellas y mensajes', 'Tu ubicación en vivo y tu participación en grupos'].map((t) => h('li', {}, t))),
    h('h3', {}, 'Qué se conserva'),
    h('p', {}, 'Si vendiste o publicaste una moto en el Garage N+1, guardamos el contrato y sus comprobantes durante el plazo que exige la ley de Paraguay. Nada más.'),
    h('h3', {}, 'Eliminar ahora'),
    action,
    mail ? h('p', { class: 'muted', style: 'margin-top:18px' }, '¿No podés entrar? Escribinos a ', h('a', { href: `mailto:${mail}?subject=Eliminar%20mi%20cuenta%20de%20N%2B1` }, mail), ' desde el correo de tu cuenta y la eliminamos en un máximo de 10 días hábiles.') : null)));
  window.scrollTo(0, 0);
}

async function legalBox() {
  const { data: docs } = await sb.from('legal_docs').select('slug,title,body,version,updated_at').order('sort');
  const pick = h('select', { id: 'lg-pick' }, (docs || []).map((d) => h('option', { value: d.slug }, d.title)));
  const title = h('input', { id: 'lg-title', maxlength: 80 });
  const body = h('textarea', { id: 'lg-body', maxlength: 40000, style: 'min-height:420px;font-family:ui-monospace,monospace;font-size:13px' });
  const info = h('p', { class: 'muted full', style: 'margin:0' });
  const load = () => {
    const d = (docs || []).find((x) => x.slug === pick.value);
    if (!d) return;
    title.value = d.title; body.value = d.body;
    info.textContent = `Versión ${d.version} · actualizada ${fecha(d.updated_at)}. Formato: "### " para títulos, "- " para listas, tablas con "|" y **negrita**.`;
  };
  pick.addEventListener('change', load);
  load();
  return h('form', { class: 'box form', id: 'p-legal', onsubmit: async (e) => {
    e.preventDefault();
    const { error } = await sb.from('legal_docs').update({ title: title.value.trim(), body: body.value }).eq('slug', pick.value);
    if (error) return toast('No se pudo guardar');
    toast('Política guardada: ya se ve en la app y en la web');
    viewTeam();
  } },
    h('h2', { class: 'full' }, 'Políticas legales'),
    h('p', { class: 'muted full', style: 'margin:0' }, 'Se muestran en la web y en la app (al registrarse y en Garage › Términos y políticas). Completá los datos entre corchetes, como [CORREO DE CONTACTO].'),
    h('label', { for: 'lg-pick' }, 'Política', pick), h('label', { for: 'lg-title' }, 'Título', title),
    info, h('label', { class: 'full', for: 'lg-body' }, 'Texto', body),
    h('div', { class: 'full row' }, h('button', { class: 'btn', type: 'submit' }, 'Guardar política'), h('a', { class: 'btn ghost', href: '#/legal/' + (pick.value || 'terminos') }, 'Ver en la web')));
}

// ---------- mis favoritas ----------
async function viewFavs() {
  setTitle('Mis favoritas');
  if (!ACC.session) return loginForm('#/favoritas');
  const { data: favs } = await sb.from('garage_favorites').select(`garage_bike_id, garage_bikes(${LIST_FIELDS})`).order('created_at', { ascending: false });
  const bikes = (favs || []).map((f) => f.garage_bikes).filter(Boolean);
  $main.replaceChildren(h('div', { class: 'wrap panel' },
    h('div', {}, h('span', { class: 'kicker' }, 'TU CUENTA'), h('h1', { class: 'page-title' }, 'Mis favoritas')),
    bikes.length ? h('div', { class: 'grid' }, bikes.map(card))
      : h('div', { class: 'empty' }, h('h3', {}, 'Todavía no guardaste motos'), 'Tocá el corazón de una moto para tenerla a mano.')));
}

// ---------- panel del equipo / administración ----------
async function viewTeam() {
  setTitle('Panel');
  if (!ACC.session) return loginForm('#/equipo');
  if (!isTeam()) {
    $main.replaceChildren(h('div', { class: 'wrap panel' }, h('div', { class: 'box' },
      h('h2', {}, 'Este panel es solo para el equipo del garage'),
      h('p', { class: 'muted' }, `Entraste como ${ACC.session.user.email}. Para vender tu moto, entrá a "Vender mi moto". Si sos del equipo, pedile a un administrador que te sume con este correo.`),
      h('div', { class: 'row' }, h('a', { class: 'btn small', href: '#/vender' }, 'Vender mi moto'), h('a', { class: 'btn small ghost', href: '#/mis-motos' }, 'Mis motos')))));
    return;
  }
  const isAdmin = ACC.role === 'admin';
  const [{ data: bikes }, { data: team }, { data: stats }, { data: sellers }] = await Promise.all([
    sb.from('garage_bikes').select('id,brand,model,year,price_gs,price_usd,status,photos,featured,featured_until,promo_requested,promo_days,owner_type,updated_at,bike_id,item_type,listing_fee,sale_reported_at').order('updated_at', { ascending: false }),
    sb.rpc('garage_team_list'),
    sb.rpc('garage_stats'),
    sb.from('garage_sellers').select('user_id,full_name,doc_number,status,updated_at,pro_until,pro_requested,business_name,business_city,pro_contract,pro_contract_at').order('updated_at', { ascending: false }),
  ]);
  const idPend = (sellers || []).filter((x) => x.status === 'enviada');
  const all = bikes || [];
  const pend = all.filter((b) => ['revision', 'contrato'].includes(b.status) || b.promo_requested || (b.sale_reported_at && b.status !== 'vendida') || (b.listing_fee === 'pendiente' && !['vendida', 'retirada', 'rechazada'].includes(b.status)));
  const proReq = (sellers || []).filter((x) => x.pro_requested);
  const pros = (sellers || []).filter((x) => x.pro_until && x.pro_until >= hoy());
  const row = (b) => {
    const st = h('select', { 'aria-label': `Estado de ${b.brand} ${b.model}`, class: 'mini', onchange: async () => {
      const { error } = await sb.from('garage_bikes').update({ status: st.value }).eq('id', b.id);
      toast(error ? 'No se pudo cambiar el estado' : `${b.brand} ${b.model}: ${STATUS[st.value]}`);
    } }, Object.entries(STATUS).map(([k, v]) => h('option', { value: k, selected: b.status === k }, v)));
    return h('div', { class: 'item wrapit' },
      h('div', { class: 'thumb' }, b.photos[0] ? h('img', { src: b.photos[0], alt: '' }) : bikeSvg()),
      h('div', { class: 'grow' }, h('b', {}, isAcc(b) ? itemName(b) : `${b.brand} ${b.model}${b.year ? ' ' + b.year : ''}`),
        h('span', { class: 'muted' }, [isAcc(b) ? 'Accesorio' : null, b.owner_type === 'particular' ? 'Particular' : 'N+1', priceTxt(b) || 'sin precio', b.listing_fee === 'pendiente' ? 'falta pago de publicación' : null, b.sale_reported_at && b.status !== 'vendida' ? 'avisó que la vendió: cobrar comisión' : null, b.featured !== 'ninguno' ? '★ ' + PLANS[b.featured] : null, b.promo_requested ? 'pide ' + PLANS[b.promo_requested] + (b.promo_days ? ' ' + b.promo_days + ' días' : '') : null].filter(Boolean).join(' · '))),
      st,
      h('a', { class: 'btn small ghost', href: `#/equipo/moto/${b.id}` }, ['revision', 'contrato'].includes(b.status) || b.promo_requested ? 'Revisar' : 'Editar'),
      h('a', { class: 'btn small ghost', href: `#/moto/${b.id}` }, 'Ver'),
      isAdmin ? h('button', { class: 'btn small danger', onclick: () => deleteBike(b) }, 'Borrar') : null);
  };
  const head = h('div', { class: 'sec-head' }, h('div', {}, h('span', { class: 'kicker' }, isAdmin ? 'PANEL DE ADMINISTRACIÓN' : 'PANEL DEL EQUIPO'), h('h1', { class: 'page-title' }, `Hola, ${ACC.name}`)),
    h('div', { class: 'row' }, h('a', { class: 'btn', href: '#/equipo/moto/nueva' }, '+ Moto de N+1'), h('a', { class: 'btn ghost', href: '#/equipo/moto/nueva-accesorio' }, '+ Accesorio de N+1'), h('a', { class: 'btn ghost', href: '#/equipo/publicacion/nueva' }, '+ Publicación')));
  const sections = [
    h('div', { class: 'box', id: 'p-pend' }, h('h2', {}, `Para revisar (${pend.length})`),
      pend.length ? h('div', { class: 'list' }, pend.map(row)) : h('p', { class: 'muted' }, 'No hay nada pendiente.')),
    h('div', { class: 'box', id: 'p-ident' }, h('h2', {}, `Vendedores (${idPend.length} por verificar)`),
      h('p', { class: 'muted', style: 'margin-top:0' }, 'Cada vendedor sube su cédula (frente y dorso) y una selfie con la cédula. Verificalos antes de aprobar sus motos.'),
      (sellers || []).length ? h('div', { class: 'list' }, sellers.slice(0, 30).map((x) => h('div', { class: 'item wrapit' },
        h('div', { class: 'grow' }, h('b', {}, x.full_name || 'Sin nombre'), h('span', { class: 'muted' }, `C.I. ${x.doc_number || '—'} · ${fecha(x.updated_at.slice(0, 10))}`)),
        idBadge(x.status),
        h('a', { class: 'btn small ghost', href: `#/equipo/vendedor/${x.user_id}` }, x.status === 'enviada' ? 'Verificar' : 'Ver')))) : h('p', { class: 'muted' }, 'Todavía no hay vendedores registrados.')),
    proBox(proReq, pros),
    await communityBox(),
    await postsBox(),
    await partnersBox(),
    await partnerRequestsBox(),
    await wantedBox(),
    await eventsBox(),
    await valuationsBox(),
    await waitlistBox(),
    statsBox(all, stats || []),
    h('div', { class: 'box', id: 'p-motos' }, h('h2', {}, `Motos de N+1 (${all.filter((b) => b.owner_type !== 'particular' && !isAcc(b)).length})`),
      all.some((b) => b.owner_type !== 'particular' && !isAcc(b)) ? h('div', { class: 'list' }, all.filter((b) => b.owner_type !== 'particular' && !isAcc(b)).map(row)) : h('p', { class: 'muted' }, 'Todavía no cargaron motos propias de N+1.')),
    h('div', { class: 'box', id: 'p-vend' }, h('h2', {}, `Motos de vendedores (${all.filter((b) => b.owner_type === 'particular' && !isAcc(b)).length})`),
      all.some((b) => b.owner_type === 'particular' && !isAcc(b)) ? h('div', { class: 'list' }, all.filter((b) => b.owner_type === 'particular' && !isAcc(b)).map(row)) : h('p', { class: 'muted' }, 'Todavía no hay motos de vendedores.')),
    h('div', { class: 'box', id: 'p-acc' }, h('h2', {}, `Accesorios (${all.filter(isAcc).length})`),
      all.some(isAcc) ? h('div', { class: 'list' }, all.filter(isAcc).map(row)) : h('p', { class: 'muted' }, 'Todavía no hay accesorios publicados.')),
  ];
  if (isAdmin) sections.push(await textsBox(), await legalBox(), teamBox(team));
  // El panel se ordena en pestañas: primero lo que hay que atender, después cada tema por separado
  const boxes = sections.filter((x) => x && x.nodeType);
  const take = (ids) => ids.map((id) => boxes.find((x) => x.id === id)).filter(Boolean);
  const negNew = Number(((boxes.find((x) => x.id === 'p-negreq')?.querySelector('h2')?.textContent || '').match(/\((\d+) nuev/) || [])[1] || 0);
  const tasNew = Number(boxes.find((x) => x.id === 'p-tasar')?.dataset.n || 0);
  const avisos = Number(boxes.find((x) => x.id === 'p-espera')?.dataset.n || 0);
  const enVenta = all.filter((b) => ['venta', 'reservada'].includes(b.status) && !isAcc(b)).length;
  const vendidas = all.filter((b) => b.status === 'vendida' && !isAcc(b)).length;
  const groups = [
    { key: 'inicio', title: 'Inicio', n: pend.length, help: 'Lo que está esperando que lo revises. Si acá no hay nada, está todo al día.', ids: ['p-pend'] },
    { key: 'garage', title: 'Garage', n: 0, help: 'Todas las motos y accesorios publicados. Cambiá el estado desde la lista o tocá «Editar» para modificar fotos, precio y datos.', ids: ['p-motos', 'p-vend', 'p-acc', 'p-stats'], find: true },
    { key: 'vendedores', title: 'Vendedores', n: idPend.length + proReq.length, help: 'Verificá la identidad de quienes quieren vender y activá las cuentas profesionales.', ids: ['p-ident', 'p-pro'], find: true },
    { key: 'pedidos', title: 'Pedidos de la web', n: tasNew, help: 'Lo que la gente pide desde la web: el valor de su moto y que le avisen cuando salga algo nuevo.', ids: ['p-tasar', 'p-espera'], find: true },
    { key: 'comunidad', title: 'Comunidad', n: 0, help: 'Lo que pasa en la app: usuarios, contenido y los pedidos de «Busco moto».', ids: ['p-com', 'p-buscan'], find: true },
    { key: 'contenido', title: 'Novedades y eventos', n: 0, help: 'Las publicaciones de «Novedades» y el calendario de eventos que se ven en la web y en la app.', ids: ['p-posts', 'p-eventos'], find: true },
    { key: 'negocios', title: 'Negocios', n: negNew, help: 'Los negocios asociados que aparecen en el mapa de la app y los que piden sumarse.', ids: ['p-asoc', 'p-negreq'], find: true },
    isAdmin ? { key: 'ajustes', title: 'Ajustes', n: 0, help: 'Textos y precios de la web, textos legales y quiénes forman el equipo.', ids: ['p-textos', 'p-legal', 'p-equipo'] } : null,
  ].filter(Boolean);
  const placed = new Set(groups.flatMap((g) => g.ids));
  const rest = boxes.filter((x) => !placed.has(x.id));   // nada queda sin mostrar
  let tab = 'inicio';
  try { tab = sessionStorage.getItem('n1-panel') || 'inicio'; } catch (e) { /* sin almacenamiento */ }
  if (!groups.some((g) => g.key === tab)) tab = 'inicio';
  const panes = {}, tabs = {};
  const show = (key, top) => {
    tab = key;
    try { sessionStorage.setItem('n1-panel', key); } catch (e) { /* sin almacenamiento */ }
    for (const g of groups) { panes[g.key].hidden = g.key !== key; tabs[g.key].setAttribute('aria-selected', String(g.key === key)); }
    if (top) bar.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const card = (n, label, key, todo) => h('button', { type: 'button', class: 'adm-card' + (todo && n ? ' todo' : ''), onclick: () => show(key, true) }, h('b', {}, String(n)), h('span', {}, label));
  const finder = (pane) => h('input', { type: 'search', class: 'adm-find', placeholder: 'Buscar en esta sección: nombre, marca, modelo…', 'aria-label': 'Buscar en esta sección', oninput: (e) => {
    const q = norm(e.target.value.trim());
    pane.querySelectorAll('.list > .item').forEach((it) => { it.hidden = !!q && !norm(it.textContent).includes(q); });
  } });
  for (const g of groups) {
    const pane = h('div', { class: 'adm-pane', id: 'tab-' + g.key, role: 'tabpanel' }, h('p', { class: 'adm-help' }, g.help));
    if (g.key === 'inicio') pane.append(h('div', { class: 'adm-cards' },
      card(pend.length, 'Motos para revisar', 'inicio', true), card(idPend.length, 'Vendedores por verificar', 'vendedores', true),
      card(proReq.length, 'Pedidos de cuenta profesional', 'vendedores', true), card(negNew, 'Negocios nuevos que piden sumarse', 'negocios', true),
      card(tasNew, 'Pedidos de «¿Cuánto vale mi moto?»', 'pedidos', true), card(avisos, 'Anotados en «Avisame cuando salga»', 'pedidos'),
      card(enVenta, 'Motos en venta', 'garage'), card(vendidas, 'Motos vendidas', 'garage')));
    if (g.find) pane.append(finder(pane));
    const fold = { 'p-legal': 'Términos, privacidad y las demás políticas de la web.', 'p-equipo': 'Quiénes pueden entrar a este panel y con qué permiso.' };
    pane.append(...take(g.ids).map((x) => {
      if (g.key !== 'ajustes' || !fold[x.id]) return x;
      const t = x.querySelector('h2'); if (t) t.hidden = true;
      return h('details', { class: 'adm-sec' }, h('summary', {}, h('span', {}, t ? t.textContent : 'Sección', h('small', {}, fold[x.id]))), x);
    }));
    if (g.key === 'inicio') pane.append(...rest);
    if (g.key === 'inicio' && !isAdmin) pane.append(h('p', { class: 'muted' }, 'Para borrar motos o cambiar los textos y precios de la web, pedíselo a un administrador.'));
    panes[g.key] = pane;
    tabs[g.key] = h('button', { type: 'button', role: 'tab', 'aria-controls': 'tab-' + g.key, onclick: () => show(g.key) }, g.title, g.n ? h('i', { class: 'n', 'aria-label': `${g.n} pendientes` }, String(g.n)) : null);
  }
  const bar = h('div', { class: 'adm-tabs', role: 'tablist', 'aria-label': 'Secciones del panel' }, groups.map((g) => tabs[g.key]));
  show(tab);
  $main.replaceChildren(h('div', { class: 'wrap panel' }, head, bar, groups.map((g) => panes[g.key])));
}
/** Cuentas profesionales: pedidos para activar y cuentas activas */
function proBox(proReq, pros) {
  const activate = async (x, m) => {
    if (!x.pro_contract && !confirm('Este vendedor todavía no subió el contrato firmado. ¿Activar igual?')) return;
    if (!confirm(`¿Confirmaste el pago? Se activa la cuenta profesional de ${x.full_name || 'este vendedor'} por ${m} ${m === 1 ? 'mes' : 'meses'}.`)) return;
    const { data, error } = await sb.rpc('garage_activate_pro', { p_user: x.user_id, p_months: m });
    toast(error ? 'No se pudo activar' : `Cuenta profesional activa hasta el ${fecha(data)}`);
    viewTeam();
  };
  return h('div', { class: 'box', id: 'p-pro' }, h('h2', {}, 'Cuentas profesionales'),
    h('p', { class: 'muted', style: 'margin-top:0' }, 'Para concesionarias y tiendas: publicaciones sin límite y página propia. Requieren contrato firmado con N+1. Activalas cuando confirmes la transferencia; las publicaciones que esperaban pago pasan a la cuenta profesional.'),
    proReq.length ? h('div', { class: 'list' }, proReq.map((x) => h('div', { class: 'item wrapit' },
      h('div', { class: 'grow' }, h('b', {}, x.business_name || x.full_name || 'Sin nombre'), h('span', { class: 'muted' }, [x.business_name ? x.full_name : null, x.business_city, `pidió ${x.pro_requested} ${x.pro_requested === 1 ? 'mes' : 'meses'}`, x.pro_contract ? 'contrato subido' : 'sin contrato', x.pro_until && x.pro_until >= hoy() ? 'profesional hasta el ' + fecha(x.pro_until) : null].filter(Boolean).join(' · '))),
      x.pro_contract ? h('button', { class: 'btn small ghost', type: 'button', onclick: () => openPrivate('garage-id', x.pro_contract) }, 'Ver contrato') : null,
      h('button', { class: 'btn small', type: 'button', onclick: () => activate(x, x.pro_requested) }, 'Pago recibido: activar'),
      h('button', { class: 'btn small ghost', type: 'button', onclick: async () => {
        const { error } = await sb.from('garage_sellers').update({ pro_requested: null }).eq('user_id', x.user_id);
        toast(error ? 'No se pudo' : 'Pedido descartado'); viewTeam();
      } }, 'Descartar')))) : h('p', { class: 'muted' }, 'No hay pedidos nuevos.'),
    pros.length ? [h('h3', { class: 'sub' }, `Activas (${pros.length})`), h('div', { class: 'list' }, pros.map((x) => h('div', { class: 'item wrapit' },
      h('div', { class: 'grow' }, h('b', {}, x.business_name || x.full_name || 'Sin nombre'), h('span', { class: 'muted' }, `Hasta el ${fecha(x.pro_until)}`)),
      h('a', { class: 'btn small ghost', href: `#/concesionaria/${x.user_id}` }, 'Ver página'),
      x.pro_contract ? h('button', { class: 'btn small ghost', type: 'button', onclick: () => openPrivate('garage-id', x.pro_contract) }, 'Ver contrato') : null,
      h('button', { class: 'btn small ghost', type: 'button', onclick: () => activate(x, 1) }, '+1 mes'))))] : null);
}
async function openPrivate(bucket, path) {
  const { data, error } = await sb.storage.from(bucket).createSignedUrl(path, 120);
  if (error) return toast('No se pudo abrir');
  window.open(data.signedUrl, '_blank', 'noopener');
}
function statsBox(all, stats) {
  const pub = all.filter((b) => PUBLIC.includes(b.status) && b.status !== 'vendida');
  const S = (id) => stats.find((x) => x.garage_bike_id === id) || { views: 0, views_7d: 0, whatsapp: 0, whatsapp_7d: 0, shares: 0, favs: 0 };
  const sum = (k) => pub.reduce((a, b) => a + Number(S(b.id)[k] || 0), 0);
  const rows = pub.map((b) => ({ b, s: S(b.id) })).sort((a, c) => Number(c.s.views) - Number(a.s.views));
  const n = (v) => Number(v || 0).toLocaleString('es-PY');
  return h('div', { class: 'box', id: 'p-stats' },
    h('h2', {}, 'Estadísticas de las motos publicadas'),
    h('div', { class: 'kpis' },
      [['Visitas', sum('views'), `${n(sum('views_7d'))} esta semana`], ['Consultas por WhatsApp', sum('whatsapp'), `${n(sum('whatsapp_7d'))} esta semana`], ['Veces compartidas', sum('shares'), ''], ['En favoritas', sum('favs'), '']]
        .map(([t, v, sub]) => h('div', { class: 'kpi' }, h('b', {}, n(v)), h('span', {}, t), sub ? h('small', {}, sub) : null))),
    rows.length ? h('div', { class: 'tablewrap' }, h('table', { class: 'stbl' },
      h('thead', {}, h('tr', {}, ['Moto', 'Visitas', 'Semana', 'WhatsApp', 'Compartida', 'Favoritas', 'Consulta cada'].map((t) => h('th', {}, t)))),
      h('tbody', {}, rows.map(({ b, s }) => h('tr', {},
        h('td', {}, h('a', { href: `#/moto/${b.id}` }, `${b.brand} ${b.model}`), b.bike_id ? h('small', { class: 'muted' }, ' · desde la app') : null),
        h('td', {}, n(s.views)), h('td', {}, n(s.views_7d)), h('td', {}, n(s.whatsapp)), h('td', {}, n(s.shares)), h('td', {}, n(s.favs)),
        h('td', {}, Number(s.whatsapp) ? `${Math.round(Number(s.views) / Number(s.whatsapp))} visitas` : '—')))))) : h('p', { class: 'muted' }, 'Cuando haya motos publicadas, acá vas a ver cuánta gente las mira y consulta.'),
    h('p', { class: 'muted small' }, 'Tip: si una moto tiene muchas visitas pero pocas consultas, puede que el precio esté alto o falten fotos. No se cuentan las visitas del equipo ni del propio vendedor.'));
}
const ADM_OPEN = new Set(['Precios y comisión']);   // grupos de Ajustes que quedan abiertos
const dots = (v) => String(v).replace(/\D/g, '').replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
async function textsBox() {
  SETTINGS = null;
  const S = await settings();
  // Tipos: text · area · big · tel · yesno · gs (guaraníes) · pct (porcentaje) · int (cantidad). En los precios, el 4.º dato son las opciones sugeridas.
  const groups = [
    { t: 'Precios y comisión', d: 'Lo que cobra N+1. Elegí una opción o escribí el monto a mano. Vacío = «A definir».', f: [
      ['h', 'Comisión y dólar'],
      ['comision_pct', 'Comisión de N+1 por venta', 'pct', [3, 5, 8, 10], 'Para todos los vendedores.'],
      ['cotizacion_usd', 'Cotización del dólar', 'gs', [6500, 6800, 7000, 7300], 'Guaraníes por dólar. Se usa en los filtros de precio.'],
      ['h', 'Planes para vender'],
      ['publicaciones_gratis', 'Publicaciones gratis por vendedor', 'int', [1, 2, 3]],
      ['precio_publicacion', 'Cada publicación extra', 'gs', [30000, 50000, 80000, 100000]],
      ['precio_pro_mes', 'Cuenta profesional, por mes', 'gs', [150000, 250000, 350000, 500000]],
      ['h', 'Promoción por día', 'Si cargás estos precios, el simulador calcula días × precio.'],
      ['precio_destacado_dia', '«Destacada», por día', 'gs', [3000, 5000, 8000, 10000]],
      ['precio_fijado_dia', '«Fijada arriba», por día', 'gs', [6000, 9000, 12000, 15000]],
      ['h', 'Paquetes de promoción', 'Se usan solo si no hay precio por día.'],
      ['precio_destacado_7', '«Destacada» por 7 días', 'gs', [20000, 30000, 40000]],
      ['precio_destacado_15', '«Destacada» por 15 días', 'gs', [40000, 50000, 70000]],
      ['precio_destacado_30', '«Destacada» por 30 días', 'gs', [60000, 80000, 120000]],
      ['precio_fijado_7', '«Fijada arriba» por 7 días', 'gs', [40000, 60000, 80000]],
      ['precio_fijado_15', '«Fijada arriba» por 15 días', 'gs', [80000, 100000, 140000]],
      ['precio_fijado_30', '«Fijada arriba» por 30 días', 'gs', [120000, 160000, 220000]],
    ] },
    { t: 'Portada y contacto', d: 'Los textos del inicio y el WhatsApp al que escriben los interesados.', f: [
      ['aviso', 'Aviso arriba de todo (vacío = no se muestra)', 'text', 'Ej.: Este sábado rodada abierta desde el garage'],
      ['hero_titulo', 'Título principal', 'text'],
      ['hero_verde', 'Título en verde', 'text'],
      ['hero_texto', 'Texto debajo de «En el garage»', 'area'],
      ['cta_titulo', 'Título del contacto', 'text'],
      ['cta_texto', 'Texto del contacto', 'area'],
      ['redes_texto', 'Texto de la sección de redes', 'text'],
      ['whatsapp', 'WhatsApp de contacto (con 595, sin el 0)', 'tel', '595981123456'],
    ] },
    { t: 'App N+1', d: 'Los enlaces de descarga. Mientras estén vacíos, la web muestra «Próximamente».', f: [
      ['app_play_url', 'Link de Google Play', 'text', 'https://play.google.com/store/apps/details?id=py.com.nmasuno.app'],
      ['app_ios_url', 'Link de App Store', 'text', 'https://apps.apple.com/…'],
    ] },
    { t: 'Datos de la empresa', d: 'Se muestran en el pie de la web y en las políticas.', f: [
      ['empresa_nombre', 'Razón social', 'text', 'Ej.: N+1 S.A.'],
      ['empresa_ruc', 'RUC', 'text', 'Ej.: 80012345-6'],
      ['empresa_domicilio', 'Domicilio', 'text', 'Ej.: Av. España 1234, Asunción'],
      ['empresa_correo', 'Correo de contacto', 'text', 'Ej.: contacto@nmasuno.com.py'],
    ] },
    { t: 'Pago y contratos', d: 'Los datos para transferir y las cláusulas de los contratos.', f: [
      ['datos_transferencia', 'Datos para transferir (banco, cuenta, titular, alias)', 'area'],
      ['contrato_clausulas', 'Cláusulas del contrato de las motos del garage N+1 (una por línea · vacío = modelo base)', 'big'],
      ['contrato_pro_clausulas', 'Cláusulas del contrato de cuenta profesional para concesionarias (una por línea · vacío = modelo base)', 'big'],
      ['contrato_aprobado', 'Contrato revisado por un abogado', 'yesno'],
    ] },
  ];
  const raws = {};   // cómo se guarda cada dato (los precios, solo con números)
  const money = (k, label, type, opts, hint) => {
    const show = (v) => (type === 'pct' ? String(v).replace('.', ',').replace(/[^\d,]/g, '') : type === 'gs' ? dots(v) : String(v).replace(/\D/g, ''));
    const tag = (v) => (type === 'gs' ? `Gs. ${dots(v)}` : type === 'pct' ? `${v} %` : String(v));
    const el = h('input', { id: 's-' + k, inputmode: type === 'pct' ? 'decimal' : 'numeric', maxlength: 14, placeholder: 'A definir', autocomplete: 'off' });
    el.value = S[k] ? show(S[k]) : '';
    raws[k] = () => (type === 'pct' ? el.value.replace(',', '.').replace(/[^\d.]/g, '') : el.value.replace(/\D/g, ''));
    const chips = h('div', { class: 'money-opts', role: 'group', 'aria-label': `Opciones para ${label}` },
      opts.map((o) => h('button', { type: 'button', 'data-v': String(o), onclick: () => { el.value = show(o); paint(); } }, tag(o))),
      h('button', { type: 'button', 'data-v': '', onclick: () => { el.value = ''; paint(); } }, 'A definir'));
    const paint = () => [...chips.children].forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.v === raws[k]())));
    el.addEventListener('input', () => { el.value = show(el.value); paint(); });
    paint();
    return h('div', { class: 'money' }, h('label', { for: 's-' + k }, label),
      h('div', { class: 'money-in' }, type === 'gs' ? h('span', {}, 'Gs.') : null, el, type === 'pct' ? h('span', {}, '%') : null),
      chips, hint ? h('small', {}, hint) : null);
  };
  const field = ([k, label, type, extra, hint]) => {
    if (k === 'h') return [h('h3', { class: 'full sub' }, label), type ? h('p', { class: 'full adm-note' }, type) : null];
    if (['gs', 'pct', 'int'].includes(type)) return money(k, label, type, extra, hint);
    let el;
    if (type === 'yesno') el = h('select', { id: 's-' + k }, h('option', { value: 'no' }, 'No: el contrato sale marcado "en revisión legal"'), h('option', { value: 'si' }, 'Sí: ya está aprobado'));
    else if (type === 'area' || type === 'big') el = h('textarea', { id: 's-' + k, maxlength: type === 'big' ? 8000 : 600, style: type === 'big' ? 'min-height:260px' : null, placeholder: type === 'big' ? 'Dejalo vacío para usar el modelo base' : '' });
    else el = h('input', { id: 's-' + k, maxlength: type === 'tel' ? 20 : 120, inputmode: type === 'tel' ? 'tel' : null, placeholder: extra || '' });
    el.value = S[k] || '';
    raws[k] = () => el.value.trim();
    return h('label', { class: ['area', 'big'].includes(type) || k === 'aviso' ? 'full' : '', for: 's-' + k }, label, el);
  };
  return h('form', { class: 'adm-set', id: 'p-textos', onsubmit: async (e) => {
    e.preventDefault();
    const rows = Object.keys(raws).map((k) => ({ key: k, value: raws[k]() }));
    const wa = rows.find((r) => r.key === 'whatsapp');
    wa.value = wa.value.replace(/\D/g, '');
    if (wa.value && (wa.value.length < 10 || !wa.value.startsWith('595'))) return toast('El WhatsApp va con el código de país: 595 y el número sin el 0');
    for (const r of rows) if (!r.value && ['hero_titulo', 'hero_verde', 'hero_texto', 'cta_titulo', 'cta_texto', 'redes_texto', 'dias_destacado'].includes(r.key)) r.value = DEF[r.key];
    const { error } = await sb.from('garage_settings').upsert(rows);
    if (error) return toast('No se pudo guardar');
    SETTINGS = null;
    companyFooter().catch(() => {});
    toast('Guardado: ya se ve en la web');
    viewTeam();
  } },
    h('div', { class: 'adm-set-head' }, h('h2', {}, 'Ajustes de la web'), h('p', { class: 'muted' }, 'Tocá un grupo para abrirlo. Lo que guardes se ve al instante en la web.')),
    groups.map((g) => h('details', { class: 'adm-sec', open: ADM_OPEN.has(g.t), ontoggle: (e) => (e.target.open ? ADM_OPEN.add(g.t) : ADM_OPEN.delete(g.t)) },
      h('summary', {}, h('span', {}, g.t, h('small', {}, g.d))),
      h('div', { class: 'form adm-in' }, g.f.map(field)))),
    h('div', { class: 'adm-save' }, h('button', { class: 'btn', type: 'submit' }, 'Guardar cambios'), h('a', { class: 'btn ghost', href: '#/' }, 'Ver la web')));
}
/** Panel: pedidos de "¿Cuánto vale mi moto?" */
async function valuationsBox() {
  const { data } = await sb.from('garage_valuations').select('*').order('created_at', { ascending: false }).limit(200);
  const list = data || [];
  const ST = { nuevo: 'Nuevo', respondido: 'Respondido', descartado: 'Descartado' };
  const nuevos = list.filter((x) => x.status === 'nuevo').length;
  const box = h('div', { class: 'box', id: 'p-tasar' }, h('h2', {}, `¿Cuánto vale mi moto?${nuevos ? ` (${nuevos} para responder)` : ''}`),
    h('p', { class: 'muted', style: 'margin-top:0' }, 'Pedidos que llegan desde la web. Respondé por WhatsApp con un valor estimado y marcalo como respondido.'),
    list.length ? h('div', { class: 'list' }, list.map((x) => {
      const sel = h('select', { 'aria-label': 'Estado', onchange: async () => {
        const { error } = await sb.from('garage_valuations').update({ status: sel.value }).eq('id', x.id);
        toast(error ? 'No se pudo guardar' : 'Estado guardado');
      } }, Object.entries(ST).map(([k, v]) => h('option', { value: k, selected: x.status === k }, v)));
      const wa = waNum(x.whatsapp);
      return h('div', { class: 'item', style: 'display:block' },
        h('b', {}, `${x.brand} ${x.model}${x.year ? ' ' + x.year : ''}`), h('span', { class: 'muted' }, ` · ${x.km != null ? kmTxt(x.km) : 'km sin indicar'}${x.city ? ' · ' + x.city : ''} · ${fecha(x.created_at.slice(0, 10))}`),
        h('p', { style: 'margin:6px 0' }, [x.name, x.whatsapp, x.note].filter(Boolean).join(' · ')),
        h('div', { class: 'row' }, sel,
          wa ? h('a', { class: 'btn small', href: `https://wa.me/${wa}?text=${encodeURIComponent(`Hola${x.name ? ' ' + x.name : ''}, te escribimos del Garage N+1 por el valor de tu ${x.brand} ${x.model}.`)}`, target: '_blank', rel: 'noopener' }, 'Responder por WhatsApp') : null,
          h('button', { class: 'btn small danger', type: 'button', onclick: async () => {
            if (!confirm(`¿Borrar el pedido de la ${x.brand} ${x.model}?`)) return;
            const { error } = await sb.from('garage_valuations').delete().eq('id', x.id);
            toast(error ? 'No se pudo borrar' : 'Borrado');
            if (!error) viewTeam();
          } }, 'Borrar')));
    })) : h('p', { class: 'muted' }, 'Todavía no llegaron pedidos.'));
  box.dataset.n = nuevos;
  return box;
}
/** Panel: anotados en "Avisame cuando salga" */
async function waitlistBox() {
  const { data } = await sb.from('web_waitlist').select('*').order('created_at', { ascending: false }).limit(1000);
  const list = data || [];
  const T = { app: 'App N+1', indumentaria: 'Indumentaria', restauraciones: 'Restauraciones', ranking: 'Ranking de la comunidad' };
  const row = (x) => h('div', { class: 'item wrapit' },
    h('div', { class: 'grow' }, h('b', {}, x.contact), h('span', { class: 'muted' }, `${x.name ? x.name + ' · ' : ''}${fecha(x.created_at.slice(0, 10))}${x.status === 'avisado' ? ' · ya avisado' : ''}`)),
    x.status === 'nuevo' ? h('button', { class: 'btn small ghost', type: 'button', onclick: async () => {
      const { error } = await sb.from('web_waitlist').update({ status: 'avisado' }).eq('id', x.id);
      toast(error ? 'No se pudo guardar' : 'Marcado como avisado');
      if (!error) viewTeam();
    } }, 'Marcar avisado') : null,
    h('button', { class: 'btn small danger', type: 'button', onclick: async () => {
      if (!confirm(`¿Borrar a ${x.contact} de la lista?`)) return;
      const { error } = await sb.from('web_waitlist').delete().eq('id', x.id);
      toast(error ? 'No se pudo borrar' : 'Borrado');
      if (!error) viewTeam();
    } }, 'Borrar'));
  const box = h('div', { class: 'box', id: 'p-espera' }, h('h2', {}, `Avisame cuando salga (${list.length})`),
    h('p', { class: 'muted', style: 'margin-top:0' }, 'Gente que pidió que le avisen cuando se lance algo que hoy figura como «Próximamente». Copiá los contactos para escribirles el día del lanzamiento.'),
    list.length ? Object.keys(T).filter((t) => list.some((x) => x.topic === t)).map((t) => {
      const sub = list.filter((x) => x.topic === t);
      return h('div', { style: 'margin-top:16px' },
        h('div', { class: 'row', style: 'align-items:center;justify-content:space-between;margin-bottom:8px' }, h('b', {}, `${T[t]} · ${sub.length}`),
          h('button', { class: 'btn small ghost', type: 'button', onclick: async () => {
            try { await navigator.clipboard.writeText(sub.map((x) => x.contact).join('\n')); toast('Contactos copiados'); } catch (e) { toast('No se pudo copiar'); }
          } }, 'Copiar contactos')),
        h('div', { class: 'list' }, sub.map(row)));
    }) : h('p', { class: 'muted' }, 'Todavía no se anotó nadie.'));
  box.dataset.n = list.filter((x) => x.status === 'nuevo').length;
  return box;
}
function teamBox(team) {
  const email = h('input', { type: 'email', id: 't-email', placeholder: 'correo@ejemplo.com' });
  const asAdmin = h('input', { type: 'checkbox', id: 't-admin', class: 'cb' });
  return h('div', { class: 'box', id: 'p-equipo' }, h('h2', {}, 'Equipo'),
    h('p', { class: 'muted', style: 'margin:0 0 12px' }, 'El equipo revisa y edita motos. Los administradores además borran, cambian textos y precios, y manejan el equipo. Solo ustedes pueden sumar gente.'),
    h('div', { class: 'list' }, (team || []).map((t) => h('div', { class: 'item wrapit' },
      h('div', { class: 'grow' }, h('b', {}, t.name || t.email), h('span', { class: 'muted' }, `${t.email}${t.is_admin ? ' · administrador' : ' · equipo'}`)),
      t.user_id !== ACC.session.user.id ? h('button', { class: 'btn small ghost', onclick: async () => {
        if (!confirm(t.is_admin ? `¿Quitarle el permiso de administrador a ${t.name || t.email}?` : `¿Hacer administrador a ${t.name || t.email}?`)) return;
        const { error } = await sb.rpc('garage_team_set_admin', { p_user: t.user_id, p_admin: !t.is_admin });
        if (error) toast('No se pudo cambiar'); else viewTeam();
      } }, t.is_admin ? 'Quitar admin' : 'Hacer admin') : null,
      t.user_id !== ACC.session.user.id ? h('button', { class: 'btn small danger', onclick: async () => {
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

/** Achica la foto antes de subirla (JPEG) para que cargue rápido y no ocupe espacio */
function shrink(file, max = 1600) {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      c.toBlob((b) => (b ? ok(b) : fail(new Error('foto'))), 'image/jpeg', 0.85);
    };
    img.onerror = fail;
    img.src = URL.createObjectURL(file);
  });
}

// ---------- publicaciones (novedades de N+1) ----------
const POST_CATS = { novedad: 'Novedad', evento: 'Evento', consejo: 'Consejo', comunidad: 'Comunidad' };
const POST_FIELDS = 'id,title,summary,body,cover,video_url,category,published,published_at,created_at,updated_at';
const postDate = (p) => fecha((p.published_at || p.created_at).slice(0, 10));
const postSummary = (p) => p.summary || (p.body || '').replace(/[#*|>-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
function postCard(p) {
  return h('a', { class: 'post-card', href: `#/novedades/${p.id}` },
    h('div', { class: 'post-ph' }, p.cover ? h('img', { src: p.cover, alt: '', loading: 'lazy' }) : h('img', { src: 'logo.png', alt: '', class: 'post-logo' })),
    h('div', { class: 'post-in' },
      h('span', { class: 'kicker' }, `${(POST_CATS[p.category] || 'Novedad').toUpperCase()} · ${postDate(p)}`),
      h('h3', {}, p.title),
      h('p', { class: 'muted' }, postSummary(p))));
}
async function latestPosts(n) {
  const { data } = await sb.from('garage_posts').select(POST_FIELDS).eq('published', true).order('published_at', { ascending: false }).limit(n);
  return data || [];
}
async function viewPosts() {
  setTitle('Novedades');
  const { data, error } = await sb.from('garage_posts').select(POST_FIELDS).eq('published', true).order('published_at', { ascending: false }).limit(60);
  const list = data || [];
  $main.replaceChildren(h('div', { class: 'wrap panel' },
    h('div', { class: 'sec-head' }, h('div', {}, h('span', { class: 'kicker' }, 'COMUNIDAD N+1'), h('h1', { class: 'page-title' }, 'Novedades')),
      isTeam() ? h('a', { class: 'btn small', href: '#/equipo/publicacion/nueva' }, '+ Nueva publicación') : null),
    error ? h('div', { class: 'empty' }, h('h3', {}, 'No pudimos cargar las novedades'), 'Recargá la página en un momento.')
      : list.length ? h('div', { class: 'post-grid' }, list.map(postCard))
        : h('div', { class: 'empty' }, h('h3', {}, 'Muy pronto'), 'Acá vamos a publicar novedades, eventos y consejos de N+1.')));
  window.scrollTo(0, 0);
}
async function viewPost(id) {
  const { data: p } = await sb.from('garage_posts').select(POST_FIELDS).eq('id', id).maybeSingle();
  if (!p) {
    setTitle('Novedades');
    $main.replaceChildren(h('div', { class: 'wrap panel' }, h('div', { class: 'empty' }, h('h3', {}, 'No encontramos esa publicación'), h('a', { href: '#/novedades' }, 'Ver todas las novedades'))));
    return;
  }
  setTitle(p.title);
  const vid = p.video_url ? videoInfo(p.video_url) : null;
  $main.replaceChildren(h('div', { class: 'wrap panel' },
    h('a', { class: 'back', href: '#/novedades' }, '← Todas las novedades'),
    !p.published ? h('div', { class: 'note' }, 'Borrador: esta publicación todavía no se ve en la web.') : null,
    h('article', { class: 'post' },
      h('span', { class: 'kicker' }, `${(POST_CATS[p.category] || 'Novedad').toUpperCase()} · ${postDate(p)}`),
      h('h1', { class: 'page-title' }, p.title),
      p.summary ? h('p', { class: 'post-lead' }, p.summary) : null,
      p.cover ? h('img', { class: 'post-cover', src: p.cover, alt: '' }) : null,
      h('div', { class: 'md' }, renderMd(p.body || '')),
      vid ? h('div', { class: 'post-video' },
        vid.src ? h('div', { class: 'video' + (vid.vertical ? ' vertical' : '') + (vid.net === 'Instagram' ? ' ig' : '') },
          h('iframe', { src: vid.src, title: `Video: ${p.title}`, loading: 'lazy', allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, scrolling: 'no', referrerpolicy: 'strict-origin-when-cross-origin' })) : null,
        h('a', { class: 'btn ghost', href: vid.url, target: '_blank', rel: 'noopener' }, ico(vid.icon), `Ver en ${vid.net}`)) : null,
      h('div', { class: 'row' },
        h('button', { class: 'btn ghost', type: 'button', onclick: () => sharePost(p) }, 'Compartir'),
        isTeam() ? h('a', { class: 'btn ghost', href: `#/equipo/publicacion/${p.id}` }, 'Editar') : null))));
  window.scrollTo(0, 0);
}
async function sharePost(p) {
  const url = `${location.origin}/#/novedades/${p.id}`;
  try {
    if (navigator.share) return await navigator.share({ title: p.title, text: p.title, url });
    await navigator.clipboard.writeText(url);
    toast('Enlace copiado');
  } catch { /* la persona canceló */ }
}
// ---------- Comunidad de la app: denuncias, lugares sugeridos y retos ----------
const REPORT_KIND = { user: 'Perfil', experience: 'Publicación', comment: 'Comentario', question: 'Pregunta', answer: 'Respuesta', dm: 'Mensaje privado', mod: 'Historia de moto', route: 'Ruta', place: 'Lugar', bike: 'Moto', bow: 'Moto de la semana' };
const REPORT_REASON = { spam: 'Spam', ofensivo: 'Ofensivo', acoso: 'Acoso', falso: 'Falso', peligroso: 'Peligroso', otro: 'Otro' };
const PLACE_KIND = { taller: 'Taller', concesionario: 'Concesionaria', cafe: 'Cafetería', gasolinera: 'Estación', encuentro: 'Punto de encuentro', destino: 'Destino', establecimiento: 'Local amigo' };
const CH_KIND = { km: 'Kilómetros', rides: 'Rodadas', long_ride: 'Una rodada de X km', weekend_rides: 'Rodadas de fin de semana', stamps: 'Sellos del pasaporte', events: 'Rodadas grupales', routes: 'Rutas compartidas' };
async function communityBox() {
  const [{ data: reports }, { data: places }, { data: chs }] = await Promise.all([
    sb.rpc('team_reports'),
    sb.from('places').select('id,name,kind,lat,lng,description,address,phone,created_at').eq('approved', false).order('created_at', { ascending: false }).limit(50),
    sb.from('challenges').select('id,title,kind,goal,starts_on,ends_on,sponsor,prize').order('starts_on', { ascending: false }).limit(20),
  ]);
  const reps = reports || [];
  const nuevas = reps.filter((r) => r.status === 'nueva');
  const setStatus = async (r, status) => {
    const { error } = await sb.from('user_reports').update({ status }).eq('id', r.id);
    toast(error ? 'No se pudo guardar' : status === 'revisada' ? 'Marcada como revisada' : 'Descartada');
    if (!error) viewTeam();
  };
  const removeContent = async (r) => {
    if (!confirm(`¿Borrar este contenido (${REPORT_KIND[r.target_kind]})? No se puede deshacer.`)) return;
    const { error } = await sb.rpc('team_remove_content', { p_kind: r.target_kind, p_id: r.target_id });
    toast(error ? error.message : 'Contenido borrado');
    if (!error) viewTeam();
  };
  const placeAct = async (pl, approve) => {
    const { error } = approve ? await sb.from('places').update({ approved: true }).eq('id', pl.id) : await sb.from('places').delete().eq('id', pl.id);
    toast(error ? 'No se pudo guardar' : approve ? `${pl.name} publicado en el mapa` : 'Lugar descartado');
    if (!error) viewTeam();
  };
  // Nuevo reto
  const f = {
    title: h('input', { id: 'ch-t', maxlength: 80, required: true, placeholder: 'Ej: 500 km en febrero' }),
    kind: h('select', { id: 'ch-k' }, Object.entries(CH_KIND).map(([k, v]) => h('option', { value: k }, v))),
    goal: h('input', { id: 'ch-g', type: 'number', min: 1, required: true, placeholder: '500' }),
    start: h('input', { id: 'ch-s', type: 'date', required: true }),
    end: h('input', { id: 'ch-e', type: 'date', required: true }),
    desc: h('input', { id: 'ch-d', maxlength: 400, placeholder: 'Qué hay que hacer' }),
    sponsor: h('input', { id: 'ch-sp', maxlength: 80, placeholder: 'Ej: Cafetería X (opcional)' }),
    prize: h('input', { id: 'ch-p', maxlength: 200, placeholder: 'Ej: 20% de descuento (opcional)' }),
  };
  const chForm = h('form', { class: 'form', onsubmit: async (e) => {
    e.preventDefault();
    const { error } = await sb.from('challenges').insert({ title: f.title.value.trim(), kind: f.kind.value, goal: Number(f.goal.value), starts_on: f.start.value, ends_on: f.end.value,
      description: f.desc.value.trim(), sponsor: f.sponsor.value.trim(), prize: f.prize.value.trim() });
    toast(error ? 'No se pudo crear: revisá las fechas y la meta' : 'Reto creado. Ya aparece en la app.');
    if (!error) viewTeam();
  } },
    h('label', { class: 'full', for: 'ch-t' }, 'Título', f.title),
    h('label', { for: 'ch-k' }, 'Qué se cuenta', f.kind), h('label', { for: 'ch-g' }, 'Meta', f.goal),
    h('label', { for: 'ch-s' }, 'Desde', f.start), h('label', { for: 'ch-e' }, 'Hasta', f.end),
    h('label', { class: 'full', for: 'ch-d' }, 'Descripción', f.desc),
    h('label', { for: 'ch-sp' }, 'Patrocinador', f.sponsor), h('label', { for: 'ch-p' }, 'Premio', f.prize),
    h('div', { class: 'full' }, h('button', { class: 'btn', type: 'submit' }, 'Crear reto')));

  return h('div', { class: 'box', id: 'p-com' },
    h('h2', {}, 'Comunidad de la app'),
    h('h3', {}, `Denuncias (${nuevas.length} nuevas)`),
    h('p', { class: 'muted', style: 'margin-top:0' }, 'Cada denuncia llega también como notificación. Revisá el contenido, borralo si corresponde y marcá la denuncia como revisada.'),
    reps.length ? h('div', { class: 'list' }, reps.slice(0, 40).map((r) => h('div', { class: 'item wrapit', style: r.status === 'nueva' ? '' : 'opacity:.6' },
      h('div', { class: 'grow' },
        h('b', {}, `${REPORT_KIND[r.target_kind] || r.target_kind} de ${r.target_name || '—'} · ${REPORT_REASON[r.reason] || r.reason}`),
        h('span', { class: 'muted' }, `“${r.preview}”`),
        h('span', { class: 'muted' }, `Denunció ${r.reporter || '—'} · ${fecha(r.created_at.slice(0, 10))}${r.note ? ' · ' + r.note : ''}${Number(r.total_on_user) > 1 ? ` · ${r.total_on_user} denuncias a esta persona` : ''}`)),
      r.status === 'nueva' && r.target_kind !== 'user' && r.target_kind !== 'bike' ? h('button', { class: 'btn small danger', onclick: () => removeContent(r) }, 'Borrar contenido') : null,
      r.status === 'nueva' ? h('button', { class: 'btn small ghost', onclick: () => setStatus(r, 'revisada') }, 'Revisada') : null,
      r.status === 'nueva' ? h('button', { class: 'btn small ghost', onclick: () => setStatus(r, 'descartada') }, 'Descartar') : h('span', { class: 'muted' }, r.status === 'revisada' ? 'Revisada' : 'Descartada')))) : h('p', { class: 'muted' }, 'No hay denuncias.'),
    h('h3', {}, `Lugares sugeridos (${(places || []).length})`),
    (places || []).length ? h('div', { class: 'list' }, places.map((pl) => h('div', { class: 'item wrapit' },
      h('div', { class: 'grow' }, h('b', {}, `${pl.name} · ${PLACE_KIND[pl.kind] || pl.kind}`),
        h('span', { class: 'muted' }, [pl.description, pl.address, pl.phone].filter(Boolean).join(' · ') || 'Sin detalles')),
      h('a', { class: 'btn small ghost', href: `https://www.google.com/maps?q=${pl.lat},${pl.lng}`, target: '_blank', rel: 'noopener' }, 'Ver en el mapa'),
      h('button', { class: 'btn small', onclick: () => placeAct(pl, true) }, 'Publicar'),
      h('button', { class: 'btn small ghost', onclick: () => placeAct(pl, false) }, 'Descartar')))) : h('p', { class: 'muted' }, 'No hay lugares para revisar.'),
    h('h3', {}, 'Retos del mes'),
    (chs || []).length ? h('div', { class: 'list' }, chs.map((c) => h('div', { class: 'item wrapit' },
      h('div', { class: 'grow' }, h('b', {}, c.title), h('span', { class: 'muted' }, `${CH_KIND[c.kind]}: ${Number(c.goal).toLocaleString('es-PY')} · ${fecha(c.starts_on)} al ${fecha(c.ends_on)}${c.sponsor ? ' · ' + c.sponsor : ''}${c.prize ? ' · Premio: ' + c.prize : ''}`)),
      h('button', { class: 'btn small ghost', onclick: async () => { if (!confirm(`¿Borrar el reto "${c.title}"?`)) return; const { error } = await sb.from('challenges').delete().eq('id', c.id); toast(error ? 'No se pudo borrar' : 'Reto borrado'); if (!error) viewTeam(); } }, 'Borrar')))) : null,
    h('details', {}, h('summary', {}, '+ Crear un reto'), chForm));
}

/** Asociados de la app (talleres, lavaderos, etc.): se ven en la app, sección "Asociados" */
const PARTNER_CATS = { taller: 'Taller', lavadero: 'Lavadero', repuestos: 'Repuestos', indumentaria: 'Indumentaria', gomeria: 'Gomería', concesionaria: 'Concesionaria', seguros: 'Seguros', otro: 'Otro' };
async function partnerRequestsBox() {
  const { data } = await sb.from('partner_requests').select('*').order('created_at', { ascending: false }).limit(200);
  const list = data || [];
  const ST = { nuevo: 'Nuevo', contactado: 'Contactado', cargado: 'Cargado en el mapa', descartado: 'Descartado' };
  const nuevos = list.filter((x) => x.status === 'nuevo').length;
  return h('div', { class: 'box', id: 'p-negreq' }, h('h2', {}, `Negocios que piden sumarse${nuevos ? ` (${nuevos} nuevos)` : ''}`),
    h('p', { class: 'muted', style: 'margin-top:0' }, 'Llegan desde la portada de la web. Escribiles, y cargalos en "Asociados" con su ubicación (gratis a 10 km o pago en todo el país).'),
    list.length ? h('div', { class: 'list' }, list.map((x) => {
      const sel = h('select', { 'aria-label': 'Estado', onchange: async () => {
        const { error } = await sb.from('partner_requests').update({ status: sel.value }).eq('id', x.id);
        toast(error ? 'No se pudo guardar' : 'Estado guardado');
      } }, Object.entries(ST).map(([k, v]) => h('option', { value: k, selected: x.status === k }, v)));
      const wa = String(x.whatsapp || '').replace(/\D/g, '').replace(/^0/, '595');
      return h('div', { class: 'item', style: 'display:block' },
        h('b', {}, x.business), h('span', { class: 'muted' }, ` · ${PARTNER_CATS[x.category] || x.category}${x.city ? ' · ' + x.city : ''}${x.wants_global ? ' · quiere TODO EL PAÍS' : ''} · ${fecha(x.created_at.slice(0, 10))}`),
        h('p', { style: 'margin:6px 0' }, [x.contact, x.address, x.instagram, x.note].filter(Boolean).join(' · ')),
        h('div', { class: 'row' }, sel,
          wa ? h('a', { class: 'btn small', href: `https://wa.me/${wa}?text=${encodeURIComponent(`Hola${x.contact ? ' ' + x.contact : ''}, te escribimos de N+1 por ${x.business} para sumarlo al mapa de la app.`)}`, target: '_blank', rel: 'noopener' }, 'WhatsApp') : null,
          h('button', { class: 'btn small danger', type: 'button', onclick: async () => {
            if (!confirm(`¿Borrar el pedido de "${x.business}"?`)) return;
            const { error } = await sb.from('partner_requests').delete().eq('id', x.id);
            toast(error ? 'No se pudo borrar' : 'Borrado');
            if (!error) viewTeam();
          } }, 'Borrar')));
    })) : h('p', { class: 'muted' }, 'Todavía no llegaron pedidos.'));
}
async function wantedBox() {
  const { data } = await sb.rpc('list_bike_wanted');
  const list = data || [];
  return h('div', { class: 'box', id: 'p-buscan' }, h('h2', {}, `Busco moto (${list.length} pedidos activos)`),
    h('p', { class: 'muted', style: 'margin-top:0' }, 'Lo que la comunidad quiere comprar. Si una moto del garage encaja, avisan al equipo por notificación. Borrá los pedidos que no correspondan.'),
    list.length ? h('div', { class: 'list' }, list.map((w) => h('div', { class: 'item' },
      h('div', {}, h('b', {}, `${w.brand} ${w.model || ''}`), h('span', { class: 'muted' }, ` · ${budgetTxt(w)} · ${w.name}${w.city ? ' · ' + w.city : ''} · ${daysAgo(w.created_at)}`), w.note ? h('p', { class: 'muted', style: 'margin:4px 0 0' }, w.note) : null),
      h('button', { class: 'btn small danger', type: 'button', onclick: async () => {
        if (!confirm('¿Borrar este pedido?')) return;
        const { error } = await sb.from('bike_wanted').delete().eq('id', w.id);
        toast(error ? 'No se pudo borrar' : 'Pedido borrado');
        if (!error) viewTeam();
      } }, 'Borrar')))) : h('p', { class: 'muted' }, 'Todavía no hay pedidos.'));
}
async function eventsBox() {
  const { data } = await sb.from('moto_events').select('*').order('status').order('starts_on', { nullsFirst: false }).order('created_at');
  const list = data || [];
  const pend = list.filter((x) => x.status === 'pendiente').length;
  const STATUS = { publicado: 'Publicado', proximamente: 'Próximamente', pendiente: 'Pendiente (sugerido)', rechazado: 'Rechazado / oculto' };
  const form = (x = {}) => {
    const f = (name, label, attrs = {}) => h('label', {}, label, h('input', { name, value: x[name] ?? '', ...attrs }));
    const kind = h('select', { name: 'kind' }, Object.entries(EV_KINDS).map(([k, v]) => h('option', { value: k, selected: (x.kind || 'encuentro') === k }, v)));
    const status = h('select', { name: 'status' }, Object.entries(STATUS).map(([k, v]) => h('option', { value: k, selected: (x.status || 'publicado') === k }, v)));
    const el = h('form', { class: 'form', style: 'margin-top:14px', onsubmit: async (e) => {
      e.preventDefault();
      const fd = new FormData(el);
      const v = (k) => String(fd.get(k) || '').trim() || null;
      const row = { title: v('title'), kind: kind.value, status: status.value, starts_on: v('starts_on'), ends_on: v('ends_on'), start_time: v('start_time'), when_text: v('when_text'), place: v('place'), city: v('city'), organizer: v('organizer'), url: v('url'), price_note: v('price_note'), description: v('description'), recurring: kind.value === 'n1_domingo' ? 'domingos' : null };
      if (!row.title) return toast('Poné el nombre del evento');
      if (row.start_time && !/^[0-2]\d:[0-5]\d$/.test(row.start_time)) return toast('La hora va así: 08:30');
      const btn = el.querySelector('button[type=submit]');
      busy(btn, true);
      const { error } = x.id ? await sb.from('moto_events').update(row).eq('id', x.id) : await sb.from('moto_events').insert(row);
      if (error) { console.error(error); toast('No se pudo guardar el evento'); return busy(btn, false); }
      toast(x.id ? 'Evento actualizado' : 'Evento agregado');
      viewTeam();
    } },
      f('title', 'Nombre', { required: true }), h('label', {}, 'Tipo', kind),
      h('label', {}, 'Estado', status), f('price_note', 'Precio / entrada', { placeholder: 'Ej.: Entrada Gs. 50.000' }),
      f('starts_on', 'Fecha de inicio', { type: 'date' }), f('ends_on', 'Fecha de fin (si dura más de un día)', { type: 'date' }),
      f('start_time', 'Hora', { placeholder: '08:30' }), f('when_text', 'Si no hay fecha: texto', { placeholder: 'Mayo 2027 · fecha a confirmar' }),
      f('place', 'Lugar'), f('city', 'Ciudad'), f('organizer', 'Organiza'), f('url', 'Link (Instagram, web, entradas)'),
      h('label', { class: 'full' }, 'Descripción', h('textarea', { name: 'description', rows: 3 }, x.description || '')),
      h('div', { class: 'row full' }, h('button', { class: 'btn small', type: 'submit' }, x.id ? 'Guardar cambios' : 'Agregar evento')));
    return el;
  };
  return h('div', { class: 'box', id: 'p-eventos' }, h('h2', {}, `Eventos del país (${list.length})${pend ? ` · ${pend} sugeridos por revisar` : ''}`),
    h('p', { class: 'muted', style: 'margin-top:0' }, 'Se ven en la app (Comunidad › Eventos del país) y en la portada de la web. "Evento N+1" es la tarjeta de Próximamente; "Juntada N+1" son los domingos en Petromax (poné la hora acá).'),
    list.length ? h('div', { class: 'list' }, list.map((x) => h('details', { class: 'item', style: 'display:block' },
      h('summary', {}, h('b', {}, x.title), h('span', { class: 'muted' }, ` · ${EV_KINDS[x.kind] || ''} · ${evWhen(x)} · ${STATUS[x.status] || x.status}`)),
      form(x),
      h('button', { class: 'btn small danger', type: 'button', onclick: async () => {
        if (!confirm(`¿Borrar "${x.title}"?`)) return;
        const { error } = await sb.from('moto_events').delete().eq('id', x.id);
        toast(error ? 'No se pudo borrar' : 'Evento borrado');
        if (!error) viewTeam();
      } }, 'Borrar')))) : h('p', { class: 'muted' }, 'Todavía no hay eventos.'),
    h('details', {}, h('summary', {}, '+ Agregar evento'), form()));
}
async function partnersBox() {
  const { data } = await sb.from('partners').select('*').order('sort').order('name');
  const list = data || [];
  const form = (x = {}) => {
    const f = (name, label, attrs = {}) => h('label', {}, label, h('input', { name, value: x[name] ?? '', ...attrs }));
    const cat = h('select', { name: 'category' }, Object.entries(PARTNER_CATS).map(([k, v]) => h('option', { value: k, selected: (x.category || 'taller') === k }, v)));
    const logo = h('input', { type: 'file', accept: 'image/*', 'aria-label': 'Logo' });
    const active = h('input', { type: 'checkbox', checked: x.active !== false });
    const reach = h('select', { name: 'reach' }, h('option', { value: 'cerca', selected: (x.reach || 'cerca') === 'cerca' }, 'Gratis: se ve a 10 km'), h('option', { value: 'global', selected: x.reach === 'global' }, 'Pago: todo el país'));
    const el = h('form', { class: 'form', style: 'margin-top:14px', onsubmit: async (e) => {
      e.preventDefault();
      const fd = new FormData(el);
      const v = (k) => String(fd.get(k) || '').trim() || null;
      const num = (k) => (v(k) ? Number(String(v(k)).replace(',', '.')) : null);
      const row = { name: v('name'), category: cat.value, description: v('description'), benefit: v('benefit'), address: v('address'), city: v('city'), phone: v('phone'), whatsapp: v('whatsapp'), instagram: v('instagram'), lat: num('lat'), lng: num('lng'), sort: num('sort') ?? 100, active: active.checked, reach: reach.value, global_until: v('global_until') };
      if (!row.name) return toast('Poné el nombre del asociado');
      if ((row.lat == null) !== (row.lng == null) || [row.lat, row.lng].some((n) => n != null && Number.isNaN(n))) return toast('Revisá la ubicación: latitud y longitud, las dos o ninguna');
      const btn = el.querySelector('button[type=submit]');
      busy(btn, true);
      try {
        if (logo.files[0]) {
          const path = `${ACC.session.user.id}/asociado-${Date.now()}.jpg`;
          const { error } = await sb.storage.from('garage').upload(path, await shrink(logo.files[0], 600), { contentType: 'image/jpeg' });
          if (error) throw error;
          row.logo_url = sb.storage.from('garage').getPublicUrl(path).data.publicUrl;
        }
        const { error } = x.id ? await sb.from('partners').update(row).eq('id', x.id) : await sb.from('partners').insert(row);
        if (error) throw error;
        toast(x.id ? 'Asociado actualizado' : 'Asociado agregado: ya se ve en la app');
        viewTeam();
      } catch (err) {
        console.error(err);
        toast('No se pudo guardar el asociado');
        busy(btn, false);
      }
    } },
      f('name', 'Nombre', { required: true }), h('label', {}, 'Rubro', cat),
      f('benefit', 'Beneficio para la comunidad', { placeholder: 'Ej.: 10% de descuento en service' }), f('city', 'Ciudad'),
      h('label', { class: 'full' }, 'Descripción', h('textarea', { name: 'description', rows: 2 }, x.description || '')),
      f('address', 'Dirección'), f('whatsapp', 'WhatsApp', { placeholder: '0981 123 456' }),
      f('phone', 'Teléfono'), f('instagram', 'Instagram', { placeholder: '@usuario' }),
      f('lat', 'Latitud', { inputmode: 'decimal', placeholder: '-25.2820' }), f('lng', 'Longitud', { inputmode: 'decimal', placeholder: '-57.6350' }),
      h('label', {}, 'Logo', logo), f('sort', 'Orden (menor sale primero)', { inputmode: 'numeric' }),
      h('label', {}, 'Alcance', reach), f('global_until', 'Plan pago hasta (vacío = sin vencimiento)', { type: 'date' }),
      h('label', { class: 'check full' }, active, ' Visible en la app'),
      h('div', { class: 'row full' }, h('button', { class: 'btn small', type: 'submit' }, x.id ? 'Guardar cambios' : 'Agregar asociado')));
    return el;
  };
  return h('div', { class: 'box', id: 'p-asoc' }, h('h2', {}, `Asociados (${list.length})`),
    h('p', { class: 'muted', style: 'margin-top:0' }, 'Talleres, lavaderos y comercios aliados. Aparecen en la app (Asociados y Mapa motero) con su beneficio y botones de WhatsApp, llamada y mapa. Gratis: los ven quienes están a menos de 10 km (necesita latitud y longitud). Pago: los ve todo el país.'),
    list.length ? h('div', { class: 'list' }, list.map((x) => h('details', { class: 'item', style: 'display:block' },
      h('summary', {}, h('b', {}, x.name), h('span', { class: 'muted' }, ` · ${PARTNER_CATS[x.category] || ''}${x.city ? ' · ' + x.city : ''}${x.reach === 'global' ? ' · todo el país' + (x.global_until ? ' hasta ' + fecha(x.global_until) : '') : ' · 10 km'}${x.lat == null ? ' · sin ubicación' : ''}${x.active ? '' : ' · oculto'}`)),
      form(x),
      ACC.role === 'admin' ? h('button', { class: 'btn small danger', type: 'button', onclick: async () => {
        if (!confirm(`¿Borrar a "${x.name}" de los asociados?`)) return;
        const { error } = await sb.from('partners').delete().eq('id', x.id);
        toast(error ? 'No se pudo borrar' : 'Asociado borrado');
        if (!error) viewTeam();
      } }, 'Borrar') : null))) : h('p', { class: 'muted' }, 'Todavía no hay asociados.'),
    h('details', {}, h('summary', {}, '+ Agregar asociado'), form()));
}

async function postsBox() {
  const { data } = await sb.from('garage_posts').select('id,title,category,published,published_at,updated_at').order('updated_at', { ascending: false }).limit(50);
  const list = data || [];
  return h('div', { class: 'box', id: 'p-posts' },
    h('div', { class: 'sec-head' }, h('h2', {}, `Publicaciones (${list.length})`), h('a', { class: 'btn small', href: '#/equipo/publicacion/nueva' }, '+ Nueva publicación')),
    h('p', { class: 'muted', style: 'margin-top:0' }, 'Novedades, eventos y consejos que se ven en la sección "Novedades" de la web. Quedan como borrador hasta que marques "Publicar".'),
    list.length ? h('div', { class: 'list' }, list.map((p) => h('div', { class: 'item wrapit' },
      h('div', { class: 'grow' }, h('b', {}, p.title), h('span', { class: 'muted' }, `${POST_CATS[p.category] || ''} · ${p.published ? 'Publicada el ' + postDate(p) : 'Borrador'}`)),
      h('a', { class: 'btn small ghost', href: `#/equipo/publicacion/${p.id}` }, 'Editar'),
      h('a', { class: 'btn small ghost', href: `#/novedades/${p.id}` }, 'Ver'),
      ACC.role === 'admin' ? h('button', { class: 'btn small danger', type: 'button', onclick: async () => {
        if (!confirm(`¿Borrar "${p.title}"? No se puede deshacer.`)) return;
        const { error } = await sb.from('garage_posts').delete().eq('id', p.id);
        toast(error ? 'No se pudo borrar' : 'Publicación borrada');
        if (!error) route();
      } }, 'Borrar') : null))) : h('p', { class: 'muted' }, 'Todavía no hay publicaciones.'));
}
async function viewPostEditor(id) {
  setTitle('Publicación');
  if (!ACC.session) return loginForm(location.hash);
  if (!isTeam()) return (location.hash = '#/novedades');
  let p = { title: '', summary: '', body: '', cover: null, video_url: '', category: 'novedad', published: false };
  if (id !== 'nueva') {
    const { data } = await sb.from('garage_posts').select(POST_FIELDS).eq('id', id).maybeSingle();
    if (!data) return toast('No se encontró la publicación'), (location.hash = '#/equipo');
    p = data;
  }
  let cover = p.cover;
  const f = {
    title: h('input', { id: 'po-title', required: true, maxlength: 140, value: p.title, placeholder: 'Ej.: Rodada de fin de año a San Bernardino' }),
    cat: h('select', { id: 'po-cat' }, Object.entries(POST_CATS).map(([k, v]) => h('option', { value: k, selected: p.category === k }, v))),
    summary: h('input', { id: 'po-sum', maxlength: 300, value: p.summary || '', placeholder: 'Una línea que resume la publicación (opcional)' }),
    body: h('textarea', { id: 'po-body', rows: 14, maxlength: 20000, placeholder: 'Escribí el texto. Para un subtítulo empezá la línea con ## y para una lista con -. Para negrita: **así**.' }),
    video: h('input', { id: 'po-video', type: 'url', maxlength: 300, value: p.video_url || '', placeholder: 'Enlace de Instagram, YouTube o TikTok (opcional)' }),
    pub: h('input', { id: 'po-pub', type: 'checkbox', class: 'cb', checked: !!p.published }),
    file: h('input', { id: 'po-file', type: 'file', accept: 'image/jpeg,image/png,image/webp', class: 'vh' }),
  };
  f.body.value = p.body || '';
  const coverBox = h('div', { class: 'post-cover-edit' });
  const drawCover = () => coverBox.replaceChildren(
    cover ? h('img', { src: cover, alt: 'Portada' }) : h('span', { class: 'muted' }, 'Sin foto de portada'),
    h('div', { class: 'row' },
      h('label', { class: 'btn small ghost', for: 'po-file' }, cover ? 'Cambiar foto' : 'Subir foto de portada'),
      cover ? h('button', { class: 'btn small ghost', type: 'button', onclick: () => { cover = null; drawCover(); } }, 'Quitar') : null));
  drawCover();
  f.file.addEventListener('change', async () => {
    const file = f.file.files[0];
    f.file.value = '';
    if (!file) return;
    toast('Subiendo foto…');
    try {
      const blob = await shrink(file, 1800);
      const path = `posts/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const { error } = await sb.storage.from('garage').upload(path, blob, { contentType: 'image/jpeg' });
      if (error) throw error;
      cover = sb.storage.from('garage').getPublicUrl(path).data.publicUrl;
      drawCover();
    } catch { toast('La foto no se pudo subir'); }
  });
  const save = h('button', { class: 'btn', type: 'submit' }, 'Guardar');
  const form = h('form', { class: 'box form', onsubmit: async (e) => {
    e.preventDefault();
    const video = f.video.value.trim();
    if (video && !videoInfo(video)) return toast('El video tiene que ser un enlace de Instagram, YouTube o TikTok');
    const row = { title: f.title.value.trim(), category: f.cat.value, summary: f.summary.value.trim() || null, body: f.body.value.trim(), video_url: video || null, cover, published: f.pub.checked };
    busy(save, true);
    const q = id === 'nueva' ? sb.from('garage_posts').insert(row).select('id').single() : sb.from('garage_posts').update(row).eq('id', id).select('id').single();
    const { data, error } = await q;
    busy(save, false);
    if (error) return toast('No se pudo guardar. Revisá el título (mínimo 3 letras).');
    toast(row.published ? 'Publicación guardada y visible en la web' : 'Borrador guardado');
    location.hash = `#/novedades/${data.id}`;
  } },
    h('label', { class: 'full', for: 'po-title' }, 'Título', f.title),
    h('label', { for: 'po-cat' }, 'Tipo', f.cat),
    h('label', { for: 'po-video' }, 'Video (opcional)', f.video),
    h('label', { class: 'full', for: 'po-sum' }, 'Resumen', f.summary),
    h('div', { class: 'full' }, h('span', { class: 'lbl' }, 'Foto de portada'), coverBox, f.file),
    h('label', { class: 'full', for: 'po-body' }, 'Texto', f.body),
    h('label', { class: 'full check', for: 'po-pub' }, f.pub, h('span', {}, 'Publicar: que se vea en la web ahora')),
    h('p', { class: 'muted full', style: 'margin:0' }, 'Antes de publicar: usá solo fotos propias o con permiso, no muestres patentes ni caras sin autorización, y no prometas precios o fechas que no estén confirmados.'),
    h('div', { class: 'row full' }, save, h('a', { class: 'btn ghost', href: '#/equipo' }, 'Volver al panel')));
  $main.replaceChildren(h('div', { class: 'wrap panel' },
    h('a', { class: 'back', href: '#/equipo' }, '← Panel'),
    h('h1', { class: 'page-title' }, id === 'nueva' ? 'Nueva publicación' : 'Editar publicación'),
    form));
  window.scrollTo(0, 0);
}

// ---------- rutas ----------
async function viewNewPassword() {
  setTitle('Nueva contraseña');
  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    RECOVERY = false;
    $main.replaceChildren(h('div', { class: 'wrap panel' }, h('div', { class: 'box', style: 'max-width:480px;margin:0 auto' },
      h('h2', {}, 'El enlace venció'),
      h('p', {}, 'El enlace para cambiar la contraseña ya se usó o venció. Pedí uno nuevo desde "¿Olvidaste tu contraseña?" en la app o acá en la web.'),
      h('a', { class: 'btn', href: '#/entrar' }, 'Ir a entrar'))));
    history.replaceState(null, '', location.pathname + '#/');
    return;
  }
  const p1 = h('input', { type: 'password', required: true, minlength: 6, autocomplete: 'new-password', id: 'np1' });
  const p2 = h('input', { type: 'password', required: true, minlength: 6, autocomplete: 'new-password', id: 'np2' });
  const err = h('p', { class: 'err full', role: 'alert' });
  const btn = h('button', { class: 'btn', type: 'submit' }, 'Guardar contraseña');
  const form = h('form', { class: 'box form', style: 'max-width:480px;margin:0 auto;width:100%', onsubmit: async (e) => {
    e.preventDefault();
    err.textContent = '';
    if (p1.value.length < 6) return (err.textContent = 'Tiene que tener al menos 6 caracteres.');
    if (p1.value !== p2.value) return (err.textContent = 'Las dos contraseñas no coinciden.');
    busy(btn, true);
    const { error } = await sb.auth.updateUser({ password: p1.value });
    busy(btn, false);
    if (error) return (err.textContent = /different|same/i.test(error.message) ? 'Tiene que ser distinta a la anterior.' : 'No se pudo guardar. Pedí un enlace nuevo y probá otra vez.');
    RECOVERY = false;
    history.replaceState(null, '', location.pathname + '#/');
    await loadAccount();
    $main.replaceChildren(h('div', { class: 'wrap panel' }, h('div', { class: 'box', style: 'max-width:480px;margin:0 auto' },
      h('h2', {}, '¡Listo! Contraseña cambiada'),
      h('p', {}, 'Ya podés entrar en la app N+1 y en la web con tu contraseña nueva.'),
      h('a', { class: 'btn', href: '#/' }, 'Ir al inicio'))));
  } },
    h('h2', { class: 'full' }, 'Elegí tu contraseña nueva'),
    h('p', { class: 'muted full', style: 'margin:0' }, `Cuenta: ${session.user.email}`),
    h('label', { class: 'full', for: 'np1' }, 'Contraseña nueva', p1),
    h('label', { class: 'full', for: 'np2' }, 'Repetila', p2),
    err, h('div', { class: 'full' }, btn));
  $main.replaceChildren(h('div', { class: 'wrap panel' }, form));
  window.scrollTo(0, 0);
}

async function route() {
  if (RECOVERY) return viewNewPassword();
  const hash = location.hash || '#/';
  const [path, anchor] = hash.slice(1).split('#');
  const p = path.split('/').filter(Boolean);
  try {
    if (p[0] === 'moto' && p[1]) await viewBike(p[1]);
    else if (p[0] === 'equipo' && p[1] === 'moto' && p[2]) await viewEditor(p[2], 'team');
    else if (p[0] === 'equipo' && p[1] === 'vendedor' && p[2]) await viewSellerReview(p[2]);
    else if (p[0] === 'equipo' && p[1] === 'publicacion' && p[2]) await viewPostEditor(p[2]);
    else if (p[0] === 'novedades' && p[1]) await viewPost(p[1]);
    else if (p[0] === 'novedades') await viewPosts();
    else if (p[0] === 'vendedor') await viewVerify();
    else if (p[0] === 'registro-vender') ACC.session ? (location.hash = '#/vendedor') : loginForm('#/vendedor', 'Creá tu cuenta para vender tu moto con N+1. Vas a necesitar tu cédula a mano. Si ya usás la app N+1, tocá "Entrar" y usá esa misma cuenta.', 'signup');
    else if (p[0] === 'registro') ACC.session ? (location.hash = '#/') : loginForm('#/', '', 'signup');
    else if (p[0] === 'equipo') await viewTeam();
    else if (p[0] === 'mis-motos' && p[1]) await viewEditor(p[1], 'seller');
    else if (p[0] === 'mis-motos') await viewMyBikes();
    else if (p[0] === 'vender') await viewSell();
    else if (p[0] === 'contrato-pro') await viewProContract();
    else if (p[0] === 'contrato' && p[1]) await viewContract(p[1]);
    else if (p[0] === 'concesionaria' && p[1]) await viewDealer(p[1]);
    else if (p[0] === 'entrar-vender') ACC.session ? (location.hash = '#/mis-motos/nueva') : loginForm('#/vendedor', '¿Ya usás la app N+1? Entrá con el mismo correo y contraseña. Después te pedimos tus datos de vendedor y la verificación de identidad. ¿No tenés cuenta? Tocá "Crear cuenta".');
    else if (p[0] === 'entrar') ACC.session ? (location.hash = '#/') : loginForm('#/');
    else if (p[0] === 'favoritas') await viewFavs();
    else if (p[0] === 'busco') await viewWanted();
    else if (p[0] === 'legal') await viewLegal(p[1] || 'terminos');
    else if (p[0] === 'eliminar-cuenta') await viewDeleteAccount();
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
companyFooter().catch(() => {});
