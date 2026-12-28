/* Publica una unidad en Facebook e Instagram con la API oficial de Meta.
   - Solo con sesión de un integrante del equipo; todo se lee y se escribe con SU permiso (RLS), sin clave de servicio.
   - Solo si el administrador activó la publicación automática (parametros.redes.activo) y la unidad está disponible y en la web.
   - El texto se arma acá con datos públicos de la base: no se acepta texto del navegador.
   - Con accion "estado" edita el texto del post de Facebook que ya salió, para avisar que la unidad se vendió. Instagram no permite editar textos por API.
   - Cada canal se "toma" con un cambio de estado atómico: dos toques o dos personas no publican dos veces.
   - Con accion "libre" publica o programa un post libre (tabla posts_libres). El texto sale de la base y solo el administrador puede aprobarlo (RLS).
     Facebook lo guarda programado y lo publica solo; Instagram no permite programar por API: queda pendiente para confirmarlo a la hora elegida.
   Variable de entorno en Vercel: META_PAGE_TOKEN (token de un usuario del sistema de Meta Business, o de la página). Nunca sale del servidor. */
const L = require('../js/costich-logic.js');
const SUPABASE_URL = 'https://lvfcgfumjohlrqwcyuxp.supabase.co';
const SUPABASE_KEY = 'sb_publishable_IpaCrf4TsETUdlPeHDMGAg_1RJvSSpj';
const FOTOS = SUPABASE_URL + '/storage/v1/object/public/costich-vehicle-photos/';
const GRAPH = 'https://graph.facebook.com/' + (process.env.META_API_VERSION || 'v27.0') + '/';
const PAGINA = process.env.META_PAGE_ID || '401399836390692'; // página de Facebook de Costich Automotores: nunca se publica en otra
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const esperar = ms => new Promise(r => setTimeout(r, ms));
const responder = (res, codigo, obj) => { res.statusCode = codigo; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(obj)); };
const fotoValida = u => typeof u === 'string' && u.startsWith(FOTOS) && !u.includes('..') && /\.jpe?g$/i.test(u);

async function pedir(url, opciones = {}, ms = 20000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, Object.assign({}, opciones, { signal: c.signal })); } finally { clearTimeout(t); }
}
const conToken = token => async function graph(ruta, params, metodo = 'POST') {
  const headers = { Authorization: 'Bearer ' + token };
  let url = GRAPH + ruta, body;
  if (metodo === 'GET') url += '?' + new URLSearchParams(params || {}); else { headers['Content-Type'] = 'application/json'; body = JSON.stringify(params || {}); }
  const r = await pedir(url, { method: metodo, headers, body });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) { const e = new Error('Meta: ' + ((j.error && (j.error.error_user_msg || j.error.message)) || 'respondió ' + r.status)); e.rechazado = r.status < 500; throw e; }
  return j;
};
// La última llamada es la que publica: si se corta sin respuesta, el post puede haber salido igual.
async function publicarFinal(graph, ruta, params) {
  try { return await graph(ruta, params); }
  catch (e) { if (!e.rechazado) { const x = new Error('Meta no confirmó la publicación. Mirá si salió antes de reintentar.'); x.dudoso = true; throw x; } throw e; }
}
async function facebook(cuenta, texto, fotos, cuando) {
  const { graph } = cuenta;
  const ids = await Promise.all(fotos.map(url => graph(cuenta.id + '/photos', Object.assign({ url, published: false }, cuando ? { temporary: true } : {}))));
  const p = await publicarFinal(graph, cuenta.id + '/feed', Object.assign({ message: texto },
    ids.length ? { attached_media: ids.map(x => ({ media_fbid: x.id })) } : {},
    cuando ? { published: false, scheduled_publish_time: Math.floor(cuando / 1000) } : {}));
  return { id: p.id, url: 'https://www.facebook.com/' + p.id };
}
async function listo(graph, id) {
  for (let i = 0; i < 15; i++) {
    const { status_code: s } = await graph(id, { fields: 'status_code' }, 'GET');
    if (s === 'FINISHED') return;
    if (s === 'ERROR' || s === 'EXPIRED') throw new Error('Instagram no pudo procesar las fotos.');
    await esperar(2000);
  }
  throw new Error('Instagram tardó demasiado en procesar las fotos. Reintentá en unos minutos.');
}
async function instagram(cuenta, texto, fotos) {
  const { graph } = cuenta;
  const ig = cuenta.instagram && cuenta.instagram.id;
  if (!ig) throw new Error('La página de Facebook no tiene una cuenta profesional de Instagram vinculada.');
  let cont;
  if (fotos.length === 1) cont = await graph(ig + '/media', { image_url: fotos[0], caption: texto });
  else {
    const hijos = await Promise.all(fotos.map(image_url => graph(ig + '/media', { image_url, is_carousel_item: true })));
    await Promise.all(hijos.map(x => listo(graph, x.id)));
    cont = await graph(ig + '/media', { media_type: 'CAROUSEL', children: hijos.map(x => x.id).join(','), caption: texto });
  }
  await listo(graph, cont.id);
  const p = await publicarFinal(graph, ig + '/media_publish', { creation_id: cont.id });
  const { permalink } = await graph(p.id, { fields: 'permalink' }, 'GET').catch(() => ({}));
  return { id: p.id, url: permalink || null };
}
const PUBLICAR = { facebook, instagram };
async function cuentaMeta() {
  const token = process.env.META_PAGE_TOKEN.trim(), campos = 'id,name,instagram_business_account{id,username}', graph = conToken(token);
  // Token de usuario del sistema: con él se pide el de la página. Si no lista páginas, el token ya es el de la página.
  const lista = await graph('me/accounts', { fields: campos + ',access_token', limit: 100 }, 'GET').catch(() => null);
  const pag = lista && lista.data && lista.data.length ? lista.data.find(p => p.id === PAGINA) : await graph('me', { fields: campos }, 'GET');
  if (!pag || pag.id !== PAGINA) throw new Error('El token no tiene acceso a la página de Facebook de Costich Automotores');
  return { id: pag.id, nombre: pag.name, instagram: pag.instagram_business_account || null, graph: pag.access_token ? conToken(pag.access_token) : graph };
}

