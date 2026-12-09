# costichcrm

CRM de Costich Automotores (Puerto San Julián, Santa Cruz). HTML estático + Supabase, desplegado en Vercel.

## Asistente operativo (rama `feat/asistente-operativo`)

| Módulo | Dónde | Qué hace |
|---|---|---|
| Hablar con Costich | botón 🎙 (abajo a la derecha) y "🎙 Hablar" | Dictado o texto → plan para revisar → guarda cliente, búsqueda, permuta, nota y agenda en una sola operación (`asistente_ejecutar`). Responde consultas de stock, agenda, seguimientos y resultados (solo dueño). |
| Hoy en Costich | menú OPERACIÓN | A quién contactar, consultas sin atender, alertas, visitas y entregas, unidades demoradas, cobros y publicaciones para revisar. |
| Alertas | menú OPERACIÓN | Alertas explicadas con Abrir, Preparar mensaje, Mañana y Resolver. Se generan sin duplicados (`clave_unica`). |
| Oportunidades | menú OPERACIÓN | Enlace + texto del aviso o lista CSV → duplicados, bajas de precio, costo puesto en San Julián, escenarios, precio máximo, comparables y clientes que la buscan. Cada dato lleva su etiqueta: publicado, confirmado, estimado o configurado. |
| Bandeja | menú OPERACIÓN | Conversaciones y consultas web: responsable, historial, borradores, mensajes programados (se revisan antes de enviar), registrar respuesta, baja de contacto. |
| Web y publicaciones | menú OPERACIÓN | Etapa de preparación, precio público, publicación web, reserva, piezas por canal y acciones pendientes. |
| Web pública | `/web/` | Catálogo aprobado, ficha por unidad (`/web/?unidad=slug`), WhatsApp con mensaje armado y formularios de consulta, permuta, visita y búsqueda que vuelven al CRM. |

### Activar por voz: «Erick»

1. Tocá **👂 Activar «Erick»** (abajo a la derecha) y permití el micrófono.
2. Decí **«Erick»** y tu pedido, en la misma frase o después del pitido: «Erick, ¿qué tengo hoy?», «Erick, anotá a Martín Pérez…».
3. Al hacer una pausa, el pedido se envía solo. Las consultas se responden en voz alta. Lo que guarda datos muestra el plan y espera tu confirmación.

Funciona con la app abierta y la pantalla encendida: ninguna web puede escuchar con el teléfono bloqueado. Mientras el asistente habla o dicta, la escucha se pausa. Se apaga tocando el mismo botón.

**Con el iPhone bloqueado («Oye Siri, Erick»):** app Atajos › Nuevo atajo › acción **Abrir URL** con `https://costichcrm.vercel.app/?escuchar=1` › nombre del atajo: **Erick**. Al decir «Oye Siri, Erick», la app se abre con el micrófono listo. Si Safari pide un toque, tocá 🎙.

### Probar sin tocar producción (modo demo)

En `localhost` el CRM arranca en **modo demo**: Postgres corre dentro del navegador (PGlite) con el mismo esquema, migración y reglas de acceso (RLS) que Supabase, y los datos quedan solo en ese navegador. En otro dominio se activa con `?demo=1` y se desactiva con `?demo=0`.

```
python -m http.server 5173
```

- CRM: http://localhost:5173 · dueño `dueno@demo.costich` / vendedor `vendedor@demo.costich`, clave `demo`.
- Web: http://localhost:5173/web/
- "Reiniciar datos demo" vuelve a los datos iniciales.

### Pruebas

```
cd tests
npm install
npm test
```

Corren la migración sobre Postgres real (PGlite): teléfonos, idempotencia, consultas web, honeypot, catálogo sin costos, sincronización de precio, reserva y venta, cancelación de envíos ante respuesta o baja, el caso inicial del asistente, aclaraciones, conflictos y permisos por rol. También prueban el intérprete de lenguaje, los montos, los avisos, los costos y las alertas.

### Pasar a producción (requiere autorización)

1. **Copia de seguridad** de la base de producción (Supabase › Database › Backups).
2. **Proyecto de prueba:** aplicar `supabase/migrations/20261209120000_asistente_operativo.sql` en un proyecto Supabase de prueba y probar contra él. La migración es idempotente, solo agrega columnas, tablas y funciones, y no borra datos.
3. **Producción:** aplicar la misma migración desde el SQL Editor.
4. **Parámetros:** `update parametros set valor = valor || '{"whatsapp":"549XXXXXXXXXX","responsable_por_defecto":"<uuid del vendedor>"}' where clave='web';` y revisar `costos_compra` (traslado por km, gestoría, acondicionamiento, margen) y `stock` (capital, días).
5. **Deploy de preview** en Vercel con la rama y prueba del CRM y de `/web/`.
6. **Publicar:** en "Web y publicaciones", cargar precio público y fotos de cada unidad y tocar "Publicar en la web".
7. **Merge a `main`.**

### Integraciones que faltan conectar (requieren cuentas y credenciales del lado del servidor)

- WhatsApp Cloud API (envío directo; hoy se envía por wa.me y queda registrado).
- Meta / Instagram / TikTok / MercadoLibre (publicación directa y lectura de avisos; hoy es copiar texto + marcar publicado, o pegar enlace).
- Web Push con claves VAPID (avisos con la app cerrada; hoy los avisos funcionan con la app abierta).
- Proveedor de IA para interpretar frases libres (hoy el intérprete es local y no envía datos a terceros).
