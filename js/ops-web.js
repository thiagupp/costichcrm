/* CostichCRM · Stock, preparación y publicación (fases 4 y 5, lado CRM) */
(function () {
  'use strict';
  const Ops = window.Ops, L = Ops.L, h = Ops.h;
  const btn = (t, c, f) => { const b = h('button', { class: 'ops-btn ' + (c || ''), type: 'button' }, t); b.onclick = f; return b; };
  const ETAPAS = ['Ingreso', 'Inspección', 'Documentación', 'Taller', 'Detailing', 'Fotos', 'Video', 'Publicado', 'Reservado', 'Vendido'];
  const CANALES = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['tiktok', 'TikTok'], ['whatsapp_estado', 'Estado de WhatsApp'], ['portales', 'Portales (MercadoLibre, Autocosmos)']];
  const URL_WEB = () => (location.origin + '/web/');
  const Sec = Ops.secciones.publicacion = {};
  const pub = (vid, canal) => Ops.datos.publicaciones.find(p => p.vehiculo_id === vid && p.canal === canal);

  Sec.render = root => {
    const unidades = state.vehiculos.filter(v => v.estado !== 'Vendido' || (v.publicar_web && v.vendido_at));
    const filas = unidades.map(v => {
      const w = pub(v.id, 'web');
      const estadoWeb = v.publicar_web ? (w && w.error ? ['bad', 'Error'] : ['ok', v.estado === 'Disponible' ? 'Publicada' : v.estado]) : ['off', 'No publicada'];
      const pend = Ops.datos.publicaciones.filter(p => p.vehiculo_id === v.id && p.accion_pendiente).length;
      return h('tr', {}, h('td', {}, h('strong', {}, L.describirVehiculo(v)), h('div', { class: 'ops-muted', style: 'font-size:12px' }, (v.patente || '') + ' · ' + (v.consignado ? 'consignada' : 'propia') + ' · ' + (v.fecha_ingreso ? daysStock(v.fecha_ingreso) + ' días' : 'sin fecha de ingreso'))),
        h('td', {}, v.etapa || '—', h('div', { class: 'ops-muted', style: 'font-size:12px' }, v.ubicacion || '')),
        h('td', {}, v.precio_publico ? Ops.fmt(v.precio_publico, v.moneda_publica || v.moneda) : h('span', { class: 'ops-muted' }, 'sin precio público')),
        h('td', {}, h('span', { class: 'ops-state ' + estadoWeb[0] }, estadoWeb[1]), w && w.ultimo_sync ? h('div', { class: 'ops-muted', style: 'font-size:11.5px' }, 'sync ' + new Date(w.ultimo_sync).toLocaleString('es-AR', { timeZone: L.TZ, dateStyle: 'short', timeStyle: 'short' })) : null),
        h('td', {}, pend ? h('span', { class: 'ops-state warn' }, pend + ' pendiente(s)') : '—'),
        h('td', {}, btn('Abrir', 'sm', () => Sec.abrir(v.id))));
    });
    root.append(h('div', { class: 'ops-page' },
      h('div', { class: 'ops-page-head' }, h('div', { style: 'flex:1' }, h('h2', {}, 'Web y publicaciones'), h('p', {}, 'La web muestra solo unidades aprobadas, con precio público y datos confirmados. Costos, márgenes y clientes nunca salen del CRM.')), h('a', { class: 'ops-btn', href: URL_WEB(), target: '_blank', rel: 'noopener' }, 'Ver web ↗')),
      h('div', { class: 'ops-card ops-scroll' }, h('table', { class: 'ops-table' }, h('thead', {}, h('tr', {}, ['Unidad', 'Etapa', 'Precio público', 'Web', 'Canales', ''].map(x => h('th', {}, x)))), h('tbody', {}, filas.length ? filas : h('tr', {}, h('td', { colspan: 6, class: 'ops-empty' }, 'Sin unidades.'))))),
      tarjetaFinanciacion(), tarjetaTestimonios()));
  };

  // Planes de financiación que usa el simulador de cuotas de la web. Son públicos: no cargar datos internos acá.
  function tarjetaFinanciacion() {
    const planes = L.planesValidos(((Ops.datos.parametros || {}).web || {}).planes);
    const resumen = planes.length ? planes.map(p => h('div', { class: 'ops-row', style: 'border-top:1px solid #2c2c30;padding:8px 0;align-items:center' },
      h('div', { style: 'flex:1;min-width:0' }, h('strong', {}, p.nombre), h('div', { class: 'ops-muted', style: 'font-size:12px' }, 'TNA ' + p.tna + '% · ' + p.cuotas.join(', ') + ' cuotas · hasta ' + p.max_pct + '% del precio' + (p.monto_max ? ' (máx. ' + Ops.fmt(p.monto_max, 'ARS') + ')' : '') + (p.nota ? ' · ' + p.nota : ''))))) :
      [h('p', { class: 'ops-muted', style: 'margin:0' }, 'Sin planes cargados: la web muestra solo el saldo a financiar. Cargá un plan para que el visitante vea cuotas estimadas.')];
    return h('div', { class: 'ops-card' }, h('div', { class: 'ops-row', style: 'justify-content:space-between' }, h('h3', { style: 'margin:0' }, '💳 Simulador de cuotas de la web'), Ops.esAdmin() ? btn(planes.length ? 'Editar planes' : 'Cargar planes', 'sm', editarPlanes) : null), ...resumen);
  }
  function editarPlanes() {
    const actuales = L.planesValidos(((Ops.datos.parametros || {}).web || {}).planes);
    const d = h('dialog', { class: 'ops-sheet' }), x = h('button', { class: 'ops-x', type: 'button' }, '×'); x.onclick = () => d.close();
    const filas = h('div', { style: 'display:grid;gap:12px' });
    const fila = (p = {}) => {
      const c = { nombre: h('input', { class: 'ops-input', value: p.nombre || '', placeholder: 'Ej.: Crédito prendario', maxlength: 60 }),
        tna: h('input', { class: 'ops-input', inputmode: 'decimal', value: p.tna != null ? String(p.tna) : '', placeholder: 'Ej.: 65' }),
        cuotas: h('input', { class: 'ops-input', value: (p.cuotas || []).join(', '), placeholder: 'Ej.: 12, 24, 36' }),
        max_pct: h('input', { class: 'ops-input', inputmode: 'numeric', value: p.max_pct != null ? String(p.max_pct) : '70', placeholder: '70' }),
        monto_max: h('input', { class: 'ops-input', inputmode: 'numeric', value: p.monto_max ? String(p.monto_max) : '', placeholder: 'Opcional' }),
        nota: h('input', { class: 'ops-input', value: p.nota || '', placeholder: 'Ej.: Con recibo de sueldo. Sujeto a aprobación.', maxlength: 200 }) };
      const caja = h('div', { class: 'ops-card', style: 'margin:0;display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr))' },
        h('label', { class: 'ops-field' }, 'Nombre del plan', c.nombre), h('label', { class: 'ops-field' }, 'TNA %', c.tna), h('label', { class: 'ops-field' }, 'Cuotas', c.cuotas),
        h('label', { class: 'ops-field' }, '% máx. financiable', c.max_pct), h('label', { class: 'ops-field' }, 'Monto máx. ($)', c.monto_max), h('label', { class: 'ops-field', style: 'grid-column:1/-1' }, 'Nota visible en la web', c.nota),
        h('div', {}, btn('Quitar plan', 'sm ghost', () => caja.remove())));
      caja._campos = c; filas.append(caja);
    };
    (actuales.length ? actuales : [{}]).forEach(fila);
    const num = v => Number(String(v).replace(/\./g, '').replace(',', '.'));
    const guardar = btn('Guardar planes', 'primary', async () => {
      const crudos = [...filas.children].map(x => x._campos).filter(Boolean).map(c => ({ nombre: c.nombre.value, tna: num(c.tna.value), cuotas: c.cuotas.value, max_pct: num(c.max_pct.value), monto_max: c.monto_max.value ? num(c.monto_max.value) : null, nota: c.nota.value }))
        .filter(p => p.nombre.trim() || String(p.cuotas).trim());
      const planes = L.planesValidos(crudos);
      if (planes.length !== crudos.length) return Ops.toast('Revisá los planes: cada uno necesita nombre, TNA entre 0 y 500 y cuotas entre 1 y 120.', 'error');
      if (planes.some(p => p.tna > 0 && p.tna < 1) && !confirm('Hay una TNA menor a 1%. ¿Seguro? (se escribe 65 para 65%)')) return;
      if (!confirm(planes.length ? 'Los planes y sus tasas se van a ver en la web pública. ¿Publicar?' : '¿Quitar todos los planes? La web va a mostrar solo el saldo.')) return;
      guardar.disabled = true;
      try {
        const fila = await Ops.q(db.from('parametros').select('valor').eq('clave', 'web').maybeSingle());
        const valor = Object.assign({}, (fila && fila.valor) || {}, { planes });
        await Ops.q(db.from('parametros').upsert({ clave: 'web', valor }, { onConflict: 'clave' }).select('clave').maybeSingle());
        Ops.datos.parametros.web = valor; d.close(); Ops.toast(planes.length ? 'Planes publicados en la web' : 'Planes quitados'); render();
      } catch (e) { guardar.disabled = false; Ops.err(e); }
    });
    d.append(h('div', { class: 'ops-sheet-head' }, h('h2', {}, 'Planes de financiación'), x), h('div', { class: 'ops-sheet-body' }, h('div', { class: 'ops-form' },
      h('p', { class: 'ops-muted', style: 'margin:0' }, 'La web calcula cuota fija (sistema francés) sobre el saldo. Estos datos son públicos.'), filas,
      h('div', { class: 'ops-row' }, btn('+ Agregar plan', 'sm', () => fila()), guardar))));
    document.body.append(d); d.onclose = () => d.remove(); d.showModal();
  }

  // Testimonios y entregas que muestra la web (foto, frase y vehículo). Se ocultan o muestran al instante.
  function tarjetaTestimonios() {
    const lista = h('div', { class: 'ops-muted' }, 'Cargando…');
    const card = h('div', { class: 'ops-card' }, h('div', { class: 'ops-row', style: 'justify-content:space-between' }, h('h3', { style: 'margin:0' }, 'Testimonios y entregas en la web'), btn('Agregar testimonio', 'sm', () => editar(null))), lista);
    async function cargar() {
      try {
        const rows = await Ops.q(db.from('testimonios').select('*').order('orden').order('created_at', { ascending: false }));
        lista.className = ''; lista.replaceChildren(...(rows.length ? rows.map(t => h('div', { class: 'ops-row', style: 'align-items:center;border-top:1px solid #2c2c30;padding:8px 0' },
          t.foto_url ? h('img', { src: t.foto_url, alt: '', style: 'width:44px;height:58px;object-fit:cover;border-radius:8px' }) : null,
          h('div', { style: 'flex:1;min-width:0' }, h('strong', {}, '“' + t.texto.replace(/^[“"]|[”"]$/g, '') + '”'), h('div', { class: 'ops-muted', style: 'font-size:12px' }, (t.detalle || 'sin detalle') + ' · orden ' + t.orden)),
          h('span', { class: 'ops-state ' + (t.publicado ? 'ok' : 'off') }, t.publicado ? 'Visible' : 'Oculto'),
          btn(t.publicado ? 'Ocultar' : 'Mostrar', 'sm ghost', async () => { try { await Ops.q(db.from('testimonios').update({ publicado: !t.publicado }).eq('id', t.id).select('id').maybeSingle()); cargar(); } catch (e) { Ops.err(e); } }),
          btn('Editar', 'sm', () => editar(t)))) : [h('p', { class: 'ops-muted' }, 'Todavía no hay testimonios.')]));
      } catch (e) { lista.textContent = 'No se pudieron cargar los testimonios: ' + e.message; }
    }
    function editar(t) {
      const d = h('dialog', { class: 'ops-sheet' });
      const f = { texto: h('input', { value: t ? t.texto : '', maxlength: 200, placeholder: 'Excelente atención de principio a fin.' }), detalle: h('input', { value: (t && t.detalle) || '', maxlength: 80, placeholder: 'Ej.: Hilux SRX · Juan Pérez' }),
        orden: h('input', { type: 'number', value: t ? t.orden : 100 }), foto: h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp' }) };
      const campo = (label, c) => h('label', { class: 'ops-field' }, label, c);
      const guardar = btn('Guardar', '', async () => {
        if (f.texto.value.trim().length < 3) return Ops.toast('Escribí la frase del cliente.', 'error');
        guardar.disabled = true;
        try {
          const fila = { texto: f.texto.value.trim(), detalle: f.detalle.value.trim() || null, orden: Number(f.orden.value) || 100 };
          const archivo = f.foto.files && f.foto.files[0];
          if (archivo) { if (archivo.size > 5242880) throw Error('La foto debe pesar menos de 5 MB.'); fila.foto_url = await uploadVehiclePhoto(archivo); }
          else if (!t) throw Error('Elegí la foto de la entrega.');
          if (t) await Ops.q(db.from('testimonios').update(fila).eq('id', t.id).select('id').maybeSingle());
          else await Ops.q(db.from('testimonios').insert(Object.assign(fila, { created_by: Ops.usuario().id })).select('id').maybeSingle());
          Ops.toast('Testimonio guardado: ya se ve en la web'); d.close(); cargar();
        } catch (e) { guardar.disabled = false; Ops.err(e); }
      });
      const borrar = t && Ops.esAdmin() ? btn('Eliminar', 'ghost', async () => { if (!confirm('¿Eliminar este testimonio de la web? No se puede deshacer.')) return; try { await Ops.q(db.from('testimonios').delete().eq('id', t.id).select('id').maybeSingle()); d.close(); cargar(); } catch (e) { Ops.err(e); } }) : null;
      d.append(h('div', { class: 'ops-sheet-head' }, h('h2', {}, t ? 'Editar testimonio' : 'Nuevo testimonio'), btn('Cerrar', 'ghost', () => d.close())),
        h('div', { class: 'ops-sheet-body' }, h('div', { class: 'ops-form' }, campo('Frase del cliente', f.texto), campo('Vehículo / cliente (opcional)', f.detalle), campo('Orden (menor = primero)', f.orden), campo(t ? 'Cambiar foto (opcional)' : 'Foto de la entrega', f.foto)),
          h('p', { class: 'ops-muted', style: 'font-size:12px' }, 'Publicá solo fotos y nombres de clientes que dieron su permiso.'), h('div', { class: 'ops-row' }, guardar, borrar)));
      document.body.append(d); d.onclose = () => d.remove(); d.showModal();
    }
    cargar();
    return card;
  }

  async function actualizar(v, cambios, mensaje) {
    const data = await Ops.q(db.from('vehiculos').update(cambios).eq('id', v.id).select('*').maybeSingle());
    if (!data) throw new Error('No se pudo actualizar la unidad (permiso o unidad inexistente).');
    await Ops.recargar();
    if (mensaje) Ops.toast(mensaje);
    return data;
  }
  async function marcarWeb(v, estado, error) {
    const ex = pub(v.id, 'web');
    const fila = { vehiculo_id: v.id, canal: 'web', modo: 'automatico', estado, ultimo_sync: new Date().toISOString(), error: error || null, url: '/web/?unidad=' + v.slug };
    if (ex) await Ops.q(db.from('publicaciones').update(fila).eq('id', ex.id).select('id').maybeSingle());
    else await Ops.q(db.from('publicaciones').insert(fila).select('id').maybeSingle());
  }

  Sec.abrir = id => {
    const v = Ops.vehiculo(id); if (!v) return;
    if (section !== 'ops:publicacion') Ops.irA('ops:publicacion');
    const d = h('dialog', { class: 'ops-sheet' }), x = h('button', { class: 'ops-x' }, '×'); x.onclick = () => d.close();
    const fotos = Array.isArray(v.fotos) ? v.fotos : (() => { try { return JSON.parse(v.fotos || '[]'); } catch (e) { return []; } })();
    const f = {
      etapa: h('select', {}, ETAPAS.map(e => h('option', {}, e))), ubicacion: h('input', { value: v.ubicacion || '', placeholder: 'Salón, taller, depósito…' }),
      responsable_id: h('select', {}, h('option', { value: '' }, 'Sin responsable'), (window.teamProfiles || []).map(p => h('option', { value: p.id }, p.nombre))),
      consignado: h('select', {}, h('option', { value: 'false' }, 'Propia'), h('option', { value: 'true' }, 'Consignada')),
      precio_publico: h('input', { type: 'number', min: '0', value: v.precio_publico || '' }), moneda_publica: h('select', {}, h('option', {}, 'ARS'), h('option', {}, 'USD')),
      descripcion_publica: h('textarea', { rows: 3 }, v.descripcion_publica || ''),
    };
    const galeria = Ops.editorGaleria ? Ops.editorGaleria(v) : null;
    f.etapa.value = v.etapa || 'Ingreso'; f.responsable_id.value = v.responsable_id || ''; f.consignado.value = String(!!v.consignado); f.moneda_publica.value = v.moneda_publica || v.moneda || 'ARS';
    const guardarFicha = btn('Guardar ficha', 'primary', async () => {
      const cambios = { etapa: f.etapa.value, ubicacion: f.ubicacion.value || null, responsable_id: f.responsable_id.value || null, consignado: f.consignado.value === 'true', moneda_publica: f.moneda_publica.value, descripcion_publica: f.descripcion_publica.value || null };
      if (galeria) { try { Object.assign(cambios, galeria.valor()); } catch (e) { return Ops.err(e); } }
      const precio = f.precio_publico.value ? Number(f.precio_publico.value) : null;
      if (precio !== (v.precio_publico ? Number(v.precio_publico) : null)) {
        if (!confirm('¿Confirmás el cambio de precio público de ' + (v.precio_publico ? Ops.fmt(v.precio_publico, v.moneda_publica) : 'sin precio') + ' a ' + (precio ? Ops.fmt(precio, f.moneda_publica.value) : 'sin precio') + '? Se actualiza la web al instante y los demás canales quedan marcados para actualizar.')) return;
        cambios.precio_publico = precio;
      }
      try { await actualizar(v, cambios, 'Ficha guardada'); if (v.publicar_web) await marcarWeb(v, 'Publicado'); d.close(); Sec.abrir(id); } catch (e) { Ops.err(e); }
    });
    const publicada = !!v.publicar_web;
    const faltan = [!v.precio_publico && 'precio público', !(fotos.length || v.foto_url) && 'al menos una foto', !v.marca && 'marca', !v.modelo && 'modelo'].filter(Boolean);
    const publicar = btn(publicada ? 'Retirar de la web' : 'Publicar en la web', publicada ? 'ghost' : 'primary', async () => {
      try {
        if (publicada) { if (!confirm('¿Retirar la unidad de la web?')) return; await actualizar(v, { publicar_web: false }, 'Retirada de la web'); await marcarWeb(v, 'Retirado'); }
        else {
          if (faltan.length) return Ops.toast('Antes de publicar falta: ' + faltan.join(', '), 'error');
          const slug = v.slug || L.slugVehiculo(v);
          await actualizar(v, { publicar_web: true, slug, etapa: v.estado === 'Disponible' ? 'Publicado' : v.etapa }, 'Publicada en la web');
          await marcarWeb(Object.assign({}, v, { slug }), 'Publicado');
        }
        d.close(); Sec.abrir(id);
      } catch (e) { await marcarWeb(v, 'Error', e.message).catch(() => {}); Ops.err(e); }
    });
    // Reserva y venta: requieren confirmación del responsable.
    const reservar = btn(v.estado === 'Reservado' ? 'Liberar reserva' : 'Reservar', '', async () => {
      if (!(Ops.esAdmin() || v.responsable_id === Ops.usuario().id)) return Ops.toast('Solo el responsable de la unidad o un administrador puede reservar.', 'error');
      try {
        if (v.estado === 'Reservado') { if (!confirm('¿Liberar la reserva?')) return; await actualizar(v, { estado: 'Disponible', reserva_vence: null, etapa: v.publicar_web ? 'Publicado' : v.etapa }, 'Reserva liberada'); }
        else {
          const dias = (Ops.datos.parametros.reservas && Ops.datos.parametros.reservas.dias_vigencia) || 7;
          const vence = prompt('¿Hasta qué fecha vale la reserva? (AAAA-MM-DD)', L.sumarDias(L.hoyAR(), dias));
          if (!vence || !/^\d{4}-\d{2}-\d{2}$/.test(vence)) return;
          if (!confirm('Confirmás reservar ' + L.describirVehiculo(v) + ' hasta el ' + vence + '?')) return;
          await actualizar(v, { estado: 'Reservado', reserva_vence: vence, etapa: 'Reservado' }, 'Unidad reservada');
        }
        if (v.publicar_web) await marcarWeb(v, 'Publicado');
        d.close(); Sec.abrir(id);
      } catch (e) { Ops.err(e); }
    });
    const presupuestar = Ops.nuevoPresupuesto ? btn('🧾 Presupuesto', '', () => { d.close(); Ops.nuevoPresupuesto({ vehiculo_id: v.id }); }) : null;
    const vender = btn('Registrar venta', '', () => { d.close(); section = 'ventas'; render(); openForm({ vehiculo: v.id, costo: v.costo, importe: v.precio_publico || v.precio, moneda: v.moneda_publica || v.moneda }); editing = null; });
    const canales = CANALES.map(([c, nombre]) => {
      const p = pub(v.id, c), txt = L.textoPublicacion(v, c, Ops.datos.parametros.web || {});
      const area = h('textarea', { class: 'ops-input', rows: 5, readonly: true }, txt);
      const copiar = btn('Copiar texto', 'sm', async () => { try { await navigator.clipboard.writeText(txt); Ops.toast('Texto copiado'); } catch (e) { area.select(); } });
      const urlIn = h('input', { class: 'ops-input', placeholder: 'Enlace de la publicación (opcional)', value: (p && p.url) || '', style: 'max-width:320px' });
      const hecho = btn(p && p.estado === 'Publicado' ? 'Actualizar registro' : 'Marcar como publicado', 'sm', async () => {
        const fila = { vehiculo_id: v.id, canal: c, modo: 'manual', estado: 'Publicado', url: urlIn.value || null, ultimo_sync: new Date().toISOString(), accion_pendiente: null, texto: txt, medios: fotos };
        try { if (p) await Ops.q(db.from('publicaciones').update(fila).eq('id', p.id).select('id').maybeSingle()); else await Ops.q(db.from('publicaciones').insert(fila).select('id').maybeSingle()); await Ops.recargar(); d.close(); Sec.abrir(id); } catch (e) { Ops.err(e); }
      });
      const retirar = p && p.estado !== 'Retirado' ? btn('Marcar retirado', 'sm ghost', async () => { try { await Ops.q(db.from('publicaciones').update({ estado: 'Retirado', accion_pendiente: null, ultimo_sync: new Date().toISOString() }).eq('id', p.id).select('id').maybeSingle()); await Ops.recargar(); d.close(); Sec.abrir(id); } catch (e) { Ops.err(e); } }) : null;
      return h('details', { class: 'ops-card', open: p && p.accion_pendiente ? true : undefined }, h('summary', { style: 'cursor:pointer;font-weight:600' }, nombre + ' · ', h('span', { class: 'ops-state ' + (!p ? 'off' : p.accion_pendiente || p.estado === 'Desactualizado' ? 'warn' : p.estado === 'Error' ? 'bad' : 'ok') }, p ? p.estado : 'Sin publicar')),
        p && p.accion_pendiente ? h('div', { class: 'ops-banner', style: 'margin:8px 0' }, 'Acción pendiente: ' + p.accion_pendiente) : null,
        h('p', { class: 'ops-muted', style: 'font-size:12.5px' }, 'Publicación directa no conectada: copiá el texto, subí las fotos desde el teléfono y registrá el enlace.'), area, h('div', { class: 'ops-row', style: 'margin-top:6px' }, copiar, urlIn, hecho, retirar));
    });
    const auditar = Ops.esAdmin() ? btn('Historial de cambios', 'sm ghost', async () => {
      try { const rows = await Ops.q(db.from('auditoria').select('*').eq('tabla', 'vehiculos').eq('registro_id', v.id).order('created_at', { ascending: false }).limit(30)); alert(rows.map(r => new Date(r.created_at).toLocaleString('es-AR', { timeZone: L.TZ }) + ' · ' + r.accion + ' · ' + (r.origen || '') + ' · ' + Ops.nombreUsuario(r.usuario_id) + '\n   ' + Object.keys(r.cambios || {}).filter(k => r.accion === 'update').join(', ')).join('\n') || 'Sin cambios registrados'); } catch (e) { Ops.err(e); }
    }) : null;
    const enlace = v.publicar_web && v.slug ? URL_WEB() + '?unidad=' + encodeURIComponent(v.slug) : null;
    const campo = (label, c, full) => h('label', { class: 'ops-field' + (full ? ' full' : '') }, label, c);
    d.append(h('div', { class: 'ops-sheet-head' }, h('h2', {}, L.describirVehiculo(v)), x), h('div', { class: 'ops-sheet-body' },
      h('div', { class: 'ops-row' }, h('span', { class: 'ops-state ' + (v.estado === 'Disponible' ? 'ok' : 'warn') }, v.estado), h('span', { class: 'ops-state ' + (publicada ? 'ok' : 'off') }, publicada ? 'En la web' : 'Fuera de la web'), v.fecha_ingreso ? h('span', { class: 'ops-state' }, daysStock(v.fecha_ingreso) + ' días en stock') : null, v.reserva_vence ? h('span', { class: 'ops-state warn' }, 'Reserva hasta ' + v.reserva_vence) : null),
      h('div', { class: 'ops-row' }, publicar, reservar, presupuestar, vender, enlace ? h('a', { class: 'ops-btn', href: enlace, target: '_blank', rel: 'noopener' }, 'Ver ficha pública ↗') : null, auditar),
      !publicada && faltan.length ? h('div', { class: 'ops-banner' }, 'Para publicar falta: ' + faltan.join(', ') + '.') : null,
      h('div', { class: 'ops-card' }, h('h3', {}, 'Preparación y datos públicos'), h('div', { class: 'ops-form' }, campo('Etapa', f.etapa), campo('Ubicación', f.ubicacion), campo('Responsable', f.responsable_id), campo('Tipo', f.consignado), campo('Precio público', f.precio_publico), campo('Moneda', f.moneda_publica), campo('Descripción pública (solo datos confirmados)', f.descripcion_publica, true)),
        h('p', { class: 'ops-muted', style: 'font-size:12px' }, 'Interno, nunca publicado: costo ' + stockMoney(v.costo, v.moneda) + ' · precio de lista interno ' + stockMoney(v.precio, v.moneda) + (v.patente ? ' · dominio ' + v.patente : '')), h('div', { class: 'ops-row' }, guardarFicha)),
      galeria ? h('div', { class: 'ops-card' }, h('h3', {}, 'Fotos y video'), galeria.nodo, h('div', { class: 'ops-row', style: 'margin-top:8px' }, (() => { const b = btn('Guardar ficha', 'primary', () => guardarFicha.click()); return b; })())) : null,
      enlace ? h('div', { class: 'ops-card' }, h('h3', {}, 'Vista previa web'), h('iframe', { src: enlace, title: 'Vista previa de la ficha pública', style: 'width:100%;height:420px;border:1px solid #333;border-radius:12px;background:#fff', loading: 'lazy' })) : null,
      h('div', { class: 'ops-row', style: 'justify-content:space-between;align-items:center;margin-top:6px' }, h('h3', { style: 'margin:0' }, 'Piezas por canal'), Ops.imagenRedes ? btn('🖼 Imagen para redes', 'sm primary', () => Ops.imagenRedes(Ops.vehiculo(id) || v)) : null), canales));
    document.body.append(d); d.onclose = () => d.remove(); d.showModal();
  };
})();
