import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const leer = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const sinPgcrypto = s => s.replace(/create extension if not exists pgcrypto;/g, '');
const BASE = leer('demo/esquema_produccion.sql');

test('scripts de producción: verificar (solo lectura) y aplicar en transacción', async () => {
  const db = new PGlite();
  await db.exec(sinPgcrypto(BASE));
  await db.exec(`insert into auth.users values ('00000000-0000-4000-8000-0000000000a1'); insert into public.profiles(id,nombre,rol) values ('00000000-0000-4000-8000-0000000000a1','Dueño','admin');
    insert into public.clientes(nombre, telefono, created_by) values ('Cliente real', '0297 15 412-3456', '00000000-0000-4000-8000-0000000000a1')`);
  const v = (await db.query(sinPgcrypto(leer('supabase/produccion/1_verificar.sql')))).rows[0].verificacion;
  const info = JSON.parse(v);
  assert.equal(info.filas.clientes, 1);
  assert.deepEqual(info.tablas_nuevas_ya_existentes, []);
  const r = await db.exec(sinPgcrypto(leer('supabase/produccion/2_aplicar.sql')));
  assert.match(JSON.stringify(r.at(-1).rows), /Listo/);
  const c = (await db.query(`select telefono_normalizado from public.clientes`)).rows[0];
  assert.equal(c.telefono_normalizado, '+5492974123456');
  // Si una tarea tiene un estado no previsto, no se aplica nada.
  const db2 = new PGlite();
  await db2.exec(sinPgcrypto(BASE));
  await db2.exec(`alter table public.tareas drop constraint if exists tareas_estado_check; insert into auth.users values ('00000000-0000-4000-8000-0000000000a1'); insert into public.tareas(detalle, estado, created_by) values ('x', 'Otro', '00000000-0000-4000-8000-0000000000a1')`);
  await assert.rejects(db2.exec(sinPgcrypto(leer('supabase/produccion/2_aplicar.sql'))));
  await db2.exec('rollback').catch(() => {});
  assert.equal((await db2.query(`select to_regclass('public.alertas') as t`)).rows[0].t, null);
});

test('2_aplicar.sql está al día con la migración', async () => {
  const { generar } = await import('../supabase/produccion/generar.mjs');
  assert.equal(readFileSync(new URL('../supabase/produccion/2_aplicar.sql', import.meta.url), 'utf8'), generar());
});
