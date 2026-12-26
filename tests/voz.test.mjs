// Pedidos hablados de gestión (js/costich-voz.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const V = createRequire(import.meta.url)('../js/costich-voz.js');
const u = (id, marca, modelo, version, anio, color, precio, precio_publico, estado = 'Disponible') => ({ id, marca, modelo, version, anio, color, precio, precio_publico, moneda: 'ARS', moneda_publica: 'ARS', estado });
const ctx = { ahora: new Date('2026-12-26T12:00:00Z'), clientes: [{ id: 'c1', nombre: 'Juan Pérez' }], vehiculos: [
  u('cronos', 'FIAT', 'CRONOS', '1.3 GSE STYLE', 2024, 'rojo', 30e6, 30e6), u('focus', 'FORD', 'FOCUS', 'TREND 2.0', 2010, 'VERDE', 12e6, 12e6),
  u('ranger', 'FORD', 'RANGER', 'XL SAFETY 2.2', 2018, 'BLANCO', 38e6, 40e6), u('hilux25', 'TOYOTA', 'HILUX', 'SR 4x2 2.4', 2025, 'ROJO', 65e6, 67e6),
  u('hilux26', 'TOYOTA', 'HILUX', 'SRX 4X4', 2026, 'Gris', 1e8, 1e8), u('sw4', 'TOYOTA', 'SW4', 'DIAMOND 4X4', 2024, 'BLANCO PERLA', 95e6, 95e6), u('vendido', 'FIAT', 'CRONOS', '1.3 DRIVE', 2019, 'gris', 1, 1, 'Vendido')] };
const I = t => V.interpretar(t, ctx);
const seguir = (...f) => f.slice(1).reduce((b, t) => V.combinar(b, t, ctx), I(f[0]));
const tiene = (b, accion, datos) => { assert.equal(b.accion, accion, JSON.stringify(b)); for (const [k, v] of Object.entries(datos)) assert.deepEqual(b.datos[k], v, k); };

