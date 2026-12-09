-- PASO 2 · APLICA LOS CAMBIOS. Hacelo después de la copia de seguridad y del paso 1.
-- Todo corre en una sola transacción: si algo falla, no queda nada aplicado y los datos siguen igual.
-- Generado con supabase/produccion/generar.mjs desde la migración (no editar a mano).
begin;

-- CostichCRM · Asistente operativo (fases 1, 2, 3 parcial, 5 y 6 parcial)
-- Migración INCREMENTAL y COMPATIBLE: solo agrega columnas/tablas/funciones.
-- No borra ni modifica datos existentes. Se puede ejecutar más de una vez.
-- Aplicar primero en un proyecto de prueba; luego en producción con autorización.

create extension if not exists pgcrypto;

-- ───────────────────────── Configuración ─────────────────────────
create table if not exists public.parametros (
  clave text primary key,
  valor jsonb not null,
  descripcion text,
  updated_at timestamptz not null default now()
);
alter table public.parametros enable row level security;
drop policy if exists "parametros read team" on public.parametros;
create policy "parametros read team" on public.parametros for select to authenticated using ((select private.is_member()));
drop policy if exists "parametros write admin" on public.parametros;
create policy "parametros write admin" on public.parametros for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

insert into public.parametros (clave, valor, descripcion) values
  ('costos_compra', '{"traslado_ars_por_km": 1800, "acondicionamiento_ars": 450000, "gestoria_ars": 350000, "otros_ars": 0, "margen_objetivo_pct": 12}', 'Valores configurables para calcular costo de llegada y precio máximo de compra'),
  ('stock', '{"dias_alerta": 60}', 'Días en stock a partir de los cuales se alerta'),
  ('reservas', '{"dias_vigencia": 7, "avisar_dias_antes": 2}', 'Vigencia de reservas'),
  ('consultas', '{"horas_sin_atender": 2}', 'Horas hasta alertar una consulta sin atender'),
  ('contacto', '{"hora_desde": "09:00", "hora_hasta": "20:00", "dias": [1,2,3,4,5,6]}', 'Horario permitido para mensajes automáticos (hora de Argentina)'),
  ('web', '{"whatsapp": "", "responsable_por_defecto": null}', 'Datos de la web pública')
on conflict (clave) do nothing;

-- ───────────────────────── Clientes ─────────────────────────
alter table public.clientes
  add column if not exists telefono_normalizado text,
  add column if not exists no_contactar boolean not null default false,
  add column if not exists baja_at timestamptz,
  add column if not exists preferencias_contacto jsonb not null default '{}'::jsonb,
  add column if not exists financiacion boolean,
  add column if not exists origen_detalle jsonb not null default '{}'::jsonb;
create index if not exists clientes_tel_norm_idx on public.clientes(telefono_normalizado);

-- Normaliza a formato E.164 argentino de móvil (+549AAAANNNNNN) cuando es posible.
create or replace function public.normalizar_telefono(t text) returns text language plpgsql immutable as $$
declare d text;
begin
  if t is null then return null; end if;
  d := regexp_replace(t, '\D', '', 'g');
  if d = '' then return null; end if;
  if left(d, 2) = '00' then d := substr(d, 3); end if;
  if left(d, 2) = '54' then d := substr(d, 3); end if;
  if left(d, 1) = '9' and length(d) = 11 then d := substr(d, 2); end if;
  if left(d, 1) = '0' then d := substr(d, 2); end if;
  -- quita el "15" de celulares escritos como 0297 15 4123456
  if length(d) = 12 and substr(d, 4, 2) = '15' then d := left(d, 3) || substr(d, 6);
  elsif length(d) = 12 and substr(d, 5, 2) = '15' then d := left(d, 4) || substr(d, 7);
  elsif length(d) = 12 and substr(d, 3, 2) = '15' then d := left(d, 2) || substr(d, 5);
  end if;
  if length(d) = 10 then return '+549' || d; end if;
  return '+' || d;
end $$;

create or replace function public.clientes_tel_trigger() returns trigger language plpgsql as $$
begin
  new.telefono_normalizado := public.normalizar_telefono(coalesce(nullif(new.whatsapp, ''), new.telefono));
  return new;
end $$;
drop trigger if exists clientes_tel on public.clientes;
create trigger clientes_tel before insert or update of telefono, whatsapp on public.clientes
  for each row execute function public.clientes_tel_trigger();
update public.clientes set telefono_normalizado = public.normalizar_telefono(coalesce(nullif(whatsapp, ''), telefono))
  where telefono_normalizado is null and coalesce(whatsapp, telefono) is not null;

-- ───────────────────────── Búsquedas (tabla leads existente) ─────────────────────────
alter table public.leads
  add column if not exists marca text,
  add column if not exists modelo text,
  add column if not exists version text,
  add column if not exists transmision text,
  add column if not exists combustible text,
  add column if not exists carroceria text,
  add column if not exists anio_min integer,
  add column if not exists anio_max integer,
  add column if not exists km_max integer,
  add column if not exists ciudad text,
  add column if not exists financiacion boolean,
  add column if not exists activa boolean not null default true,
  add column if not exists origen text,
  add column if not exists origen_detalle jsonb not null default '{}'::jsonb,
  add column if not exists responsable_id uuid references auth.users(id),
  add column if not exists updated_at timestamptz not null default now();

