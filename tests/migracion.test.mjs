// Prueba la migración sobre un Postgres local (PGlite) con una réplica exacta del esquema de producción.
// No se conecta a Supabase. Ejecutar: cd tests && npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const root = new URL('../', import.meta.url);
// gen_random_uuid() es nativo desde Postgres 13; PGlite no trae pgcrypto.
const read = p => readFileSync(new URL(p, root), 'utf8').replace(/create extension if not exists pgcrypto;/g, '');
const MIGRACION = read('supabase/migrations/20261209120000_asistente_operativo.sql');
const BASE = read('demo/esquema_produccion.sql'); // réplica exacta del esquema real

const ADMIN = '00000000-0000-4000-8000-000000000001';
const VENDEDOR = '00000000-0000-4000-8000-000000000002';

async function nuevaBase() {
  const db = new PGlite();
  await db.exec(BASE);
  await db.exec(MIGRACION);
  await db.exec(MIGRACION); // debe poder ejecutarse dos veces
  await db.exec(`insert into auth.users values ('${ADMIN}'),('${VENDEDOR}');
    insert into public.profiles(id,nombre,rol) values ('${ADMIN}','Dueño','admin'),('${VENDEDOR}','Vendedor','vendedor');`);
  return db;
}
const comoAnon = db => db.exec(`select set_config('request.jwt.claim.sub','',false), set_config('request.jwt.claim.role','anon',false)`);
const comoUsuario = (db, id) => db.exec(`select set_config('request.jwt.claim.sub','${id}',false)`);
const q1 = async (db, sql, params) => (await db.query(sql, params)).rows[0];

test('normaliza teléfonos argentinos', async () => {
  const db = await nuevaBase();
  const casos = { '0297 15 412-3456': '+5492974123456', '+54 9 297 412 3456': '+5492974123456', '2974123456': '+5492974123456', '(02962) 15-412345': '+5492962412345' };
  for (const [entrada, esperado] of Object.entries(casos)) {
    const r = await q1(db, 'select public.normalizar_telefono($1) as t', [entrada]);
    assert.equal(r.t, esperado, entrada);
  }
});

test('conserva datos existentes y estados previos de tareas', async () => {
  const db = new PGlite();
  await db.exec(BASE);
  await db.exec(`insert into auth.users values ('${ADMIN}'); insert into public.profiles values ('${ADMIN}','Dueño','admin',now());
    insert into public.clientes(nombre,telefono,created_by) values ('Cliente viejo','2974000000','${ADMIN}');
    insert into public.tareas(detalle,estado,created_by) values ('Llamar','Realizada','${ADMIN}');
    insert into public.ventas(fecha,importe,estado,created_by) values ('2026-10-01',1000,'Concretada','${ADMIN}');`);
  await db.exec(MIGRACION);
  assert.equal((await q1(db, `select count(*)::int n from public.clientes where telefono_normalizado='+5492974000000'`)).n, 1);
  assert.equal((await q1(db, `select estado from public.tareas`)).estado, 'Realizada');
  assert.equal((await q1(db, `select count(*)::int n from public.ventas`)).n, 1);
  await db.exec(`update public.tareas set estado='Cancelada'`);
});

