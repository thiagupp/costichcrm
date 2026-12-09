-- CostichCRM · Web pública (diseño de costichautomotores) conectada al CRM.
-- Incremental: agrega testimonios y datos de contacto públicos. No toca datos existentes.

-- ───── Datos públicos de la agencia (se completan sin pisar lo ya cargado) ─────
update public.parametros set valor = jsonb_build_object(
    'direccion', 'Carolina Marchessi y Costanera Sur',
    'localidad', 'Puerto San Julián, Santa Cruz, Argentina',
    'horario', 'Lunes a Sábado · 9:30 a 19:30 hs',
    'lat', -49.310222, 'lng', -67.735889,
    'instagram', 'https://www.instagram.com/automotorescostich/',
    'facebook', 'https://www.facebook.com/profile.php?id=61563934657471',
    'tiktok', 'https://www.tiktok.com/@costich.automotores',
    'financiacion', 'Con $50.000.000 de anticipo podés acceder a vehículos de más de $85.000.000. Tenemos amplias facilidades de pago y planes a medida.'
  ) || valor
where clave = 'web';

-- Datos públicos para la web: solo contacto y textos aprobados (nunca el responsable interno).
create or replace function public.web_config() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select valor - 'responsable_por_defecto' from public.parametros where clave = 'web'), '{}'::jsonb)
         || jsonb_build_object('whatsapp', coalesce((select valor ->> 'whatsapp' from public.parametros where clave = 'web'), ''))
$$;
revoke all on function public.web_config() from public;
grant execute on function public.web_config() to anon, authenticated;

-- ───── Testimonios y entregas ─────
create table if not exists public.testimonios (
  id uuid primary key default gen_random_uuid(),
  texto text not null,
  detalle text,
  foto_url text,
  orden integer not null default 100,
  publicado boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.testimonios enable row level security;
drop policy if exists "testimonios read team" on public.testimonios;
create policy "testimonios read team" on public.testimonios for select to authenticated using ((select private.is_member()));
drop policy if exists "testimonios write team" on public.testimonios;
create policy "testimonios write team" on public.testimonios for insert to authenticated with check ((select private.is_member()));
drop policy if exists "testimonios update team" on public.testimonios;
create policy "testimonios update team" on public.testimonios for update to authenticated using ((select private.is_member())) with check ((select private.is_member()));
drop policy if exists "testimonios delete admin" on public.testimonios;
create policy "testimonios delete admin" on public.testimonios for delete to authenticated using ((select private.is_admin()));
drop trigger if exists testimonios_touch on public.testimonios;
create trigger testimonios_touch before update on public.testimonios for each row execute function public.tocar_updated_at();
drop trigger if exists testimonios_audit on public.testimonios;
create trigger testimonios_audit after insert or update or delete on public.testimonios for each row execute function public.auditar();

-- Testimonios que ya se mostraban en el sitio (solo si la tabla está vacía).
insert into public.testimonios (texto, detalle, foto_url, orden)
select * from (values
  ('Excelente atención de principio a fin.', null, '/web/img/testimonios/t1.jpg', 10),
  ('Cumplieron cada detalle. 100% recomendable.', null, '/web/img/testimonios/t2.jpg', 20),
  ('Nuestro primer 0km, gracias por todo.', 'Tracker 0km', '/web/img/testimonios/t3.jpg', 30),
  ('Siempre quise un Mercedes 🤩👏', 'Mercedes A200', '/web/img/testimonios/t4.jpg', 40),
  ('“Me falta el llaverito de Costich 😒” 😂', 'Focus Titanium', '/web/img/testimonios/t5.jpg', 50),
  ('Muchas gracias, hermoso vehículo. ¡Entrega en Calafate!', 'Damián Acosta · Spin Premier', '/web/img/testimonios/t6.jpg', 60)
) as t(texto, detalle, foto_url, orden)
where not exists (select 1 from public.testimonios);

create or replace function public.web_testimonios() returns table (texto text, detalle text, foto_url text)
language sql stable security definer set search_path = '' as $$
  select t.texto, t.detalle, t.foto_url from public.testimonios t where t.publicado order by t.orden, t.created_at desc
$$;
revoke all on function public.web_testimonios() from public;
grant execute on function public.web_testimonios() to anon, authenticated;
