-- DATOS DE DEMOSTRACIÓN · solo para el modo demo local (nunca en Supabase).
-- Personas, teléfonos y unidades son ficticios.
insert into auth.users (id) values
  ('00000000-0000-4000-8000-0000000000a1'), ('00000000-0000-4000-8000-0000000000b2') on conflict do nothing;
insert into public.profiles (id, nombre, rol) values
  ('00000000-0000-4000-8000-0000000000a1', 'Dueño (demo)', 'admin'),
  ('00000000-0000-4000-8000-0000000000b2', 'Vendedor (demo)', 'vendedor') on conflict do nothing;
update public.parametros set valor = valor || '{"whatsapp": "5492962000000", "responsable_por_defecto": "00000000-0000-4000-8000-0000000000b2"}' where clave = 'web';
insert into public.parametros (clave, valor, descripcion) values ('capital', '{"disponible_ars": 60000000}', 'Capital disponible para compras (demo)') on conflict do nothing;

insert into public.vehiculos (id, marca, modelo, version, anio, kilometraje, color, combustible, transmision, carroceria, patente, costo, precio, moneda,
  fecha_ingreso, proveedor, tipo_operacion, estado, observaciones, created_by, slug, publicar_web, precio_publico, moneda_publica, descripcion_publica, etapa, ubicacion, responsable_id, fotos)
values
  ('10000000-0000-4000-8000-000000000001', 'Toyota', 'Hilux', 'SRV 2.8 4x4', 2020, 98000, 'Blanco', 'Diésel', 'Manual', 'Pick-up', 'AE123XX', 33000000, 41000000, 'ARS',
   current_date - 75, 'Particular (demo)', 'Compra directa', 'Disponible', 'DATO DE DEMOSTRACIÓN', '00000000-0000-4000-8000-0000000000a1',
   'toyota-hilux-srv-2020-100000', true, 41000000, 'ARS', 'Única dueña, service oficial al día. Cubiertas nuevas.', 'Publicado', 'Salón', '00000000-0000-4000-8000-0000000000b2', '[]'),
  ('10000000-0000-4000-8000-000000000002', 'Ford', 'Ranger', 'XLT 3.2 AT', 2019, 120000, 'Gris', 'Diésel', 'Automática', 'Pick-up', 'AD456YY', 28000000, 35500000, 'ARS',
   current_date - 20, 'Permuta (demo)', 'Permuta', 'Disponible', 'DATO DE DEMOSTRACIÓN', '00000000-0000-4000-8000-0000000000a1',
   null, false, null, null, null, 'Detailing', 'Taller', null, '[]'),
  ('10000000-0000-4000-8000-000000000003', 'Fiat', 'Cronos', 'Drive 1.3', 2022, 41000, 'Rojo', 'Nafta', 'Manual', 'Sedán', 'AF789ZZ', 13500000, 17200000, 'ARS',
   current_date - 12, 'Consignación (demo)', 'Consignación', 'Disponible', 'DATO DE DEMOSTRACIÓN', '00000000-0000-4000-8000-0000000000a1',
   'fiat-cronos-drive-2022-100000', true, 17200000, 'ARS', 'Ideal primer auto. Recibimos permutas.', 'Publicado', 'Salón', '00000000-0000-4000-8000-0000000000b2', '[]'),
  ('10000000-0000-4000-8000-000000000004', 'Volkswagen', 'Amarok', 'Highline 2.0 AT', 2018, 140000, 'Negro', 'Diésel', 'Automática', 'Pick-up', 'AC111AA', 24000000, 30000000, 'ARS',
   current_date - 140, 'Particular (demo)', 'Compra directa', 'Vendido', 'DATO DE DEMOSTRACIÓN', '00000000-0000-4000-8000-0000000000a1',
   null, false, null, null, null, 'Vendido', null, null, '[]')
on conflict do nothing;

