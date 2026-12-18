// Backend de demostración: Postgres en el navegador con el esquema y las funciones reales de CostichCRM.
// Traduce las llamadas de supabase-js usadas por la app a SQL y las ejecuta con el rol correspondiente
// (anon / authenticated) para que las reglas RLS se apliquen igual que en Supabase.
import { PGliteWorker } from 'https://cdn.jsdelivr.net/npm/@electric-sql/pglite@0.3.16/dist/worker/index.js';

const USUARIOS = {
  'dueno@demo.costich': { id: '00000000-0000-4000-8000-0000000000a1', password: 'demo', nombre: 'Dueño (demo)' },
  'vendedor@demo.costich': { id: '00000000-0000-4000-8000-0000000000b2', password: 'demo', nombre: 'Vendedor (demo)' },
};
const SESION = 'costich_demo_session';
const ident = s => { if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error('Identificador inválido: ' + s); return '"' + s + '"'; };

let pg, base, tipos = {}, funciones = {};

export async function iniciar(baseUrl) {
  base = baseUrl;
  pg = await PGliteWorker.create(new Worker(new URL('pglite-worker.js', base), { type: 'module' }));
  await preparar();
  return { _pg: () => pg, ejecutar, rpc, getSession, signIn, signOut, reiniciar, rpcPublica: (fn, args) => rpc(fn, args, { anon: true }) };
}

async function texto(nombre) {
  const r = await fetch(new URL(nombre, base), { cache: 'no-cache' });
  if (!r.ok) throw new Error('No se pudo cargar ' + nombre);
  return r.text();
}

async function preparar() {
  const version = 'asistente-20261218-v10';
  const ya = await pg.query(`select to_regclass('public.demo_version') is not null as hay`);
  if (ya.rows[0].hay) {
    const v = await pg.query('select v from public.demo_version');
    if (v.rows[0] && v.rows[0].v === version) return;
  }
  const [esquema, migracion, migracionWeb, migracionAdmin, migracionTasador, migracionGaleria, migracionAvisame, migracionPresupuestos, seed] = await Promise.all([
    texto('esquema_produccion.sql'),
    texto('../supabase/migrations/20261209120000_asistente_operativo.sql'), texto('../supabase/migrations/20261209140000_web_publica.sql'), texto('../supabase/migrations/20261210120000_administracion.sql'), texto('../supabase/migrations/20261211120000_tasador.sql'), texto('../supabase/migrations/20261211130000_galeria.sql'), texto('../supabase/migrations/20261212120000_avisame.sql'), texto('../supabase/migrations/20261218120000_presupuestos.sql'), texto('seed_demo.sql'),
  ]);
  const sinPgcrypto = s => s.replace(/create extension if not exists pgcrypto;/g, '');
  await pg.transaction(async tx => {
    const doble = await tx.query(`select to_regclass('public.demo_version') is not null as hay`);
    if (doble.rows[0].hay) {
      const v = await tx.query('select v from public.demo_version');
      if (v.rows[0] && v.rows[0].v === version) return;
    }
    // Versión nueva de la demo: se recrea desde cero (son datos de prueba).
    await tx.exec('drop schema if exists public cascade; create schema public; drop schema if exists auth cascade; drop schema if exists private cascade;');
    await tx.exec(sinPgcrypto(esquema));
    await tx.exec(sinPgcrypto(migracion));
    await tx.exec(sinPgcrypto(migracionWeb));
    await tx.exec(sinPgcrypto(migracionAdmin));
    await tx.exec(migracionTasador);
    await tx.exec(migracionGaleria);
    await tx.exec(migracionAvisame);
    await tx.exec(migracionPresupuestos);
    await tx.exec(seed);
    await tx.exec(`create table public.demo_version (v text); insert into public.demo_version values ('${version}'); revoke all on public.demo_version from anon, authenticated;`);
  });
}

export async function reiniciar() {
  await pg.exec('drop table if exists public.demo_version;');
  tipos = {}; funciones = {};
  localStorage.removeItem(SESION);
  await preparar();
}

// ───────── Autenticación simulada ─────────
export async function getSession() {
  try { const s = JSON.parse(localStorage.getItem(SESION)); if (s && s.user) return { data: { session: s }, error: null }; } catch (e) {}
  return { data: { session: null }, error: null };
}
export async function signIn({ email, password }) {
  const u = USUARIOS[String(email || '').toLowerCase()];
  if (!u || u.password !== password) return { data: null, error: { message: 'Credenciales demo inválidas. Usá dueno@demo.costich o vendedor@demo.costich con la clave "demo".' } };
  const session = { access_token: 'demo', user: { id: u.id, email } };
  localStorage.setItem(SESION, JSON.stringify(session));
  return { data: { session, user: session.user }, error: null };
}
export async function signOut() { localStorage.removeItem(SESION); return { error: null }; }

