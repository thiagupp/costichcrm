-- CostichCRM · Presupuestos para clientes: precio, permuta, anticipo, saldo y cuotas estimadas.
-- Todo el equipo arma y sigue presupuestos; los descuentos solo los aplica el administrador (lo controla la base, no solo la pantalla).
create table if not exists public.presupuestos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references public.clientes(id) on delete set null,
  vehiculo_id uuid references public.vehiculos(id) on delete set null,
  moneda text not null default 'ARS' check (moneda in ('ARS', 'USD')),
  precio numeric not null check (precio > 0),
  descuento numeric not null default 0 check (descuento >= 0),
  toma_descripcion text,
  toma_valor numeric not null default 0 check (toma_valor >= 0),
  anticipo numeric not null default 0 check (anticipo >= 0),
  saldo numeric not null default 0 check (saldo >= 0),
  plan jsonb not null default '{}'::jsonb,
  vence date not null,
  estado text not null default 'Enviado' check (estado in ('Borrador', 'Enviado', 'Aceptado', 'Rechazado', 'Vencido')),
  notas text,
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (descuento < precio)
);
create index if not exists presupuestos_cliente on public.presupuestos (cliente_id);
create index if not exists presupuestos_estado on public.presupuestos (estado, vence);
alter table public.presupuestos enable row level security;
drop policy if exists "presupuestos leer" on public.presupuestos;
create policy "presupuestos leer" on public.presupuestos for select to authenticated using ((select private.is_member()));
drop policy if exists "presupuestos cargar" on public.presupuestos;
create policy "presupuestos cargar" on public.presupuestos for insert to authenticated with check ((select private.is_member()));
drop policy if exists "presupuestos editar" on public.presupuestos;
create policy "presupuestos editar" on public.presupuestos for update to authenticated using ((select private.is_member())) with check ((select private.is_member()));
drop policy if exists "presupuestos borrar" on public.presupuestos;
create policy "presupuestos borrar" on public.presupuestos for delete to authenticated using ((select private.is_admin()));

-- Descuento: solo el administrador puede ponerlo o cambiarlo.
create or replace function private.presupuesto_descuento() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.descuento > 0 and (tg_op = 'INSERT' or new.descuento is distinct from old.descuento) and not private.is_admin() then
    raise exception 'Solo el administrador puede aplicar descuentos';
  end if;
  return new;
end $$;
revoke all on function private.presupuesto_descuento() from public, anon, authenticated;
drop trigger if exists presupuestos_descuento on public.presupuestos;
create trigger presupuestos_descuento before insert or update on public.presupuestos for each row execute function private.presupuesto_descuento();

drop trigger if exists presupuestos_touch on public.presupuestos;
create trigger presupuestos_touch before update on public.presupuestos for each row execute function public.tocar_updated_at();
drop trigger if exists presupuestos_audit on public.presupuestos;
create trigger presupuestos_audit after insert or update or delete on public.presupuestos for each row execute function public.auditar();
drop trigger if exists presupuestos_autor on public.presupuestos;
create trigger presupuestos_autor before insert on public.presupuestos for each row execute function private.completar_autor();
