// Publicación automática en redes: permisos, apagado por defecto, sin duplicados y sin datos internos. Meta y la base son simulados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const redes = createRequire(import.meta.url)('../api/redes.js');
const ID = '11111111-1111-4111-8111-111111111111', FOTO = 'https://lvfcgfumjohlrqwcyuxp.supabase.co/storage/v1/object/public/costich-vehicle-photos/u/';
const SESION = 'Bearer ' + 'x'.repeat(30);

function mundo({ activo = true, miembro = true, medios = [FOTO + '1.jpg', FOTO + '2.jpg'], vehiculo = {}, falla = () => null, sistema = false, pagina = '401399836390692' } = {}) {
  const filas = ['facebook', 'instagram'].map(canal => ({ id: canal, canal, estado: 'Pendiente', remote_id: null, intentos: 0, medios }));
  const llamadas = [];
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status });
  globalThis.fetch = async (url, op = {}) => {
    const u = new URL(url), cuerpo = op.body ? JSON.parse(op.body) : null;
    if (u.hostname.endsWith('supabase.co')) {
      if (u.pathname.endsWith('/parametros')) return json(miembro ? [{ clave: 'web', valor: { whatsapp: '5492975088614' } }, { clave: 'redes', valor: { activo } }] : []);
      if (u.pathname.endsWith('/vehiculos')) return json([Object.assign({ id: ID, marca: 'Toyota', modelo: 'Hilux', anio: 2020, precio_publico: 41000000, moneda_publica: 'ARS', estado: 'Disponible', publicar_web: true, costo: 33333333, patente: 'AA111BB' }, vehiculo)]);
      if (!op.method) return json(filas.filter(x => 'eq.' + x.canal === u.searchParams.get('canal') && x.remote_id));
      const canal = u.searchParams.get('canal'), f = canal ? filas.find(x => 'eq.' + x.canal === canal && ['Pendiente', 'Error'].includes(x.estado) && !x.remote_id) : filas.find(x => 'eq.' + x.id === u.searchParams.get('id'));
      if (!f) return json([]);
      Object.assign(f, cuerpo); return json([f]);
    }
    const ruta = u.pathname.split('/').slice(2).join('/');
    assert.equal(op.headers.Authorization, sistema && ruta !== 'me/accounts' ? 'Bearer token-pagina' : 'Bearer token-secreto'); assert.ok(!url.includes('token-'));
    if (ruta === 'me/accounts') return sistema ? json({ data: [{ id: 'otra', name: 'Otra', access_token: 'token-otra' }, { id: pagina, name: 'Costich', access_token: 'token-pagina', instagram_business_account: { id: 'IG', username: 'automotorescostich' } }] }) : json({ error: { message: 'nonexisting field' } }, 400); llamadas.push({ ruta, cuerpo });
    const x = falla(ruta); if (x) { if (x === 'corte') throw new TypeError('fetch failed'); return json({ error: { message: x } }, 400); }
    if (ruta === 'me') return json({ id: pagina, name: 'Costich', instagram_business_account: { id: 'IG', username: 'automotorescostich' } });
    if (u.searchParams.get('fields') === 'status_code') return json({ status_code: 'FINISHED' });
    if (u.searchParams.get('fields') === 'permalink') return json({ permalink: 'https://www.instagram.com/p/abc/' });
    return json({ id: ruta.replace('/', '_') + llamadas.length });
  };
  return { filas, llamadas };
}
async function llamar(cuerpo = { vehiculo_id: ID }, auth = SESION, method = 'POST') {
  let codigo, salida; await redes({ method, headers: { authorization: auth }, body: cuerpo }, { setHeader() {}, end(b) { salida = JSON.parse(b); }, set statusCode(c) { codigo = c; } });
  return { codigo, salida };
}
process.env.META_PAGE_TOKEN = 'token-secreto';

test('redes: publica carrusel en Facebook e Instagram sin datos internos y no repite', async () => {
  const m = mundo(), r = await llamar();
  assert.equal(r.codigo, 200); assert.deepEqual(r.salida.canales.map(c => c.ok), [true, true]);
  assert.deepEqual(m.filas.map(f => f.estado), ['Publicado', 'Publicado']); assert.ok(m.filas.every(f => f.remote_id));
  const textos = JSON.stringify(m.llamadas); assert.match(textos, /precio/i); assert.doesNotMatch(textos, /41\.?000\.?000|33333333|33\.333|AA111BB/);
  const publicaciones = () => m.llamadas.filter(l => /feed$|media_publish$/.test(l.ruta)).length; assert.equal(publicaciones(), 2);
  const otra = await llamar(); assert.ok(otra.salida.canales.every(c => c.omitido)); assert.equal(publicaciones(), 2);
});
test('redes: dos pedidos a la vez publican una sola vez', async () => {
  const m = mundo(); await Promise.all([llamar(), llamar()]);
  assert.equal(m.llamadas.filter(l => /feed$|media_publish$/.test(l.ruta)).length, 2);
});
test('redes: sin sesión, sin ser del equipo, apagado o unidad no disponible no publica', async () => {
  let m = mundo(); assert.equal((await llamar(undefined, '')).codigo, 401);
  m = mundo({ miembro: false }); assert.equal((await llamar()).codigo, 403); assert.equal(m.llamadas.length, 0);
  m = mundo({ activo: false }); assert.equal((await llamar()).codigo, 409); assert.equal(m.llamadas.length, 0);
  for (const vehiculo of [{ estado: 'Vendido' }, { publicar_web: false }, { precio_publico: null }]) { m = mundo({ vehiculo }); assert.equal((await llamar()).codigo, 409); assert.equal(m.llamadas.length, 0); }
  m = mundo(); assert.equal((await llamar({ vehiculo_id: '1 or 1=1' })).codigo, 400);
});
test('redes: si falla una red, la otra sale y la fallida se puede reintentar', async () => {
  const m = mundo({ falla: r => r === 'IG/media' ? 'Foto inválida' : null }), r = await llamar();
  assert.equal(m.filas[0].estado, 'Publicado'); assert.equal(m.filas[1].estado, 'Error'); assert.match(m.filas[1].error, /Foto inválida/);
  assert.equal(r.salida.canales[1].ok, false);
});
test('redes: si se corta al publicar, no se reintenta solo', async () => {
  const m = mundo({ falla: r => r === '401399836390692/feed' ? 'corte' : null }); await llamar();
  assert.equal(m.filas[0].estado, 'Programado'); assert.match(m.filas[0].accion_pendiente, /Revisar/);
  assert.equal((await llamar()).salida.canales[0].omitido, true);
});
test('redes: solo fotos JPG del almacenamiento de Costich', () => {
  assert.ok(redes.fotoValida(FOTO + 'a.jpg'));
  for (const u of ['https://evil.com/a.jpg', FOTO + 'a.png', FOTO + '../x.jpg', null]) assert.equal(redes.fotoValida(u), false);
});
test('redes: con token de usuario del sistema publica como la página de Costich y nunca en otra', async () => {
  let m = mundo({ sistema: true }); assert.deepEqual((await llamar()).salida.canales.map(c => c.ok), [true, true]);
  for (const sistema of [true, false]) { m = mundo({ sistema, pagina: '999' }); const r = await llamar(); assert.equal(r.codigo, 502); assert.match(r.salida.error, /no tiene acceso/); assert.ok(m.filas.every(f => f.estado === 'Pendiente')); }
});