test('un vehículo nuevo nunca pide el nombre de un cliente', () => {
  for (const t of ['anota un nuevo vehículo', 'cargá un auto', 'quiero cargar un vehículo nuevo', 'ingresó una camioneta', 'añadí un vehículo al stock', 'llegó un auto nuevo']) {
    const b = I(t); assert.equal(b.accion, 'vehiculo_nuevo', t); assert.match(b.pregunta, /marca y modelo/);
  }
  tiene(I('anotá un nuevo vehículo Toyota Hilux 2020 gris 80 mil kilómetros precio 35 millones'), 'vehiculo_nuevo', { marca: 'Toyota', modelo: 'Hilux', anio: 2020, color: 'Gris', kilometraje: 80000, precio: 35e6, moneda: 'ARS' });
  tiene(I('compré una Amarok V6 automática 2019 pagué 40 millones la vendo en 48 millones 500 mil patente AD 123 BC'), 'vehiculo_nuevo', { costo: 40e6, precio: 48500000, patente: 'AD123BC', transmision: 'Automática' });
  tiene(I('cargá un Peugeot 2008 2019 blanco'), 'vehiculo_nuevo', { modelo: '2008', anio: 2019 });
  assert.match(I('cargá una Toyota SW4 2024').avisos[0], /Ya hay en stock/);
});
test('lo que falta se completa hablando', () => {
  const b = seguir('anota un nuevo vehículo', 'es un Toyota Corolla 2020 gris', 'ochenta mil kilómetros', '35 millones', 'lo pagué 28 millones');
  tiene(b, 'vehiculo_nuevo', { modelo: 'Corolla', anio: 2020, kilometraje: 80000, precio: 35e6, costo: 28e6 }); assert.equal(b.falta.length, 0);
  tiene(seguir('cargá un auto', 'Lifan X60', '8 millones'), 'vehiculo_nuevo', { marca: 'Lifan', modelo: 'X60', precio: 8e6 });
  tiene(seguir('vendí la Hilux', 'la gris', 'a Pedro Gómez', '98 millones', 'con transferencia'), 'venta', { unidad: 'hilux26', cliente: 'Pedro Gómez', importe: 98e6, forma_pago: 'Transferencia' });
  tiene(seguir('anotá un gasto', 'de 50 mil', 'lavado'), 'gasto', { monto: 50000, concepto: 'Lavado', categoria: 'Lavado y detailing' });
});
test('venta, precio, reserva y gasto', () => {
  tiene(I('vendí el Cronos a Juan Pérez por 30 millones'), 'venta', { unidad: 'cronos', cliente: 'Juan Pérez', importe: 30e6 });
  assert.deepEqual(I('vendí la hilux').datos.candidatos, ['hilux25', 'hilux26']);
  tiene(I('cambiá el precio del Focus a 12 millones'), 'precio', { unidad: 'focus', precio: 12e6 });
  tiene(I('bajale 500 mil al Focus'), 'precio', { precio: 11500000 });
  tiene(I('subí el precio de la Ranger un 5%'), 'precio', { precio: 42e6 });
  tiene(I('poné la Hilux 2025 a 66 millones'), 'precio', { unidad: 'hilux25', precio: 66e6 });
  tiene(I('reservá la Ranger para Carlos'), 'reserva', { unidad: 'ranger', cliente: 'Carlos', vence: '2027-01-02' });
  tiene(I('Juan Pérez señó la Ranger con 500 mil'), 'reserva', { unidad: 'ranger', cliente: 'Juan Pérez', senia: 500000 });
  tiene(I('anotá un gasto de 50 mil en nafta para la Hilux 2026'), 'gasto', { unidad: 'hilux26', monto: 50000, concepto: 'Nafta', categoria: 'Traslados y combustible' });
  tiene(I('pagué el alquiler 800 mil'), 'gasto', { monto: 800000, categoria: 'Alquiler' });
  tiene(I('poné que la SW4 tiene 25 mil kilómetros'), 'vehiculo_editar', { unidad: 'sw4', kilometraje: 25000 });
});
test('clientes, agenda y consultas siguen funcionando', () => {
  let r = I('Anotá a Martín Pérez. Busca Hilux automática, tiene una Amarok 2018 para entregar, su presupuesto es de 40 millones de pesos y quiere que lo llame el jueves a las diez');
  assert.equal(r.tipo, 'registrar'); assert.equal(r.acciones.cliente.nombre, 'Martín Pérez'); assert.equal(r.acciones.permuta.modelo, 'Amarok'); assert.equal(r.acciones.tareas.length, 1);
  assert.equal(I('anotá que Juan Pérez busca una Ranger').acciones.cliente.nombre, 'Juan Pérez');
  r = I('anota un seguimiento para axel oscar el dia de mañana'); assert.equal(r.acciones.cliente.nombre, 'Axel Oscar'); assert.equal(r.acciones.tareas[0].fecha, '2026-12-27');
  r = I('recordame pagar la patente mañana a las 10'); assert.equal(r.acciones.cliente, undefined); assert.equal(r.aclaraciones.length, 0); assert.equal(r.acciones.tareas[0].hora, '10:00');
  assert.equal(I('¿Qué tengo hoy?').tipo, 'consulta_agenda'); assert.equal(I('¿Cómo vamos este mes?').tipo, 'consulta_resultados');
  assert.deepEqual(I('cuánto sale la SW4').ids, ['sw4']); assert.equal(I('abrí el stock').seccion, 'vehiculos'); assert.equal(I('anotá algo').tipo, 'elegir');
});
test('confirmar por voz: lo sensible no se guarda con un "sí" suelto', () => {
  assert.equal(I('vendí el Cronos a Ana por 30 millones').sensible, true); assert.equal(I('cargá un Ford Ka').sensible, false);
  assert.equal(V.esConfirmar('sí', true), false); assert.equal(V.esConfirmar('Sí', false), true); assert.equal(V.esConfirmar('Confirmar.', true), true);
  assert.equal(V.esCancelar('cancelar'), true); assert.equal(V.esCancelar('no, es la gris'), false);
});