test('consulta web: crea cliente, tarea, alerta y no duplica en reintentos', async () => {
  const db = await nuevaBase();
  await db.exec(`insert into public.parametros(clave,valor) values ('web', '{"responsable_por_defecto":"${VENDEDOR}"}') on conflict (clave) do update set valor=excluded.valor;
    insert into public.vehiculos(marca,modelo,anio,costo,precio,precio_publico,slug,publicar_web) values ('Toyota','Hilux',2021,30000000,45000000,46000000,'toyota-hilux-2021',true);`);
  await comoAnon(db);
  const p = { idempotency_key: 'k-12345678', tipo: 'consulta', nombre: 'Ana Gómez', telefono: '0297 15 499-1122', mensaje: '¿Sigue disponible?', unidad: 'toyota-hilux-2021', pagina: '/unidad/toyota-hilux-2021', campania: { utm_source: 'instagram' } };
  const r1 = (await q1(db, 'select public.web_recibir_consulta($1) r', [p])).r;
  const r2 = (await q1(db, 'select public.web_recibir_consulta($1) r', [p])).r;
  assert.equal(r1.ok, true); assert.equal(r2.duplicada, true); assert.equal(r1.id, r2.id);
  const c = await q1(db, `select c.*, t.responsable_id tr, t.detalle from public.consultas c join public.tareas t on t.id=c.tarea_id`);
  assert.equal(c.responsable_id, VENDEDOR); assert.equal(c.estado, 'Asignada'); assert.match(c.detalle, /Hilux/);
  assert.equal(c.campania.utm_source, 'instagram');
  assert.equal((await q1(db, `select count(*)::int n from public.tareas`)).n, 1);
  assert.equal((await q1(db, `select count(*)::int n from public.alertas where tipo='consulta_web'`)).n, 1);
  const audit = await q1(db, `select origen from public.auditoria where tabla='clientes'`);
  assert.equal(audit.origen, 'web');
  // Segunda consulta del mismo teléfono (otra clave) se vincula al mismo cliente.
  await q1(db, 'select public.web_recibir_consulta($1) r', [{ ...p, idempotency_key: 'k-99999999', tipo: 'visita' }]);
  assert.equal((await q1(db, `select count(*)::int n from public.clientes`)).n, 1);
});

test('consulta web: valida datos, honeypot y permuta', async () => {
  const db = await nuevaBase();
  await comoAnon(db);
  await assert.rejects(db.query('select public.web_recibir_consulta($1)', [{ idempotency_key: 'k-aaaaaaaa', nombre: 'A', telefono: '123' }]));
  const spam = (await q1(db, 'select public.web_recibir_consulta($1) r', [{ idempotency_key: 'k-bbbbbbbb', nombre: 'Bot', telefono: '2974000000', website: 'http://spam' }])).r;
  assert.equal(spam.id, null);
  await q1(db, 'select public.web_recibir_consulta($1) r', [{ idempotency_key: 'k-cccccccc', tipo: 'permuta', nombre: 'Luis', telefono: '2974111111', datos: { permuta_marca: 'VW', permuta_modelo: 'Amarok', permuta_anio: '2018', permuta_km: '120.000' } }]);
  const pm = await q1(db, 'select * from public.permutas');
  assert.equal(pm.modelo, 'Amarok'); assert.equal(pm.kilometraje, 120000); assert.equal(pm.origen, 'web');
});

test('dos clientes con el mismo teléfono: no se vincula y pide revisión', async () => {
  const db = await nuevaBase();
  await db.exec(`insert into public.clientes(nombre,telefono) values ('Juan A','2974222222'),('Juan B','0297 15 422-2222')`);
  await comoAnon(db);
  await q1(db, 'select public.web_recibir_consulta($1) r', [{ idempotency_key: 'k-dddddddd', nombre: 'Juan', telefono: '2974222222' }]);
  const c = await q1(db, 'select revision_identidad from public.consultas');
  assert.equal(c.revision_identidad, true);
});

test('catálogo público: solo unidades aprobadas y sin costos', async () => {
  const db = await nuevaBase();
  await db.exec(`insert into public.vehiculos(marca,modelo,anio,costo,precio,precio_publico,slug,publicar_web,estado) values
    ('Ford','Ranger',2020,20000000,30000000,31000000,'ford-ranger-2020',true,'Disponible'),
    ('Fiat','Cronos',2022,10000000,15000000,15500000,'fiat-cronos-2022',false,'Disponible')`);
  await comoAnon(db);
  const rows = (await db.query('select * from public.web_catalogo()')).rows;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].slug, 'ford-ranger-2020');
  assert.ok(!('costo' in rows[0]) && !('patente' in rows[0]) && !('costo_reposicion' in rows[0]));
  assert.equal(Number(rows[0].precio), 31000000);
});

