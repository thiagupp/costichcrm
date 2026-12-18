/* CostichCRM · núcleo operativo: datos nuevos, menú, "Hoy en Costich" y alertas.
   Se integra sin reescribir index.html: envuelve render(), loadRemote() y saveRecord(). */
(function () {
  'use strict';
  const L = window.CostichLogic;
  const Ops = window.Ops = { secciones: {}, datos: { permutas: [], oportunidades: [], alertas: [], consultas: [], mensajes: [], publicaciones: [], presupuestos: [], parametros: {} }, disponible: null, ultimaCarga: null };
  const OPS_TABLAS = ['permutas', 'oportunidades', 'alertas', 'consultas', 'mensajes', 'publicaciones', 'presupuestos'];
  const EXTRA = {
    clientes: ['telefono_normalizado', 'no_contactar', 'financiacion', 'created_at'],
    vehiculos: ['slug', 'publicar_web', 'precio_publico', 'moneda_publica', 'descripcion_publica', 'fotos', 'video_url', 'etapa', 'ubicacion', 'responsable_id', 'consignado', 'reserva_vence', 'vendido_at', 'updated_at', 'created_at'],
    ventas: ['tc_tipo', 'tc_valor', 'tc_fecha', 'created_at'],
    tareas: ['hora', 'tipo', 'responsable_id', 'lead_id', 'vehiculo_id', 'origen', 'completada_at', 'cancelada_motivo', 'created_at'],
    leads: ['marca', 'modelo', 'version', 'transmision', 'combustible', 'carroceria', 'anio_min', 'anio_max', 'km_max', 'ciudad', 'financiacion', 'activa', 'origen', 'responsable_id', 'created_at'],
  };

  // ───────── utilidades ─────────
  const h = (tag, attrs = {}, ...hijos) => { const n = el(tag, attrs); for (const x of hijos.flat()) if (x !== null && x !== undefined && x !== false) n.append(x instanceof Node ? x : document.createTextNode(String(x))); return n; };
  Ops.h = h;
  Ops.L = L;
  Ops.fmt = (v, m) => L.fmtMonto(v, m || 'ARS');
  Ops.esAdmin = () => typeof signedInRole !== 'undefined' && signedInRole === 'admin';
  Ops.usuario = () => (typeof signedInUser !== 'undefined' ? signedInUser : null);
  Ops.nombreUsuario = id => ((window.teamProfiles || []).find(p => p.id === id) || {}).nombre || (id ? 'Equipo' : 'Sin asignar');
  Ops.cliente = id => state.clientes.find(c => c.id === id);
  Ops.vehiculo = id => state.vehiculos.find(v => v.id === id);
  Ops.hoy = () => L.hoyAR();
  Ops.fechaCorta = (f, hora) => { if (!f) return '—'; const hoy = L.hoyAR(); const man = L.sumarDias(hoy, 1); const base = f === hoy ? 'Hoy' : f === man ? 'Mañana' : f < hoy ? 'Atrasada · ' + f.split('-').reverse().slice(0, 2).join('/') : L.fechaLarga(f); return base + (hora ? ' ' + String(hora).slice(0, 5) : ''); };
  Ops.tel = c => c && (c.whatsapp || c.telefono);
  Ops.waLink = (telefono, texto) => { const n = (L.normalizarTelefono(telefono) || '').replace(/\D/g, ''); return 'https://wa.me/' + n + (texto ? '?text=' + encodeURIComponent(texto) : ''); };
  Ops.uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'k' + Date.now() + Math.random().toString(16).slice(2));
  Ops.toast = (msg, tipo) => { const t = h('div', { role: 'status' }, msg); t.style.cssText = 'position:fixed;top:max(14px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:3000;background:' + (tipo === 'error' ? '#5a1d22' : '#1d3a2a') + ';color:#fff;padding:10px 16px;border-radius:12px;font:14px system-ui;box-shadow:0 8px 24px #000a;max-width:92vw'; document.body.append(t); setTimeout(() => t.remove(), 3800); };
  Ops.err = e => Ops.toast(typeof safeError === 'function' ? safeError(e) : (e && e.message) || String(e), 'error');
  Ops.irA = (sec, filtro) => { section = sec; filter = filtro || ''; if (typeof globalSearch !== 'undefined') globalSearch.value = ''; render(); window.scrollTo(0, 0); };
  Ops.abrirFichaCliente = id => Ops.secciones.ficha && Ops.secciones.ficha.abrir(id);
  Ops.editarCliente = id => { const c = Ops.cliente(id); if (!c) return; section = 'clientes'; render(); openForm(c); };

  async function q(promesa) { const { data, error } = await promesa; if (error) throw error; return data; }
  Ops.q = q;
  Ops.rpc = (fn, args) => q(db.rpc(fn, args));

  // ───────── detección de la migración ─────────
  async function detectar() {
    if (Ops.disponible !== null) return Ops.disponible;
    const { error } = await db.from('alertas').select('id').limit(1);
    Ops.disponible = !error;
    if (Ops.disponible) for (const [t, cols] of Object.entries(EXTRA)) for (const c of cols) if (!remoteFieldMap[t].includes(c)) remoteFieldMap[t].push(c);
    return Ops.disponible;
  }

  async function cargarOps() {
    if (!Ops.usuario()) return;
    if (!(await detectar())) return;
    const res = await Promise.all(OPS_TABLAS.map(t => loadTable(t).catch(e => { console.warn('CostichCRM ops', t, e); return []; })));
    OPS_TABLAS.forEach((t, i) => { Ops.datos[t] = res[i]; });
    const params = await db.from('parametros').select('clave,valor');
    Ops.datos.parametros = Object.fromEntries((params.data || []).map(p => [p.clave, p.valor]));
    Ops.ultimaCarga = new Date();
    await Ops.generarAlertasOperativas();
  }
  Ops.recargar = async () => { await loadRemote(); };

  // Las búsquedas (leads) llevan la permuta asociada para poder explicar coincidencias
  Ops.leadsConPermuta = () => state.leads.map(l => Object.assign({}, l, { permuta: Ops.datos.permutas.find(p => p.lead_id === l.id) }));

  // ───────── envolturas de funciones existentes ─────────
  const loadRemoteOriginal = loadRemote;
  loadRemote = async function () { await detectar(); await loadRemoteOriginal(); await cargarOps(); render(); };

  const saveRecordOriginal = saveRecord;
  saveRecord = async function (t, data, editingId) {
    // Venta nueva: se guarda la cotización usada (tipo, valor y fecha) para poder revisar el historial.
    if (t === 'ventas' && !editingId && Ops.disponible && data.tc_valor === undefined) {
      try { const qv = await loadFx('oficial'); data = Object.assign({}, data, { tc_tipo: 'oficial', tc_valor: qv.rate, tc_fecha: L.hoyAR() }); } catch (e) { console.warn('Sin cotización para la venta', e); }
    }
    return saveRecordOriginal(t, data, editingId);
  };

  const MENU = Ops.menu = [['hoy', '☀️ Hoy en Costich'], ['alertas', '🔔 Alertas'], ['oportunidades', '🛒 Oportunidades'], ['bandeja', '💬 Bandeja'], ['publicacion', '🌐 Web y publicaciones']];
  const renderOriginal = render;
  render = function () {
    const mia = typeof section === 'string' && section.startsWith('ops:');
    const actual = section;
    if (mia) section = 'dashboard';
    renderOriginal();
    section = actual;
    inyectarMenu();
    if (!mia) return;
    const root = document.getElementById('content');
    root.replaceChildren();
    const id = actual.slice(4);
    document.getElementById('title').textContent = (MENU.find(m => m[0] === id) || [, ''])[1];
    const add = document.getElementById('add'); add.hidden = true;
    if (typeof globalSearch !== 'undefined') globalSearch.placeholder = '⌕  Buscar en todo CostichCRM...';
    if (!Ops.disponible) { root.append(avisoMigracion()); return; }
    try { (Ops.secciones[id] && Ops.secciones[id].render) ? Ops.secciones[id].render(root) : root.append(h('p', {}, 'Sección no disponible')); }
    catch (e) { console.error(e); root.append(h('div', { class: 'ops-banner' }, 'No se pudo mostrar esta sección: ' + e.message)); }
  };

  function inyectarMenu() {
    const nav = document.getElementById('nav');
    if (!nav || nav.querySelector('.nav-ops')) return;
    const grupo = h('div', { class: 'nav-group nav-ops-group' }, 'OPERACIÓN');
    const items = MENU.map(([id, titulo]) => {
      const b = h('button', { class: 'nav nav-ops' + (section === 'ops:' + id ? ' active' : '') }, titulo);
      const n = id === 'alertas' ? Ops.alertasActivas().length : id === 'bandeja' ? Ops.datos.consultas.filter(c => ['Nueva', 'Asignada'].includes(c.estado) && c.tipo !== 'whatsapp_click').length : 0;
      if (n) b.append(h('span', { class: 'ops-badge' }, n));
      b.onclick = () => { section = 'ops:' + id; filter = ''; if (typeof globalResults !== 'undefined') globalResults.hidden = true; render(); window.scrollTo(0, 0); };
      return b;
    });
    nav.prepend(grupo, ...items);
    if (section.startsWith('ops:')) nav.querySelectorAll('button.nav:not(.nav-ops)').forEach(b => b.classList.remove('active'));
  }

  function avisoMigracion() {
    return h('div', { class: 'ops-card' }, h('h3', {}, 'Falta aplicar la actualización de la base de datos'),
      h('p', { class: 'ops-muted' }, 'Este módulo necesita la migración supabase/migrations/20261209120000_asistente_operativo.sql. Hasta aplicarla, el resto del CRM sigue funcionando igual. Para probar todo sin tocar producción, abrí el CRM con ?demo=1.'),
      h('p', {}, h('a', { href: '?demo=1', class: 'ops-btn' }, 'Abrir modo demo')));
  }

  // ───────── alertas ─────────
  Ops.alertasActivas = () => Ops.datos.alertas.filter(a => a.estado !== 'Resuelta' && !(a.estado === 'Pospuesta' && a.posponer_hasta && new Date(a.posponer_hasta) > new Date()));
  Ops.crearAlertas = async lista => {
    const existentes = new Set(Ops.datos.alertas.map(a => a.clave_unica));
    let nuevas = 0;
    for (const a of lista) {
      if (existentes.has(a.clave_unica)) continue;
      const { data, error } = await db.from('alertas').insert(Object.assign({ datos: {} }, a)).select('*').single();
      if (error) { if (error.code !== '23505') console.warn('alerta', error); continue; }
      Ops.datos.alertas.unshift(data); existentes.add(a.clave_unica); nuevas++;
      Ops.notificar(data);
    }
    return nuevas;
  };
  Ops.generarAlertasOperativas = async () => {
    const lista = L.alertasOperativas({ vehiculos: state.vehiculos, tareas: state.tareas, consultas: Ops.datos.consultas, params: Ops.datos.parametros });
    lista.push(...L.alertasPosventa({ ventas: state.ventas, clientes: state.clientes, vehiculos: state.vehiculos, params: Ops.datos.parametros }));
    lista.push(...L.alertasPresupuestos({ presupuestos: Ops.datos.presupuestos || [], clientes: state.clientes, vehiculos: state.vehiculos, params: Ops.datos.parametros }));
    lista.push(...L.alertasBusquedas({ vehiculos: state.vehiculos, leads: state.leads, clientes: state.clientes, params: Ops.datos.parametros, urlWeb: location.origin }));
    const adm = Ops.admin;
    if (adm && adm.cargado && !adm.falta) lista.push(...L.alertasAdministracion({ consignaciones: adm.consignaciones, expedientes: adm.expedientes, comisiones: adm.comisiones, ventas: state.ventas, vehiculos: state.vehiculos, params: Ops.datos.parametros }));
    return Ops.crearAlertas(lista);
  };
  Ops.actualizarAlerta = async (a, cambios) => {
    const data = await q(db.from('alertas').update(cambios).eq('id', a.id).select('*').maybeSingle());
    Object.assign(a, data || cambios); render();
  };

  // Notificaciones del dispositivo (con la app abierta o en segundo plano reciente).
  Ops.notificar = alerta => {
    try {
      if (!('Notification' in window) || Notification.permission !== 'granted' || localStorage.getItem('costich_avisos') !== '1') return;
      const visto = JSON.parse(localStorage.getItem('costich_avisos_vistos') || '[]');
      if (visto.includes(alerta.clave_unica)) return;
      visto.push(alerta.clave_unica); localStorage.setItem('costich_avisos_vistos', JSON.stringify(visto.slice(-300)));
      const opts = { body: alerta.detalle || '', tag: alerta.clave_unica, icon: '/icons/costich-192.png' };
      if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then(r => r.showNotification(alerta.titulo, opts));
      else new Notification(alerta.titulo, opts);
    } catch (e) { console.warn('notificación', e); }
  };
  Ops.activarAvisos = async () => {
    if (!('Notification' in window)) { Ops.toast('Este navegador no permite avisos. En iPhone: agregá CostichCRM a la pantalla de inicio (iOS 16.4 o superior).', 'error'); return; }
    const p = await Notification.requestPermission();
    if (p === 'granted') { localStorage.setItem('costich_avisos', '1'); Ops.toast('Avisos activados en este dispositivo'); } else Ops.toast('No se dio permiso para avisos', 'error');
    render();
  };
  Ops.estadoAvisos = () => {
    if (!('Notification' in window)) return ['off', 'No disponible en este navegador'];
    if (Notification.permission === 'granted' && localStorage.getItem('costich_avisos') === '1') return ['ok', 'Activos con la app abierta'];
    if (Notification.permission === 'denied') return ['bad', 'Bloqueados en el dispositivo'];
    return ['warn', 'Sin activar'];
  };

  function accionesAlerta(a) {
    const fila = h('div', { class: 'ops-row' });
    const abrir = h('button', { class: 'ops-btn sm' }, 'Abrir');
    abrir.onclick = () => {
      if (a.entidad === 'oportunidades') { Ops.secciones.oportunidades.abrir(a.entidad_id); }
      else if (a.entidad === 'consultas') { const c = Ops.datos.consultas.find(x => x.id === a.entidad_id); Ops.irA('ops:bandeja'); if (c && c.cliente_id) Ops.secciones.bandeja.seleccionar(c.cliente_id); }
      else if (a.entidad === 'vehiculos') Ops.secciones.publicacion.abrir(a.entidad_id);
      else if (a.entidad === 'presupuestos') { const sec = Ops.secciones.presupuestos; if (sec && sec.abrir) sec.abrir(a.entidad_id); else Ops.irA('ops:presupuestos'); }
      else if (a.entidad === 'tareas') Ops.irA('tareas');
      else if (a.entidad === 'clientes') Ops.abrirFichaCliente(a.entidad_id);
      else if (['consignaciones', 'expedientes', 'comisiones'].includes(a.entidad)) { const sec = Ops.secciones[a.entidad]; if (sec && sec.abrir) sec.abrir(a.entidad_id); else Ops.irA('ops:' + a.entidad); }
      else if (a.entidad === 'ventas') { const sec = Ops.secciones.expedientes; if (sec && sec.iniciarTransferencia) sec.iniciarTransferencia(a.entidad_id); else Ops.irA('ops:expedientes'); }
      if (a.estado === 'Nueva') Ops.actualizarAlerta(a, { estado: 'Vista' }).catch(() => {});
    };
    fila.append(abrir);
    const cli = a.datos && a.datos.cliente_id ? Ops.cliente(a.datos.cliente_id) : null;
    if (cli && Ops.tel(cli)) {
      const msg = h('a', { class: 'ops-btn sm', href: Ops.waLink(Ops.tel(cli), a.datos.mensaje || ('Hola ' + cli.nombre.split(' ')[0] + ', ¿cómo estás? Te escribo de Costich Automotores.')), target: '_blank', rel: 'noopener' }, '💬 Preparar mensaje');
      fila.append(msg);
    }
    const pos = h('button', { class: 'ops-btn sm ghost' }, '⏰ Mañana');
    pos.onclick = () => Ops.actualizarAlerta(a, { estado: 'Pospuesta', posponer_hasta: new Date(Date.now() + 864e5).toISOString() }).catch(Ops.err);
    const ok = h('button', { class: 'ops-btn sm ghost' }, '✔ Resolver');
    ok.onclick = () => Ops.actualizarAlerta(a, { estado: 'Resuelta' }).catch(Ops.err);
    fila.append(pos, ok);
    return fila;
  }
  Ops.itemAlerta = a => h('div', { class: 'ops-item' },
    h('div', { class: 't' }, (a.prioridad === 'alta' ? '🔴 ' : '🟡 ') + a.titulo),
    a.detalle ? h('div', { style: 'white-space:pre-line;font-size:13.5px' }, a.detalle) : null,
    h('div', { class: 'm' }, new Date(a.created_at).toLocaleString('es-AR', { timeZone: L.TZ, dateStyle: 'short', timeStyle: 'short' }) + ' · ' + a.tipo.replace(/_/g, ' ') + (a.estado !== 'Nueva' ? ' · ' + a.estado.toLowerCase() : '')),
    accionesAlerta(a));

  Ops.secciones.alertas = {
    render(root) {
      const activas = Ops.alertasActivas(), [cls, txt] = Ops.estadoAvisos();
      const avisos = h('button', { class: 'ops-btn sm' }, '🔔 Activar avisos en este dispositivo'); avisos.onclick = Ops.activarAvisos;
      const recalcular = h('button', { class: 'ops-btn sm ghost' }, '↻ Revisar ahora'); recalcular.onclick = async () => { const n = await Ops.generarAlertasOperativas(); Ops.toast(n ? n + ' alertas nuevas' : 'Sin alertas nuevas'); render(); };
      root.append(h('div', { class: 'ops-page' },
        h('div', { class: 'ops-page-head' }, h('div', { class: 'grow' }, h('h2', {}, 'Alertas'), h('p', {}, activas.length + ' activas · última revisión ' + (Ops.ultimaCarga ? Ops.ultimaCarga.toLocaleTimeString('es-AR', { timeZone: L.TZ, timeStyle: 'short' }) : '—'))), recalcular),
        h('div', { class: 'ops-card' }, h('div', { class: 'ops-row' }, h('span', { class: 'ops-state ' + cls }, 'Avisos: ' + txt), cls !== 'ok' ? avisos : null),
          h('p', { class: 'ops-muted', style: 'font-size:12.5px;margin:8px 0 0' }, 'Push con la app cerrada: pendiente de un servidor de envío (Web Push con claves VAPID). En iPhone requiere instalar la app en la pantalla de inicio (iOS 16.4+).')),
        h('div', { class: 'ops-card' }, activas.length ? activas.map(Ops.itemAlerta) : h('div', { class: 'ops-empty' }, 'No hay alertas activas.')),
        h('details', {}, h('summary', { class: 'ops-muted' }, 'Resueltas y pospuestas'), h('div', { class: 'ops-card' }, Ops.datos.alertas.filter(a => !activas.includes(a)).slice(0, 60).map(Ops.itemAlerta)))));
    },
  };

  // ───────── Hoy en Costich ─────────
  Ops.secciones.hoy = {
    render(root) {
      const hoy = L.hoyAR(), en7 = L.sumarDias(hoy, 7);
      const pendientes = state.tareas.filter(t => t.estado === 'Pendiente');
      const contactar = pendientes.filter(t => t.fecha && t.fecha <= hoy && !['visita', 'entrega'].includes(t.tipo)).sort((a, b) => (a.fecha + (a.hora || '')).localeCompare(b.fecha + (b.hora || '')));
      const agenda = pendientes.filter(t => ['visita', 'entrega'].includes(t.tipo) && t.fecha >= hoy && t.fecha <= en7).sort((a, b) => (a.fecha + (a.hora || '')).localeCompare(b.fecha + (b.hora || '')));
      const consultas = Ops.datos.consultas.filter(c => ['Nueva', 'Asignada'].includes(c.estado) && c.tipo !== 'whatsapp_click');
      const ops = Ops.datos.oportunidades.filter(o => ['Nueva', 'En análisis'].includes(o.estado));
      const dias = (Ops.datos.parametros.stock && Ops.datos.parametros.stock.dias_alerta) || 60;
      const demoradas = state.vehiculos.filter(v => v.estado === 'Disponible' && v.fecha_ingreso && daysStock(v.fecha_ingreso) >= dias);
      const preparacion = state.vehiculos.filter(v => v.estado === 'Disponible' && v.etapa && !['Publicado', 'Vendido'].includes(v.etapa));
      const cobros = state.ventas.filter(v => v.estado === 'Pendiente');
      const aprobaciones = Ops.datos.publicaciones.filter(p => ['Pendiente', 'Desactualizado', 'Error'].includes(p.estado));
      const kpi = (n, t, sec) => { const b = h('button', { class: 'ops-kpi', style: 'text-align:left;cursor:pointer;color:inherit;font:inherit' }, h('span', {}, t), h('b', {}, n)); if (sec) b.onclick = () => Ops.irA(sec); return b; };
      const lista = (titulo, items, fn, vacio) => h('div', { class: 'ops-card' }, h('h3', {}, titulo + ' · ' + items.length), items.length ? items.slice(0, 12).map(fn) : h('div', { class: 'ops-empty' }, vacio));
      root.append(h('div', { class: 'ops-page' },
        h('div', { class: 'ops-page-head' }, h('div', {}, h('h2', {}, 'Hoy en Costich'), h('p', {}, L.fechaLarga(hoy).replace(/^./, m => m.toUpperCase()) + ' · ' + Ops.nombreUsuario(Ops.usuario() && Ops.usuario().id)))),
        h('div', { class: 'ops-kpis' }, kpi(contactar.length, 'Para contactar', 'tareas'), kpi(consultas.length, 'Consultas sin atender', 'ops:bandeja'), kpi(Ops.alertasActivas().length, 'Alertas', 'ops:alertas'), kpi(ops.length, 'Oportunidades', 'ops:oportunidades'), kpi(demoradas.length, 'Unidades demoradas', 'vehiculos'), kpi(agenda.length, 'Visitas y entregas (7 días)', 'tareas')),
        h('div', { class: 'ops-grid' },
          lista('📞 Clientes para contactar', contactar, Ops.itemTarea, 'Nada pendiente para hoy.'),
          lista('🌐 Consultas recibidas', consultas, c => h('div', { class: 'ops-item' }, h('div', { class: 't' }, (c.tipo === 'permuta' ? '🔁 ' : c.tipo === 'visita' ? '📅 ' : c.tipo === 'busqueda' ? '🔎 ' : '✉️ ') + (c.nombre || 'Cliente') + (c.vehiculo_id && Ops.vehiculo(c.vehiculo_id) ? ' · ' + L.describirVehiculo(Ops.vehiculo(c.vehiculo_id)) : '')), h('div', { class: 'm' }, 'Web · ' + Ops.nombreUsuario(c.responsable_id) + ' · ' + new Date(c.created_at).toLocaleString('es-AR', { timeZone: L.TZ, dateStyle: 'short', timeStyle: 'short' }) + (c.revision_identidad ? ' · ⚠ revisar identidad' : '')), c.mensaje ? h('div', { style: 'font-size:13.5px' }, c.mensaje) : null, h('div', { class: 'ops-row' }, (() => { const b = h('button', { class: 'ops-btn sm primary' }, 'Atender'); b.onclick = () => { Ops.irA('ops:bandeja'); Ops.secciones.bandeja.seleccionar(c.cliente_id); }; return b; })())), 'Sin consultas pendientes.'),
          lista('🔔 Alertas', Ops.alertasActivas(), Ops.itemAlerta, 'Sin alertas.'),
          lista('🛒 Oportunidades de compra', ops, o => h('div', { class: 'ops-item' }, h('div', { class: 't' }, L.describirVehiculo(o) || 'Oportunidad'), h('div', { class: 'm' }, (o.precio ? Ops.fmt(o.precio, o.moneda) : 'sin precio') + ' · ' + (o.ubicacion || 'ubicación s/d') + ' · ' + o.origen + (o.calculo && o.calculo.precio_maximo_compra ? ' · máx. ' + Ops.fmt(o.calculo.precio_maximo_compra) : '')), h('div', { class: 'ops-row' }, (() => { const b = h('button', { class: 'ops-btn sm' }, 'Ver análisis'); b.onclick = () => Ops.secciones.oportunidades.abrir(o.id); return b; })())), 'No hay oportunidades nuevas.'),
          lista('📅 Visitas y entregas', agenda, Ops.itemTarea, 'Sin visitas ni entregas en 7 días.'),
          lista('🐢 Unidades demoradas (+' + dias + ' días)', demoradas, v => h('div', { class: 'ops-item' }, h('div', { class: 't' }, L.describirVehiculo(v)), h('div', { class: 'm' }, daysStock(v.fecha_ingreso) + ' días · ' + stockMoney(v.precio, v.moneda)), h('div', { class: 'ops-row' }, (() => { const b = h('button', { class: 'ops-btn sm' }, 'Revisar publicación'); b.onclick = () => Ops.secciones.publicacion.abrir(v.id); return b; })())), 'Ninguna unidad demorada.'),
          lista('🧽 Preparación de unidades', preparacion, v => h('div', { class: 'ops-item' }, h('div', { class: 't' }, L.describirVehiculo(v)), h('div', { class: 'm' }, 'Etapa: ' + v.etapa + (v.ubicacion ? ' · ' + v.ubicacion : '') + ' · ' + Ops.nombreUsuario(v.responsable_id))), 'Sin unidades en preparación.'),
          lista('💵 Cobros pendientes', cobros, v => { const c = Ops.cliente(v.cliente); const veh = Ops.vehiculo(v.vehiculo); return h('div', { class: 'ops-item' }, h('div', { class: 't' }, (c ? c.nombre : 'Cliente') + ' · ' + (veh ? L.describirVehiculo(veh) : 'Vehículo')), h('div', { class: 'm' }, 'Total ' + stockMoney(v.importe, v.moneda) + (v.senia ? ' · seña ' + stockMoney(v.senia, v.moneda) + ' · saldo ' + stockMoney(v.importe - v.senia, v.moneda) : ''))); }, 'Sin cobros pendientes.'),
          lista('✅ Publicaciones por revisar', aprobaciones, p => { const v = Ops.vehiculo(p.vehiculo_id); return h('div', { class: 'ops-item' }, h('div', { class: 't' }, (v ? L.describirVehiculo(v) : 'Unidad') + ' · ' + p.canal), h('div', { class: 'm' }, p.estado + (p.accion_pendiente ? ' · ' + p.accion_pendiente : '') + (p.error ? ' · ' + p.error : '')), h('div', { class: 'ops-row' }, (() => { const b = h('button', { class: 'ops-btn sm' }, 'Abrir'); b.onclick = () => Ops.secciones.publicacion.abrir(p.vehiculo_id); return b; })())); }, 'Nada para aprobar.'))));
    },
  };

  Ops.itemTarea = t => {
    const c = Ops.cliente(t.cliente);
    const atrasada = t.fecha < L.hoyAR();
    const fila = h('div', { class: 'ops-row' });
    const hecho = h('button', { class: 'ops-btn sm primary' }, '✔ Hecho');
    hecho.onclick = async () => { hecho.disabled = true; try { await q(db.from('tareas').update({ estado: 'Realizada', completada_at: new Date().toISOString() }).eq('id', t.id).select('id').maybeSingle()); await Ops.recargar(); Ops.toast('Tarea completada'); } catch (e) { Ops.err(e); hecho.disabled = false; } };
    fila.append(hecho);
    if (c && Ops.tel(c)) fila.append(h('a', { class: 'ops-btn sm', href: 'tel:' + L.normalizarTelefono(Ops.tel(c)) }, '📞'), h('a', { class: 'ops-btn sm', href: Ops.waLink(Ops.tel(c), 'Hola ' + c.nombre.split(' ')[0] + ', te escribo de Costich Automotores.'), target: '_blank', rel: 'noopener' }, '💬'));
    const pos = h('button', { class: 'ops-btn sm ghost' }, '⏰ +1 día');
    pos.onclick = async () => { try { await q(db.from('tareas').update({ fecha: L.sumarDias(t.fecha < L.hoyAR() ? L.hoyAR() : t.fecha, 1) }).eq('id', t.id).select('id').maybeSingle()); await Ops.recargar(); } catch (e) { Ops.err(e); } };
    fila.append(pos);
    if (c) { const f = h('button', { class: 'ops-btn sm ghost' }, 'Ficha'); f.onclick = () => Ops.abrirFichaCliente(c.id); fila.append(f); }
    return h('div', { class: 'ops-item' }, h('div', { class: 't' + (atrasada ? ' ops-bad' : '') }, ({ llamada: '📞 ', visita: '📅 ', entrega: '🚚 ', mensaje: '💬 ', recordatorio: '⏰ ', consulta: '🌐 ' }[t.tipo] || '• ') + t.detalle),
      h('div', { class: 'm' }, Ops.fechaCorta(t.fecha, t.hora) + (c ? ' · ' + c.nombre : '') + (t.origen && t.origen !== 'manual' ? ' · origen: ' + t.origen : '') + (t.responsable_id ? ' · ' + Ops.nombreUsuario(t.responsable_id) : '')), fila);
  };

  // ───────── Ficha 360 del cliente ─────────
  Ops.secciones.ficha = {
    abrir(id) {
      const c = Ops.cliente(id); if (!c) return;
      const d = h('dialog', { class: 'ops-sheet' });
      const cerrar = h('button', { class: 'ops-x', 'aria-label': 'Cerrar' }, '×'); cerrar.onclick = () => d.close();
      const leads = state.leads.filter(l => l.cliente_id === id);
      const perms = Ops.datos.permutas.filter(p => p.cliente_id === id);
      const tareas = state.tareas.filter(t => t.cliente === id).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
      const ventas = state.ventas.filter(v => v.cliente === id);
      const editar = h('button', { class: 'ops-btn' }, '✎ Editar datos'); editar.onclick = () => { d.close(); Ops.editarCliente(id); };
      const hablar = h('button', { class: 'ops-btn' }, '🎙 Dictar sobre este cliente'); hablar.onclick = () => { d.close(); Ops.secciones.asistente && Ops.secciones.asistente.abrir({ clienteId: id }); };
      const conv = h('button', { class: 'ops-btn' }, '💬 Conversación'); conv.onclick = () => { d.close(); Ops.irA('ops:bandeja'); Ops.secciones.bandeja.seleccionar(id); };
      d.append(h('div', { class: 'ops-sheet-head' }, h('h2', {}, c.nombre), cerrar), h('div', { class: 'ops-sheet-body' },
        h('div', { class: 'ops-row' }, editar, hablar, conv),
        h('div', { class: 'ops-card' }, h('h3', {}, 'Datos'), h('ul', { class: 'ops-list' },
          h('li', {}, '📞 ' + (Ops.tel(c) || 'sin teléfono') + (c.no_contactar ? ' · 🚫 pidió no ser contactado' : '')),
          h('li', {}, '📍 ' + (c.localidad || 'localidad s/d')),
          h('li', {}, '💰 ' + (c.presupuesto ? Ops.fmt(c.presupuesto, c.moneda) : 'presupuesto s/d') + (c.financiacion ? ' · financiación' : '')),
          h('li', {}, '🏷 Origen: ' + (c.origen || 's/d') + ' · estado ' + (c.estado || '—'))),
          c.nota ? h('p', { style: 'white-space:pre-line;font-size:13px', class: 'ops-muted' }, c.nota) : null),
        h('div', { class: 'ops-card' }, h('h3', {}, 'Búsquedas'), leads.length ? leads.map(l => h('div', { class: 'ops-item' }, h('div', { class: 't' }, l.interes || L.describirVehiculo(l)), h('div', { class: 'm' }, [l.presupuesto ? Ops.fmt(l.presupuesto, l.moneda) : null, l.etapa, l.origen ? 'origen: ' + l.origen : null, l.proximo_seguimiento ? 'próximo: ' + Ops.fechaCorta(l.proximo_seguimiento) : null].filter(Boolean).join(' · ')))) : h('div', { class: 'ops-empty' }, 'Sin búsquedas.')),
        h('div', { class: 'ops-card' }, h('h3', {}, 'Permutas'), perms.length ? perms.map(p => h('div', { class: 'ops-item' }, h('div', { class: 't' }, L.describirVehiculo(p)), h('div', { class: 'm' }, p.estado + (p.valor_tasado ? ' · tasada ' + Ops.fmt(p.valor_tasado, p.moneda) : '') + ' · origen: ' + p.origen))) : h('div', { class: 'ops-empty' }, 'Sin permutas.')),
        h('div', { class: 'ops-card' }, h('h3', {}, 'Agenda y seguimientos'), tareas.length ? tareas.slice(0, 15).map(t => t.estado === 'Pendiente' ? Ops.itemTarea(t) : h('div', { class: 'ops-item' }, h('div', { class: 'm' }, (t.estado === 'Cancelada' ? '✖ ' : '✔ ') + t.detalle + ' · ' + Ops.fechaCorta(t.fecha, t.hora) + (t.cancelada_motivo ? ' · ' + t.cancelada_motivo : '')))) : h('div', { class: 'ops-empty' }, 'Sin tareas.')),
        ventas.length ? h('div', { class: 'ops-card' }, h('h3', {}, 'Compras'), ventas.map(v => h('div', { class: 'ops-item' }, h('div', { class: 'm' }, v.fecha + ' · ' + stockMoney(v.importe, v.moneda) + ' · ' + v.estado)))) : null));
      document.body.append(d); d.onclose = () => d.remove(); d.showModal();
    },
  };

  // ───────── login demo ─────────
  if (window.COSTICH_DEMO) {
    const card = document.querySelector('#authOverlay .auth-card');
    if (card) card.append(h('div', { class: 'ops-demo-cred' }, h('strong', {}, 'MODO DEMO'), h('br'), 'Dueño: dueno@demo.costich · Vendedor: vendedor@demo.costich', h('br'), 'Clave: demo. Los datos son de prueba y quedan solo en este navegador.'));
  }
})();
// Si la sesión ya se cargó antes de que estos módulos estuvieran listos, se recargan los datos completos.
if (typeof signedInUser !== 'undefined' && signedInUser) loadRemote().catch(e => console.warn('CostichCRM ops', e));
