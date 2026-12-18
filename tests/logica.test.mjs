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

test('avisos de administración: consignaciones, trámites, transferencias y comisiones', () => {
  const vehiculos = [{ id: 'v1', marca: 'Ford', modelo: 'Ranger', estado: 'Disponible' }, { id: 'v2', marca: 'Fiat', modelo: 'Cronos', estado: 'Vendido' }, { id: 'v3', marca: 'VW', modelo: 'Amarok', estado: 'Disponible' }];
  const a = L.alertasAdministracion({ ahora: AHORA, vehiculos,
    consignaciones: [
      { id: 'k1', vehiculo_id: 'v1', estado: 'Activa', vence: '2026-12-12', propietario_nombre: 'Raúl' }, // vence en 3 días
      { id: 'k2', vehiculo_id: 'v2', estado: 'Activa', vence: '2027-02-01' },                            // vendido → liquidar
      { id: 'k3', vehiculo_id: 'v3', estado: 'Activa', vence: '2027-01-30' },                            // lejos: sin aviso
      { id: 'k4', vehiculo_id: 'v3', estado: 'Devuelta', vence: '2026-12-01' }],                         // cerrada: sin aviso
    expedientes: [
      { id: 'e1', tipo: 'Transferencia', estado: 'En trámite', vehiculo_id: 'v2', venta_id: 's1', vence: '2026-12-08', checklist: [{ t: 'a', ok: true }, { t: 'b', ok: false }] },
      { id: 'e2', tipo: 'VTV', estado: 'Observado', updated_at: '2026-12-09T10:00:00Z' },
      { id: 'e3', tipo: 'Informe de dominio', estado: 'Listo', vence: '2026-12-01' }],
    ventas: [
      { id: 's1', vehiculo: 'v2', fecha: '2026-11-20', estado: 'Concretada' },  // tiene expediente
      { id: 's2', vehiculo: 'v3', fecha: '2026-11-25', estado: 'Concretada' },  // sin transferencia → aviso
      { id: 's3', vehiculo: 'v3', fecha: '2026-12-07', estado: 'Concretada' },  // reciente: todavía no
      { id: 's4', vehiculo: 'v3', fecha: '2026-11-01', estado: 'Cancelada' }],
    comisiones: [{ id: 'c1', estado: 'Pendiente', monto: 500000, created_at: '2026-10-20T12:00:00Z' }, { id: 'c2', estado: 'Pagada', created_at: '2026-09-01T12:00:00Z' }] });
  const por = Object.fromEntries(a.map(x => [x.clave_unica, x]));
  assert.deepEqual(Object.keys(por).sort(), ['com:c1:30', 'consig-liq:k2', 'consig:k1:2026-12-12', 'exp-obs:e2:2026-12-09', 'exp:e1:2026-12-08:vencido', 'transf:s2'].sort());
  assert.match(por['consig:k1:2026-12-12'].titulo, /vence en 3 días/);
  assert.equal(por['consig-liq:k2'].prioridad, 'alta');
  assert.match(por['exp:e1:2026-12-08:vencido'].titulo, /venció hace 1 día/);
  assert.match(por['exp:e1:2026-12-08:vencido'].detalle, /1\/2 pasos/);
  assert.match(por['com:c1:30'].titulo, /hace 50 días/);
  assert.ok(a.every(x => !/500\.000|500000/.test(x.titulo + x.detalle)), 'los avisos no muestran montos');
  // días configurables
  const b = L.alertasAdministracion({ ahora: AHORA, vehiculos, consignaciones: [{ id: 'k1', vehiculo_id: 'v1', estado: 'Activa', vence: '2026-12-12' }], params: { avisos: { consignacion_dias: 2 } } });
  assert.equal(b.length, 0);
});

test('importes en letras para documentos', () => {
  const casos = { 1: 'un', 21: 'veintiún', 100: 'cien', 115: 'ciento quince', 31500: 'treinta y un mil quinientos', 1000000: 'un millón', 1250000: 'un millón doscientos cincuenta mil', 35000000: 'treinta y cinco millones', 1500000000: 'mil quinientos millones', 12345.5: 'doce mil trescientos cuarenta y cinco con 50/100' };
  for (const [n, t] of Object.entries(casos)) assert.equal(L.numeroALetras(Number(n)), t, n);
});