// ───────── Ejecución con rol ─────────
async function conRol(fn, anon) {
  const s = anon ? null : (await getSession()).data.session;
  return pg.transaction(async tx => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', $2, true)`, [s ? s.user.id : '', s ? 'authenticated' : 'anon']);
    await tx.exec(s ? 'set local role authenticated' : 'set local role anon');
    return fn(tx);
  });
}
const errorDe = e => ({ message: e.message || String(e), code: e.code, details: e.detail, hint: e.hint });

async function tiposDe(tabla) {
  if (tipos[tabla]) return tipos[tabla];
  const r = await pg.query(`select attname, format_type(atttypid, atttypmod) as tipo from pg_attribute where attrelid = $1::regclass and attnum > 0 and not attisdropped`, ['public.' + tabla]);
  tipos[tabla] = Object.fromEntries(r.rows.map(x => [x.attname, x.tipo]));
  return tipos[tabla];
}

function whereDe(filtros, t, params, alias = '') {
  const partes = [];
  const p = v => { params.push(v === null || v === undefined ? null : typeof v === 'object' ? JSON.stringify(v) : String(v)); return '$' + params.length; };
  for (const [op, col, val] of filtros) {
    const c = (alias ? alias + '.' : '') + ident(col), tipo = t[col] || 'text';
    const cast = x => x + '::text::' + tipo;
    switch (op) {
      case 'eq': partes.push(c + ' = ' + cast(p(val))); break;
      case 'neq': partes.push(c + ' is distinct from ' + cast(p(val))); break;
      case 'gt': partes.push(c + ' > ' + cast(p(val))); break;
      case 'gte': partes.push(c + ' >= ' + cast(p(val))); break;
      case 'lt': partes.push(c + ' < ' + cast(p(val))); break;
      case 'lte': partes.push(c + ' <= ' + cast(p(val))); break;
      case 'like': partes.push(c + '::text like ' + p(val)); break;
      case 'ilike': partes.push(c + '::text ilike ' + p(val)); break;
      case 'is': partes.push(c + (val === null ? ' is null' : val === true ? ' is true' : ' is false')); break;
      case 'not_is': partes.push(c + (val === null ? ' is not null' : val === true ? ' is not true' : ' is not false')); break;
      case 'in': partes.push(c + ' = any(' + p('{' + val.map(v => '"' + String(v).replace(/"/g, '\\"') + '"').join(',') + '}') + '::text[]::' + tipo + '[])'); break;
      default: throw new Error('Filtro no soportado en demo: ' + op);
    }
  }
  return partes.length ? ' where ' + partes.join(' and ') : '';
}
const columnasDe = cols => (!cols || cols.trim() === '*') ? '*' : cols.split(',').map(c => ident(c.trim())).join(', ');

// Devuelve los valores como lo hace la API de Supabase (PostgREST): fechas como texto ISO y numéricos como número.
function comoApi(r) {
  const conv = {};
  for (const f of r.fields || []) {
    const t = f.dataTypeID;
    if (t === 1082) conv[f.name] = v => v instanceof Date ? v.toISOString().slice(0, 10) : v;
    else if (t === 1184 || t === 1114) conv[f.name] = v => v instanceof Date ? v.toISOString() : v;
    else if (t === 1700 || t === 20) conv[f.name] = v => v === null || v === '' || isNaN(Number(v)) ? v : Number(v);
  }
  const ks = Object.keys(conv);
  if (ks.length) for (const row of r.rows) for (const k of ks) if (row[k] !== null && row[k] !== undefined) row[k] = conv[k](row[k]);
  return r;
}

function forma(spec, rows) {
  if (spec.unico === 'single') {
    if (rows.length !== 1) return { data: null, error: { message: rows.length ? 'Se esperaba una sola fila' : 'No se encontró el registro', code: 'PGRST116' } };
    return { data: rows[0], error: null };
  }
  if (spec.unico === 'maybe') return rows.length > 1 ? { data: null, error: { message: 'Se esperaba una sola fila', code: 'PGRST116' } } : { data: rows[0] || null, error: null };
  return { data: rows, error: null };
}

export async function ejecutar(spec) {
  try {
    const t = await tiposDe(spec.tabla);
    if (!Object.keys(t).length) return { data: null, error: { message: 'La tabla ' + spec.tabla + ' no existe en la base demo', code: '42P01' } };
    const tabla = 'public.' + ident(spec.tabla);
    const params = [];
    let sql, ret = spec.retorno !== null;
    if (spec.op === 'select') {
      sql = 'select ' + columnasDe(spec.columnas) + ' from ' + tabla + whereDe(spec.filtros, t, params);
      if (spec.orden.length) sql += ' order by ' + spec.orden.map(([c, asc, nf]) => ident(c) + (asc ? ' asc' : ' desc') + (nf === true ? ' nulls first' : nf === false ? ' nulls last' : '')).join(', ');
      if (spec.rango) sql += ' limit ' + (spec.rango[1] - spec.rango[0] + 1) + ' offset ' + spec.rango[0];
      else if (spec.limite) sql += ' limit ' + Number(spec.limite);
      ret = true;
    } else if (spec.op === 'insert' || spec.op === 'upsert') {
      const filas = Array.isArray(spec.valores) ? spec.valores : [spec.valores];
      const cols = [...new Set(filas.flatMap(f => Object.keys(f)))].filter(c => c in t);
      params.push(JSON.stringify(filas));
      const lista = cols.map(ident).join(', ');
      sql = 'insert into ' + tabla + ' (' + lista + ') select ' + lista + ' from jsonb_populate_recordset(null::' + tabla + ', $1::jsonb)';
      if (spec.op === 'upsert') sql += ' on conflict (' + spec.onConflict.split(',').map(c => ident(c.trim())).join(', ') + ') do update set ' + cols.map(c => ident(c) + ' = excluded.' + ident(c)).join(', ');
      sql += ' returning ' + (ret ? columnasDe(spec.retorno) : 'id');
    } else if (spec.op === 'update') {
      const cols = Object.keys(spec.valores).filter(c => c in t);
      params.push(JSON.stringify(spec.valores));
      sql = 'update ' + tabla + ' as _t set ' + cols.map(c => ident(c) + ' = _r.' + ident(c)).join(', ') + ' from jsonb_populate_record(null::' + tabla + ', $1::jsonb) as _r' + whereDe(spec.filtros, t, params, '_t').replace(' where ', ' where ') + ' returning ' + (ret ? (spec.retorno.trim() === '*' ? '_t.*' : spec.retorno.split(',').map(c => '_t.' + ident(c.trim())).join(', ')) : '_t.id');
    } else if (spec.op === 'delete') {
      sql = 'delete from ' + tabla + whereDe(spec.filtros, t, params) + ' returning ' + (ret ? columnasDe(spec.retorno) : 'id');
    }
    const r = comoApi(await conRol(tx => tx.query(sql, params)));
    if (!ret && spec.op !== 'select') return { data: null, error: null, count: r.rows.length };
    return forma(spec, r.rows);
  } catch (e) {
    console.warn('[demo] SQL', spec, e);
    return { data: null, error: errorDe(e) };
  }
}

export async function rpc(fn, args, opts = {}) {
  try {
    if (!/^[a-z_][a-z0-9_]*$/.test(fn)) throw new Error('Función inválida');
    if (!funciones[fn]) {
      const r = await pg.query(`select proretset, prorettype::regtype::text as ret, coalesce(proargnames, '{}') as nombres, (select array_agg(format_type(x, null)) from unnest(proargtypes) x) as tipos
        from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace`, [fn]);
      if (!r.rows.length) throw new Error('La función ' + fn + ' no existe en la base demo');
      funciones[fn] = r.rows[0];
    }
    const f = funciones[fn], params = [];
    const nombres = f.nombres || [], ts = f.tipos || [];
    const lista = nombres.filter(n => n in args).map(n => { const v = args[n]; params.push(v === null || v === undefined ? null : typeof v === 'object' ? JSON.stringify(v) : String(v)); return ident(n) + ' => $' + params.length + '::text::' + ts[nombres.indexOf(n)]; });
    const llamada = 'public.' + ident(fn) + '(' + lista.join(', ') + ')';
    const sql = f.proretset || f.ret === 'record' ? 'select * from ' + llamada : 'select ' + llamada + ' as r';
    const r = comoApi(await conRol(tx => tx.query(sql, params), opts.anon));
    return { data: f.proretset ? r.rows : r.rows[0] ? r.rows[0].r : null, error: null };
  } catch (e) {
    console.warn('[demo] RPC', fn, e);
    return { data: null, error: errorDe(e) };
  }
}
