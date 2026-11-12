-- CostichCRM · esquema inicial para Supabase PostgreSQL
-- Ejecutar en el SQL Editor de un proyecto nuevo de Supabase.
create extension if not exists pgcrypto;
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null default '',
  rol text not null default 'vendedor' check (rol in ('admin','vendedor')),
  created_at timestamptz not null default now()
);
create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  telefono text,
  interes text,
  estado text not null default 'Nuevo' check (estado in ('Nuevo','Contactado','Negociación','Cerrado','Perdido')),
  nota text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.vehiculos (
  id uuid primary key default gen_random_uuid(),
  marca text not null,
  modelo text not null,
  anio integer check (anio between 1900 and 2100),
  patente text,
  costo numeric(15,2) not null default 0 check (costo >= 0),
  precio numeric(15,2) not null default 0 check (precio >= 0),
  estado text not null default 'Disponible' check (estado in ('Disponible','Reservado','Vendido')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.ventas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.clientes(id) on delete set null,
  vehiculo_id uuid references public.vehiculos(id) on delete set null,
  fecha date not null default current_date,
  importe numeric(15,2) not null default 0 check (importe >= 0),
  costo numeric(15,2) not null default 0 check (costo >= 0),
  estado text not null default 'Pendiente' check (estado in ('Pendiente','Concretada','Cancelada')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create table public.tareas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.clientes(id) on delete set null,
  detalle text not null,
  fecha date not null default current_date,
  estado text not null default 'Pendiente' check (estado in ('Pendiente','Realizada')),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index clientes_estado_idx on public.clientes(estado);
create index vehiculos_estado_idx on public.vehiculos(estado);
create index ventas_fecha_idx on public.ventas(fecha);
create index tareas_fecha_idx on public.tareas(fecha);
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and rol = 'admin');
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;
alter table public.profiles enable row level security;
alter table public.clientes enable row level security;
alter table public.vehiculos enable row level security;
alter table public.ventas enable row level security;
alter table public.tareas enable row level security;
create policy "profiles read self or admin" on public.profiles for select to authenticated using (id = (select auth.uid()) or (select public.is_admin()));
create policy "profiles update admin" on public.profiles for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
-- El acceso a datos comerciales se concede únicamente a usuarios con perfil activo.
create or replace function public.has_profile() returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id = (select auth.uid()));
$$;
revoke all on function public.has_profile() from public;
grant execute on function public.has_profile() to authenticated;
create policy "clientes read team" on public.clientes for select to authenticated using ((select public.has_profile()));
create policy "clientes insert team" on public.clientes for insert to authenticated with check ((select public.has_profile()) and created_by = (select auth.uid()));
create policy "clientes update team" on public.clientes for update to authenticated using ((select public.has_profile())) with check ((select public.has_profile()));
create policy "clientes delete admin" on public.clientes for delete to authenticated using ((select public.is_admin()));
create policy "vehiculos read team" on public.vehiculos for select to authenticated using ((select public.has_profile()));
create policy "vehiculos insert team" on public.vehiculos for insert to authenticated with check ((select public.has_profile()) and created_by = (select auth.uid()));
create policy "vehiculos update team" on public.vehiculos for update to authenticated using ((select public.has_profile())) with check ((select public.has_profile()));
create policy "vehiculos delete admin" on public.vehiculos for delete to authenticated using ((select public.is_admin()));
create policy "ventas read team" on public.ventas for select to authenticated using ((select public.has_profile()));
create policy "ventas insert team" on public.ventas for insert to authenticated with check ((select public.has_profile()) and created_by = (select auth.uid()));
create policy "ventas update team" on public.ventas for update to authenticated using ((select public.has_profile())) with check ((select public.has_profile()));
create policy "ventas delete admin" on public.ventas for delete to authenticated using ((select public.is_admin()));
create policy "tareas read team" on public.tareas for select to authenticated using ((select public.has_profile()));
create policy "tareas insert team" on public.tareas for insert to authenticated with check ((select public.has_profile()) and created_by = (select auth.uid()));
create policy "tareas update team" on public.tareas for update to authenticated using ((select public.has_profile())) with check ((select public.has_profile()));
create policy "tareas delete admin" on public.tareas for delete to authenticated using ((select public.is_admin()));
-- Crear el primer usuario desde Supabase Authentication y asignarle un perfil
-- desde SQL Editor con permisos de administrador:
-- insert into public.profiles(id,nombre,rol) values ('UUID_DEL_USUARIO','Administrador','admin');