test('tasador de permutas: ajustes, atípicos, oferta máxima y precios pegados', () => {
  const comps = [{ precio: 32500000, anio: 2018, kilometraje: 100000 }, { precio: 30500000, anio: 2017, kilometraje: 130000 }, { precio: 34000000, anio: 2019, kilometraje: 90000 },
    { precio: 29000000, anio: 2018, kilometraje: 150000 }, { precio: 60000000, anio: 2018 }, { precio: 30000000, anio: 2018, tipo: 'venta propia' }, { precio: 20000, moneda: 'USD' }];
  const r = L.tasarPermuta({ anio: 2018, kilometraje: 120000, condicion: 'Bueno', valor_pretendido: 27000000 }, comps, { acondicionamiento_ars: 450000, gestoria_ars: 350000, margen_objetivo_pct: 12 });
  assert.equal(r.comparables.length, 5);
  assert.deepEqual(r.descartados.map(d => d.motivo).sort(), ['falta cotización del dólar', 'precio atípico']);
  assert.equal(r.valor_mercado, 30000000);
  assert.equal(r.reventa_esperada, 28800000);
  // 28.800.000 / 1,12 − 800.000 = 24.914.285 → redondeado a 50.000 hacia abajo
  assert.equal(r.oferta_maxima, 24900000);
  assert.ok(r.oferta_inicial < r.oferta_maxima);
  assert.equal(r.diferencia_pretendido, 2100000);
  assert.equal(r.confianza, 'alta');
  // con cotización, el comparable en dólares entra
  assert.equal(L.tasarPermuta({ anio: 2018, kilometraje: 120000 }, [{ precio: 20000, moneda: 'USD', anio: 2018, kilometraje: 120000 }], {}, 1500).comparables[0].precio_ars, 30000000);
  assert.deepEqual(L.tasarPermuta({}, []).faltan, ['comparables con precio', 'año de la unidad', 'kilometraje']);
  assert.deepEqual(L.extraerPrecios('Hilux 2018 $ 32.500.000 · otra 30,5 millones · US$ 24.000 · 120.000 km · 2018'),
    [{ precio: 32500000, moneda: 'ARS' }, { precio: 30500000, moneda: 'ARS' }, { precio: 24000, moneda: 'USD' }]);
});

test('tasador: con precios muy parecidos no descarta valores normales', () => {
  const r = L.tasarPermuta({ anio: 2017, kilometraje: 140000 }, [27800000, 28900000, 29500000, 30000000, 45000000].map(precio => ({ precio, anio: 2017, kilometraje: 140000 })));
  assert.deepEqual(r.descartados.map(d => d.precio), [45000000]);
  assert.equal(r.comparables.length, 4);
});

test('posventa: seguimiento, service, cumpleaños y respeto de la baja', () => {
  // AHORA = 9/12/2026
  const clientes = [{ id: 'a', nombre: 'Ana Gómez', fecha_nacimiento: '1990-12-09' }, { id: 'b', nombre: 'Beto Ruiz' }, { id: 'c', nombre: 'Caro', no_contactar: true, fecha_nacimiento: '1985-12-09' }];
  const vehiculos = [{ id: 'v1', marca: 'Ford', modelo: 'Ranger' }, { id: 'v2', marca: 'Fiat', modelo: 'Cronos' }];
  const ventas = [
    { id: 's1', cliente: 'a', vehiculo: 'v1', fecha: '2026-11-05', estado: 'Concretada' }, // 34 días → seguimiento a los 30 (hace 4 días)
    { id: 's2', cliente: 'b', vehiculo: 'v2', fecha: '2026-06-03', estado: 'Concretada' }, // 6 meses el 3/12 → service
    { id: 's3', cliente: 'b', vehiculo: 'v2', fecha: '2025-12-01', estado: 'Concretada' }, // 12 meses el 1/12 → service 1 año
    { id: 's4', cliente: 'b', vehiculo: 'v2', fecha: '2026-01-01', estado: 'Concretada' }, // 11 meses: nada
    { id: 's5', cliente: 'c', vehiculo: 'v1', fecha: '2026-11-05', estado: 'Concretada' }, // pidió no ser contactado
    { id: 's6', cliente: 'a', vehiculo: 'v1', fecha: '2026-11-05', estado: 'Cancelada' }];
  const a = L.alertasPosventa({ ahora: AHORA, ventas, clientes, vehiculos });
  const claves = a.map(x => x.clave_unica).sort();
  assert.deepEqual(claves, ['cumple:a:2026', 'posventa:s1:30', 'service:s2:6', 'service:s3:12'].sort());
  const seg = a.find(x => x.clave_unica === 'posventa:s1:30');
  assert.equal(seg.datos.cliente_id, 'a');
  assert.match(seg.datos.mensaje, /^Hola Ana,.*Ford Ranger/);
  assert.match(a.find(x => x.clave_unica === 'service:s3:12').titulo, /cumple 1 año/);
  // configurable: sin cumpleaños y service anual
  const b = L.alertasPosventa({ ahora: AHORA, ventas, clientes, vehiculos, params: { posventa: { cumpleanios: false, service_meses: 12 } } });
  assert.deepEqual(b.map(x => x.clave_unica).sort(), ['posventa:s1:30', 'service:s3:12']);
});

