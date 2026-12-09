-- PASO 1 · SOLO LECTURA. No cambia nada.
-- Pegalo en Supabase › SQL Editor › Run y copiá el resultado (una sola celda) para revisarlo antes de aplicar.
select jsonb_pretty(jsonb_build_object(
  'columnas', (
    select jsonb_object_agg(table_name, cols) from (
      select table_name, jsonb_agg(column_name || ':' || data_type order by ordinal_position) cols
      from information_schema.columns
      where table_schema = 'public' and table_name in ('clientes','vehiculos','ventas','tareas','leads','profiles')
      group by table_name) x),
  'reglas_estado', (
    select jsonb_object_agg(conrelid::regclass::text || '.' || conname, pg_get_constraintdef(oid))
    from pg_constraint where connamespace = 'public'::regnamespace and contype = 'c'),
  'estados_tareas_en_uso', (select jsonb_object_agg(coalesce(estado, '(vacío)'), n) from (select estado, count(*) n from public.tareas group by estado) t),
  'tablas_nuevas_ya_existentes', (
    select coalesce(jsonb_agg(table_name), '[]') from information_schema.tables
    where table_schema = 'public' and table_name in ('parametros','permutas','oportunidades','alertas','consultas','mensajes','publicaciones','auditoria','asistente_ejecuciones')),
  'funciones', (
    select coalesce(jsonb_agg(proname), '[]') from pg_proc
    where pronamespace = 'public'::regnamespace and proname in ('has_profile','is_admin','normalizar_telefono','asistente_ejecutar','web_catalogo')),
  'roles', (select jsonb_object_agg(coalesce(rol, '(vacío)'), n) from (select rol, count(*) n from public.profiles group by rol) r),
  'filas', jsonb_build_object(
    'clientes', (select count(*) from public.clientes), 'vehiculos', (select count(*) from public.vehiculos),
    'ventas', (select count(*) from public.ventas), 'tareas', (select count(*) from public.tareas),
    'leads', (select count(*) from public.leads)),
  'pgcrypto', exists (select 1 from pg_extension where extname = 'pgcrypto')
)) as verificacion;
