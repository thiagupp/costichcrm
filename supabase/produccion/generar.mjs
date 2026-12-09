// Genera 2_aplicar.sql a partir de la migración (envuelta en una transacción). Ejecutar: node supabase/produccion/generar.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const aqui = new URL('./', import.meta.url);
export function generar() {
  const m = readFileSync(new URL('../migrations/20261209120000_asistente_operativo.sql', aqui), 'utf8');
  return `-- PASO 2 · APLICA LOS CAMBIOS. Hacelo después de la copia de seguridad y del paso 1.
-- Todo corre en una sola transacción: si algo falla, no queda nada aplicado y los datos siguen igual.
-- Generado con supabase/produccion/generar.mjs desde la migración (no editar a mano).
begin;

${m}

-- Comprobación: si algo de esto falta, la transacción se cancela.
do $$ begin
  if to_regclass('public.alertas') is null or to_regprocedure('public.asistente_ejecutar(jsonb)') is null or to_regprocedure('public.web_catalogo()') is null then
    raise exception 'La migración no quedó completa: no se aplicó nada';
  end if;
end $$;

commit;

select 'Listo: asistente operativo instalado' as resultado,
  (select count(*) from public.clientes) as clientes, (select count(*) from public.vehiculos) as vehiculos,
  (select count(*) from public.ventas) as ventas, (select count(*) from public.tareas) as tareas;
`;
}
import { fileURLToPath } from 'node:url';
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(new URL('2_aplicar.sql', aqui), generar());
  console.log('2_aplicar.sql actualizado');
}