-- ───────────────────────── Permutas ─────────────────────────
create table if not exists public.permutas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.clientes(id) on delete set null,
  lead_id uuid references public.leads(id) on delete set null,
  venta_id uuid references public.ventas(id) on delete set null,
  marca text, modelo text, version text, anio integer, kilometraje integer, patente text,
  estado text not null default 'A tasar' check (estado in ('A tasar','Tasada','Aceptada','Rechazada','Recibida')),
  valor_pretendido numeric(15,2), valor_tasado numeric(15,2), moneda text default 'ARS',
  tasacion_fuente text, tasacion_fecha date, fotos jsonb not null default '[]'::jsonb, notas text,
  origen text not null default 'manual',
  created_by uuid references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- ───────────────────────── Agenda (tabla tareas existente) ─────────────────────────
alter table public.tareas
  add column if not exists hora time,
  add column if not exists tipo text not null default 'seguimiento',
  add column if not exists responsable_id uuid references auth.users(id),
  add column if not exists lead_id uuid references public.leads(id) on delete set null,
  add column if not exists vehiculo_id uuid references public.vehiculos(id) on delete set null,
  add column if not exists origen text not null default 'manual',
  add column if not exists completada_at timestamptz,
  add column if not exists cancelada_motivo text,
  add column if not exists clave_unica text;
create unique index if not exists tareas_clave_unica_idx on public.tareas(clave_unica) where clave_unica is not null;
-- Se agrega el estado 'Cancelada' (necesario para cancelar seguimientos cuando el cliente responde o pide la baja).
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid = 'public.tareas'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%estado%' loop
    execute format('alter table public.tareas drop constraint %I', c);
  end loop;
  alter table public.tareas add constraint tareas_estado_check check (estado in ('Pendiente','Realizada','Cancelada'));
end $$;

-- ───────────────────────── Vehículos: preparación y publicación ─────────────────────────
alter table public.vehiculos
  add column if not exists slug text,
  add column if not exists publicar_web boolean not null default false,
  add column if not exists precio_publico numeric(15,2),
  add column if not exists moneda_publica text,
  add column if not exists descripcion_publica text,
  add column if not exists fotos jsonb not null default '[]'::jsonb,
  add column if not exists etapa text not null default 'Ingreso',
  add column if not exists ubicacion text,
  add column if not exists responsable_id uuid references auth.users(id),
  add column if not exists consignado boolean not null default false,
  add column if not exists reserva_vence date,
  add column if not exists vendido_at timestamptz;
create unique index if not exists vehiculos_slug_idx on public.vehiculos(slug) where slug is not null;

-- ───────────────────────── Ventas: cotización usada ─────────────────────────
alter table public.ventas
  add column if not exists tc_tipo text,
  add column if not exists tc_valor numeric(15,4),
  add column if not exists tc_fecha date;

