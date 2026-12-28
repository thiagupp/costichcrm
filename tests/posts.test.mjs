// Posts libres: aprobación solo del administrador, sin duplicados, programación en Facebook. Meta es simulado; los permisos corren en Postgres local.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { PGlite } from '@electric-sql/pglite';
const req = createRequire(import.meta.url), redes = req('../api/redes.js'), L = req('../js/costich-logic.js');
const ID = '11111111-1111-4111-8111-111111111111', ADMIN = '00000000-0000-4000-8000-000000000001', VENDEDOR = '00000000-0000-4000-8000-000000000002';
const FOTO = 'https://lvfcgfumjohlrqwcyuxp.supabase.co/storage/v1/object/public/costich-vehicle-photos/u/', PAG = '401399836390692';
const en = min => new Date(Date.now() + min * 60000).toISOString();
process.env.META_PAGE_TOKEN = 'token-secreto';

function mundo(post = {}, { admin = true, falla = () => null } = {}) {
  let n = 1;
  const p = Object.assign({ id: ID, texto: 'Hola San Julián', medios: [FOTO + '1.jpg', FOTO + '2.jpg'], canales: ['facebook', 'instagram'], programado_para: null, estado: 'Borrador', resultados: {}, updated_at: 'v1' }, post), llamadas = [];
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status });
  globalThis.fetch = async (url, op = {}) => {
    const u = new URL(url), c = op.body ? JSON.parse(op.body) : null;
    if (u.hostname.endsWith('supabase.co')) {
      if (u.pathname.endsWith('/parametros')) return json([{ clave: 'web', valor: {} }]); // publicación automática apagada
      if (!op.method) return json([structuredClone(p)]);
      if (!admin) return json({}, 403);
      const e = u.searchParams.get('estado'), v = u.searchParams.get('updated_at');
      if ((e && e !== 'eq.' + p.estado) || (v && v !== 'eq.' + p.updated_at)) return json([]);
      Object.assign(p, structuredClone(c), { updated_at: 'v' + (++n) }); return json([p]);
    }
    const ruta = u.pathname.split('/').slice(2).join('/');
    if (ruta === 'me/accounts') return json({ data: [{ id: PAG, name: 'Costich', access_token: 'token-pagina', instagram_business_account: { id: 'IG', username: 'x' } }] });
    llamadas.push({ ruta, cuerpo: c, metodo: op.method });
    const x = falla(ruta, op.method); if (x === 'corte') throw new TypeError('fetch failed'); if (x) return json({ error: { message: x } }, 400);
    if (u.searchParams.get('fields') === 'status_code') return json({ status_code: 'FINISHED' });
    if (u.searchParams.get('fields') === 'permalink') return json({ permalink: 'https://www.instagram.com/p/abc/' });
    return json({ id: ruta === PAG + '/feed' ? PAG + '_77' : 'm' + llamadas.length, success: true });
  };
  return { p, llamadas, finales: () => llamadas.filter(l => /feed$|media_publish$/.test(l.ruta)) };
}
async function llamar(m, accion = 'libre', version = m.p.updated_at) {
  let codigo, salida; await redes({ method: 'POST', headers: { authorization: 'Bearer ' + 'x'.repeat(30) }, body: { accion, post_id: ID, version, usuario_id: ADMIN } }, { setHeader() {}, end(b) { salida = JSON.parse(b); }, set statusCode(c) { codigo = c; } });
  return { codigo, salida };
}

