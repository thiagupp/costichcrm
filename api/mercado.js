/* Comparables de MercadoLibre para el tasador de permutas.
   - Solo responde a usuarios con sesión iniciada en CostichCRM (se verifica el token con Supabase).
   - Las credenciales de MercadoLibre quedan en el servidor (variables ML_CLIENT_ID y ML_CLIENT_SECRET en Vercel).
   - Sin credenciales responde { disponible: false } y el CRM ofrece la búsqueda manual.
   - Devuelve solo precio, año, kilometraje, título y enlace de avisos públicos: no se envían datos de clientes. */
const SUPABASE_URL = 'https://lvfcgfumjohlrqwcyuxp.supabase.co';
const SUPABASE_KEY = 'sb_publishable_IpaCrf4TsETUdlPeHDMGAg_1RJvSSpj';
const CATEGORIA_AUTOS = 'MLA1744';
let tokenML = null; // { valor, vence }

const responder = (res, codigo, cuerpo) => { res.statusCode = codigo; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(cuerpo)); };

async function conTiempo(url, opciones = {}, ms = 6000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, Object.assign({}, opciones, { signal: c.signal })); } finally { clearTimeout(t); }
}

async function usuarioValido(req) {
  const auth = String(req.headers.authorization || '');
  if (!/^Bearer [\w.-]{20,}$/.test(auth)) return false;
  const r = await conTiempo(SUPABASE_URL + '/auth/v1/user', { headers: { apikey: SUPABASE_KEY, Authorization: auth } }, 4000);
  return r.ok;
}

async function token() {
  if (tokenML && tokenML.vence > Date.now() + 60e3) return tokenML.valor;
  const r = await conTiempo('https://api.mercadolibre.com/oauth/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: process.env.ML_CLIENT_ID, client_secret: process.env.ML_CLIENT_SECRET }).toString(),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error('MercadoLibre rechazó las credenciales (' + r.status + ')');
  tokenML = { valor: j.access_token, vence: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
  return tokenML.valor;
}

const atributo = (item, id) => { const a = (item.attributes || []).find(x => x.id === id); return a ? (a.value_struct && a.value_struct.number != null ? a.value_struct.number : a.value_name) : null; };
const numero = v => { const n = parseInt(String(v == null ? '' : v).replace(/[^\d]/g, ''), 10); return Number.isFinite(n) ? n : null; };

function normalizar(item) {
  return {
    precio: item.price, moneda: item.currency_id === 'USD' ? 'USD' : 'ARS',
    anio: numero(atributo(item, 'VEHICLE_YEAR')), kilometraje: numero(atributo(item, 'KILOMETERS')),
    titulo: String(item.title || '').slice(0, 140), url: item.permalink, ubicacion: item.location && item.location.state ? item.location.state.name : (item.address && item.address.state_name) || null,
    fuente: 'MercadoLibre', tipo: 'publicado',
  };
}

async function handler(req, res) {
  try {
    if (!(await usuarioValido(req))) return responder(res, 401, { error: 'Iniciá sesión en CostichCRM' });
    if (!process.env.ML_CLIENT_ID || !process.env.ML_CLIENT_SECRET) return responder(res, 200, { disponible: false });
    const u = new URL(req.url, 'http://x');
    const q = String(u.searchParams.get('q') || '').replace(/[^\p{L}\p{N} .-]/gu, ' ').trim().slice(0, 80);
    if (q.length < 3) return responder(res, 400, { error: 'Indicá marca y modelo' });
    const anio = numero(u.searchParams.get('anio'));
    const params = new URLSearchParams({ category: CATEGORIA_AUTOS, q, limit: '50' });
    if (anio && anio > 1950 && anio < 2100) params.set('VEHICLE_YEAR', (anio - 1) + '-' + (anio + 1));
    const r = await conTiempo('https://api.mercadolibre.com/sites/MLA/search?' + params, { headers: { Authorization: 'Bearer ' + (await token()), Accept: 'application/json' } }, 8000);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return responder(res, 502, { disponible: true, error: 'MercadoLibre no respondió la búsqueda (' + r.status + ')' });
    const items = (j.results || []).map(normalizar).filter(x => x.precio > 0);
    return responder(res, 200, { disponible: true, total: j.paging ? j.paging.total : items.length, items });
  } catch (e) {
    return responder(res, 502, { disponible: true, error: e.name === 'AbortError' ? 'MercadoLibre tardó demasiado' : e.message });
  }
}

module.exports = handler;
module.exports.normalizar = normalizar;