test('ranking de vendedores: ventas, facturación, consultas y tiempo de respuesta', () => {
  const vendedores = [{ id: 'u1', nombre: 'Lucas' }, { id: 'u2', nombre: 'Sofía' }, { id: 'u3', nombre: 'Nuevo' }];
  const ventas = [
    { vendedor_id: 'u1', fecha: '2026-12-02', importe: 30000000, costo: 26000000, moneda: 'ARS' },
    { vendedor_id: 'u2', fecha: '2026-12-03', importe: 20000, costo: 17000, moneda: 'USD', tc_valor: 1500 },
    { vendedor_id: 'u2', fecha: '2026-12-05', importe: 15000000, costo: 13000000, moneda: 'ARS' },
    { vendedor_id: 'u1', fecha: '2026-12-06', importe: 9000000, estado: 'Cancelada' },
    { vendedor_id: 'u1', fecha: '2026-11-30', importe: 9000000 }];                     // fuera del período
  const consultas = [
    { responsable_id: 'u1', created_at: '2026-12-02T13:00:00Z', atendida_at: '2026-12-02T13:30:00Z' }, // 0,5 h
    { responsable_id: 'u1', created_at: '2026-12-03T13:00:00Z', atendida_at: '2026-12-03T18:00:00Z' }, // 5 h
    { responsable_id: 'u1', created_at: '2026-12-04T13:00:00Z' },                                      // sin atender
    { responsable_id: 'u2', created_at: '2026-12-04T13:00:00Z', atendida_at: '2026-12-04T14:00:00Z' }, // 1 h
    { responsable_id: 'u2', created_at: '2026-12-04T13:00:00Z', tipo: 'whatsapp_click' },              // no cuenta
    { responsable_id: null, created_at: '2026-12-05T13:00:00Z' }];
  const r = L.rankingVendedores({ ventas, consultas, vendedores, desde: '2026-12-01', hasta: '2026-12-31' });
  assert.deepEqual(r.map(x => [x.puesto, x.nombre, x.ventas]), [[1, 'Sofía', 2], [2, 'Lucas', 1], [3, 'Nuevo', 0], [4, 'Sin asignar', 0]]);
  const s = r[0], l = r[1];
  assert.deepEqual(s.facturacion, { ARS: 15000000, USD: 20000 });
  assert.deepEqual(s.ganancia, { ARS: 2000000, USD: 3000 });
  assert.equal(s.equivalente_ars, 45000000);
  assert.equal(s.respuesta_horas, 1); assert.equal(s.pct_en_objetivo, 100); assert.equal(s.conversion_pct, 200);
  assert.equal(l.consultas, 3); assert.equal(l.atendidas, 2); assert.equal(l.respuesta_horas, 2.8); assert.equal(l.pct_en_objetivo, 33); assert.equal(l.conversion_pct, 33);
  assert.equal(r[2].respuesta_horas, null);
});

