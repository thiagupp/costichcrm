-- Galería por unidad: video además de las fotos (vehiculos.fotos ya existe como lista ordenada; la primera es la portada).
alter table public.vehiculos add column if not exists video_url text;
alter table public.vehiculos drop constraint if exists vehiculos_video_url_check;
alter table public.vehiculos add constraint vehiculos_video_url_check check (video_url is null or video_url ~ '^https://');

-- El catálogo público suma el video (cambia el tipo de retorno: hay que recrear la función).
drop function if exists public.web_catalogo();
create function public.web_catalogo() returns table (
  slug text, marca text, modelo text, version text, anio integer, kilometraje integer, color text,
  combustible text, transmision text, carroceria text, precio numeric, moneda text,
  descripcion text, fotos jsonb, estado text, ubicacion text, actualizado timestamptz, video text
) language sql stable security definer set search_path = '' as $$
  select v.slug, v.marca, v.modelo, v.version, v.anio, v.kilometraje, v.color, v.combustible, v.transmision, v.carroceria,
         case when v.estado = 'Vendido' then null else v.precio_publico end,
         coalesce(v.moneda_publica, v.moneda, 'ARS'), v.descripcion_publica,
         case when jsonb_array_length(v.fotos) > 0 then v.fotos when v.foto_url is not null then jsonb_build_array(v.foto_url) else '[]'::jsonb end,
         v.estado, v.ubicacion, v.updated_at,
         case when v.estado = 'Vendido' then null else v.video_url end
  from public.vehiculos v
  where v.publicar_web and v.slug is not null
    and (v.estado in ('Disponible','Reservado') or (v.estado = 'Vendido' and v.vendido_at > now() - interval '60 days'))
  order by (v.estado = 'Disponible') desc, v.updated_at desc
$$;
revoke all on function public.web_catalogo() from public;
grant execute on function public.web_catalogo() to anon, authenticated;
