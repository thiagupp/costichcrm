-- "Avisame si entra uno así": cada búsqueda que llega por la web queda como búsqueda activa (leads) del cliente,
-- con modelo, año, transmisión y presupuesto, para que el CRM avise cuando entra una unidad que coincide.
-- Los datos vienen de un formulario público: se validan y recortan acá, nunca se confía en ellos.
create or replace function private.busqueda_web_a_lead() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  d jsonb := coalesce(new.datos, '{}'::jsonb);
  v_interes text := left(nullif(trim(d ->> 'busca'), ''), 200);
  v_marca text := left(nullif(trim(d ->> 'marca'), ''), 40);
  v_modelo text := left(nullif(trim(d ->> 'modelo'), ''), 60);
  v_carroceria text := left(nullif(trim(d ->> 'carroceria'), ''), 30);
  trans text := case d ->> 'transmision' when 'Manual' then 'Manual' when 'Automática' then 'Automática' else null end;
  anio integer; pres numeric; mon text; lead uuid;
begin
  if new.tipo <> 'busqueda' or new.cliente_id is null or (v_interes is null and v_modelo is null and v_marca is null) then return new; end if;
  anio := case when d ->> 'anio_min' ~ '^\d{4}$' and (d ->> 'anio_min')::int between 1950 and 2100 then (d ->> 'anio_min')::int end;
  pres := case when regexp_replace(coalesce(d ->> 'presupuesto', ''), '\D', '', 'g') ~ '^\d{1,12}$'
               then nullif(regexp_replace(d ->> 'presupuesto', '\D', '', 'g'), '')::numeric end;
  mon := case when d ->> 'moneda' in ('Dólares', 'USD') then 'USD' else 'ARS' end;
  select id into lead from public.leads
   where cliente_id = new.cliente_id and activa and etapa not in ('Venta', 'Perdido')
     and public.texto_busqueda(coalesce(v_modelo, v_interes, '')) = public.texto_busqueda(coalesce(leads.modelo, leads.interes, ''))
   limit 1;
  if lead is null then
    insert into public.leads (cliente_id, interes, presupuesto, moneda, etapa, temperatura, marca, modelo, carroceria, transmision,
                              anio_min, origen, origen_detalle, responsable_id, ultimo_contacto)
    values (new.cliente_id, coalesce(v_interes, concat_ws(' ', v_marca, v_modelo)), pres, mon, 'Nuevo', 'Tibio', v_marca, v_modelo, v_carroceria, trans,
            anio, 'web', jsonb_build_object('consulta_id', new.id, 'avisame', true), new.responsable_id,
            (now() at time zone 'America/Argentina/Buenos_Aires')::date);
  else
    update public.leads set presupuesto = coalesce(pres, presupuesto), moneda = case when pres is not null then mon else moneda end,
           transmision = coalesce(trans, transmision), anio_min = coalesce(anio, anio_min),
           ultimo_contacto = (now() at time zone 'America/Argentina/Buenos_Aires')::date
     where id = lead;
  end if;
  return new;
end $$;
revoke all on function private.busqueda_web_a_lead() from public, anon, authenticated;
drop trigger if exists consultas_busqueda_lead on public.consultas;
create trigger consultas_busqueda_lead after insert on public.consultas for each row execute function private.busqueda_web_a_lead();
