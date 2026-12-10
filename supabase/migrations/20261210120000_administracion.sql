-- CostichCRM · Administración: gastos, comisiones, consignaciones y expedientes (trámites).
-- Idempotente. No modifica datos existentes. Requiere 20261209120000_asistente_operativo.sql.
-- Permisos:
--   gastos       → cualquier miembro carga; cada uno ve los suyos, el administrador ve todos.
--   comisiones   → solo el administrador crea, edita y paga; cada vendedor ve las propias.
--   consignaciones y expedientes → todo el equipo; borrar solo el administrador.

-- ───── Gastos ─────
create table if not exists public.gastos (
  id uuid primary key default gen_random_uuid(),
  fecha date not null default ((now() at time zone 'America/Argentina/Buenos_Aires')::date),
  categoria text not null default 'Otros' check (categoria in ('Preparación del vehículo','Taller y repuestos','Lavado y detailing','Gestoría y trámites',
    'Traslados y combustible','Publicidad','Sueldos y honorarios','Alquiler','Servicios','Impuestos y tasas','Comisiones bancarias','Otros')),
  concepto text not null check (length(trim(concepto)) > 1),
  monto numeric(14,2) not null check (monto > 0),
  moneda text not null default 'ARS' check (moneda in ('ARS','USD')),
  vehiculo_id uuid references public.vehiculos(id) on delete set null,
  medio_pago text check (medio_pago is null or medio_pago in ('Efectivo','Transferencia','Tarjeta','Cheque','Otro')),
  proveedor text,
  comprobante_url text,
  notas text,
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists gastos_fecha_idx on public.gastos (fecha desc);
create index if not exists gastos_vehiculo_idx on public.gastos (vehiculo_id) where vehiculo_id is not null;
alter table public.gastos enable row level security;
drop policy if exists "gastos leer" on public.gastos;
create policy "gastos leer" on public.gastos for select to authenticated
  using ((select private.is_admin()) or (created_by = (select auth.uid()) and (select private.is_member())));
drop policy if exists "gastos cargar" on public.gastos;
create policy "gastos cargar" on public.gastos for insert to authenticated with check ((select private.is_member()));
drop policy if exists "gastos editar" on public.gastos;
create policy "gastos editar" on public.gastos for update to authenticated
  using ((select private.is_admin()) or (created_by = (select auth.uid()) and (select private.is_member())))
  with check ((select private.is_admin()) or (created_by = (select auth.uid()) and (select private.is_member())));
drop policy if exists "gastos borrar" on public.gastos;
create policy "gastos borrar" on public.gastos for delete to authenticated using ((select private.is_admin()));

-- ───── Comisiones de vendedores ─────
create table if not exists public.comisiones (
  id uuid primary key default gen_random_uuid(),
  venta_id uuid not null references public.ventas(id) on delete cascade,
  vendedor_id uuid not null references auth.users(id),
  base text not null default 'ganancia' check (base in ('ganancia','precio','fijo')),
  porcentaje numeric(6,2) check (porcentaje is null or (porcentaje >= 0 and porcentaje <= 100)),
  monto numeric(14,2) not null check (monto >= 0),
  moneda text not null default 'ARS' check (moneda in ('ARS','USD')),
  estado text not null default 'Pendiente' check (estado in ('Pendiente','Pagada','Anulada')),
  pagada_at date,
  notas text,
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (venta_id, vendedor_id)
);
alter table public.comisiones enable row level security;
drop policy if exists "comisiones leer" on public.comisiones;
create policy "comisiones leer" on public.comisiones for select to authenticated
  using ((select private.is_admin()) or (vendedor_id = (select auth.uid()) and (select private.is_member())));
drop policy if exists "comisiones admin alta" on public.comisiones;
create policy "comisiones admin alta" on public.comisiones for insert to authenticated with check ((select private.is_admin()));
drop policy if exists "comisiones admin editar" on public.comisiones;
create policy "comisiones admin editar" on public.comisiones for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists "comisiones admin borrar" on public.comisiones;
create policy "comisiones admin borrar" on public.comisiones for delete to authenticated using ((select private.is_admin()));

-- ───── Consignaciones (acuerdo con el dueño del auto) ─────
create table if not exists public.consignaciones (
  id uuid primary key default gen_random_uuid(),
  vehiculo_id uuid not null references public.vehiculos(id) on delete cascade,
  propietario_id uuid references public.clientes(id) on delete set null,
  propietario_nombre text,
  propietario_telefono text,
  precio_pretendido numeric(14,2) check (precio_pretendido is null or precio_pretendido >= 0),
  moneda text not null default 'ARS' check (moneda in ('ARS','USD')),
  comision_tipo text not null default 'porcentaje' check (comision_tipo in ('porcentaje','fijo')),
  comision_valor numeric(14,2) check (comision_valor is null or comision_valor >= 0),
  fecha_inicio date not null default ((now() at time zone 'America/Argentina/Buenos_Aires')::date),
  vence date,
  estado text not null default 'Activa' check (estado in ('Activa','Vendida','Devuelta','Vencida')),
  liquidado_at date,
  monto_liquidado numeric(14,2),
  notas text,
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists consignaciones_vehiculo_activa on public.consignaciones (vehiculo_id) where estado = 'Activa';
alter table public.consignaciones enable row level security;
drop policy if exists "consignaciones leer" on public.consignaciones;
create policy "consignaciones leer" on public.consignaciones for select to authenticated using ((select private.is_member()));
drop policy if exists "consignaciones cargar" on public.consignaciones;
create policy "consignaciones cargar" on public.consignaciones for insert to authenticated with check ((select private.is_member()));
drop policy if exists "consignaciones editar" on public.consignaciones;
create policy "consignaciones editar" on public.consignaciones for update to authenticated using ((select private.is_member())) with check ((select private.is_member()));
drop policy if exists "consignaciones borrar" on public.consignaciones;
create policy "consignaciones borrar" on public.consignaciones for delete to authenticated using ((select private.is_admin()));

-- ───── Expedientes (trámites y papeles de cada unidad / venta) ─────
create table if not exists public.expedientes (
  id uuid primary key default gen_random_uuid(),
  tipo text not null default 'Transferencia' check (tipo in ('Transferencia','Inscripción 0km','Informe de dominio','Verificación policial','VTV',
    'Cédula / título','Prenda','Baja','Otro')),
  estado text not null default 'Pendiente' check (estado in ('Pendiente','En trámite','Observado','Listo')),
  vehiculo_id uuid references public.vehiculos(id) on delete set null,
  venta_id uuid references public.ventas(id) on delete set null,
  cliente_id uuid references public.clientes(id) on delete set null,
  responsable_id uuid references auth.users(id),
  checklist jsonb not null default '[]'::jsonb,
  vence date,
  costo numeric(14,2),
  moneda text not null default 'ARS' check (moneda in ('ARS','USD')),
  gestor text,
  notas text,
  completado_at timestamptz,
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists expedientes_estado_idx on public.expedientes (estado, vence);
alter table public.expedientes enable row level security;
drop policy if exists "expedientes leer" on public.expedientes;
create policy "expedientes leer" on public.expedientes for select to authenticated using ((select private.is_member()));
drop policy if exists "expedientes cargar" on public.expedientes;
create policy "expedientes cargar" on public.expedientes for insert to authenticated with check ((select private.is_member()));
drop policy if exists "expedientes editar" on public.expedientes;
create policy "expedientes editar" on public.expedientes for update to authenticated using ((select private.is_member())) with check ((select private.is_member()));
drop policy if exists "expedientes borrar" on public.expedientes;
create policy "expedientes borrar" on public.expedientes for delete to authenticated using ((select private.is_admin()));

-- ───── Triggers: updated_at, auditoría y autor ─────
do $$
declare t text;
begin
  foreach t in array array['gastos','comisiones','consignaciones','expedientes'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.tocar_updated_at()', t || '_touch', t);
    execute format('drop trigger if exists %I on public.%I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.auditar()', t || '_audit', t);
    execute format('drop trigger if exists %I on public.%I', t || '_autor', t);
    execute format('create trigger %I before insert on public.%I for each row execute function private.completar_autor()', t || '_autor', t);
  end loop;
end $$;

-- Parámetro editable: comisión sugerida (solo una propuesta; el administrador confirma cada comisión).
insert into public.parametros (clave, valor, descripcion)
values ('comisiones', '{"base": "ganancia", "porcentaje": 10}'::jsonb, 'Comisión sugerida para vendedores: base (ganancia | precio) y porcentaje')
on conflict (clave) do nothing;

-- Las funciones de trigger no se llaman por la API: sin permiso de ejecución directo (los triggers siguen funcionando).
revoke execute on function public.auditar(), public.vehiculo_cambio_publicacion(), public.vehiculo_permisos() from public, anon, authenticated;