const MINUTO = 60000;
async function postLibre(cuerpo, rest, res) {
  const id = cuerpo.post_id, cancelar = cuerpo.accion === 'libre_cancelar';
  if (!UUID.test(String(id || ''))) return responder(res, 400, { error: 'Post inválido' });
  const [p] = await rest('posts_libres?id=eq.' + id + '&select=*');
  if (!p) return responder(res, 404, { error: 'El post ya no existe' });
  if (p.updated_at !== cuerpo.version) return responder(res, 409, { error: 'El post cambió desde que lo abriste. Revisalo de nuevo antes de aprobar.' });
  const fecha = p.programado_para ? Date.parse(p.programado_para) : 0, futuro = fecha > Date.now(), resultados = Object.assign({}, p.resultados);
  if (cancelar ? p.estado !== 'Programado' : !['Borrador', 'Error', 'Programado'].includes(p.estado)) return responder(res, 409, { error: 'El post está en estado "' + p.estado + '"' });
  if (cancelar && fecha < Date.now() + MINUTO) return responder(res, 409, { error: 'Ya es la hora de publicación: no se puede cancelar desde acá.' });
  const faltan = p.canales.filter(c => PUBLICAR[c] && !(resultados[c] && (resultados[c].id || resultados[c].dudoso)));
  const fotos = p.medios || [];
  if (!cancelar) {
    if (p.estado === 'Programado' && futuro) return responder(res, 409, { error: 'El post ya está programado' });
    if (p.estado === 'Borrador' && fecha && !futuro) return responder(res, 409, { error: 'La fecha elegida ya pasó. Cambiala o publicalo ahora.' });
    if (futuro && faltan.includes('facebook') && (fecha < Date.now() + 11 * MINUTO || fecha > Date.now() + 29 * 1440 * MINUTO)) return responder(res, 409, { error: 'Para programar, elegí una hora entre 15 minutos y 29 días desde ahora.' });
    if (!faltan.length) return responder(res, 409, { error: 'No queda nada por publicar' });
    if (!fotos.every(fotoValida) || fotos.length > 10) return responder(res, 409, { error: 'Hay fotos que no son válidas. Volvé a cargarlas.' });
    if (faltan.includes('instagram') && !fotos.length) return responder(res, 409, { error: 'Instagram necesita al menos una foto' });
  }
  const cuenta = await cuentaMeta();
  // Toma atómica: exige el mismo texto que vio el administrador y evita que dos toques publiquen dos veces.
  const quien = cuerpo.usuario_id;
  let tomado;
  try {
    [tomado] = await rest('posts_libres?id=eq.' + id + '&estado=eq.' + p.estado + '&updated_at=eq.' + encodeURIComponent(p.updated_at), { method: 'PATCH', body: JSON.stringify(Object.assign({ estado: 'Publicando' }, !cancelar && UUID.test(String(quien || '')) ? { aprobado_por: quien, aprobado_at: new Date().toISOString() } : {})) });
  } catch (e) { if (e.status === 403) return responder(res, 403, { error: 'Solo el administrador puede aprobar y publicar' }); throw e; }
  if (!tomado) return responder(res, 409, { error: 'Otra persona ya está procesando este post, o no tenés permiso' });
  const guardar = c => rest('posts_libres?id=eq.' + id, { method: 'PATCH', body: JSON.stringify(c) }).then(f => { if (!f.length) throw new Error('No se pudo anotar'); });

  if (cancelar) {
    const fb = resultados.facebook;
    try {
      if (fb && fb.id) {
        if (!new RegExp('^' + PAGINA + '_\\d+$').test(fb.id)) throw new Error('El post no es de la página de Costich Automotores.');
        const r = await cuenta.graph(fb.id, {}, 'DELETE'); if (r.success === false) throw new Error('Meta no aceptó la cancelación.');
      }
    } catch (e) {
      await guardar({ estado: 'Programado', resultados: Object.assign({}, resultados, { facebook: Object.assign({}, fb, { error: 'No se confirmó la cancelación: ' + e.message }) }) }).catch(() => {});
      return responder(res, 502, { error: 'No se pudo cancelar: ' + e.message });
    }
    await guardar({ estado: 'Borrador', resultados: {}, aprobado_por: null, aprobado_at: null });
    return responder(res, 200, { cancelado: true });
  }

  const canales = await Promise.all(faltan.map(async canal => {
    if (canal === 'instagram' && futuro) { resultados.instagram = { pendiente: true }; return { canal, ok: true, pendiente: true }; }
    try {
      const hecho = await PUBLICAR[canal](cuenta, p.texto, fotos, canal === 'facebook' && futuro ? fecha : null);
      resultados[canal] = { id: hecho.id, url: hecho.url };
    } catch (e) { resultados[canal] = Object.assign({ error: e.message }, e.dudoso ? { dudoso: true } : {}); }
    await guardar({ resultados }).catch(() => {});
    const r = resultados[canal];
    return r.id ? { canal, ok: true, url: r.url, programado: canal === 'facebook' && futuro } : { canal, ok: false, error: r.error };
  }));
  const todos = p.canales.map(c => resultados[c] || {});
  const estado = todos.some(r => r.dudoso) ? 'Revisar' : todos.some(r => r.error && !r.id) ? 'Error' : futuro ? 'Programado' : 'Publicado';
  let aviso; try { await guardar({ estado, resultados }); } catch (e) { aviso = 'No se pudo anotar el resultado en el CRM. Mirá si salió antes de reintentar.'; }
  return responder(res, 200, { estado, canales, aviso });
}

