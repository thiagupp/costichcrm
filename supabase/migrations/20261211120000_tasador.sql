-- Tasador de permutas: guarda el detalle de cada tasación (comparables usados, ajustes y oferta sugerida).
alter table public.permutas add column if not exists tasacion jsonb;
alter table public.permutas add column if not exists condicion text;
alter table public.permutas drop constraint if exists permutas_condicion_check;
alter table public.permutas add constraint permutas_condicion_check check (condicion is null or condicion in ('Muy bueno','Bueno','Regular','Para reparar'));