insert into public.clientes (id, nombre, telefono, localidad, provincia, origen, interes, presupuesto, moneda, estado, nota, created_by) values
  ('20000000-0000-4000-8000-000000000001', 'Carla Ríos', '2962 41-1111', 'Puerto San Julián', 'Santa Cruz', 'Instagram', 'Fiat Cronos', 18000000, 'ARS', 'Contactado', 'DATO DE DEMOSTRACIÓN', '00000000-0000-4000-8000-0000000000a1'),
  ('20000000-0000-4000-8000-000000000002', 'Diego Sosa', '297 422-2222', 'Caleta Olivia', 'Santa Cruz', 'Referido', 'Ranger automática', 25000, 'USD', 'Negociación', 'DATO DE DEMOSTRACIÓN', '00000000-0000-4000-8000-0000000000a1'),
  ('20000000-0000-4000-8000-000000000003', 'Elena Funes', '2966 43-3333', 'Río Gallegos', 'Santa Cruz', 'Local', 'Amarok', 30000000, 'ARS', 'Cerrado', 'DATO DE DEMOSTRACIÓN', '00000000-0000-4000-8000-0000000000a1')
on conflict do nothing;

insert into public.leads (cliente_id, interes, presupuesto, moneda, etapa, temperatura, marca, modelo, transmision, origen, created_by, proximo_seguimiento) values
  ('20000000-0000-4000-8000-000000000002', 'Ford Ranger automática', 25000, 'USD', 'En negociación', 'Caliente', 'Ford', 'Ranger', 'Automática', 'manual', '00000000-0000-4000-8000-0000000000a1', current_date + 1);

insert into public.ventas (cliente_id, vehiculo_id, fecha, importe, costo, estado, moneda, forma_pago, vendedor_id, observaciones, created_by) values
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000004', current_date - 40, 30000000, 24000000, 'Concretada', 'ARS', 'Transferencia', '00000000-0000-4000-8000-0000000000b2', 'DATO DE DEMOSTRACIÓN', '00000000-0000-4000-8000-0000000000a1');

insert into public.tareas (cliente_id, detalle, fecha, estado, tipo, hora, created_by, responsable_id) values
  ('20000000-0000-4000-8000-000000000001', 'Enviar fotos del Cronos a Carla', current_date, 'Pendiente', 'mensaje', '17:00', '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000b2'),
  ('20000000-0000-4000-8000-000000000002', 'Llamar a Diego por la Ranger', current_date - 1, 'Pendiente', 'llamada', '10:00', '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000b2');

insert into public.publicaciones (vehiculo_id, canal, modo, estado, ultimo_sync, url) values
  ('10000000-0000-4000-8000-000000000001', 'web', 'automatico', 'Publicado', now(), '/web/?unidad=toyota-hilux-srv-2020-100000'),
  ('10000000-0000-4000-8000-000000000003', 'web', 'automatico', 'Publicado', now(), '/web/?unidad=fiat-cronos-drive-2022-100000'),
  ('10000000-0000-4000-8000-000000000001', 'instagram', 'manual', 'Publicado', now() - interval '10 days', null)
on conflict do nothing;

insert into public.oportunidades (url, url_normalizada, origen, estado, marca, modelo, version, anio, kilometraje, transmision, precio, moneda, ubicacion, distancia_km,
  precio_historial, comparables, calidad_datos, notas, detectada_at, verificada_at) values
  ('https://auto.mercadolibre.com.ar/MLA-900000001-ford-ranger-xlt-32-at-2019-_JM', 'mercadolibre:MLA900000001', 'MercadoLibre', 'Nueva', 'Ford', 'Ranger', 'XLT 3.2', 2019, 118000, 'Automática',
   27500000, 'ARS', 'Comodoro Rivadavia', 440, '[{"precio": 29000000, "fecha": "2026-11-25"}]',
   '[{"precio": 35500000, "moneda": "ARS", "fuente": "Stock propio (demo)", "fecha": "2026-12-01"}, {"precio": 34000000, "moneda": "ARS", "fuente": "MercadoLibre (demo)", "fecha": "2026-12-05"}, {"precio": 36500000, "moneda": "ARS", "fuente": "Autocosmos (demo)", "fecha": "2026-12-03"}]',
   '{"marca": "publicado", "modelo": "publicado", "anio": "publicado", "kilometraje": "publicado", "precio": "publicado", "ubicacion": "publicado", "distancia_km": "estimado"}', 'DATO DE DEMOSTRACIÓN', now() - interval '2 days', now() - interval '3 hours');

