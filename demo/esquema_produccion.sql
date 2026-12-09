-- Réplica del esquema REAL de producción (proyecto CostichCRM en Supabase), leída el 09/12/2026:
-- columnas, valores por defecto, reglas, índices, funciones private.*, disparadores y políticas RLS.
-- Solo para pruebas locales (PGlite) y modo demo. NO aplicar en Supabase.

-- ── Supabase: auth y roles (simulados) ──
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create or replace function auth.role() returns text language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon')
$$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create schema if not exists private;

-- ── Tablas ──
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null default '',
  rol text not null default 'vendedor' check (rol in ('admin','vendedor')),
  created_at timestamptz not null default now()
);
create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null, telefono text, interes text,
  estado text not null default 'Nuevo' check (estado in ('Nuevo','Contactado','Negociación','Cerrado','Perdido')),
  nota text, created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  dni_cuit text, email text, whatsapp text, localidad text, provincia text, fecha_nacimiento date,
  vendedor_asignado uuid references public.profiles(id) on delete set null, origen text,
  presupuesto numeric check (presupuesto is null or presupuesto >= 0),
  moneda text default 'USD' check (moneda in ('USD','ARS')), forma_pago text
);
create index clientes_estado_idx on public.clientes(estado);
create index clientes_nombre_idx on public.clientes(nombre);
create table public.vehiculos (
  id uuid primary key default gen_random_uuid(),
  marca text, modelo text, anio integer check (anio >= 1900 and anio <= 2100), patente text,
  costo numeric not null default 0 check (costo >= 0), precio numeric not null default 0 check (precio >= 0),
  estado text not null default 'Disponible' check (estado in ('Disponible','Reservado','Vendido')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  version text, kilometraje integer not null default 0 check (kilometraje >= 0), color text, combustible text, transmision text,
  carroceria text, chasis text, motor text, moneda text not null default 'USD' check (moneda in ('USD','ARS')),
  fecha_ingreso date, proveedor text, tipo_operacion text, foto_url text, observaciones text,
  costo_reposicion numeric, reposicion_fuente text, reposicion_url text, reposicion_fecha date, reposicion_tipo text,
  precio_oficial_referencia numeric, precio_oficial_fuente text, precio_oficial_fecha date,
  gastos_administrativos numeric check (gastos_administrativos >= 0), precio_minimo_venta numeric
);
create index vehiculos_estado_idx on public.vehiculos(estado);
create table public.ventas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.clientes(id) on delete set null,
  vehiculo_id uuid references public.vehiculos(id) on delete set null,
  fecha date not null default current_date,
  importe numeric not null default 0 check (importe >= 0), costo numeric not null default 0 check (costo >= 0),
  estado text not null default 'Pendiente' check (estado in ('Pendiente','Concretada','Entregada','Cancelada')),
  created_by uuid not null references auth.users(id), created_at timestamptz not null default now(),
  moneda text not null default 'ARS' check (moneda in ('ARS','USD')), forma_pago text not null default 'Efectivo',
  senia numeric not null default 0 check (senia >= 0), vendedor_id uuid references public.profiles(id) on delete set null, observaciones text
);
create index ventas_fecha_idx on public.ventas(fecha);
create index ventas_vehiculo_idx on public.ventas(vehiculo_id);
create unique index ventas_vehiculo_activo_unique on public.ventas(vehiculo_id) where vehiculo_id is not null and estado in ('Concretada','Entregada');
create table public.tareas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.clientes(id) on delete set null,
  detalle text not null, fecha date not null default current_date,
  estado text not null default 'Pendiente' constraint tareas_estado_check check (estado in ('Pendiente','Realizada')),
  created_by uuid not null references auth.users(id), created_at timestamptz not null default now()
);
create index tareas_fecha_idx on public.tareas(fecha);
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  interes text, presupuesto numeric check (presupuesto is null or presupuesto >= 0),
  moneda text not null default 'USD' check (moneda in ('USD','ARS')),
  etapa text not null default 'Nuevo' check (etapa in ('Nuevo','Contactado','Interesado','Visita','En negociación','Cotización','Financiación','Venta','Perdido')),
  temperatura text not null default 'Frío' check (temperatura in ('Frío','Tibio','Caliente')),
  ultimo_contacto date, proximo_seguimiento date, notas text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index leads_cliente_idx on public.leads(cliente_id);