test('enlaces de fotos y videos: Drive, YouTube y directos', () => {
  const ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz012345';
  assert.deepEqual(L.medioDesdeEnlace('https://drive.google.com/file/d/' + ID + '/view?usp=sharing'), { tipo: 'foto', url: 'https://lh3.googleusercontent.com/d/' + ID + '=w1600', fuente: 'drive' });
  assert.equal(L.medioDesdeEnlace('https://drive.google.com/open?id=' + ID).url, 'https://lh3.googleusercontent.com/d/' + ID + '=w1600');
  assert.equal(L.medioDesdeEnlace('https://drive.google.com/file/d/' + ID + '/view', 'video').url, 'https://drive.google.com/file/d/' + ID + '/preview');
  assert.deepEqual(L.medioDesdeEnlace('https://drive.google.com/drive/folders/' + ID), { error: 'carpeta' });
  assert.equal(L.medioDesdeEnlace('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10').url, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  assert.equal(L.medioDesdeEnlace('https://youtu.be/dQw4w9WgXcQ').url, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  assert.equal(L.medioDesdeEnlace('https://youtube.com/shorts/dQw4w9WgXcQ').tipo, 'video');
  assert.equal(L.medioDesdeEnlace('https://x.supabase.co/storage/v1/object/public/costich-vehicle-photos/a/b.jpg').tipo, 'foto');
  assert.equal(L.medioDesdeEnlace('https://cdn.ejemplo.com/auto.mp4').tipo, 'video');
  assert.equal(L.medioDesdeEnlace('http://inseguro.com/a.jpg'), null);
  assert.equal(L.medioDesdeEnlace('javascript:alert(1)'), null);
  assert.equal(L.medioDesdeEnlace('https://ejemplo.com/pagina'), null);
});

test('avisame si entra uno así: cruza búsquedas con unidades nuevas', () => {
  const clientes = [{ id: 'c1', nombre: 'Laura Gómez', telefono: '2962412345' }, { id: 'c2', nombre: 'Pedro', telefono: '2962400000', no_contactar: true }, { id: 'c3', nombre: 'Ana', telefono: '2962411111' }];
  const leads = [
    { id: 'l1', cliente_id: 'c1', modelo: 'Hilux', transmision: 'Automática', anio_min: 2018, created_at: '2026-10-01T00:00:00Z', etapa: 'Nuevo' },
    { id: 'l2', cliente_id: 'c2', modelo: 'Hilux', created_at: '2026-10-01T00:00:00Z', etapa: 'Nuevo' },
    { id: 'l3', cliente_id: 'c3', modelo: 'Hilux', transmision: 'Manual', created_at: '2026-10-01T00:00:00Z', etapa: 'Nuevo' },
    { id: 'l4', cliente_id: 'c1', modelo: 'Cronos', created_at: '2026-10-01T00:00:00Z', etapa: 'Perdido' },
  ];
  const vehiculos = [
    { id: 'v1', marca: 'Toyota', modelo: 'Hilux', version: 'SRV', anio: 2020, transmision: 'Automática', estado: 'Disponible', created_at: '2026-12-05T00:00:00Z', publicar_web: true, slug: 'toyota-hilux-2020' },
    { id: 'v2', marca: 'Fiat', modelo: 'Cronos', anio: 2022, estado: 'Disponible', created_at: '2026-12-05T00:00:00Z' },
    { id: 'v3', marca: 'Toyota', modelo: 'Hilux', anio: 2019, estado: 'Disponible', created_at: '2026-06-01T00:00:00Z' },
  ];
  const a = L.alertasBusquedas({ vehiculos, leads, clientes, urlWeb: 'https://x.app', ahora: AHORA });
  assert.deepEqual(a.map(x => x.clave_unica), ['busq:l1:v1']); // no_contactar, transmisión distinta, perdido y unidad vieja quedan afuera
  assert.equal(a[0].datos.cliente_id, 'c1');
  assert.match(a[0].datos.mensaje, /^Hola Laura,.*Toyota Hilux SRV 2020.*https:\/\/x\.app\/web\/\?unidad=toyota-hilux-2020/);
  // Una búsqueda que llega hoy también avisa por unidades que ya estaban en stock.
  const nueva = L.alertasBusquedas({ vehiculos, leads: [{ id: 'l5', cliente_id: 'c3', modelo: 'Hilux', created_at: '2026-12-08T00:00:00Z' }], clientes, ahora: AHORA });
  assert.deepEqual(nueva.map(x => x.clave_unica).sort(), ['busq:l5:v1', 'busq:l5:v3']);
});

test('simulador de cuotas: sistema francés, límites y planes mal cargados', () => {
  const [plan] = L.planesValidos([{ nombre: 'Prendario', tna: 60, cuotas: '12, 24, 36, 999', max_pct: 50 }, { nombre: '', tna: 10, cuotas: [12] }, { nombre: 'Raro', tna: -5, cuotas: [6] }]);
  assert.deepEqual(plan.cuotas, [12, 24, 36]);
  assert.equal(L.planesValidos([{ nombre: 'x', tna: 'abc', cuotas: [12] }]).length, 0);
  const r = L.simularCuotas({ precio: 20_000_000, anticipo: 10_000_000, plan });
  assert.equal(r.saldo, 10_000_000);
  // 10M al 60% TNA (5% mensual) en 12 cuotas = 1.128.254
  assert.equal(r.opciones[0].cuota, 1128254);
  assert.ok(r.opciones[2].total > r.opciones[0].total);
  const poco = L.simularCuotas({ precio: 20_000_000, anticipo: 5_000_000, plan });
  assert.equal(poco.error, 'anticipo');
  assert.equal(poco.anticipo_minimo, 10_000_000);
  const sinInteres = L.simularCuotas({ precio: 1200, anticipo: 0, plan: { nombre: 'Sin interés', tna: 0, cuotas: [12], max_pct: 100 } });
  assert.equal(sinInteres.opciones[0].cuota, 100);
  assert.equal(L.simularCuotas({ precio: 100, anticipo: 200, plan }).opciones.length, 0);
});

test('estadísticas de la web: contactos, interés por unidad, origen y búsquedas sin stock', () => {
  const vehiculos = [
    { id: 'v1', marca: 'Toyota', modelo: 'Hilux', estado: 'Disponible', publicar_web: true },
    { id: 'v2', marca: 'Fiat', modelo: 'Cronos', estado: 'Disponible', publicar_web: true },
    { id: 'v3', marca: 'VW', modelo: 'Amarok', estado: 'Disponible', publicar_web: true },
  ];
  const consultas = [
    { tipo: 'whatsapp_click', vehiculo_id: 'v1', created_at: '2026-12-02T15:00:00Z', campania: { fbclid: 'x' } },
    { tipo: 'whatsapp_click', vehiculo_id: 'v1', created_at: '2026-12-02T16:00:00Z', campania: {} },
    { tipo: 'consulta', vehiculo_id: 'v2', cliente_id: 'c1', created_at: '2026-12-03T02:30:00Z', campania: { utm_source: 'google' } }, // 2/12 en Argentina
    { tipo: 'busqueda', cliente_id: 'c2', created_at: '2026-12-04T15:00:00Z', datos: { marca: 'Ford', modelo: 'Ranger' }, campania: {} },
    { tipo: 'busqueda', cliente_id: 'c3', created_at: '2026-12-05T15:00:00Z', datos: { marca: 'Toyota', modelo: 'Hilux' }, campania: {} },
    { tipo: 'consulta', created_at: '2026-12-05T15:00:00Z', estado: 'Spam', campania: {} },
    { tipo: 'consulta', vehiculo_id: 'v3', created_at: '2026-11-20T15:00:00Z', campania: {} }, // fuera del período
  ];
  const ventas = [{ cliente: 'c1', fecha: '2026-12-08' }, { cliente: 'c9', fecha: '2026-12-08' }];
  const r = L.estadisticasWeb({ consultas, vehiculos, ventas, desde: '2026-12-01', hasta: '2026-12-10' });
  assert.equal(r.total, 5); assert.equal(r.whatsapp, 2); assert.equal(r.formularios, 3);
  assert.equal(r.porDia.length, 10);
  assert.deepEqual(r.porDia[1], { fecha: '2026-12-02', whatsapp: 2, formularios: 1 });
  assert.deepEqual(r.unidades.map(u => [u.vehiculo_id, u.total]), [['v1', 2], ['v2', 1]]);
  assert.deepEqual(r.sinInteres.map(v => v.id), ['v3']);
  assert.deepEqual(Object.fromEntries(r.origen.map(o => [o.fuente, o.n])), { 'Facebook / Instagram': 1, 'Google': 1, 'Directo / sin campaña': 3 });
  assert.deepEqual(r.busquedas.map(b => [b.busqueda, b.en_stock]), [['Ford Ranger', 0], ['Toyota Hilux', 1]]);
  assert.equal(r.ventasWeb, 1);
});

test('presupuesto: precio final, toma, saldo, cuotas y texto sin datos internos', () => {
  const plan = L.planesValidos([{ nombre: 'Prendario', tna: 60, cuotas: [12, 24], max_pct: 70 }])[0];
  const c = L.calcularPresupuesto({ precio: 20_000_000, descuento: 500_000, toma: 8_000_000, anticipo: 1_500_000, plan, cuotas: 24 });
  assert.equal(c.final, 19_500_000); assert.equal(c.saldo, 10_000_000); assert.equal(c.financiacion.cuotas, 24);
  assert.equal(c.errores.length, 0);
  const t = L.textoPresupuesto({ cliente: 'Laura Gómez', vehiculo: 'Toyota Hilux 2020', calculo: c, tomaDescripcion: 'Gol Trend 2015', vence: '2026-12-25' });
  assert.match(t, /^Hola Laura,/); assert.match(t, /Precio final: \$ 19\.500\.000/); assert.match(t, /Saldo: \$ 10\.000\.000/); assert.match(t, /24 cuotas de/); assert.match(t, /25\/12\/2026/);
  // Entrega mayor que el precio: diferencia a favor, sin financiación.
  const f = L.calcularPresupuesto({ precio: 10_000_000, toma: 12_000_000, plan });
  assert.equal(f.saldo, 0); assert.equal(f.a_favor, 2_000_000); assert.equal(f.financiacion, null);
  assert.match(L.textoPresupuesto({ vehiculo: 'X', calculo: f }), /a tu favor: \$ 2\.000\.000/);
  // Saldo mayor al financiable: avisa cuánto falta.
  assert.match(L.calcularPresupuesto({ precio: 20_000_000, anticipo: 2_000_000, plan }).errores[0], /falta entrega de \$ 4\.000\.000/);
  assert.match(L.calcularPresupuesto({ precio: 100, descuento: 100 }).errores[0], /descuento/);
  assert.match(L.calcularPresupuesto({ precio: 1000, moneda: 'USD', plan }).errores[0], /pesos/);
});

test('presupuesto: seguimiento, aviso de vencimiento y vencidos', () => {
  const clientes = [{ id: 'c1', nombre: 'Laura Gómez' }, { id: 'c2', nombre: 'Pedro', no_contactar: true }];
  const vehiculos = [{ id: 'v1', marca: 'Toyota', modelo: 'Hilux', anio: 2020 }];
  const base = { cliente_id: 'c1', vehiculo_id: 'v1', estado: 'Enviado' };
  const a = L.alertasPresupuestos({ clientes, vehiculos, ahora: AHORA, presupuestos: [
    Object.assign({ id: 'p1', created_at: '2026-12-06T12:00:00Z', vence: '2026-12-13' }, base), // 3 días: seguimiento
    Object.assign({ id: 'p2', created_at: '2026-12-08T12:00:00Z', vence: '2026-12-10' }, base), // vence mañana
    Object.assign({ id: 'p3', created_at: '2026-11-20T12:00:00Z', vence: '2026-11-27' }, base), // vencido
    Object.assign({ id: 'p4', created_at: '2026-12-09T12:00:00Z', vence: '2026-12-16' }, base), // recién enviado
    Object.assign({ id: 'p5', created_at: '2026-12-01T12:00:00Z', vence: '2026-12-20' }, base, { estado: 'Aceptado' }),
    { id: 'p6', cliente_id: 'c2', vehiculo_id: 'v1', estado: 'Enviado', created_at: '2026-12-01T12:00:00Z', vence: '2026-12-20' },
  ] });
  assert.deepEqual(a.map(x => x.clave_unica), ['presu-seg:p1', 'presu-vence:p2', 'presu-venc:p3']);
  assert.match(a[0].datos.mensaje, /^Hola Laura, .*Toyota Hilux 2020/);
});
