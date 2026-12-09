// Pruebas del intérprete y de la lógica de oportunidades (js/costich-logic.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const L = createRequire(import.meta.url)('../js/costich-logic.js');

// Miércoles 9 de diciembre de 2026, 11:00 en Argentina.
const AHORA = new Date('2026-12-09T14:00:00Z');

test('caso inicial: Martín Pérez, Hilux automática, permuta Amarok 2018, 40 millones, jueves a las diez', () => {
  const r = L.interpretar('Anotá a Martín Pérez. Busca Hilux automática, tiene una Amarok 2018 para entregar, su presupuesto es de 40 millones de pesos y quiere que lo llame el jueves a las diez', { ahora: AHORA });
  assert.equal(r.tipo, 'registrar');
  const a = r.acciones;
  assert.equal(a.cliente.nombre, 'Martín Pérez');
  assert.equal(a.busqueda.marca, 'Toyota'); assert.equal(a.busqueda.modelo, 'Hilux'); assert.equal(a.busqueda.transmision, 'Automática');
  assert.equal(a.busqueda.presupuesto, 40000000); assert.equal(a.busqueda.moneda, 'ARS');
  assert.equal(a.permuta.marca, 'Volkswagen'); assert.equal(a.permuta.modelo, 'Amarok'); assert.equal(a.permuta.anio, 2018);
  assert.equal(a.tareas.length, 1);
  assert.deepEqual({ tipo: a.tareas[0].tipo, fecha: a.tareas[0].fecha, hora: a.tareas[0].hora }, { tipo: 'llamada', fecha: '2026-12-10', hora: '10:00' });
  assert.equal(r.aclaraciones.length, 0);
  assert.match(r.resumen.join('\n'), /jueves 10 de diciembre a las 10:00/);
});

test('variantes de dictado', () => {
  let r = L.interpretar('registrá a Laura Gómez de Caleta Olivia, teléfono 0297 15 412-3456, quiere una Ranger del 2020 en adelante, tiene 30 mil dólares y necesita financiación. Que venga el sábado a las 11 y media', { ahora: AHORA });
  assert.equal(r.acciones.cliente.nombre, 'Laura Gómez');
  assert.equal(r.acciones.cliente.localidad, 'Caleta Olivia');
  assert.equal(L.normalizarTelefono(r.acciones.cliente.telefono), '+5492974123456');
  assert.equal(r.acciones.busqueda.modelo, 'Ranger'); assert.equal(r.acciones.busqueda.anio_min, 2020);
  assert.equal(r.acciones.busqueda.presupuesto, 30000); assert.equal(r.acciones.busqueda.moneda, 'USD');
  assert.equal(r.acciones.busqueda.financiacion, true);
  assert.equal(r.acciones.tareas[0].tipo, 'visita'); assert.equal(r.acciones.tareas[0].fecha, '2026-12-12'); assert.equal(r.acciones.tareas[0].hora, '11:30');

  r = L.interpretar('anotá a Pedro Ruiz, busca una SW4, presupuesto 45 millones, llamalo mañana a las 3', { ahora: AHORA });
  assert.equal(r.acciones.tareas[0].fecha, '2026-12-10'); assert.equal(r.acciones.tareas[0].hora, '15:00');
  assert.ok(r.supuestos.some(s => /15:00/.test(s)), 'avisa que interpretó la tarde');
  assert.equal(r.acciones.busqueda.moneda, 'ARS');

  r = L.interpretar('Anotá a Sofía Díaz, busca un Cronos, tiene 25 mil', { ahora: AHORA });
  assert.equal(r.acciones.busqueda.presupuesto, 25000);
  assert.ok(r.aclaraciones.some(x => x.campo === 'moneda'), 'pregunta la moneda si no se dijo');
});

test('pide aclaración si falta la fecha o el cliente', () => {
  let r = L.interpretar('Anotá a Juan Torres, busca Amarok, quiere que lo llame', { ahora: AHORA });
  assert.ok(r.aclaraciones.some(x => x.campo === 'fecha'));
  r = L.interpretar('Busca una Hilux y quiere que lo llame el viernes', { ahora: AHORA });
  assert.ok(r.aclaraciones.some(x => x.campo === 'cliente'));
});