create index leads_etapa_idx on public.leads(etapa);
create index leads_seguimiento_idx on public.leads(proximo_seguimiento);
create table public.lead_movimientos (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  etapa_anterior text not null, etapa_nueva text not null,
  usuario_id uuid references auth.users(id), fecha timestamptz not null default now()
);
create index lead_movimientos_lead_fecha_idx on public.lead_movimientos(lead_id, fecha desc);

-- ── Funciones private.* (idénticas a producción) ──
create or replace function private.is_member() returns boolean language sql stable security definer set search_path to ''
as $function$select (select auth.uid()) is not null and exists(select 1 from public.profiles where id=(select auth.uid()))$function$;
create or replace function private.is_admin() returns boolean language sql stable security definer set search_path to ''
as $function$select (select auth.uid()) is not null and exists(select 1 from public.profiles where id=(select auth.uid()) and rol='admin')$function$;
create or replace function private.audit_lead_stage() returns trigger language plpgsql security definer set search_path to ''
as $function$begin if old.etapa is distinct from new.etapa then insert into public.lead_movimientos(lead_id,etapa_anterior,etapa_nueva,usuario_id) values(new.id,old.etapa,new.etapa,(select auth.uid()));end if;return new;end$function$;
create or replace function private.sync_vehicle_sale_status() returns trigger language plpgsql security definer set search_path to ''
as $function$begin if tg_op='INSERT' then if new.estado in ('Concretada','Entregada') and new.vehiculo_id is not null then update public.vehiculos set estado='Vendido',updated_at=now() where id=new.vehiculo_id;end if;return new;elsif tg_op='UPDATE' then if old.vehiculo_id is distinct from new.vehiculo_id and old.vehiculo_id is not null and old.estado in ('Concretada','Entregada') then update public.vehiculos set estado='Disponible',updated_at=now() where id=old.vehiculo_id and not exists(select 1 from public.ventas v where v.vehiculo_id=old.vehiculo_id and v.id<>new.id and v.estado in ('Concretada','Entregada'));end if;if new.vehiculo_id is not null then if new.estado in ('Concretada','Entregada') then update public.vehiculos set estado='Vendido',updated_at=now() where id=new.vehiculo_id;elsif old.estado in ('Concretada','Entregada') and new.estado='Cancelada' then update public.vehiculos set estado='Disponible',updated_at=now() where id=new.vehiculo_id and not exists(select 1 from public.ventas v where v.vehiculo_id=new.vehiculo_id and v.id<>new.id and v.estado in ('Concretada','Entregada'));end if;end if;return new;end if;return new;end$function$;
create trigger trg_audit_lead_stage after update of etapa on public.leads for each row execute function private.audit_lead_stage();
create trigger trg_sync_vehicle_sale after insert or update of estado, vehiculo_id on public.ventas for each row execute function private.sync_vehicle_sale_status();

-- ── RLS (idéntico a producción) ──
alter table public.profiles enable row level security;
alter table public.clientes enable row level security;
alter table public.vehiculos enable row level security;
alter table public.ventas enable row level security;
alter table public.tareas enable row level security;
alter table public.leads enable row level security;
alter table public.lead_movimientos enable row level security;
create policy profile_self_read on public.profiles for select to authenticated using ((id = (select auth.uid())) or (select private.is_admin()));
create policy profile_admin_insert on public.profiles for insert to authenticated with check ((select private.is_admin()));
create policy profile_admin_update on public.profiles for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy profile_admin_delete on public.profiles for delete to authenticated using ((select private.is_admin()));
do $$ declare t text; begin
  foreach t in array array['clientes','vehiculos','ventas','tareas','leads'] loop
    execute format('create policy %I on public.%I for select to authenticated using ((select private.is_member()))', t || '_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (((select private.is_member()) and (created_by = (select auth.uid()))))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select private.is_member())) with check (((select private.is_member()) and (created_by = (select auth.uid()))))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select private.is_admin()))', t || '_delete', t);
  end loop;
end $$;
create policy lead_movimientos_read on public.lead_movimientos for select to authenticated using ((select private.is_member()));

-- ── Permisos equivalentes a Supabase ──
grant usage on schema public to anon, authenticated;
grant all on all tables in schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
grant usage on schema auth to anon, authenticated;
grant select on auth.users to authenticated;
grant usage on schema private to authenticated;
revoke all on function private.is_member(), private.is_admin() from public;
grant execute on function private.is_member(), private.is_admin() to authenticated;