async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return responder(res, 405, { error: 'Método no permitido' });
  const auth = String(req.headers.authorization || '');
  if (!/^Bearer [\w.-]{20,}$/.test(auth)) return responder(res, 401, { error: 'Sesión requerida' });
  const rest = async (ruta, opciones = {}) => {
    const r = await pedir(SUPABASE_URL + '/rest/v1/' + ruta, Object.assign({}, opciones, { headers: { apikey: SUPABASE_KEY, Authorization: auth, 'Content-Type': 'application/json', Prefer: 'return=representation' } }), 8000);
    if (r.status === 401) { const e = new Error('Sesión inválida'); e.codigo = 401; throw e; }
    if (!r.ok) { const e = new Error('La base respondió ' + r.status); e.status = r.status; throw e; }
    return r.json();
  };
  try {
    // parametros solo lo lee el equipo (RLS): si no vuelve nada, no es un integrante.
    const filas = await rest('parametros?clave=in.(web,redes)&select=clave,valor');
    const par = Object.fromEntries((filas || []).map(f => [f.clave, f.valor]));
    if (!par.web) return responder(res, 403, { error: 'Solo el equipo de Costich puede publicar' });
    if (!process.env.META_PAGE_TOKEN) return responder(res, req.method === 'GET' ? 200 : 503, { conectado: false, error: 'Falta conectar la cuenta de Meta' });
    if (req.method === 'GET') {
      try { const c = await cuentaMeta(); return responder(res, 200, { conectado: true, pagina: c.nombre, instagram: c.instagram && c.instagram.username || null }); }
      catch (e) { return responder(res, 200, { conectado: false, error: e.message }); }
    }
    let cuerpo = req.body; if (typeof cuerpo === 'string') { try { cuerpo = JSON.parse(cuerpo); } catch (e) { cuerpo = null; } }
    // Los posts libres se aprueban uno por uno: no dependen de la publicación automática de unidades.
    if (cuerpo && ['libre', 'libre_cancelar'].includes(cuerpo.accion)) return await postLibre(cuerpo, rest, res);
    if (!(par.redes && par.redes.activo === true)) return responder(res, 409, { error: 'La publicación automática está apagada' });
    const id = cuerpo && cuerpo.vehiculo_id;
    if (!UUID.test(String(id || ''))) return responder(res, 400, { error: 'Unidad inválida' });
    const [v] = await rest('vehiculos?id=eq.' + id + '&select=id,marca,modelo,version,anio,kilometraje,combustible,color,precio_publico,moneda_publica,moneda,descripcion_publica,estado,publicar_web');
    if (cuerpo.accion === 'estado') {
      const [fila] = await rest('publicaciones?vehiculo_id=eq.' + id + '&canal=eq.facebook&remote_id=not.is.null&select=id,canal,remote_id,texto');
      if (!v || !L.avisoVendidoPendiente(v, fila)) return responder(res, 200, { canales: [{ canal: 'facebook', omitido: true }] });
      const guardar = c => rest('publicaciones?id=eq.' + fila.id, { method: 'PATCH', body: JSON.stringify(c) });
      try {
        if (!new RegExp('^' + PAGINA + '_\\d+$').test(fila.remote_id)) throw new Error('La publicación no es de la página de Costich Automotores.');
        const texto = L.textoPublicacion(v, 'facebook', par.web), cuenta = await cuentaMeta();
        const r = await cuenta.graph(fila.remote_id, { message: texto });
        if (r.success === false) throw new Error('Meta no aceptó el cambio.');
        await guardar({ estado: 'Publicado', texto, error: null, accion_pendiente: null, ultimo_sync: new Date().toISOString() });
        return responder(res, 200, { canales: [{ canal: 'facebook', ok: true, vendido: v.estado === 'Vendido' }] });
      } catch (e) {
        await guardar({ error: 'No se pudo editar el texto en Facebook: ' + e.message }).catch(() => {});
        return responder(res, 200, { canales: [{ canal: 'facebook', ok: false, error: e.message }] });
      }
    }
    if (!v || !v.publicar_web || v.estado !== 'Disponible' || !v.precio_publico) return responder(res, 409, { error: 'La unidad tiene que estar disponible, en la web y con precio público' });
    const cuenta = await cuentaMeta();
    const canales = await Promise.all(Object.keys(PUBLICAR).map(async canal => {
      const [fila] = await rest('publicaciones?vehiculo_id=eq.' + id + '&canal=eq.' + canal + '&modo=eq.automatico&estado=in.(Pendiente,Error)&remote_id=is.null', { method: 'PATCH', body: JSON.stringify({ estado: 'Programado', error: null }) });
      if (!fila) return { canal, omitido: true };
      const guardar = c => rest('publicaciones?id=eq.' + fila.id, { method: 'PATCH', body: JSON.stringify(Object.assign({ intentos: (fila.intentos || 0) + 1, ultimo_sync: new Date().toISOString() }, c)) });
      let hecho;
      try {
        const fotos = (Array.isArray(fila.medios) ? fila.medios : []).filter(fotoValida).slice(0, 10);
        if (!fotos.length) throw new Error('Faltan las fotos preparadas para redes.');
        const texto = L.textoPublicacion(v, canal, par.web);
        hecho = await PUBLICAR[canal](cuenta, texto, fotos);
        await guardar({ estado: 'Publicado', remote_id: hecho.id, url: hecho.url, texto, accion_pendiente: null });
        return { canal, ok: true, url: hecho.url };
      } catch (e) {
        if (hecho) return { canal, ok: true, url: hecho.url, aviso: 'Salió publicado, pero no se pudo anotar en el CRM. No lo reintentes.' }; // queda "Programado": no se puede volver a tomar
        // Si no se sabe si salió, queda "Programado" para que nada lo reintente solo.
        await guardar({ estado: e.dudoso ? 'Programado' : 'Error', error: e.message, accion_pendiente: e.dudoso ? 'Revisar si salió publicado' : 'Reintentar publicación' }).catch(() => {});
        return { canal, ok: false, error: e.message };
      }
    }));
    return responder(res, 200, { canales });
  } catch (e) { return responder(res, e.codigo || 502, { error: e.name === 'AbortError' ? 'Tardó demasiado en responder' : e.message }); }
}
module.exports = handler;
module.exports.fotoValida = fotoValida;