test('"el miércoles" dicho un miércoles es la semana que viene, con aviso', () => {
  const r = L.interpretar('Anotá a Ana Paz, llamala el miércoles a las 9', { ahora: AHORA });
  assert.equal(r.acciones.tareas[0].fecha, '2026-12-16');
  assert.ok(r.supuestos.length);
});

test('consultas de stock, agenda, seguimientos y resultados', () => {
  assert.equal(L.interpretar('¿Qué Hilux tenemos en stock?').tipo, 'consulta_stock');
  assert.equal(L.interpretar('¿Qué Hilux tenemos en stock?').filtro.modelo, 'Hilux');
  assert.equal(L.interpretar('¿Qué tengo hoy?').tipo, 'consulta_agenda');
  assert.equal(L.interpretar('qué tengo mañana').rango, 'manana');
  assert.equal(L.interpretar('¿A quién tengo que llamar?').tipo, 'consulta_seguimientos');
  assert.equal(L.interpretar('¿Cómo vamos este mes?').tipo, 'consulta_resultados');
  const c = L.interpretar('Ya llamé a Martín Pérez');
  assert.equal(c.tipo, 'completar_tarea'); assert.equal(c.cliente, 'Martín Pérez');
  const n = L.interpretar('Agregá una nota a Martín Pérez: prefiere color blanco');
  assert.equal(n.acciones.cliente.nombre, 'Martín Pérez'); assert.equal(n.acciones.nota, 'prefiere color blanco');
});

test('montos y teléfonos', () => {
  assert.deepEqual(L.parsearMonto('40 palos'), { valor: 40000000, moneda: 'ARS' });
  assert.deepEqual(L.parsearMonto('u$s 25.000'), { valor: 25000, moneda: 'USD' });
  assert.deepEqual(L.parsearMonto('$ 38.500.000'), { valor: 38500000, moneda: 'ARS' });
  assert.deepEqual(L.parsearMonto('cuarenta millones de pesos'), { valor: 40000000, moneda: 'ARS' });
  assert.equal(L.parsearMonto('una Amarok 2018'), null);
  assert.equal(L.normalizarTelefono('+54 9 2962 41-2345'), '+5492962412345');
});

test('oportunidad: lee aviso de MercadoLibre, detecta duplicado y baja de precio', () => {
  const op = L.parsearAviso('https://auto.mercadolibre.com.ar/MLA-1499887766-toyota-hilux-28-srx-4x4-at-2021-_JM#position=3', 'Toyota Hilux SRX 4x4 AT 2021 · 85.000 km · $ 42.000.000 · Caleta Olivia, Santa Cruz');
  assert.equal(op.url_normalizada, 'mercadolibre:MLA1499887766');
  assert.equal(op.origen, 'MercadoLibre');
  assert.equal(op.modelo, 'Hilux'); assert.equal(op.anio, 2021); assert.equal(op.transmision, 'Automática'); assert.equal(op.kilometraje, 85000);
  assert.equal(op.precio, 42000000); assert.equal(op.moneda, 'ARS'); assert.equal(op.ubicacion, 'Caleta Olivia'); assert.equal(op.distancia_km, 360);
  assert.equal(op.calidad_datos.precio, 'publicado'); assert.equal(op.calidad_datos.distancia_km, 'estimado');
  const dup = L.posibleDuplicado({ ...op, url_normalizada: 'facebook.com/marketplace/item/1' }, [{ id: 'x', marca: 'Toyota', modelo: 'Hilux', anio: 2021, kilometraje: 85500, precio: 41500000, moneda: 'ARS' }]);
  assert.equal(dup.id, 'x');
  assert.equal(L.posibleDuplicado(op, [{ id: 'y', url_normalizada: 'mercadolibre:MLA1499887766' }]).motivo, 'Mismo aviso (misma URL)');
  assert.deepEqual(L.bajaDePrecio([{ precio: 44000000 }], 42000000), { anterior: 44000000, nuevo: 42000000, pct: 4.5 });
});