test('redes: nunca muestra el precio, ni siquiera si está escrito en la descripción', async () => {
  const m = mundo({ vehiculo: { descripcion_publica: 'Único dueño, service al día.\nPrecio: 41.000.000\nOportunidad $ 41000000\nSale 41 millones\nU$S 30.000 contado\nMotor 2.8, 5 puertas.' } });
  assert.equal((await llamar()).codigo, 200);
  for (const t of m.llamadas.map(l => l.cuerpo && (l.cuerpo.message || l.cuerpo.caption)).filter(Boolean)) { assert.doesNotMatch(t, /41|30\.000|\$/); assert.match(t, /Único dueño/); assert.match(t, /Motor 2\.8, 5 puertas/); assert.match(t, /precio/i); }
});

const POST_FB = '401399836390692_55', estado = () => llamar({ vehiculo_id: ID, accion: 'estado' });
function publicado(op, texto = '🚗 Toyota Hilux 2020') { const m = mundo(op); m.filas.forEach(f => Object.assign(f, { estado: 'Desactualizado', remote_id: f.canal === 'facebook' ? POST_FB : 'IG_9', texto })); return m; }
test('redes: al venderse edita el post de Facebook una sola vez, sin precio y sin tocar Instagram', async () => {
  const m = publicado({ vehiculo: { estado: 'Vendido', publicar_web: false, descripcion_publica: 'Único dueño\nPrecio 41.000.000' } }), r = await estado();
  assert.deepEqual(r.salida.canales, [{ canal: 'facebook', ok: true, vendido: true }]);
  const edita = m.llamadas.filter(l => l.cuerpo); assert.equal(edita.length, 1); assert.equal(edita[0].ruta, POST_FB); assert.deepEqual(Object.keys(edita[0].cuerpo), ['message']);
  assert.match(edita[0].cuerpo.message, /^🔴 VENDIDO/); assert.match(edita[0].cuerpo.message, /Hilux[^]*Único dueño/); assert.doesNotMatch(edita[0].cuerpo.message, /41|\$|precio|33333333|AA111BB/i);
  assert.equal(m.filas[0].estado, 'Publicado'); assert.equal(m.filas[1].estado, 'Desactualizado');
  assert.equal((await estado()).salida.canales[0].omitido, true); assert.equal(m.llamadas.filter(l => l.cuerpo).length, 1);
});
test('redes: si se anula la venta, Facebook vuelve al texto normal', async () => {
  const m = publicado({}, '🔴 VENDIDO\n🚗 Toyota'); await estado();
  const t = m.llamadas.find(l => l.cuerpo).cuerpo.message; assert.doesNotMatch(t, /VENDIDO/); assert.match(t, /precio/i);
});
test('redes: el aviso de vendido no edita sin permiso, apagado, sin vender, ni posts de otra página; y si Meta falla queda pendiente', async () => {
  const vehiculo = { estado: 'Vendido' };
  let m = publicado({ vehiculo, miembro: false }); assert.equal((await estado()).codigo, 403); assert.equal(m.llamadas.length, 0);
  m = publicado({ vehiculo, activo: false }); assert.equal((await estado()).codigo, 409); assert.equal(m.llamadas.length, 0);
  m = publicado({ vehiculo: { estado: 'Reservado' } }); assert.equal((await estado()).salida.canales[0].omitido, true); assert.equal(m.llamadas.length, 0);
  m = publicado({ vehiculo }); m.filas[0].remote_id = '999_55'; assert.equal((await estado()).salida.canales[0].ok, false); assert.equal(m.llamadas.length, 0);
  m = publicado({ vehiculo, falla: r => r === POST_FB ? 'No existe' : null }); assert.equal((await estado()).salida.canales[0].ok, false);
  assert.equal(m.filas[0].estado, 'Desactualizado'); assert.match(m.filas[0].error, /No existe/); assert.doesNotMatch(m.filas[0].texto, /VENDIDO/);
});