-- ───────────────────────── Oportunidades de compra ─────────────────────────
create table if not exists public.oportunidades (
  id uuid primary key default gen_random_uuid(),
  url text, url_normalizada text, origen text not null default 'manual',
  detectada_at timestamptz not null default now(), verificada_at timestamptz,
  estado text not null default 'Nueva' check (estado in ('Nueva','En análisis','Contactada','Ofertada','Comprada','Descartada','No disponible')),
  marca text, modelo text, version text, anio integer, kilometraje integer, transmision text, combustible text, carroceria text,
  precio numeric(15,2), moneda text default 'ARS', ubicacion text, distancia_km integer,
  vendedor_nombre text, vendedor_contacto text,
  precio_historial jsonb not null default '[]'::jsonb,
  comparables jsonb not null default '[]'::jsonb,
  calculo jsonb not null default '{}'::jsonb,
  calidad_datos jsonb not null default '{}'::jsonb,
  duplicado_de uuid references public.oportunidades(id) on delete set null,
  notas text,
  created_by uuid references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists oportunidades_url_idx on public.oportunidades(url_normalizada) where url_normalizada is not null;

-- ───────────────────────── Alertas internas ─────────────────────────
create table if not exists public.alertas (
  id uuid primary key default gen_random_uuid(),
  tipo text not null,
  prioridad text not null default 'normal' check (prioridad in ('baja','normal','alta')),
  titulo text not null, detalle text,
  entidad text, entidad_id uuid,
  datos jsonb not null default '{}'::jsonb,
  clave_unica text not null,
  estado text not null default 'Nueva' check (estado in ('Nueva','Vista','Pospuesta','Resuelta')),
  posponer_hasta timestamptz,
  destinatario_id uuid references auth.users(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists alertas_clave_idx on public.alertas(clave_unica);

-- ───────────────────────── Consultas web y bandeja ─────────────────────────
create table if not exists public.consultas (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('consulta','permuta','visita','busqueda','whatsapp_click')),
  canal text not null default 'web',
  vehiculo_id uuid references public.vehiculos(id) on delete set null,
  cliente_id uuid references public.clientes(id) on delete set null,
  tarea_id uuid references public.tareas(id) on delete set null,
  responsable_id uuid references auth.users(id),
  nombre text, telefono text, telefono_normalizado text, email text, mensaje text,
  datos jsonb not null default '{}'::jsonb,
  pagina text, campania jsonb not null default '{}'::jsonb,
  idempotency_key text not null,
  estado text not null default 'Nueva' check (estado in ('Nueva','Asignada','Respondida','Cerrada','Spam')),
  revision_identidad boolean not null default false,
  created_at timestamptz not null default now(), atendida_at timestamptz
);
create unique index if not exists consultas_idem_idx on public.consultas(idempotency_key);

create table if not exists public.mensajes (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.clientes(id) on delete cascade,
  consulta_id uuid references public.consultas(id) on delete set null,
  tarea_id uuid references public.tareas(id) on delete set null,
  canal text not null default 'whatsapp',
  direccion text not null check (direccion in ('entrante','saliente')),
  texto text not null,
  estado text not null default 'Borrador' check (estado in ('Borrador','Programado','Enviado','Recibido','Cancelado','Error')),
  programado_para timestamptz, enviado_at timestamptz, error text,
  remote_id text, clave_unica text,
  created_by uuid references auth.users(id), created_at timestamptz not null default now()
);
create unique index if not exists mensajes_clave_idx on public.mensajes(clave_unica) where clave_unica is not null;

-- ───────────────────────── Publicaciones por canal ─────────────────────────
create table if not exists public.publicaciones (
  id uuid primary key default gen_random_uuid(),
  vehiculo_id uuid not null references public.vehiculos(id) on delete cascade,
  canal text not null,
  modo text not null default 'manual' check (modo in ('manual','aprobacion','automatico')),
  estado text not null default 'Borrador' check (estado in ('Borrador','Pendiente','Programado','Publicado','Desactualizado','Error','Retirado')),
  texto text, medios jsonb not null default '[]'::jsonb,
  remote_id text, url text, programado_para timestamptz,
  ultimo_sync timestamptz, error text, accion_pendiente text,
  intentos integer not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (vehiculo_id, canal)
);

-- ───────────────────────── Auditoría ─────────────────────────
create table if not exists public.auditoria (
  id bigint generated always as identity primary key,
  tabla text not null, registro_id uuid, accion text not null,
  cambios jsonb, origen text, usuario_id uuid,
  created_at timestamptz not null default now()
);
create or replace function public.auditar() returns trigger language plpgsql security definer set search_path = '' as $$
declare cambios jsonb; k text; o jsonb; n jsonb;
begin
  if tg_op = 'INSERT' then cambios := to_jsonb(new);
  elsif tg_op = 'DELETE' then cambios := to_jsonb(old);
  else
    o := to_jsonb(old); n := to_jsonb(new); cambios := '{}'::jsonb;
    for k in select jsonb_object_keys(n) loop
      if o -> k is distinct from n -> k and k not in ('updated_at') then
        cambios := cambios || jsonb_build_object(k, jsonb_build_array(o -> k, n -> k));
      end if;
    end loop;
    if cambios = '{}'::jsonb then return new; end if;
  end if;
  insert into public.auditoria (tabla, registro_id, accion, cambios, origen, usuario_id)
  values (tg_table_name, coalesce((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'id', null)::uuid,
          lower(tg_op), cambios, coalesce(nullif(current_setting('costich.origen', true), ''), 'manual'), auth.uid());
  return coalesce(new, old);
end $$;
do $$ declare t text; begin
  foreach t in array array['clientes','vehiculos','ventas','tareas','leads','permutas','oportunidades','consultas','mensajes','publicaciones'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.auditar()', t || '_audit', t);
  end loop;
end $$;

-- ───────────────────────── Seguridad (RLS) ─────────────────────────
do $$ declare t text; begin
  foreach t in array array['permutas','oportunidades','alertas','consultas','mensajes','publicaciones'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || ' read team', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select private.is_member()))', t || ' read team', t);
    execute format('drop policy if exists %I on public.%I', t || ' insert team', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select private.is_member()))', t || ' insert team', t);
    execute format('drop policy if exists %I on public.%I', t || ' update team', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select private.is_member())) with check ((select private.is_member()))', t || ' update team', t);
    execute format('drop policy if exists %I on public.%I', t || ' delete admin', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select private.is_admin()))', t || ' delete admin', t);
  end loop;
end $$;
alter table public.auditoria enable row level security;
drop policy if exists "auditoria read admin" on public.auditoria;
create policy "auditoria read admin" on public.auditoria for select to authenticated using ((select private.is_admin()));

-- ───────────────────────── Web pública: catálogo (solo datos aprobados) ─────────────────────────
create or replace function public.web_catalogo() returns table (
  slug text, marca text, modelo text, version text, anio integer, kilometraje integer, color text,
  combustible text, transmision text, carroceria text, precio numeric, moneda text,
  descripcion text, fotos jsonb, estado text, ubicacion text, actualizado timestamptz
) language sql stable security definer set search_path = '' as $$
  select v.slug, v.marca, v.modelo, v.version, v.anio, v.kilometraje, v.color, v.combustible, v.transmision, v.carroceria,
         case when v.estado = 'Vendido' then null else v.precio_publico end,
         coalesce(v.moneda_publica, v.moneda, 'ARS'), v.descripcion_publica,
         case when jsonb_array_length(v.fotos) > 0 then v.fotos when v.foto_url is not null then jsonb_build_array(v.foto_url) else '[]'::jsonb end,
         v.estado, v.ubicacion, v.updated_at
  from public.vehiculos v
  where v.publicar_web and v.slug is not null
    and (v.estado in ('Disponible','Reservado') or (v.estado = 'Vendido' and v.vendido_at > now() - interval '60 days'))
  order by (v.estado = 'Disponible') desc, v.updated_at desc
$$;
revoke all on function public.web_catalogo() from public;
grant execute on function public.web_catalogo() to anon, authenticated;