-- Administración (demo): gastos, comisión, consignación y expediente
insert into public.gastos (fecha, categoria, concepto, monto, moneda, vehiculo_id, medio_pago, proveedor, created_by) values
  (current_date - 2, 'Preparación del vehículo', 'Pulido y tapizado Hilux', 450000, 'ARS', '10000000-0000-4000-8000-000000000001', 'Transferencia', 'Detailing Sur (demo)', '00000000-0000-4000-8000-0000000000a1'),
  (current_date - 5, 'Taller y repuestos', 'Service y pastillas de freno Ranger', 380000, 'ARS', '10000000-0000-4000-8000-000000000002', 'Efectivo', 'Taller Patagonia (demo)', '00000000-0000-4000-8000-0000000000b2'),
  (current_date - 8, 'Publicidad', 'Pauta Instagram del mes', 120000, 'ARS', null, 'Tarjeta', 'Meta', '00000000-0000-4000-8000-0000000000a1'),
  (current_date - 1, 'Alquiler', 'Alquiler del local', 900000, 'ARS', null, 'Transferencia', null, '00000000-0000-4000-8000-0000000000a1'),
  (current_date - 38, 'Gestoría y trámites', 'Transferencia Amarok', 210000, 'ARS', '10000000-0000-4000-8000-000000000004', 'Transferencia', 'Gestoría Centro (demo)', '00000000-0000-4000-8000-0000000000a1');
update public.vehiculos set consignado = true, tipo_operacion = 'Consignación' where id = '10000000-0000-4000-8000-000000000002';
insert into public.consignaciones (vehiculo_id, propietario_nombre, propietario_telefono, precio_pretendido, moneda, comision_tipo, comision_valor, fecha_inicio, vence, notas, created_by) values
  ('10000000-0000-4000-8000-000000000002', 'Raúl Benítez (demo)', '297 455-9090', 31000000, 'ARS', 'porcentaje', 5, current_date - 20, current_date + 5, 'DATO DE DEMOSTRACIÓN · Acepta permuta menor.', '00000000-0000-4000-8000-0000000000a1');
insert into public.comisiones (venta_id, vendedor_id, base, porcentaje, monto, moneda, estado, created_by)
select id, '00000000-0000-4000-8000-0000000000b2', 'ganancia', 10, 600000, 'ARS', 'Pendiente', '00000000-0000-4000-8000-0000000000a1' from public.ventas where vehiculo_id = '10000000-0000-4000-8000-000000000004';
insert into public.expedientes (tipo, estado, vehiculo_id, venta_id, cliente_id, responsable_id, vence, gestor, checklist, created_by)
select 'Transferencia', 'En trámite', vehiculo_id, id, cliente_id, '00000000-0000-4000-8000-0000000000b2', current_date - 3, 'Gestoría Centro (demo)',
  '[{"t":"Formulario 08 firmado y certificado","ok":true},{"t":"Informe de dominio","ok":true},{"t":"Verificación policial","ok":true},{"t":"Libre deuda de patentes","ok":false},{"t":"Turno en el registro","ok":false},{"t":"Título y cédula nuevos","ok":false}]'::jsonb,
  '00000000-0000-4000-8000-0000000000a1' from public.ventas where vehiculo_id = '10000000-0000-4000-8000-000000000004';