test('precio, reserva y venta: web al instante, otros canales quedan pendientes', async () => {
  const db = await nuevaBase();
  const v = await q1(db, `insert into public.vehiculos(marca,modelo,anio,precio_publico,slug,publicar_web) values ('VW','Amarok',2019,35000000,'vw-amarok-2019',true) returning id`);
  await db.exec(`insert into public.publicaciones(vehiculo_id,canal,estado) values ('${v.id}','web','Publicado'),('${v.id}','instagram','Publicado')`);
  await db.exec(`update public.vehiculos set precio_publico=34000000 where id='${v.id}'`);
  let ig = await q1(db, `select * from public.publicaciones where canal='instagram'`);
  assert.equal(ig.estado, 'Desactualizado'); assert.match(ig.accion_pendiente, /34.000.000/);
  await db.exec(`update public.vehiculos set estado='Reservado' where id='${v.id}'`);
  assert.equal((await q1(db, `select estado from public.web_catalogo()`)).estado, 'Reservado');
  await db.exec(`update public.vehiculos set estado='Vendido' where id='${v.id}'`);
  const web = await q1(db, `select * from public.web_catalogo()`);
  assert.equal(web.estado, 'Vendido'); assert.equal(web.precio, null);
  ig = await q1(db, `select * from public.publicaciones where canal='instagram'`);
  assert.match(ig.accion_pendiente, /vendida/);
});

test('respuesta del cliente cancela seguimientos; baja bloquea contacto', async () => {
  const db = await nuevaBase();
  await comoUsuario(db, VENDEDOR);
  const c = await q1(db, `insert into public.clientes(nombre,telefono) values ('Pedro','2974333333') returning id`);
  const m = await q1(db, `insert into public.mensajes(cliente_id,direccion,texto,estado,programado_para,created_at) values ('${c.id}','saliente','¿Pudiste ver la Hilux?','Programado',now()+interval '1 day', now()-interval '1 hour') returning id`);
  await db.exec(`insert into public.tareas(cliente_id,detalle,tipo,estado) values ('${c.id}','Enviar seguimiento','mensaje_programado','Pendiente')`);
  assert.equal((await q1(db, `select public.puede_enviar('${m.id}') r`)).r.ok, true);
  const r = (await q1(db, `select public.registrar_respuesta_cliente('${c.id}','Sí, la quiero ver el sábado','whatsapp') r`)).r;
  assert.equal(r.baja, false); assert.equal(r.mensajes_cancelados, 1); assert.equal(r.tareas_canceladas, 1);
  assert.equal((await q1(db, `select public.puede_enviar('${m.id}') r`)).r.ok, false);
  const m2 = await q1(db, `insert into public.mensajes(cliente_id,direccion,texto,estado) values ('${c.id}','saliente','Oferta','Programado') returning id`);
  const r2 = (await q1(db, `select public.registrar_respuesta_cliente('${c.id}','Por favor no me escriban más','whatsapp') r`)).r;
  assert.equal(r2.baja, true);
  assert.equal((await q1(db, `select no_contactar from public.clientes where id='${c.id}'`)).no_contactar, true);
  const p = (await q1(db, `select public.puede_enviar('${m2.id}') r`)).r;
  assert.equal(p.ok, false);
});

const CASO_INICIAL = {
  clave: 'asis-0001-martin',
  texto_original: 'Anotá a Martín Pérez. Busca Hilux automática, tiene una Amarok 2018 para entregar, su presupuesto es de 40 millones de pesos y quiere que lo llame el jueves a las diez',
  cliente: { nombre: 'Martín Pérez' },
  busqueda: { interes: 'Toyota Hilux automática', marca: 'Toyota', modelo: 'Hilux', transmision: 'Automática', presupuesto: 40000000, moneda: 'ARS' },
  permuta: { marca: 'Volkswagen', modelo: 'Amarok', anio: 2018 },
  tareas: [{ tipo: 'llamada', detalle: 'Llamar a Martín Pérez', fecha: '2099-12-10', hora: '10:00' }],
};

