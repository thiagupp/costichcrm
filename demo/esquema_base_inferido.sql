-- Esquema de producción INFERIDO a partir de index.html (remoteFieldMap) + supabase/schema.sql.
-- Solo para pruebas locales de la migración en PGlite. NO aplicar en Supabase.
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

\i supabase/schema.sql

alter table public.clientes add column if not exists dni_cuit text, add column if not exists email text,
  add column if not exists whatsapp text, add column if not exists localidad text, add column if not exists provincia text,
  add column if not exists fecha_nacimiento date, add column if not exists vendedor_asignado uuid, add column if not exists origen text,
  add column if not exists presupuesto numeric, add column if not exists moneda text, add column if not exists forma_pago text;
alter table public.vehiculos add column if not exists version text, add column if not exists kilometraje integer,
  add column if not exists color text, add column if not exists combustible text, add column if not exists transmision text,
  add column if not exists carroceria text, add column if not exists chasis text, add column if not exists motor text,
  add column if not exists costo_reposicion numeric, add column if not exists precio_oficial_referencia numeric,
  add column if not exists precio_oficial_fuente text, add column if not exists precio_oficial_fecha date,
  add column if not exists reposicion_tipo text, add column if not exists reposicion_fuente text,
  add column if not exists reposicion_url text, add column if not exists reposicion_fecha date, add column if not exists moneda text,
  add column if not exists fecha_ingreso date, add column if not exists proveedor text, add column if not exists tipo_operacion text,
  add column if not exists foto_url text, add column if not exists observaciones text;
alter table public.ventas add column if not exists moneda text, add column if not exists forma_pago text,
  add column if not exists senia numeric, add column if not exists vendedor_id uuid, add column if not exists observaciones text;
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.clientes(id) on delete set null,
  interes text, presupuesto numeric, moneda text, etapa text default 'Nuevo', temperatura text default 'Frío',
  ultimo_contacto date, proximo_seguimiento date, notas text,
  created_by uuid references auth.users(id), created_at timestamptz not null default now()
);
alter table public.leads enable row level security;
create policy "leads team" on public.leads for all to authenticated using ((select public.has_profile())) with check ((select public.has_profile()));

-- Permisos equivalentes a los de Supabase (RLS decide qué filas ve cada rol).
grant usage on schema public to anon, authenticated;
grant all on all tables in schema public to anon, authenticated;
grant usage on schema auth to anon, authenticated;
grant select on auth.users to authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