test('oportunidad: costo de llegada, escenarios y precio máximo; coincide con la búsqueda de Martín', () => {
  const op = { marca: 'Toyota', modelo: 'Hilux', anio: 2021, transmision: 'Automática', precio: 36000000, moneda: 'ARS', ubicacion: 'Caleta Olivia', distancia_km: 360 };
  const comps = [{ precio: 44000000, moneda: 'ARS' }, { precio: 46000000, moneda: 'ARS' }, { precio: 45000000, moneda: 'ARS' }];
  const c = L.calcularCompra(op, { traslado_ars_por_km: 1800, acondicionamiento_ars: 450000, gestoria_ars: 350000, otros_ars: 0, margen_objetivo_pct: 12 }, comps, 1450);
  assert.equal(c.gastos.traslado.valor, 648000); assert.equal(c.gastos.traslado.tipo, 'estimado');
  assert.equal(c.total_gastos, 1448000); assert.equal(c.costo_total, 37448000);
  assert.equal(c.escenarios.base.venta, 45000000); assert.equal(c.escenarios.base.margen, 7552000);
  assert.equal(c.precio_maximo_compra, Math.round(45000000 / 1.12 - 1448000));
  assert.equal(c.conviene, true);
  const lead = { id: 'l1', cliente_id: 'c1', marca: 'Toyota', modelo: 'Hilux', transmision: 'Automática', presupuesto: 40000000, moneda: 'ARS', permuta: { marca: 'Volkswagen', modelo: 'Amarok', anio: 2018 } };
  const m = L.coincidencias(op, { leads: [lead, { id: 'l2', cliente_id: 'c2', modelo: 'Cronos' }], clientes: [{ id: 'c1', nombre: 'Martín Pérez' }], calculo: c });
  assert.equal(m.clientes.length, 1);
  assert.equal(m.clientes[0].cliente, 'Martín Pérez');
  assert.ok(m.clientes[0].razones.some(x => /Presupuesto/.test(x)));
  assert.ok(m.clientes[0].razones.some(x => /Amarok/.test(x)));
  const sinTrans = L.coincidencias({ ...op, transmision: undefined }, { leads: [lead], clientes: [], calculo: c });
  assert.ok(sinTrans.clientes[0].faltan.some(x => /transmisión/.test(x)));
});

test('alertas operativas con clave única', () => {
  const a = L.alertasOperativas({ ahora: AHORA, params: { stock: { dias_alerta: 60 } },
    vehiculos: [{ id: 'v1', marca: 'Ford', modelo: 'Ka', estado: 'Disponible', fecha_ingreso: '2026-09-01' }, { id: 'v2', marca: 'Fiat', modelo: 'Toro', estado: 'Reservado', reserva_vence: '2026-12-10' }],
    tareas: [{ id: 't1', tipo: 'entrega', estado: 'Pendiente', fecha: '2026-12-11', detalle: 'Entrega a Ana' }],
    consultas: [{ id: 'q1', tipo: 'consulta', estado: 'Nueva', nombre: 'Ana', created_at: '2026-12-09T08:00:00Z' }] });
  assert.deepEqual(a.map(x => x.tipo).sort(), ['consulta_sin_atender', 'entrega_proxima', 'reserva_vence', 'stock_demorado']);
  assert.equal(new Set(a.map(x => x.clave_unica)).size, 4);
});

test('palabra clave Erick', () => {
  const d = L.detectarPalabraClave;
  for (const t of ['Erick', 'erick', 'Eric', 'Erik', 'Hey Erick', 'oye Erik,', 'Érick.', 'Herick']) assert.equal(d(t).activado, true, t);
  assert.deepEqual(d('Erick, ¿qué tengo hoy?'), { activado: true, resto: '¿qué tengo hoy?' });
  assert.equal(d('Hey Erick anotá a Martín Pérez').resto, 'anotá a Martín Pérez');
  for (const t of ['anotá a Eric González', 'Erika', 'América', 'qué tengo hoy', 'Ericsson', '']) assert.equal(d(t).activado, false, t);
});