test('asistente: caso inicial guarda cliente, búsqueda, permuta y llamada; reintento no duplica', async () => {
  const db = await nuevaBase();
  await comoUsuario(db, VENDEDOR);
  const r = (await q1(db, 'select public.asistente_ejecutar($1) r', [CASO_INICIAL])).r;
  assert.equal(r.ok, true); assert.equal(r.cliente_nuevo, true);
  const again = (await q1(db, 'select public.asistente_ejecutar($1) r', [CASO_INICIAL])).r;
  assert.equal(again.duplicada, true);
  const cnt = async t => (await q1(db, `select count(*)::int n from public.${t}`)).n;
  assert.equal(await cnt('clientes'), 1); assert.equal(await cnt('leads'), 1); assert.equal(await cnt('permutas'), 1); assert.equal(await cnt('tareas'), 1);
  const t = await q1(db, `select * from public.tareas`);
  assert.equal(t.tipo, 'llamada'); assert.equal(t.hora, '10:00:00'); assert.equal(t.responsable_id, VENDEDOR); assert.equal(t.origen, 'asistente');
  const l = await q1(db, `select * from public.leads`);
  assert.equal(l.modelo, 'Hilux'); assert.equal(Number(l.presupuesto), 40000000); assert.equal(l.moneda, 'ARS');
  const p = await q1(db, `select * from public.permutas`);
  assert.equal(p.lead_id, l.id); assert.equal(p.anio, 2018);
  assert.equal((await q1(db, `select origen from public.auditoria where tabla='tareas'`)).origen, 'asistente');
});

test('asistente: dos clientes con el mismo nombre piden aclaración y no guardan nada', async () => {
  const db = await nuevaBase();
  await db.exec(`insert into public.clientes(nombre,telefono,localidad) values ('Martín Pérez','2974555555','Caleta Olivia'),('Martin Perez','2962444444','San Julián')`);
  await comoUsuario(db, VENDEDOR);
  const r = (await q1(db, 'select public.asistente_ejecutar($1) r', [CASO_INICIAL])).r;
  assert.equal(r.ok, false); assert.equal(r.candidatos.length, 2);
  assert.equal((await q1(db, `select count(*)::int n from public.tareas`)).n, 0);
  const elegido = r.candidatos.find(c => c.localidad === 'San Julián');
  const r2 = (await q1(db, 'select public.asistente_ejecutar($1) r', [{ ...CASO_INICIAL, clave: 'asis-0002', cliente: { id: elegido.id } }])).r;
  assert.equal(r2.ok, true); assert.equal(r2.cliente_id, elegido.id);
});

test('asistente: datos distintos no pisan la ficha y quedan para revisión', async () => {
  const db = await nuevaBase();
  await db.exec(`insert into public.clientes(nombre,localidad,presupuesto,moneda) values ('Martín Pérez','Caleta Olivia',30000,'USD')`);
  await comoUsuario(db, VENDEDOR);
  const r = (await q1(db, 'select public.asistente_ejecutar($1) r', [{ ...CASO_INICIAL, cliente: { nombre: 'Martín Pérez', localidad: 'Puerto San Julián' } }])).r;
  assert.equal(r.ok, true); assert.equal(r.conflictos.length, 2);
  const c = await q1(db, `select * from public.clientes`);
  assert.equal(c.localidad, 'Caleta Olivia'); assert.equal(Number(c.presupuesto), 30000); assert.match(c.nota, /Revisar/);
});