test('post libre: al aprobar sale en las dos redes una sola vez', async () => {
  const m = mundo(), v = m.p.updated_at, r = await Promise.all([llamar(m, 'libre', v), llamar(m, 'libre', v)]);
  assert.deepEqual(r.map(x => x.codigo).sort(), [200, 409]); assert.equal(m.finales().length, 2);
  assert.equal(m.p.estado, 'Publicado'); assert.equal(m.p.aprobado_por, ADMIN); assert.equal((await llamar(m)).codigo, 409); assert.equal(m.finales().length, 2);
});
test('post libre: programado queda en Facebook con fecha; Instagram espera la hora', async () => {
  const m = mundo({ programado_para: en(120) }); assert.equal((await llamar(m)).codigo, 200);
  const [f] = m.finales(); assert.equal(m.finales().length, 1); assert.equal(f.cuerpo.published, false); assert.equal(f.cuerpo.scheduled_publish_time, Math.floor(Date.parse(m.p.programado_para) / 1000));
  assert.ok(m.llamadas.filter(l => l.ruta === PAG + '/photos').every(l => l.cuerpo.temporary === true && l.cuerpo.published === false));
  assert.equal(m.p.estado, 'Programado'); assert.equal((await llamar(m)).codigo, 409);
  m.p.programado_para = en(-1); assert.equal(L.estadoPostLibre(m.p).faltaInstagram, true);
  assert.equal((await llamar(m)).codigo, 200); assert.deepEqual(m.finales().map(l => l.ruta), [PAG + '/feed', 'IG/media_publish']); assert.equal(m.p.estado, 'Publicado');
});
test('post libre: cancelar borra el programado y vuelve a borrador; no toca lo ya publicado ni otra página', async () => {
  const prog = { estado: 'Programado', programado_para: en(60), resultados: { facebook: { id: PAG + '_77' } } };
  let m = mundo(prog); assert.equal((await llamar(m, 'libre_cancelar')).salida.cancelado, true);
  assert.deepEqual(m.llamadas.map(l => [l.metodo, l.ruta]), [['DELETE', PAG + '_77']]); assert.equal(m.p.estado, 'Borrador'); assert.deepEqual(m.p.resultados, {});
  m = mundo({ ...prog, programado_para: en(-5) }); assert.equal((await llamar(m, 'libre_cancelar')).codigo, 409); assert.equal(m.llamadas.length, 0);
  m = mundo({ ...prog, resultados: { facebook: { id: '999_1' } } }); assert.equal((await llamar(m, 'libre_cancelar')).codigo, 502); assert.equal(m.llamadas.length, 0); assert.equal(m.p.estado, 'Programado');
  m = mundo(prog, { falla: () => 'No' }); assert.equal((await llamar(m, 'libre_cancelar')).codigo, 502); assert.equal(m.p.estado, 'Programado');
});
test('post libre: no publica sin ser admin, si cambió, con fecha o fotos inválidas', async () => {
  let m = mundo({}, { admin: false }); assert.equal((await llamar(m)).codigo, 403); assert.equal(m.llamadas.length, 0);
  m = mundo(); assert.equal((await llamar(m, 'libre', 'viejo')).codigo, 409); assert.equal(m.llamadas.length, 0);
  for (const x of [{ programado_para: en(-60) }, { programado_para: en(5) }, { programado_para: en(60 * 24 * 40) }, { medios: ['https://evil.com/a.jpg'] }, { medios: [] }, { estado: 'Revisar' }, { estado: 'Publicado' }]) { m = mundo(x); assert.equal((await llamar(m)).codigo, 409, JSON.stringify(x)); assert.equal(m.llamadas.length, 0); }
});
test('post libre: si falla una red se reintenta solo esa; si queda en duda no se reintenta', async () => {
  let roto = true; const m = mundo({}, { falla: r => roto && r === 'IG/media' ? 'Foto mala' : null }); await llamar(m);
  assert.equal(m.p.estado, 'Error'); assert.ok(m.p.resultados.facebook.id); roto = false; await llamar(m);
  assert.equal(m.p.estado, 'Publicado'); assert.equal(m.finales().filter(l => /feed$/.test(l.ruta)).length, 1);
  const d = mundo({ canales: ['facebook'], medios: [] }, { falla: r => /feed$/.test(r) ? 'corte' : null }); await llamar(d);
  assert.equal(d.p.estado, 'Revisar'); assert.equal((await llamar(d)).codigo, 409); assert.equal(d.finales().length, 1);
});
test('aviso de precio en el texto', () => {
  assert.ok(L.mencionaPrecio('Hola\nSale $ 15.000.000')); assert.ok(!L.mencionaPrecio('Hilux 2025, 892 km\nEscribinos: wa.me/5492975088614'));
});

test('base: el vendedor escribe borradores, solo el administrador los saca de borrador', async () => {
  const leer = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/create extension if not exists pgcrypto;/g, ''), db = new PGlite();
  await db.exec(leer('demo/esquema_produccion.sql')); await db.exec(leer('supabase/migrations/20261209120000_asistente_operativo.sql'));
  const mig = leer('supabase/migrations/20261228120000_posts_libres.sql'); await db.exec(mig); await db.exec(mig);
  await db.exec(`insert into auth.users values ('${ADMIN}'),('${VENDEDOR}'); insert into public.profiles(id,nombre,rol) values ('${ADMIN}','Dueño','admin'),('${VENDEDOR}','Vendedor','vendedor');`);
  const como = (id, sql) => db.transaction(async tx => { await tx.query(`select set_config('request.jwt.claim.sub',$1,true), set_config('request.jwt.claim.role',$2,true)`, [id || '', id ? 'authenticated' : 'anon']); await tx.exec('set local role ' + (id ? 'authenticated' : 'anon')); return (await tx.query(sql)).rows; });
  const [p] = await como(VENDEDOR, `insert into public.posts_libres(texto,canales) values ('hola','{facebook}') returning *`);
  assert.equal(p.created_by, VENDEDOR); assert.equal((await como(VENDEDOR, `update public.posts_libres set texto='chau' returning id`)).length, 1);
  for (const c of [`estado='Publicando'`, `resultados='{"facebook":{"id":"1"}}'`, `aprobado_por='${VENDEDOR}'`]) await assert.rejects(como(VENDEDOR, `update public.posts_libres set ${c}`));
  await assert.rejects(como(VENDEDOR, `insert into public.posts_libres(texto,canales,estado) values ('x','{facebook}','Publicado')`));
  await assert.rejects(como(null, 'select * from public.posts_libres'));
  await assert.rejects(como(ADMIN, `insert into public.posts_libres(texto,canales) values ('sin foto','{instagram}')`));
  await assert.rejects(como(ADMIN, `insert into public.posts_libres(texto,canales) values ('x','{tiktok}')`));
  assert.equal((await como(ADMIN, `update public.posts_libres set estado='Publicando' returning id`)).length, 1);
  assert.equal((await como(VENDEDOR, `update public.posts_libres set texto='otro' returning id`)).length, 0);
  assert.equal((await como(ADMIN, 'delete from public.posts_libres returning id')).length, 0);
});
