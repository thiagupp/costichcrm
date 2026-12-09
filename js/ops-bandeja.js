/* CostichCRM · Bandeja de conversaciones (fase 3).
   Canal real conectado: consultas de la web. WhatsApp/Instagram/Facebook: envío asistido (wa.me) y registro
   manual hasta conectar sus APIs oficiales. Cada envío programado se vuelve a validar antes de salir. */
(function () {
  'use strict';
  const Ops = window.Ops, L = Ops.L, h = Ops.h;
  const btn = (t, c, f) => { const b = h('button', { class: 'ops-btn ' + (c || ''), type: 'button' }, t); b.onclick = f; return b; };
  const Sec = Ops.secciones.bandeja = { actual: null };
  Sec.seleccionar = id => { Sec.actual = id || null; if (section === 'ops:bandeja') render(); };

  function conversaciones() {
    const map = new Map();
    const tocar = (cid, fecha, extra) => { if (!cid) return; const c = map.get(cid) || { cliente_id: cid, ultima: '', pendientes: 0, canales: new Set() }; if (fecha > c.ultima) c.ultima = fecha; Object.assign(c, extra || {}); map.set(cid, c); return c; };
    for (const m of Ops.datos.mensajes) { const c = tocar(m.cliente_id, m.created_at); if (c) c.canales.add(m.canal); }
    for (const q of Ops.datos.consultas) { if (q.tipo === 'whatsapp_click') continue; const c = tocar(q.cliente_id, q.created_at); if (c) { c.canales.add('web'); if (['Nueva', 'Asignada'].includes(q.estado)) c.pendientes++; } }
    return [...map.values()].sort((a, b) => (b.pendientes - a.pendientes) || b.ultima.localeCompare(a.ultima));
  }

  Sec.render = root => {
    const convs = conversaciones();
    if (!Sec.actual && convs.length) Sec.actual = convs[0].cliente_id;
    const lista = h('div', { class: 'ops-card', style: 'padding:0;overflow:hidden' }, convs.length ? convs.map(c => {
      const cli = Ops.cliente(c.cliente_id);
      const b = h('button', { class: 'ops-conv' + (c.cliente_id === Sec.actual ? ' active' : '') }, h('div', { class: 't', style: 'font-weight:600' }, (cli ? cli.nombre : 'Cliente') + (c.pendientes ? ' 🔴' : '')), h('div', { class: 'ops-muted', style: 'font-size:12px' }, [...c.canales].join(' · ') + ' · ' + new Date(c.ultima).toLocaleString('es-AR', { timeZone: L.TZ, dateStyle: 'short', timeStyle: 'short' })));
      b.onclick = () => Sec.seleccionar(c.cliente_id);
      return b;
    }) : h('div', { class: 'ops-empty' }, 'Todavía no hay conversaciones. Las consultas de la web aparecen acá.'));
    const panel = h('div', {});
    if (Sec.actual) panel.append(conversacion(Sec.actual));
    root.append(h('div', { class: 'ops-page' },
      h('div', { class: 'ops-page-head' }, h('div', {}, h('h2', {}, 'Bandeja'), h('p', {}, convs.length + ' conversaciones'))),
      h('div', { class: 'ops-card' }, h('div', { class: 'ops-row' }, h('span', { class: 'ops-state ok' }, 'Web · conectada'), h('span', { class: 'ops-state warn' }, 'WhatsApp · envío asistido (wa.me)'), h('span', { class: 'ops-state off' }, 'WhatsApp Cloud API · no conectada'), h('span', { class: 'ops-state off' }, 'Instagram / Facebook · no conectados')),
        h('p', { class: 'ops-muted', style: 'font-size:12.5px;margin:8px 0 0' }, 'Para recibir y responder WhatsApp, Instagram y Facebook dentro del CRM hace falta conectar la API oficial de Meta (número verificado, plantillas aprobadas y webhook). Hasta entonces: registrá las respuestas acá y enviá con el botón de WhatsApp.')),
      h('div', { class: 'ops-split' }, lista, panel)));
  };

  function conversacion(cid) {
    const cli = Ops.cliente(cid);
    if (!cli) return h('div', { class: 'ops-empty' }, 'Cliente no disponible.');
    const msgs = Ops.datos.mensajes.filter(m => m.cliente_id === cid).sort((a, b) => a.created_at.localeCompare(b.created_at));
    const consultas = Ops.datos.consultas.filter(q => q.cliente_id === cid && q.tipo !== 'whatsapp_click');
    const leads = state.leads.filter(l => l.cliente_id === cid);
    const proxima = state.tareas.filter(t => t.cliente === cid && t.estado === 'Pendiente').sort((a, b) => (a.fecha + (a.hora || '')).localeCompare(b.fecha + (b.hora || '')))[0];
    const veh = consultas.map(q => Ops.vehiculo(q.vehiculo_id)).find(Boolean);
    const resp = (consultas.find(q => q.responsable_id) || {}).responsable_id;
    const chat = h('div', { class: 'ops-chat' }, msgs.length ? msgs.map(m => h('div', { class: 'ops-msg' + (m.direccion === 'saliente' ? ' out' : '') }, m.texto, h('small', {}, m.canal + ' · ' + m.estado.toLowerCase() + (m.programado_para ? ' para ' + new Date(m.programado_para).toLocaleString('es-AR', { timeZone: L.TZ, dateStyle: 'short', timeStyle: 'short' }) : '') + ' · ' + new Date(m.created_at).toLocaleString('es-AR', { timeZone: L.TZ, dateStyle: 'short', timeStyle: 'short' }) + (m.error ? ' · ' + m.error : '')))) : h('div', { class: 'ops-empty' }, 'Sin mensajes.'));
    const texto = h('textarea', { class: 'ops-input', placeholder: 'Escribí la respuesta o el seguimiento…', style: 'min-height:70px' });
    const cuando = h('input', { class: 'ops-input', type: 'datetime-local', style: 'max-width:220px' });
    const recibido = h('textarea', { class: 'ops-input', placeholder: 'Pegá lo que respondió el cliente (WhatsApp, Instagram, llamada)…', style: 'min-height:56px' });
    const tel = Ops.tel(cli);
    const bloqueado = cli.no_contactar;
    const enviarWa = btn('💬 Enviar por WhatsApp', 'primary', async () => {
      if (!texto.value.trim()) return Ops.toast('Escribí el mensaje', 'error');
      if (bloqueado) return Ops.toast('El cliente pidió no ser contactado.', 'error');
      if (!tel) return Ops.toast('El cliente no tiene teléfono cargado', 'error');
      window.open(Ops.waLink(tel, texto.value.trim()), '_blank', 'noopener');
      try { await Ops.q(db.from('mensajes').insert({ cliente_id: cid, canal: 'whatsapp', direccion: 'saliente', texto: texto.value.trim(), estado: 'Enviado', enviado_at: new Date().toISOString(), error: 'Envío asistido: confirmá que salió en WhatsApp', created_by: Ops.usuario().id })); await marcarRespondida(); texto.value = ''; await Ops.recargar(); } catch (e) { Ops.err(e); }
    });
    const borrador = btn('Guardar borrador', '', async () => { if (!texto.value.trim()) return; try { await Ops.q(db.from('mensajes').insert({ cliente_id: cid, canal: 'whatsapp', direccion: 'saliente', texto: texto.value.trim(), estado: 'Borrador', created_by: Ops.usuario().id })); texto.value = ''; await Ops.recargar(); } catch (e) { Ops.err(e); } });
    const programar = btn('Programar seguimiento', '', async () => {
      if (!texto.value.trim() || !cuando.value) return Ops.toast('Escribí el mensaje y elegí fecha y hora', 'error');
      if (bloqueado) return Ops.toast('El cliente pidió no ser contactado.', 'error');
      const [f, hh] = cuando.value.split('T');
      const fechaUtc = new Date(cuando.value + ':00-03:00').toISOString();
      const clave = 'seg:' + cid + ':' + cuando.value;
      try {
        await Ops.q(db.from('mensajes').insert({ cliente_id: cid, canal: 'whatsapp', direccion: 'saliente', texto: texto.value.trim(), estado: 'Programado', programado_para: fechaUtc, clave_unica: clave, created_by: Ops.usuario().id }));
        await Ops.q(db.from('tareas').insert({ cliente_id: cid, detalle: 'Enviar seguimiento a ' + cli.nombre + ': ' + texto.value.trim().slice(0, 80), fecha: f, hora: hh, tipo: 'mensaje_programado', estado: 'Pendiente', origen: 'bandeja', responsable_id: Ops.usuario().id, clave_unica: clave, created_by: Ops.usuario().id }));
        texto.value = ''; await Ops.recargar(); Ops.toast('Seguimiento programado. Se cancela solo si el cliente responde o pide la baja.');
      } catch (e) { Ops.err(e); }
    });
    const registrar = btn('Registrar respuesta del cliente', '', async () => {
      if (!recibido.value.trim()) return;
      try {
        const r = await Ops.rpc('registrar_respuesta_cliente', { p_cliente: cid, p_texto: recibido.value.trim(), p_canal: 'whatsapp' });
        const sugerencia = L.interpretar('Anotá a ' + cli.nombre + '. ' + recibido.value.trim());
        recibido.value = ''; await marcarRespondida(); await Ops.recargar();
        Ops.toast(r.baja ? 'El cliente pidió la baja: se cancelaron ' + r.mensajes_cancelados + ' envíos y quedó marcado "no contactar".' : 'Respuesta registrada' + (r.mensajes_cancelados ? ': se cancelaron ' + r.mensajes_cancelados + ' seguimientos programados.' : '.'));
        if (!r.baja && sugerencia.acciones && (sugerencia.acciones.busqueda || sugerencia.acciones.tareas || sugerencia.acciones.permuta)) sugerir(cid, sugerencia);
      } catch (e) { Ops.err(e); }
    });
    async function marcarRespondida() {
      for (const q of consultas.filter(x => ['Nueva', 'Asignada'].includes(x.estado))) await Ops.q(db.from('consultas').update({ estado: 'Respondida', atendida_at: new Date().toISOString() }).eq('id', q.id).select('id').maybeSingle());
      await Ops.q(db.from('alertas').update({ estado: 'Resuelta' }).in('clave_unica', consultas.map(q => 'consulta:' + q.idempotency_key).concat(['-'])).select('id'));
    }
    const asignar = h('select', { class: 'ops-input', style: 'max-width:200px' }, h('option', { value: '' }, 'Sin responsable'), (window.teamProfiles || []).map(p => h('option', { value: p.id }, p.nombre)));
    asignar.value = resp || '';
    asignar.onchange = async () => { try { for (const q of consultas) await Ops.q(db.from('consultas').update({ responsable_id: asignar.value || null, estado: q.estado === 'Nueva' && asignar.value ? 'Asignada' : q.estado }).eq('id', q.id).select('id').maybeSingle()); await Ops.recargar(); Ops.toast('Responsable asignado'); } catch (e) { Ops.err(e); } };
    const baja = btn(bloqueado ? 'Reactivar contacto' : '🚫 Baja / no contactar', 'ghost', async () => {
      if (!bloqueado && !confirm('¿Marcar a ' + cli.nombre + ' como "no contactar"? Se cancelan sus mensajes programados.')) return;
      try { if (!bloqueado) await Ops.rpc('registrar_respuesta_cliente', { p_cliente: cid, p_texto: 'baja (registrada por el equipo)', p_canal: 'manual' }); else await Ops.q(db.from('clientes').update({ no_contactar: false, baja_at: null }).eq('id', cid).select('id').maybeSingle()); await Ops.recargar(); } catch (e) { Ops.err(e); }
    });
    const procesar = btn('Revisar programados vencidos', 'sm ghost', () => Sec.procesarProgramados(cid));
    return h('div', { style: 'display:grid;gap:12px' },
      h('div', { class: 'ops-card' }, h('h3', {}, cli.nombre + (bloqueado ? ' · 🚫 no contactar' : '')),
        h('div', { class: 'ops-muted', style: 'font-size:13px;line-height:1.6' }, (tel || 'sin teléfono') + ' · origen: ' + (cli.origen || 's/d') + (veh ? ' · consultó por ' + L.describirVehiculo(veh) : '') + (leads[0] ? ' · busca ' + (leads[0].interes || L.describirVehiculo(leads[0])) : ''), h('br'), 'Próximo paso: ' + (proxima ? proxima.detalle + ' · ' + Ops.fechaCorta(proxima.fecha, proxima.hora) : 'sin definir')),
        consultas.some(q => q.revision_identidad) ? h('div', { class: 'ops-banner', style: 'margin-top:8px' }, '⚠ Hay más de un cliente con este teléfono: revisá la identidad antes de unir datos.') : null,
        h('div', { class: 'ops-row', style: 'margin-top:8px' }, h('span', { class: 'ops-muted', style: 'font-size:12.5px' }, 'Responsable'), asignar, btn('Ficha', 'sm', () => Ops.abrirFichaCliente(cid)), baja)),
      h('div', { class: 'ops-card' }, chat),
      h('div', { class: 'ops-card', style: 'display:grid;gap:8px' }, texto, h('div', { class: 'ops-row' }, enviarWa, borrador), h('div', { class: 'ops-row' }, cuando, programar, procesar)),
      h('div', { class: 'ops-card', style: 'display:grid;gap:8px' }, h('h3', {}, 'Llegó una respuesta'), recibido, h('div', { class: 'ops-row' }, registrar)),
      consultas.length ? h('div', { class: 'ops-card' }, h('h3', {}, 'Consultas web'), consultas.map(q => h('div', { class: 'ops-item' }, h('div', { class: 't' }, q.tipo + ' · ' + q.estado), h('div', { class: 'm' }, new Date(q.created_at).toLocaleString('es-AR', { timeZone: L.TZ, dateStyle: 'short', timeStyle: 'short' }) + (q.pagina ? ' · ' + q.pagina : '') + (q.campania && Object.keys(q.campania).length ? ' · campaña ' + Object.values(q.campania).join('/') : ' · campaña desconocida')), q.mensaje ? h('div', {}, q.mensaje) : null, q.datos && Object.keys(q.datos).length ? h('div', { class: 'm' }, Object.entries(q.datos).map(([k, v]) => k + ': ' + v).join(' · ')) : null))) : null);
  }

  // Revisa los mensajes programados vencidos: vuelve a validar en el servidor antes de cada envío.
  Sec.procesarProgramados = async cid => {
    const ahora = new Date();
    const vencidos = Ops.datos.mensajes.filter(m => m.estado === 'Programado' && (!cid || m.cliente_id === cid) && new Date(m.programado_para) <= ahora);
    if (!vencidos.length) return Ops.toast('No hay envíos programados vencidos');
    for (const m of vencidos) {
      const ok = await Ops.rpc('puede_enviar', { p_mensaje: m.id });
      if (!ok.ok) { await Ops.q(db.from('mensajes').update({ estado: 'Cancelado', error: ok.motivo }).eq('id', m.id).select('id').maybeSingle()); continue; }
      const cli = Ops.cliente(m.cliente_id);
      if (cli && Ops.tel(cli)) window.open(Ops.waLink(Ops.tel(cli), m.texto), '_blank', 'noopener');
      await Ops.q(db.from('mensajes').update({ estado: 'Enviado', enviado_at: new Date().toISOString(), error: 'Envío asistido' }).eq('id', m.id).eq('estado', 'Programado').select('id'));
    }
    await Ops.recargar();
  };

  function sugerir(cid, s) {
    const d = h('dialog', { class: 'ops-sheet' }), x = h('button', { class: 'ops-x' }, '×'); x.onclick = () => d.close();
    const acc = Object.assign({}, s.acciones, { cliente: { id: cid } });
    const ok = btn('Guardar en la ficha', 'primary', async () => { try { const r = await Ops.rpc('asistente_ejecutar', { p: Object.assign({ clave: Ops.uuid(), texto_original: s.texto }, acc) }); d.close(); await Ops.recargar(); Ops.toast('Guardado: ' + (r.guardado || []).join(', ') + (r.conflictos && r.conflictos.length ? ' · datos distintos quedaron para revisión' : '')); } catch (e) { Ops.err(e); } });
    d.append(h('div', { class: 'ops-sheet-head' }, h('h2', {}, 'Datos detectados en el mensaje'), x), h('div', { class: 'ops-sheet-body' },
      h('p', { class: 'ops-muted' }, 'Procedencia: mensaje del cliente. No se pisan datos existentes: si algo no coincide, queda marcado para revisar.'),
      h('ul', { class: 'ops-list' }, L.resumirAcciones(acc).filter(t => !/^Cliente:/.test(t)).map(t => h('li', {}, '• ' + t))), h('div', { class: 'ops-row' }, ok, (() => { const b = h('button', { class: 'ops-btn ghost' }, 'Ignorar'); b.onclick = () => d.close(); return b; })())));
    document.body.append(d); d.onclose = () => d.remove(); d.showModal();
  }
})();