test('asistente y datos internos: sin sesión no hay acceso (RLS y permisos)', async () => {
  const db = await nuevaBase();
  await db.exec(`insert into public.clientes(nombre) values ('Privado'); insert into public.vehiculos(marca,modelo,costo) values ('X','Y',1)`);
  await comoAnon(db);
  await db.exec('set role anon');
  assert.equal((await db.query('select * from public.clientes')).rows.length, 0);
  assert.equal((await db.query('select * from public.vehiculos')).rows.length, 0);
  await assert.rejects(db.query('select public.asistente_ejecutar($1)', [CASO_INICIAL]));
  await db.exec('reset role');
  await comoUsuario(db, VENDEDOR);
  await db.exec('set role authenticated');
  assert.equal((await db.query('select * from public.clientes')).rows.length, 1);
  assert.equal((await db.query('select * from public.auditoria')).rows.length, 0, 'vendedor no ve auditoría');
  await db.exec('reset role');
});

test('precio público y reserva: solo administrador o responsable', async () => {
  const db = await nuevaBase();
  const v = await q1(db, `insert into public.vehiculos(marca,modelo,precio_publico) values ('Fiat','Toro',20000000) returning id`);
  await comoUsuario(db, VENDEDOR);
  await assert.rejects(db.query(`update public.vehiculos set precio_publico=19000000 where id=$1`, [v.id]), /responsable/);
  await db.query(`update public.vehiculos set estado='Reservado' where id=$1`, [v.id]); // flujo existente sigue permitido
  await comoUsuario(db, ADMIN);
  await db.query(`update public.vehiculos set precio_publico=19000000, responsable_id=$2 where id=$1`, [v.id, VENDEDOR]);
  await comoUsuario(db, VENDEDOR);
  await db.query(`update public.vehiculos set reserva_vence='2099-01-01' where id=$1`, [v.id]);
  assert.equal(Number((await q1(db, `select precio_publico from public.vehiculos`)).precio_publico), 19000000);
});

test('cambio de precio deja acción pendiente legible en canales manuales', async () => {
  const db = await nuevaBase();
  const v = await q1(db, `insert into public.vehiculos(marca,modelo,precio_publico,moneda,publicar_web,slug) values ('Fiat','Toro',20000000,'ARS',true,'fiat-toro') returning id`);
  await db.query(`insert into public.publicaciones(vehiculo_id,canal,estado) values ($1,'instagram','Publicado')`, [v.id]);
  await db.query(`update public.vehiculos set precio_publico=19500000 where id=$1`, [v.id]);
  const p = await q1(db, `select estado, accion_pendiente from public.publicaciones where canal='instagram'`);
  assert.equal(p.estado, 'Desactualizado');
  assert.equal(p.accion_pendiente, 'Actualizar precio a $ 19.500.000');
});

test('web pública: testimonios y datos de contacto sin exponer datos internos', async () => {
  const WEB = read('supabase/migrations/20261209140000_web_publica.sql');
  const db = await nuevaBase();
  await db.exec(`update public.parametros set valor = valor || '{"whatsapp":"5492975088614","responsable_por_defecto":"${ADMIN}"}' where clave='web'`);
  await db.exec(WEB);
  await db.exec(WEB); // repetible: no duplica testimonios ni pisa datos cargados
  assert.equal((await q1(db, `select count(*)::int n from public.testimonios`)).n, 6);
  await comoAnon(db);
  await db.exec('set role anon');
  const cfg = (await q1(db, `select public.web_config() c`)).c;
  assert.equal(cfg.whatsapp, '5492975088614');
  assert.equal(cfg.direccion, 'Carolina Marchessi y Costanera Sur');
  assert.equal(cfg.responsable_por_defecto, undefined);
  assert.equal((await db.query(`select * from public.web_testimonios()`)).rows.length, 6);
  assert.equal((await db.query(`select * from public.testimonios`)).rows.length, 0); // tabla cerrada al público
  await assert.rejects(db.query(`insert into public.testimonios(texto) values ('spam')`));
  await db.exec('reset role');
  await db.exec(`update public.testimonios set publicado = false where orden = 60`);
  assert.equal((await db.query(`select * from public.web_testimonios()`)).rows.length, 5);
});

