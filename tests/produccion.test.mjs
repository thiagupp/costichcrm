import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const leer = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const sinPgcrypto = s => s.replace(/create extension if not exists pgcrypto;/g, '');
const BASE = leer('demo/esquema_base_inferido.sql').replace('\\i supabase/schema.sql', () => leer('supabase/schema.sql'));

test('scripts de producción: verificar (solo lectura) y aplicar en transacción', async () => {
  const db = new PGlite();
  await db.exec(sinPgcrypto(BASE));
  await db.exec(`insert into public.clientes(nombre, telefono) values ('Cliente real', '0297 15 412-3456')`);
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
  await db2.exec(`alter table public.tareas drop constraint if exists tareas_estado_check; insert into public.tareas(detalle, estado) values ('x', 'Otro')`);
  await assert.rejects(db2.exec(sinPgcrypto(leer('supabase/produccion/2_aplicar.sql'))));
  await db2.exec('rollback').catch(() => {});
  assert.equal((await db2.query(`select to_regclass('public.alertas') as t`)).rows[0].t, null);
});
