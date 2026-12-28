-- CostichCRM · Posts libres para Facebook e Instagram (texto y fotos propios, con aprobación del administrador).
-- Migración INCREMENTAL: solo agrega una tabla. No toca datos existentes. Se puede ejecutar más de una vez.
create table if not exists public.posts_libres (
  id uuid primary key default gen_random_uuid(),
  texto text not null check (char_length(btrim(texto)) between 1 and 2200),
  medios jsonb not null default '[]'::jsonb check (jsonb_typeof(medios) = 'array' and jsonb_array_length(medios) <= 10),
  canales text[] not null check (cardinality(canales) > 0 and canales <@ array['facebook','instagram']),
  programado_para timestamptz,
  estado text not null default 'Borrador' check (estado in ('Borrador','Publicando','Programado','Publicado','Error','Revisar')),
  resultados jsonb not null default '{}'::jsonb,
  aprobado_por uuid references auth.users(id), aprobado_at timestamptz,
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (not ('instagram' = any(canales)) or jsonb_array_length(medios) > 0)
);
create index if not exists posts_libres_fecha_idx on public.posts_libres(created_at desc);

drop trigger if exists posts_libres_touch on public.posts_libres;
create trigger posts_libres_touch before update on public.posts_libres for each row execute function public.tocar_updated_at();
drop trigger if exists posts_libres_audit on public.posts_libres;
create trigger posts_libres_audit after insert or update or delete on public.posts_libres for each row execute function public.auditar();

-- El equipo escribe borradores; solo el administrador puede sacarlos de borrador (aprobar, programar o publicar).
alter table public.posts_libres enable row level security;
revoke all on public.posts_libres from anon;
grant select, insert, update, delete on public.posts_libres to authenticated;
drop policy if exists "posts_libres leer" on public.posts_libres;
create policy "posts_libres leer" on public.posts_libres for select to authenticated using ((select private.is_member()));
drop policy if exists "posts_libres crear" on public.posts_libres;
create policy "posts_libres crear" on public.posts_libres for insert to authenticated
  with check ((select private.is_member()) and created_by = (select auth.uid()) and estado = 'Borrador' and resultados = '{}'::jsonb and aprobado_por is null);
drop policy if exists "posts_libres editar" on public.posts_libres;
create policy "posts_libres editar" on public.posts_libres for update to authenticated
  using ((select private.is_admin()) or ((select private.is_member()) and estado = 'Borrador'))
  with check ((select private.is_admin()) or ((select private.is_member()) and estado = 'Borrador' and resultados = '{}'::jsonb and aprobado_por is null));
drop policy if exists "posts_libres borrar" on public.posts_libres;
create policy "posts_libres borrar" on public.posts_libres for delete to authenticated
  using (estado = 'Borrador' and ((select private.is_admin()) or ((select private.is_member()) and created_by = (select auth.uid()))));
