/* Vista previa al compartir una unidad (WhatsApp, Facebook, Instagram, X).
   Esos servicios no ejecutan JavaScript: leen las etiquetas <meta> del HTML. Esta función
   sirve la misma web pública (/web/index.html) pero con título, descripción, foto y enlace
   de la unidad pedida en ?unidad=slug, tomados de web_catalogo() (solo datos aprobados para la web).
   Si algo falla, devuelve la página tal cual: la web nunca deja de abrir por esto. */
'use strict';
const fs = require('fs');
const path = require('path');

const SUPABASE_URL = 'https://lvfcgfumjohlrqwcyuxp.supabase.co';
const SUPABASE_KEY = 'sb_publishable_IpaCrf4TsETUdlPeHDMGAg_1RJvSSpj'; // clave pública (la misma que usa la web)
const SITIO = 'Costich Automotores';

let plantilla = null;
function leerPlantilla() {
  if (plantilla === null) plantilla = fs.readFileSync(path.join(process.cwd(), 'web', 'index.html'), 'utf8');
  return plantilla;
}

const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cap = s => s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
const SIGLAS = ['BMW', 'VW', 'DS', 'BYD', 'JAC', 'GWM', 'MG', 'RAM', 'JMC', 'DFSK', 'BAIC', 'KTM', 'GMC'];
const nombre = x => (SIGLAS.includes(x.toUpperCase()) ? x.toUpperCase() : x.length <= 4 && /\d/.test(x) ? x.toUpperCase() : cap(x));
const miles = n => Math.round(Number(n)).toLocaleString('es-AR');

function precio(v) {
  if (v.estado === 'Vendido') return 'Vendido';
  if (v.precio == null) return 'Consultar precio';
  return (v.moneda === 'USD' ? 'US$ ' : '$ ') + miles(v.precio);
}

function datos(v, origen) {
  const modelo = [v.marca, v.modelo].filter(Boolean).map(nombre).join(' ');
  const titulo = [modelo, v.version, v.anio].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  const partes = [v.anio, v.kilometraje != null ? miles(v.kilometraje) + ' km' : null, v.combustible, v.transmision].filter(Boolean);
  const estado = v.estado === 'Reservado' ? 'Reservado. ' : v.estado === 'Vendido' ? 'Vendido. ' : '';
  let foto = Array.isArray(v.fotos) && v.fotos[0] ? String(v.fotos[0]) : '/web/img/compartir.jpg';
  if (!/^https?:\/\//i.test(foto)) foto = origen + (foto.startsWith('/') ? '' : '/') + foto;
  return {
    titulo: titulo + ' — ' + precio(v),
    descripcion: estado + partes.join(' · ') + '. Financiación y permutas en ' + SITIO + ', Puerto San Julián.',
    foto,
    alt: titulo,
    url: origen + '/web/?unidad=' + encodeURIComponent(v.slug)
  };
}

function ponerMeta(html, atributo, clave, valor) {
  const re = new RegExp('<meta\\s+' + atributo + '="' + clave.replace(/[:.]/g, '\\$&') + '"\\s+content="[^"]*"\\s*/?>', 'i');
  const tag = '<meta ' + atributo + '="' + clave + '" content="' + esc(valor) + '">';
  return re.test(html) ? html.replace(re, tag) : html.replace('</head>', tag + '\n</head>');
}

function armar(html, d) {
  html = html.replace(/<title>[\s\S]*?<\/title>/i, '<title>' + esc(d.titulo + ' | ' + SITIO) + '</title>');
  html = ponerMeta(html, 'name', 'description', d.descripcion);
  html = ponerMeta(html, 'property', 'og:type', 'product');
  html = ponerMeta(html, 'property', 'og:title', d.titulo);
  html = ponerMeta(html, 'property', 'og:description', d.descripcion);
  html = ponerMeta(html, 'property', 'og:image', d.foto);
  html = ponerMeta(html, 'property', 'og:image:alt', d.alt);
  html = ponerMeta(html, 'property', 'og:url', d.url);
  html = ponerMeta(html, 'name', 'twitter:card', 'summary_large_image');
  html = ponerMeta(html, 'name', 'twitter:title', d.titulo);
  html = ponerMeta(html, 'name', 'twitter:description', d.descripcion);
  html = ponerMeta(html, 'name', 'twitter:image', d.foto);
  // Las medidas de la imagen por defecto ya no aplican a la foto de la unidad
  html = html.replace(/<meta\s+property="og:image:(width|height)"[^>]*>\s*/gi, '');
  return html;
}

async function buscar(slug) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 2500);
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/rpc/web_catalogo', {
      method: 'POST', signal: ctl.signal,
      headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: '{}'
    });
    if (!r.ok) return null;
    const lista = await r.json();
    return Array.isArray(lista) ? lista.find(v => v.slug === slug) || null : null;
  } finally { clearTimeout(t); }
}

async function handler(req, res) {
  let html = '';
  try { html = leerPlantilla(); } catch (e) { res.statusCode = 302; res.setHeader('Location', '/web/'); return res.end(); }
  try {
    const url = new URL(req.url, 'http://x');
    const slug = (url.searchParams.get('unidad') || '').trim();
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'costichcrm.vercel.app';
    const origen = 'https://' + String(host).split(',')[0].trim();
    if (/^[a-z0-9-]{1,140}$/.test(slug)) {
      const v = await buscar(slug);
      if (v) html = armar(html, datos(v, origen));
    }
  } catch (e) { /* se sirve la página sin personalizar */ }
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
  res.end(html);
}

module.exports = handler;
module.exports.armar = armar;
module.exports.datos = datos;
