/* Trae una foto de una unidad para armar la imagen para redes en el CRM.
   Las fotos de Google Drive no se pueden dibujar directo en el navegador (bloqueo de origen cruzado), así que pasan por acá.
   - Solo con sesión iniciada en CostichCRM (se verifica el token con Supabase).
   - Solo hosts de fotos conocidos (Storage del CRM y Google Drive/Fotos), solo imágenes y hasta 10 MB: no es un proxy abierto. */
const SUPABASE_URL = 'https://lvfcgfumjohlrqwcyuxp.supabase.co';
const SUPABASE_KEY = 'sb_publishable_IpaCrf4TsETUdlPeHDMGAg_1RJvSSpj';
const MAX = 10 * 1024 * 1024;
const HOSTS = [/^lvfcgfumjohlrqwcyuxp\.supabase\.co$/, /^lh\d\.googleusercontent\.com$/, /^drive\.google\.com$/, /^drive\.usercontent\.google\.com$/, /^[\w-]+\.googleusercontent\.com$/];
const permitido = u => { try { const x = new URL(u); return x.protocol === 'https:' && HOSTS.some(r => r.test(x.hostname)); } catch (e) { return false; } };

async function conTiempo(url, opciones = {}, ms = 8000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, Object.assign({}, opciones, { signal: c.signal })); } finally { clearTimeout(t); }
}
const error = (res, codigo, msg) => { res.statusCode = codigo; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify({ error: msg })); };

async function handler(req, res) {
  if (req.method !== 'GET') return error(res, 405, 'Método no permitido');
  const auth = String(req.headers.authorization || '');
  if (!/^Bearer [\w.-]{20,}$/.test(auth)) return error(res, 401, 'Sesión requerida');
  try {
    const u = await conTiempo(SUPABASE_URL + '/auth/v1/user', { headers: { apikey: SUPABASE_KEY, Authorization: auth } }, 4000);
    if (!u.ok) return error(res, 401, 'Sesión inválida');
  } catch (e) { return error(res, 502, 'No se pudo verificar la sesión'); }
  const url = new URL(req.url, 'http://x').searchParams.get('url') || '';
  if (!permitido(url)) return error(res, 400, 'Origen de foto no permitido');
  let actual = url, r;
  try {
    for (let saltos = 0; saltos < 4; saltos++) { // redirecciones a mano, para validar cada destino
      r = await conTiempo(actual, { redirect: 'manual', headers: { Accept: 'image/*' } });
      if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { actual = new URL(r.headers.get('location'), actual).toString(); if (!permitido(actual)) return error(res, 400, 'Redirección no permitida'); continue; }
      break;
    }
  } catch (e) { return error(res, 504, 'La foto tardó demasiado'); }
  if (!r || !r.ok) return error(res, 502, 'El origen respondió ' + (r ? r.status : 'sin respuesta'));
  const tipo = String(r.headers.get('content-type') || '').split(';')[0];
  if (!/^image\/(jpeg|png|webp|gif|avif|heic|heif)$/.test(tipo)) return error(res, 415, 'No es una imagen (¿la foto está compartida públicamente?)');
  if (Number(r.headers.get('content-length')) > MAX) return error(res, 413, 'La foto pesa demasiado');
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > MAX) return error(res, 413, 'La foto pesa demasiado');
  res.statusCode = 200; res.setHeader('Content-Type', tipo); res.setHeader('Cache-Control', 'private, max-age=3600'); res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(buf);
}
module.exports = handler;
module.exports.permitido = permitido;
