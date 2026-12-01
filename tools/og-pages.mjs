// Genera una página por moto en /m/ID/ con la vista previa (foto, nombre y precio) que muestran WhatsApp y Facebook.
// La corre GitHub Actions cada 30 minutos (ver .github/workflows/og-pages.yml).
import { mkdirSync, rmSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
const URL = 'https://mbzmrmpkrodlpebngvte.supabase.co';
const KEY = 'sb_publishable_QEJFfsL8ZgMCZ2q_x9Gb-g_ZrNOJZNQ';
const SITE = 'https://nmasuno.github.io';
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const gs = (n) => (n ? 'Gs. ' + Number(n).toLocaleString('es-PY') : 'Consultar precio');
const res = await fetch(`${URL}/rest/v1/garage_bikes?select=id,brand,model,year,km,price_gs,price_usd,photos,status,description&status=in.(venta,reservada,vendida)`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
if (!res.ok) throw new Error('No se pudo leer Supabase: ' + res.status);
const bikes = await res.json();
const keep = new Set();
for (const b of bikes) {
  keep.add(b.id);
  const name = `${b.brand} ${b.model}${b.year ? ' ' + b.year : ''}`;
  const price = b.price_usd ? `USD ${Number(b.price_usd).toLocaleString('es-PY')}` : gs(b.price_gs);
  const title = b.status === 'vendida' ? `${name} · Vendida en el Garage N+1` : `${name} · ${price}`;
  const desc = [b.km != null ? Number(b.km).toLocaleString('es-PY') + ' km' : null, 'Historia y documentación verificada por N+1', 'Garage N+1 · Paraguay'].filter(Boolean).join(' · ');
  const first = (b.photos || [])[0];
  const photo = first ? (first.startsWith('http') ? first : `${SITE}/${first.replace(/^\//, '')}`) : `${SITE}/og.png`;
  const target = `/#/moto/${b.id}`;
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="product"><meta property="og:site_name" content="Garage N+1">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(photo)}"><meta property="og:url" content="${SITE}/m/${b.id}/">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url=${target}"><link rel="canonical" href="${SITE}${target}">
</head><body style="background:#0b0b0b;color:#f2f2f2;font-family:sans-serif;text-align:center;padding:40px">
<p>Abriendo ${esc(name)}…</p><p><a style="color:#3DFB05" href="${target}">Ver la moto en el Garage N+1</a></p>
<script>location.replace(${JSON.stringify(target)})</script></body></html>`;
  mkdirSync(`m/${b.id}`, { recursive: true });
  writeFileSync(`m/${b.id}/index.html`, html);
}
if (existsSync('m')) for (const d of readdirSync('m')) if (!keep.has(d)) rmSync(`m/${d}`, { recursive: true, force: true });
console.log(`Páginas para compartir: ${bikes.length}`);
