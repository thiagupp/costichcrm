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
      const nf = L.cantidadFotos(v), pocas = v.publicar_web && nf < L.MIN_FOTOS_WEB;
      return h('tr', { class: pocas ? 'ops-pocas-fotos' : null }, h('td', {}, h('strong', {}, L.describirVehiculo(v)), h('div', { class: 'ops-muted', style: 'font-size:12px' }, (v.patente || '') + ' · ' + (v.consignado ? 'consignada' : 'propia') + ' · ' + (v.fecha_ingreso ? daysStock(v.fecha_ingreso) + ' días' : 'sin fecha de ingreso'))),
        h('td', {}, v.etapa || '—', h('div', { class: 'ops-muted', style: 'font-size:12px' }, v.ubicacion || '')),
        h('td', {}, v.precio_publico ? Ops.fmt(v.precio_publico, v.moneda_publica || v.moneda) : h('span', { class: 'ops-muted' }, 'sin precio público')),
        h('td', {}, h('span', { class: 'ops-state ' + estadoWeb[0] }, estadoWeb[1]), w && w.ultimo_sync ? h('div', { class: 'ops-muted', style: 'font-size:11.5px' }, 'sync ' + new Date(w.ultimo_sync).toLocaleString('es-AR', { timeZone: L.TZ, dateStyle: 'short', timeStyle: 'short' })) : null),
        h('td', {}, h('span', { class: 'ops-state ' + (pocas ? 'amarillo' : nf < L.MIN_FOTOS_WEB ? 'off' : 'ok'), title: pocas ? 'Publicada con menos de ' + L.MIN_FOTOS_WEB + ' fotos' : null }, nf + (nf === 1 ? ' foto' : ' fotos'))),
        h('td', {}, pend ? h('span', { class: 'ops-state warn' }, pend + ' pendiente(s)') : '—'),
        h('td', {}, btn('Abrir', 'sm', () => Sec.abrir(v.id))));
    });
    root.append(h('div', { class: 'ops-page' },
      h('div', { class: 'ops-page-head' }, h('div', { style: 'flex:1' }, h('h2', {}, 'Web y publicaciones'), h('p', {}, 'La web muestra solo unidades aprobadas, con precio público y datos confirmados. Costos, márgenes y clientes nunca salen del CRM.')), h('a', { class: 'ops-btn', href: URL_WEB(), target: '_blank', rel: 'noopener' }, 'Ver web ↗')),
      h('div', { class: 'ops-card ops-scroll' }, h('table', { class: 'ops-table' }, h('thead', {}, h('tr', {}, ['Unidad', 'Etapa', 'Precio público', 'Web', 'Fotos', 'Canales', ''].map(x => h('th', {}, x)))), h('tbody', {}, filas.length ? filas : h('tr', {}, h('td', { colspan: 7, class: 'ops-empty' }, 'Sin unidades.'))))),
      Ops.posts ? Ops.posts.tarjeta() : null, Ops.redes ? Ops.redes.tarjeta() : null, tarjetaTestimonios()));
  };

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

  Sec.marcarWeb = marcarWeb;

  // Aviso al publicar sin descripción: propone un texto para revisar. Devuelve los cambios a guardar, {} (publicar sin descripción) o null (cancelar).
  function pedirDescripcion(v, escrito) {
    return new Promise(listo => {
      let r = null, tocado = !!escrito;
      const d = h('dialog', { class: 'ops-sheet' });
      const equipo = h('input', { maxlength: 300, placeholder: 'Ej.: aire acondicionado, pantalla táctil, cámara de retroceso' });
      const texto = h('textarea', { rows: 6 }); texto.value = escrito || L.descripcionSugerida(v);
      equipo.oninput = () => { if (!tocado) texto.value = L.descripcionSugerida(v, equipo.value); };
      texto.oninput = () => { tocado = true; };
      const cerrar = x => { r = x; d.close(); };
      d.append(h('div', { class: 'ops-sheet-head' }, h('h2', {}, 'Esta unidad no tiene descripción'), btn('Cancelar', 'ghost', () => cerrar(null))),
        h('div', { class: 'ops-sheet-body' }, h('p', { style: 'margin-top:0' }, 'Te armamos un texto con los datos de la ficha. Sumá el equipamiento, revisalo y corregí lo que haga falta antes de guardar.'),
          h('div', { class: 'ops-form' }, h('label', { class: 'ops-field full' }, 'Equipamiento (solo lo que confirmaste)', equipo), h('label', { class: 'ops-field full' }, 'Descripción que se va a publicar', texto)),
          h('div', { class: 'ops-row', style: 'margin-top:10px' },
            btn('Guardar y publicar', 'primary', () => { const t = texto.value.trim(); if (!t) return Ops.toast('Escribí la descripción o elegí «Publicar sin descripción».', 'error'); cerrar({ descripcion_publica: t }); }),
            btn('Publicar sin descripción', 'ghost', () => cerrar({})))));
      document.body.append(d); d.onclose = () => { d.remove(); listo(r); }; d.showModal();
    });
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
    const faltan = L.faltanParaPublicar(v);
    const publicar = btn(publicada ? 'Retirar de la web' : Ops.redes && Ops.redes.activo() && v.estado === 'Disponible' ? 'Publicar en la web y redes' : 'Publicar en la web', publicada ? 'ghost' : 'primary', async () => {
      try {
        if (publicada) { if (!confirm('¿Retirar la unidad de la web?')) return; await actualizar(v, { publicar_web: false }, 'Retirada de la web'); await marcarWeb(v, 'Retirado'); }
        else {
          if (faltan.length) return Ops.toast('Antes de publicar falta: ' + faltan.join(', '), 'error');
          let extra = {};
          if (!String(v.descripcion_publica || '').trim()) { const r = await pedirDescripcion(v, f.descripcion_publica.value.trim()); if (!r) return; extra = r; }
          const slug = v.slug || L.slugVehiculo(v);
          await actualizar(v, Object.assign({ publicar_web: true, slug }, extra, { etapa: v.estado === 'Disponible' ? 'Publicado' : v.etapa }), 'Publicada en la web');
          await marcarWeb(Object.assign({}, v, { slug }), 'Publicado');
          if (Ops.redes && Ops.redes.activo() && v.estado === 'Disponible') Ops.redes.publicar(Ops.vehiculo(id) || v); // sigue solo y avisa al terminar
        }
        d.close(); Sec.abrir(id);
      } catch (e) { await marcarWeb(v, 'Error', e.message).catch(() => {}); Ops.err(e); }
    });
    // Reserva y venta: requieren confirmación del responsable.
    const reservar = btn(v.estado === 'Reservado' ? 'Liberar reserva' : 'Reservar', '', async () => {
      if (!(Ops.esAdmin() || v.responsable_id === Ops.usuario().id)) return Ops.toast('Solo el responsable de la unidad o un administrador puede reservar.', 'error');
      try {
        if (v.estado === 'Reservado') { if (!confirm('¿Liberar la reserva?')) return; await actualizar(v, { estado: 'Disponible', reserva_vence: null, etapa: v.publicar_web ? 'Publicado' : v.etapa === 'Reservado' ? 'Ingreso' : v.etapa }, 'Reserva liberada'); }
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
      const auto = Ops.redes && Ops.redes.activo() && Ops.redes.CANALES.includes(c);
      const ahora = auto && publicada && v.estado === 'Disponible' && (!p || (!p.remote_id && ['Borrador', 'Pendiente', 'Error', 'Retirado'].includes(p.estado))) ? btn(p && p.estado === 'Error' ? 'Reintentar' : 'Publicar ahora', 'sm primary', () => { if (!confirm('Se publica en Facebook e Instagram, en los que todavía no haya salido. ¿Confirmás?')) return; d.close(); Ops.redes.publicar(Ops.vehiculo(id) || v); }) : null;
      const avisar = auto && L.avisoVendidoPendiente(v, p) ? btn(v.estado === 'Vendido' ? 'Avisar que se vendió' : 'Volver al texto normal', 'sm primary', () => { d.close(); Ops.redes.avisarVenta(v, true); }) : null;
      const aPegar = c === 'instagram' && p && p.url && p.estado === 'Desactualizado';
      const abrirPost = aPegar ? h('a', { class: 'ops-btn sm primary', href: p.url, target: '_blank', rel: 'noopener' }, 'Abrir en Instagram ↗') : null;
      return h('details', { class: 'ops-card', open: p && p.accion_pendiente ? true : undefined }, h('summary', { style: 'cursor:pointer;font-weight:600' }, nombre + ' · ', h('span', { class: 'ops-state ' + (!p ? 'off' : p.accion_pendiente || p.estado === 'Desactualizado' ? 'warn' : p.estado === 'Error' ? 'bad' : 'ok') }, p ? p.estado : 'Sin publicar')),
        p && p.accion_pendiente ? h('div', { class: 'ops-banner', style: 'margin:8px 0' }, 'Acción pendiente: ' + p.accion_pendiente) : null,
        p && p.error ? h('div', { class: 'ops-banner', style: 'margin:8px 0' }, p.error) : null,
        h('p', { class: 'ops-muted', style: 'font-size:12.5px' }, aPegar ? 'Instagram no deja editar el texto desde acá. Copiá el texto, abrí la publicación, tocá ⋯ → Editar, pegalo y después tocá «Marcar como publicado».' : auto ? (p && p.remote_id ? 'Publicado automáticamente.' : 'Sale solo al publicar en la web. También podés publicarlo ahora.') : 'Copiá el texto, subí las fotos desde el teléfono y registrá el enlace.'), area, h('div', { class: 'ops-row', style: 'margin-top:6px' }, ahora, avisar, copiar, abrirPost, urlIn, hecho, retirar));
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