test('administración: gastos, comisiones, consignaciones y expedientes con permisos por rol', async () => {
  const ADM = read('supabase/migrations/20261210120000_administracion.sql');
  const db = await nuevaBase();
  await db.exec(ADM);
  await db.exec(ADM); // repetible
  await db.exec(`insert into public.vehiculos(id,marca,modelo,costo,precio,created_by) values ('10000000-0000-4000-8000-000000000001','Ford','Ranger',1,2,'${ADMIN}');
    insert into public.ventas(id,fecha,importe,costo,estado,vehiculo_id,vendedor_id,created_by) values ('30000000-0000-4000-8000-000000000001','2026-12-01',100,60,'Concretada','10000000-0000-4000-8000-000000000001','${VENDEDOR}','${ADMIN}');`);
  const como = async (id, sql, params) => { await comoUsuario(db, id); await db.exec('set role authenticated'); try { return await db.query(sql, params); } finally { await db.exec('reset role'); } };

  // Gastos: cada uno carga; el vendedor ve solo los suyos; el autor se completa solo
  await como(ADMIN, `insert into public.gastos(concepto,monto,categoria) values ('Alquiler',900,'Alquiler')`);
  await como(VENDEDOR, `insert into public.gastos(concepto,monto,vehiculo_id) values ('Lavado',50,'10000000-0000-4000-8000-000000000001')`);
  assert.equal((await como(ADMIN, 'select * from public.gastos')).rows.length, 2);
  const suyos = (await como(VENDEDOR, 'select * from public.gastos')).rows;
  assert.equal(suyos.length, 1); assert.equal(suyos[0].created_by, VENDEDOR);
  await assert.rejects(como(VENDEDOR, `insert into public.gastos(concepto,monto) values ('Negativo',-5)`));
  await como(VENDEDOR, `delete from public.gastos`);
  assert.equal((await q1(db, 'select count(*)::int n from public.gastos')).n, 2, 'solo el administrador borra gastos');

  // Comisiones: solo el administrador las registra; el vendedor ve las propias
  await assert.rejects(como(VENDEDOR, `insert into public.comisiones(venta_id,vendedor_id,monto) values ('30000000-0000-4000-8000-000000000001','${VENDEDOR}',4)`));
  await como(ADMIN, `insert into public.comisiones(venta_id,vendedor_id,porcentaje,monto) values ('30000000-0000-4000-8000-000000000001','${VENDEDOR}',10,4)`);
  assert.equal((await como(VENDEDOR, 'select * from public.comisiones')).rows.length, 1);
  await como(VENDEDOR, `update public.comisiones set estado='Pagada'`);
  assert.equal((await q1(db, 'select estado from public.comisiones')).estado, 'Pendiente', 'el vendedor no puede marcarla pagada');

  // Consignaciones: una sola activa por unidad
  await como(VENDEDOR, `insert into public.consignaciones(vehiculo_id,propietario_nombre,comision_valor) values ('10000000-0000-4000-8000-000000000001','Dueño',5)`);
  await assert.rejects(como(VENDEDOR, `insert into public.consignaciones(vehiculo_id,propietario_nombre) values ('10000000-0000-4000-8000-000000000001','Otro')`));

  // Expedientes: todo el equipo; checklist guardado
  await como(VENDEDOR, `insert into public.expedientes(tipo,venta_id,checklist) values ('Transferencia','30000000-0000-4000-8000-000000000001','[{"t":"08","ok":true}]')`);
  assert.equal((await como(ADMIN, 'select checklist from public.expedientes')).rows[0].checklist[0].ok, true);

  // Sin sesión no se ve nada
  await comoAnon(db); await db.exec('set role anon');
  for (const t of ['gastos', 'comisiones', 'consignaciones', 'expedientes']) assert.equal((await db.query('select * from public.' + t)).rows.length, 0, t);
  await db.exec('reset role');
  assert.ok((await q1(db, `select count(*)::int n from public.auditoria where tabla in ('gastos','comisiones')`)).n >= 3, 'queda auditoría');
});
