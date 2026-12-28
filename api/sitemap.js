/* /sitemap.xml: páginas de la web pública + una entrada por unidad publicada (web_catalogo).
   Las vendidas no se incluyen. Si el catálogo no responde se devuelve 503: Google conserva el sitemap anterior y reintenta. */
'use strict';
const SUPABASE_URL = 'https://lvfcgfumjohlrqwcyuxp.supabase.co';
const SUPABASE_KEY = 'sb_publishable_IpaCrf4TsETUdlPeHDMGAg_1RJvSSpj'; // clave pública (la misma que usa la web)
const WEB = 'https://costichcrm.vercel.app/web/';
const PAGINAS = ['', '?p=financiacion', '?p=nosotros', '?p=testimonios'];

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function armar(unidades) {
  const filas = PAGINAS.map(p => '  <url><loc>' + esc(WEB + p) + '</loc></url>');
  for (const v of unidades) {
    if (!v.slug || v.estado === 'Vendido') continue;
    const fecha = /^\d{4}-\d{2}-\d{2}/.exec(v.actualizado || '');
    filas.push('  <url><loc>' + esc(WEB + '?unidad=' + encodeURIComponent(v.slug)) + '</loc>' + (fecha ? '<lastmod>' + fecha[0] + '</lastmod>' : '') + '</url>');
  }
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + filas.join('\n') + '\n</urlset>\n';
}

async function handler(req, res) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/rpc/web_catalogo', { method: 'POST', signal: ctl.signal,
      headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY, 'Content-Type': 'application/json' }, body: '{}' });
    const lista = r.ok ? await r.json() : null;
    if (!Array.isArray(lista)) throw new Error('catálogo no disponible');
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=600, stale-while-revalidate=3600');
    res.end(armar(lista));
  } catch (e) {
    res.statusCode = 503; res.setHeader('Retry-After', '600'); res.setHeader('Cache-Control', 'no-store'); res.end('Sitemap no disponible por el momento');
  } finally { clearTimeout(t); }
}
module.exports = handler;
module.exports.armar = armar;