-- ───────────────────────── Web pública: recepción de consultas ─────────────────────────
create or replace function public.web_recibir_consulta(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k text := nullif(trim(p ->> 'idempotency_key'), '');
  tipo text := coalesce(p ->> 'tipo', 'consulta');
  nombre text := left(trim(coalesce(p ->> 'nombre', '')), 120);
  tel text := left(trim(coalesce(p ->> 'telefono', '')), 40);
  telnorm text; email text := left(lower(trim(coalesce(p ->> 'email', ''))), 160);
  msg text := left(coalesce(p ->> 'mensaje', ''), 2000);
  veh record; cli uuid; n_cli integer; resp uuid; tid uuid; cid uuid; existente record; detalle text; recientes integer;
begin
  select null::uuid as id, null::text as marca, null::text as modelo, null::integer as anio, null::uuid as responsable_id into veh;
  if k is null or length(k) < 8 then raise exception 'idempotency_key requerida'; end if;
  select id, tarea_id into existente from public.consultas where idempotency_key = k;
  if found then return jsonb_build_object('ok', true, 'id', existente.id, 'duplicada', true); end if;
  if coalesce(p ->> 'website', '') <> '' then return jsonb_build_object('ok', true, 'id', null); end if; -- honeypot
  if tipo not in ('consulta','permuta','visita','busqueda','whatsapp_click') then raise exception 'tipo inválido'; end if;
  if tipo <> 'whatsapp_click' then
    if length(nombre) < 2 then raise exception 'Ingresá tu nombre'; end if;
    telnorm := public.normalizar_telefono(tel);
    if telnorm is null or length(regexp_replace(telnorm, '\D', '', 'g')) < 10 then raise exception 'Ingresá un teléfono válido'; end if;
    if email <> '' and email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Email inválido'; end if;
    select count(*) into recientes from public.consultas where telefono_normalizado = telnorm and created_at > now() - interval '10 minutes';
    if recientes >= 5 then raise exception 'Demasiadas consultas seguidas. Probá en unos minutos.'; end if;
  end if;
  if nullif(p ->> 'unidad', '') is not null then
    select id, marca, modelo, anio, responsable_id into veh from public.vehiculos where slug = p ->> 'unidad' and publicar_web;
  end if;
  if tipo = 'whatsapp_click' then
    insert into public.consultas (tipo, vehiculo_id, pagina, campania, idempotency_key, estado)
    values (tipo, veh.id, left(p ->> 'pagina', 500), coalesce(p -> 'campania', '{}'::jsonb), k, 'Cerrada') returning id into cid;
    return jsonb_build_object('ok', true, 'id', cid);
  end if;
  select count(*), min(id::text)::uuid into n_cli, cli from public.clientes where telefono_normalizado = telnorm;
  if n_cli <> 1 then cli := null; end if;
  if cli is null then
    perform set_config('costich.origen', 'web', true);
    insert into public.clientes (nombre, telefono, email, origen, estado, interes, nota)
    values (nombre, tel, nullif(email, ''), 'Web', 'Nuevo',
            case when veh.id is not null then concat_ws(' ', veh.marca, veh.modelo, veh.anio) else left(p #>> '{datos,busca}', 200) end,
            'Alta automática desde la web')
    returning id into cli;
  end if;
  resp := coalesce(veh.responsable_id, (select (valor ->> 'responsable_por_defecto')::uuid from public.parametros where clave = 'web'));
  detalle := case tipo when 'permuta' then 'Responder solicitud de permuta' when 'visita' then 'Confirmar visita solicitada'
             when 'busqueda' then 'Buscar vehículo pedido' else 'Responder consulta web' end
             || coalesce(' · ' || nullif(concat_ws(' ', veh.marca, veh.modelo, veh.anio), ''), '') || ' · ' || nombre;
  perform set_config('costich.origen', 'web', true);
  insert into public.tareas (cliente_id, detalle, fecha, hora, tipo, estado, responsable_id, vehiculo_id, origen, clave_unica)
  values (cli, detalle, (now() at time zone 'America/Argentina/Buenos_Aires')::date,
          (now() at time zone 'America/Argentina/Buenos_Aires')::time(0), 'consulta', 'Pendiente', resp, veh.id, 'web', 'consulta:' || k)
  returning id into tid;
  insert into public.consultas (tipo, vehiculo_id, cliente_id, tarea_id, responsable_id, nombre, telefono, telefono_normalizado, email, mensaje,
                                datos, pagina, campania, idempotency_key, estado, revision_identidad)
  values (tipo, veh.id, cli, tid, resp, nombre, tel, telnorm, nullif(email, ''), msg, coalesce(p -> 'datos', '{}'::jsonb),
          left(p ->> 'pagina', 500), coalesce(p -> 'campania', '{}'::jsonb), k, case when resp is null then 'Nueva' else 'Asignada' end, n_cli > 1)
  returning id into cid;
  if tipo = 'permuta' and p -> 'datos' ? 'permuta_modelo' then
    insert into public.permutas (cliente_id, marca, modelo, anio, kilometraje, notas, origen)
    values (cli, p #>> '{datos,permuta_marca}', p #>> '{datos,permuta_modelo}', nullif(p #>> '{datos,permuta_anio}', '')::integer,
            nullif(regexp_replace(coalesce(p #>> '{datos,permuta_km}', ''), '\D', '', 'g'), '')::integer, msg, 'web');
  end if;
  insert into public.mensajes (cliente_id, consulta_id, canal, direccion, texto, estado)
  values (cli, cid, 'web', 'entrante', coalesce(nullif(msg, ''), initcap(tipo) || ' desde la web'), 'Recibido');
  insert into public.alertas (tipo, prioridad, titulo, detalle, entidad, entidad_id, clave_unica, destinatario_id)
  values ('consulta_web', 'alta', 'Nueva ' || tipo || ' web: ' || nombre, detalle, 'consultas', cid, 'consulta:' || k, resp)
  on conflict (clave_unica) do nothing;
  return jsonb_build_object('ok', true, 'id', cid);
end $$;
revoke all on function public.web_recibir_consulta(jsonb) from public;
grant execute on function public.web_recibir_consulta(jsonb) to anon, authenticated;

-- ───────────────────────── Respuesta / baja de un cliente ─────────────────────────
-- Registra un mensaje entrante y cancela los seguimientos automáticos pendientes.
create or replace function public.registrar_respuesta_cliente(p_cliente uuid, p_texto text, p_canal text default 'whatsapp') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare es_baja boolean; canceladas integer := 0; t integer := 0;
begin
  if not private.is_member() then raise exception 'Sin permiso'; end if;
  es_baja := p_texto ~* '\m(baja|no me (escriban|contacten|manden)|dejen de|stop|no quiero (mas|más) mensajes)\M';
  insert into public.mensajes (cliente_id, canal, direccion, texto, estado, created_by)
  values (p_cliente, p_canal, 'entrante', p_texto, 'Recibido', auth.uid());
  update public.mensajes set estado = 'Cancelado', error = case when es_baja then 'Cliente pidió la baja' else 'Cliente respondió' end
   where cliente_id = p_cliente and direccion = 'saliente' and estado = 'Programado';
  get diagnostics canceladas = row_count;
  update public.tareas set estado = 'Cancelada', cancelada_motivo = case when es_baja then 'Cliente pidió la baja' else 'Cliente respondió' end
   where cliente_id = p_cliente and estado = 'Pendiente' and tipo = 'mensaje_programado';
  get diagnostics t = row_count;
  if es_baja then update public.clientes set no_contactar = true, baja_at = now() where id = p_cliente; end if;
  return jsonb_build_object('baja', es_baja, 'mensajes_cancelados', canceladas, 'tareas_canceladas', t);
end $$;
revoke all on function public.registrar_respuesta_cliente(uuid, text, text) from public;
grant execute on function public.registrar_respuesta_cliente(uuid, text, text) to authenticated;

-- Comprueba, justo antes de enviar, si un mensaje programado sigue siendo válido.
create or replace function public.puede_enviar(p_mensaje uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m record; c record; respondio boolean; cerrada boolean;
begin
  select * into m from public.mensajes where id = p_mensaje;
  if not found or m.estado <> 'Programado' then return jsonb_build_object('ok', false, 'motivo', 'El mensaje ya no está programado'); end if;
  select * into c from public.clientes where id = m.cliente_id;
  if c.no_contactar then return jsonb_build_object('ok', false, 'motivo', 'El cliente pidió no ser contactado'); end if;
  select exists(select 1 from public.mensajes where cliente_id = m.cliente_id and direccion = 'entrante' and created_at > m.created_at) into respondio;
  if respondio then return jsonb_build_object('ok', false, 'motivo', 'El cliente respondió después de programarse'); end if;
  select exists(select 1 from public.ventas where cliente_id = m.cliente_id and estado = 'Concretada' and created_at > m.created_at) into cerrada;
  if cerrada or c.estado in ('Cerrado','Perdido') then return jsonb_build_object('ok', false, 'motivo', 'La operación está cerrada'); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.puede_enviar(uuid) from public;
grant execute on function public.puede_enviar(uuid) to authenticated;

-- updated_at automático
create or replace function public.tocar_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
do $$ declare t text; begin
  foreach t in array array['vehiculos','leads','permutas','oportunidades','alertas','publicaciones'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.tocar_updated_at()', t || '_touch', t);
  end loop;
end $$;

-- Cuando un vehículo publicado cambia de precio o estado, la web lo refleja al instante (lee web_catalogo);
-- los demás canales quedan marcados como "Desactualizado" con la acción pendiente.
create or replace function public.vehiculo_cambio_publicacion() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.estado = 'Vendido' and old.estado is distinct from 'Vendido' then new.vendido_at := now(); end if;
  if (new.precio_publico is distinct from old.precio_publico) or (new.estado is distinct from old.estado) then
    update public.publicaciones
       set estado = case when canal = 'web' then estado else 'Desactualizado' end,
           accion_pendiente = case
             when canal = 'web' then null
             when new.estado = 'Vendido' then 'Marcar como vendida o retirar la publicación'
             when new.estado = 'Reservado' then 'Indicar que la unidad está reservada'
             else 'Actualizar precio a ' || coalesce(case when coalesce(new.moneda_publica, new.moneda) = 'USD' then 'US$ ' else '$ ' end || replace(to_char(new.precio_publico, 'FM999G999G999G990'), ',', '.'), 'consultar') end,
           ultimo_sync = case when canal = 'web' then now() else ultimo_sync end
     where vehiculo_id = new.id and estado in ('Publicado','Desactualizado','Programado');
  end if;
  return new;
end $$;
drop trigger if exists vehiculos_publicacion on public.vehiculos;
create trigger vehiculos_publicacion before update on public.vehiculos for each row execute function public.vehiculo_cambio_publicacion();

-- ───────────────────────── Asistente: ejecución de acciones tipadas ─────────────────────────
-- El cliente (navegador) transcribe e interpreta; aquí solo se EJECUTAN acciones tipadas y validadas,
-- en una única transacción y con clave de idempotencia (un reintento no duplica nada).
create table if not exists public.asistente_ejecuciones (
  clave text primary key,
  usuario_id uuid references auth.users(id),
  texto text,
  acciones jsonb not null,
  resultado jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.asistente_ejecuciones enable row level security;
drop policy if exists "asistente read own or admin" on public.asistente_ejecuciones;
create policy "asistente read own or admin" on public.asistente_ejecuciones for select to authenticated
  using (usuario_id = (select auth.uid()) or (select private.is_admin()));

create or replace function public.texto_busqueda(t text) returns text language sql immutable as $$
  select lower(regexp_replace(translate(coalesce(t, ''), 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun'), '\s+', ' ', 'g'))
$$;

create or replace function public.asistente_ejecutar(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  k text := nullif(trim(p ->> 'clave'), '');
  previo jsonb;
  c jsonb := coalesce(p -> 'cliente', '{}'::jsonb);
  b jsonb := p -> 'busqueda';
  pm jsonb := p -> 'permuta';
  t jsonb; i integer := 0;
  cli uuid; cli_nuevo boolean := false; n integer; telnorm text; actual record;
  lead uuid; perm uuid; tid uuid; tareas uuid[] := '{}'; guardado jsonb := '[]'::jsonb; conflictos jsonb := '[]'::jsonb;
  candidatos jsonb; res jsonb; tipo_tarea text; fecha_tarea date; hora_tarea time;
begin
  if uid is null or not private.is_member() then raise exception 'Sin permiso para usar el asistente'; end if;
  if k is null or length(k) < 8 then raise exception 'Falta la clave de la operación'; end if;
  select e.resultado into previo from public.asistente_ejecuciones e where e.clave = k;
  if found then return previo || jsonb_build_object('duplicada', true); end if;
  perform set_config('costich.origen', 'asistente', true);

  -- 1) Identificar al cliente
  if nullif(c ->> 'id', '') is not null then
    select id into cli from public.clientes where id = (c ->> 'id')::uuid;
    if cli is null then raise exception 'El cliente indicado no existe'; end if;
  elsif nullif(trim(c ->> 'nombre'), '') is not null or nullif(c ->> 'telefono', '') is not null then
    telnorm := public.normalizar_telefono(c ->> 'telefono');
    if telnorm is not null then
      select count(*), min(id::text)::uuid into n, cli from public.clientes where telefono_normalizado = telnorm;
      if n > 1 then
        select jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'telefono', telefono, 'localidad', localidad)) into candidatos
          from public.clientes where telefono_normalizado = telnorm;
        return jsonb_build_object('ok', false, 'aclaracion', 'Hay ' || n || ' clientes con ese teléfono. ¿Cuál es?', 'candidatos', candidatos);
      end if;
      if n = 0 then cli := null; end if;
    end if;
    if cli is null and nullif(trim(c ->> 'nombre'), '') is not null and not coalesce((p ->> 'forzar_nuevo')::boolean, false) then
      select count(*), min(id::text)::uuid into n, cli from public.clientes
        where public.texto_busqueda(nombre) = public.texto_busqueda(trim(c ->> 'nombre'));
      if n > 1 then
        select jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'telefono', telefono, 'localidad', localidad)) into candidatos
          from public.clientes where public.texto_busqueda(nombre) = public.texto_busqueda(trim(c ->> 'nombre'));
        return jsonb_build_object('ok', false, 'aclaracion', 'Hay ' || n || ' clientes llamados ' || (c ->> 'nombre') || '. ¿Cuál es?', 'candidatos', candidatos);
      end if;
      if n = 1 then
        select * into actual from public.clientes where id = cli;
        if telnorm is not null and actual.telefono_normalizado is not null and actual.telefono_normalizado <> telnorm then
          return jsonb_build_object('ok', false, 'aclaracion', 'Ya existe ' || actual.nombre || ' con otro teléfono (' || coalesce(actual.telefono, '') || '). ¿Es la misma persona o es un cliente nuevo?',
            'candidatos', jsonb_build_array(jsonb_build_object('id', actual.id, 'nombre', actual.nombre, 'telefono', actual.telefono, 'localidad', actual.localidad)), 'permite_nuevo', true);
        end if;
      else cli := null;
      end if;
    end if;
    if cli is null then
      insert into public.clientes (nombre, telefono, localidad, email, origen, estado, interes, presupuesto, moneda, financiacion, created_by, origen_detalle)
      values (coalesce(nullif(trim(c ->> 'nombre'), ''), 'Cliente sin nombre'), nullif(c ->> 'telefono', ''), nullif(c ->> 'localidad', ''),
              nullif(c ->> 'email', ''), coalesce(nullif(c ->> 'origen', ''), 'Otro'), 'Nuevo', b ->> 'interes',
              nullif(b ->> 'presupuesto', '')::numeric, nullif(b ->> 'moneda', ''), (b ->> 'financiacion')::boolean, uid,
              jsonb_build_object('fuente', 'asistente', 'texto', left(p ->> 'texto_original', 500)))
      returning id into cli;
      cli_nuevo := true;
      guardado := guardado || jsonb_build_array('Cliente nuevo: ' || coalesce(nullif(trim(c ->> 'nombre'), ''), 'sin nombre'));
    end if;
  end if;

  -- 2) Completar datos vacíos sin pisar los existentes (los distintos quedan para revisión)
  if cli is not null and not cli_nuevo then
    select * into actual from public.clientes where id = cli;
    if nullif(c ->> 'telefono', '') is not null and coalesce(actual.telefono, '') = '' then
      update public.clientes set telefono = c ->> 'telefono' where id = cli; guardado := guardado || jsonb_build_array('Teléfono agregado');
    end if;
    if nullif(c ->> 'localidad', '') is not null then
      if coalesce(actual.localidad, '') = '' then update public.clientes set localidad = c ->> 'localidad' where id = cli; guardado := guardado || jsonb_build_array('Localidad: ' || (c ->> 'localidad'));
      elsif public.texto_busqueda(actual.localidad) <> public.texto_busqueda(c ->> 'localidad') then
        conflictos := conflictos || jsonb_build_array(jsonb_build_object('campo', 'localidad', 'actual', actual.localidad, 'nuevo', c ->> 'localidad'));
      end if;
    end if;
    if b is not null and nullif(b ->> 'presupuesto', '') is not null and actual.presupuesto is not null
       and (actual.presupuesto <> (b ->> 'presupuesto')::numeric or coalesce(actual.moneda, '') <> coalesce(b ->> 'moneda', '')) then
      conflictos := conflictos || jsonb_build_array(jsonb_build_object('campo', 'presupuesto', 'actual', concat_ws(' ', actual.moneda, actual.presupuesto), 'nuevo', concat_ws(' ', b ->> 'moneda', b ->> 'presupuesto')));
    elsif b is not null and nullif(b ->> 'presupuesto', '') is not null then
      update public.clientes set presupuesto = (b ->> 'presupuesto')::numeric, moneda = b ->> 'moneda' where id = cli;
    end if;
    if b is not null and coalesce(actual.interes, '') = '' and nullif(b ->> 'interes', '') is not null then
      update public.clientes set interes = b ->> 'interes' where id = cli;
    end if;
    if jsonb_array_length(conflictos) > 0 then
      update public.clientes set nota = concat_ws(E'\n', nullif(nota, ''), '[Revisar ' || to_char(now() at time zone 'America/Argentina/Buenos_Aires', 'DD/MM HH24:MI') || ' · asistente] Dato distinto: ' ||
        (select string_agg((x ->> 'campo') || ' ' || (x ->> 'actual') || ' → ' || (x ->> 'nuevo'), '; ') from jsonb_array_elements(conflictos) x)) where id = cli;
    end if;
  end if;

  -- 3) Búsqueda activa (tabla leads). Si ya hay una activa del mismo modelo, se actualiza.
  if b is not null and cli is not null then
    select id into lead from public.leads where cliente_id = cli and activa
      and public.texto_busqueda(coalesce(modelo, interes)) = public.texto_busqueda(coalesce(b ->> 'modelo', b ->> 'interes')) limit 1;
    if lead is null then
      insert into public.leads (cliente_id, interes, presupuesto, moneda, etapa, temperatura, marca, modelo, version, transmision, combustible, carroceria,
                                anio_min, anio_max, km_max, ciudad, financiacion, origen, origen_detalle, responsable_id, created_by, ultimo_contacto)
      values (cli, b ->> 'interes', nullif(b ->> 'presupuesto', '')::numeric, coalesce(nullif(b ->> 'moneda', ''), 'ARS'), 'Nuevo', 'Tibio',
              b ->> 'marca', b ->> 'modelo', b ->> 'version', b ->> 'transmision', b ->> 'combustible', b ->> 'carroceria',
              nullif(b ->> 'anio_min', '')::int, nullif(b ->> 'anio_max', '')::int, nullif(b ->> 'km_max', '')::int, b ->> 'ciudad',
              (b ->> 'financiacion')::boolean, 'asistente', jsonb_build_object('texto', left(p ->> 'texto_original', 500)), uid, uid,
              (now() at time zone 'America/Argentina/Buenos_Aires')::date)
      returning id into lead;
      guardado := guardado || jsonb_build_array('Búsqueda: ' || coalesce(b ->> 'interes', concat_ws(' ', b ->> 'marca', b ->> 'modelo')));
    else
      update public.leads set
        presupuesto = coalesce(nullif(b ->> 'presupuesto', '')::numeric, presupuesto), moneda = coalesce(nullif(b ->> 'moneda', ''), moneda),
        transmision = coalesce(b ->> 'transmision', transmision), ciudad = coalesce(b ->> 'ciudad', ciudad),
        financiacion = coalesce((b ->> 'financiacion')::boolean, financiacion), ultimo_contacto = (now() at time zone 'America/Argentina/Buenos_Aires')::date
      where id = lead;
      guardado := guardado || jsonb_build_array('Búsqueda existente actualizada');
    end if;
  end if;

  -- 4) Permuta ofrecida
  if pm is not null and cli is not null then
    insert into public.permutas (cliente_id, lead_id, marca, modelo, version, anio, kilometraje, valor_pretendido, moneda, notas, origen, created_by)
    values (cli, lead, pm ->> 'marca', pm ->> 'modelo', pm ->> 'version', nullif(pm ->> 'anio', '')::int, nullif(pm ->> 'kilometraje', '')::int,
            nullif(pm ->> 'valor_pretendido', '')::numeric, coalesce(nullif(pm ->> 'moneda', ''), 'ARS'), pm ->> 'notas', 'asistente', uid)
    returning id into perm;
    guardado := guardado || jsonb_build_array('Permuta: ' || concat_ws(' ', pm ->> 'marca', pm ->> 'modelo', pm ->> 'anio'));
  end if;

  -- 5) Agenda
  for t in select * from jsonb_array_elements(coalesce(p -> 'tareas', '[]'::jsonb)) loop
    i := i + 1;
    tipo_tarea := coalesce(nullif(t ->> 'tipo', ''), 'seguimiento');
    if tipo_tarea not in ('llamada','visita','entrega','recordatorio','seguimiento','mensaje') then raise exception 'Tipo de tarea inválido: %', tipo_tarea; end if;
    fecha_tarea := (t ->> 'fecha')::date;
    hora_tarea := nullif(t ->> 'hora', '')::time;
    if fecha_tarea is null then raise exception 'Falta la fecha de la tarea'; end if;
    if fecha_tarea < (now() at time zone 'America/Argentina/Buenos_Aires')::date then raise exception 'La fecha % ya pasó', fecha_tarea; end if;
    insert into public.tareas (cliente_id, detalle, fecha, hora, tipo, estado, responsable_id, lead_id, origen, clave_unica, created_by)
    values (cli, left(coalesce(t ->> 'detalle', initcap(tipo_tarea)), 300), fecha_tarea, hora_tarea, tipo_tarea, 'Pendiente', uid, lead, 'asistente', k || ':' || i, uid)
    returning id into tid;
    tareas := tareas || tid;
    guardado := guardado || jsonb_build_array(initcap(tipo_tarea) || ' ' || to_char(fecha_tarea, 'DD/MM') || coalesce(' ' || to_char(hora_tarea, 'HH24:MI'), ''));
    if lead is not null then update public.leads set proximo_seguimiento = least(coalesce(proximo_seguimiento, fecha_tarea), fecha_tarea) where id = lead; end if;
  end loop;

  -- 6) Nota y tarea completada
  if nullif(trim(p ->> 'nota'), '') is not null and cli is not null then
    update public.clientes set nota = concat_ws(E'\n', nullif(nota, ''), to_char(now() at time zone 'America/Argentina/Buenos_Aires', 'DD/MM HH24:MI') || ' · ' || left(p ->> 'nota', 1000)) where id = cli;
    guardado := guardado || jsonb_build_array('Nota agregada');
  end if;
  if nullif(p ->> 'completar_tarea', '') is not null then
    update public.tareas set estado = 'Realizada', completada_at = now() where id = (p ->> 'completar_tarea')::uuid and estado = 'Pendiente';
    get diagnostics n = row_count;
    guardado := guardado || jsonb_build_array(case when n = 1 then 'Tarea marcada como realizada' else 'La tarea ya no estaba pendiente' end);
  end if;

  res := jsonb_build_object('ok', true, 'cliente_id', cli, 'cliente_nuevo', cli_nuevo, 'lead_id', lead, 'permuta_id', perm,
                                  'tarea_ids', to_jsonb(tareas), 'guardado', guardado, 'conflictos', conflictos);
  insert into public.asistente_ejecuciones (clave, usuario_id, texto, acciones, resultado)
  values (k, uid, left(p ->> 'texto_original', 2000), p, res);
  return res;
end $$;
revoke all on function public.asistente_ejecutar(jsonb) from public;
grant execute on function public.asistente_ejecutar(jsonb) to authenticated;

-- Cambios sensibles en unidades: precio público y vencimiento de reserva solo los cambia
-- un administrador o el responsable de la unidad (no afecta los formularios existentes).
create or replace function public.vehiculo_permisos() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if; -- SQL Editor / procesos del servidor
  if (new.precio_publico is distinct from old.precio_publico or new.reserva_vence is distinct from old.reserva_vence)
     and not private.is_admin() and old.responsable_id is distinct from auth.uid() then
    raise exception 'Solo el responsable de la unidad o un administrador puede cambiar el precio público o la reserva';
  end if;
  return new;
end $$;
drop trigger if exists vehiculos_permisos on public.vehiculos;
create trigger vehiculos_permisos before update on public.vehiculos for each row execute function public.vehiculo_permisos();

-- Datos públicos de contacto para la web (solo el WhatsApp de la agencia).
create or replace function public.web_config() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('whatsapp', coalesce((select valor ->> 'whatsapp' from public.parametros where clave = 'web'), ''))
$$;
revoke all on function public.web_config() from public;
grant execute on function public.web_config() to anon, authenticated;

-- Autor de registros creados sin usuario conectado (consultas de la web) o desde funciones del servidor.
-- La app ya completa created_by; esto solo cubre los casos en que viene vacío.
create or replace function private.completar_autor() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.created_by is null then
    new.created_by := coalesce(
      auth.uid(),
      (select (valor ->> 'responsable_por_defecto')::uuid from public.parametros where clave = 'web'
         and exists (select 1 from public.profiles pr where pr.id = (valor ->> 'responsable_por_defecto')::uuid)),
      (select id from public.profiles where rol = 'admin' order by created_at limit 1));
  end if;
  return new;
end $$;
revoke all on function private.completar_autor() from public;
do $$ declare t text; begin
  foreach t in array array['clientes','vehiculos','ventas','tareas','leads'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_autor', t);
    execute format('create trigger %I before insert on public.%I for each row execute function private.completar_autor()', t || '_autor', t);
  end loop;
end $$;

-- Endurecimiento: Supabase da permiso de ejecución a anon por defecto. Solo quedan públicas las funciones web_*.
revoke execute on function public.asistente_ejecutar(jsonb), public.puede_enviar(uuid),
  public.registrar_respuesta_cliente(uuid, text, text) from anon;
revoke execute on function public.auditar(), public.vehiculo_cambio_publicacion(), public.vehiculo_permisos(),
  public.clientes_tel_trigger(), public.tocar_updated_at(), private.completar_autor() from anon, authenticated;
alter function public.normalizar_telefono(text) set search_path = '';
alter function public.clientes_tel_trigger() set search_path = '';
alter function public.tocar_updated_at() set search_path = '';
alter function public.texto_busqueda(text) set search_path = '';


-- Comprobación: si algo de esto falta, la transacción se cancela.
do $$ begin
  if to_regclass('public.alertas') is null or to_regprocedure('public.asistente_ejecutar(jsonb)') is null or to_regprocedure('public.web_catalogo()') is null then
    raise exception 'La migración no quedó completa: no se aplicó nada';
  end if;
end $$;

commit;

select 'Listo: asistente operativo instalado' as resultado,
  (select count(*) from public.clientes) as clientes, (select count(*) from public.vehiculos) as vehiculos,
  (select count(*) from public.ventas) as ventas, (select count(*) from public.tareas) as tareas;
