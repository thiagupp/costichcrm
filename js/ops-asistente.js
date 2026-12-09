/* CostichCRM · "Hablar con Costich"
   1) Transcripción: dictado del navegador (Web Speech API) o teclado (incluye el dictado del teclado del iPhone).
   2) Interpretación: local, en el navegador (js/costich-logic.js). No se envían datos a terceros.
   3) Ejecución: acciones tipadas en el servidor (rpc asistente_ejecutar), con clave de idempotencia. */
(function () {
  'use strict';
  const Ops = window.Ops, L = Ops.L, h = Ops.h;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const TTS = 'speechSynthesis' in window;
  let voz = null;

  function elegirVoz() {
    if (!TTS) return null;
    const voces = speechSynthesis.getVoices();
    return voces.find(v => /es[-_]AR/i.test(v.lang)) || voces.find(v => /es[-_](US|MX|419)/i.test(v.lang)) || voces.find(v => /^es/i.test(v.lang)) || null;
  }
  if (TTS) { voz = elegirVoz(); speechSynthesis.onvoiceschanged = () => { voz = elegirVoz(); }; }
  const hablarActivo = () => localStorage.getItem('costich_voz') !== '0';
  function decir(texto) {
    if (!TTS || !hablarActivo() || !texto) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texto.replace(/US\$/g, 'dólares ').replace(/\$ ?/g, '').replace(/·/g, ', '));
    u.lang = (voz && voz.lang) || 'es-AR'; if (voz) u.voice = voz; u.rate = 1.03;
    // Mientras habla, "Erick" no escucha (para no oírse a sí mismo).
    Erick.pausar('voz'); u.onend = u.onerror = () => Erick.reanudar('voz');
    speechSynthesis.speak(u);
  }
  // iOS solo habilita la voz si se inicia durante un toque del usuario.
  function desbloquearVoz() { if (TTS) { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) {} } }

  function boton(txt, cls, fn) { const b = h('button', { class: 'ops-btn ' + (cls || ''), type: 'button' }, txt); b.onclick = fn; return b; }

  const Asis = Ops.secciones.asistente = {};
  let dialogoActual = null;
  Asis.abrir = function (opts = {}) {
    if (dialogoActual) dialogoActual.close();
    const d = h('dialog', { class: 'ops-sheet', 'aria-label': 'Hablar con Costich' });
    const cerrar = h('button', { class: 'ops-x', 'aria-label': 'Cerrar' }, '×'); cerrar.onclick = () => { parar(); if (TTS) speechSynthesis.cancel(); d.close(); };
    const caja = h('textarea', { placeholder: 'Ej.: Anotá a Martín Pérez. Busca Hilux automática, tiene una Amarok 2018 para entregar, su presupuesto es de 40 millones de pesos y quiere que lo llame el jueves a las diez', 'aria-label': 'Comando para el asistente', enterkeyhint: 'send' });
    if (opts.clienteId) { const c = Ops.cliente(opts.clienteId); if (c) caja.value = 'Agregá una nota a ' + c.nombre + ': '; }
    const mic = h('button', { class: 'ops-mic', type: 'button', 'aria-label': 'Dictar' }, '🎙');
    const estadoMic = h('div', { class: 'ops-hint', 'aria-live': 'polite' }, SR ? 'Tocá el micrófono y hablá. Podés corregir el texto antes de enviarlo.' : 'El dictado directo no está disponible acá. Usá el micrófono del teclado (en iPhone: 🎤 del teclado) o escribí.');
    const salida = h('div', { class: 'ops-sheet-body', style: 'padding:0' });
    const vozToggle = h('label', { class: 'ops-row ops-muted', style: 'font-size:13px;gap:6px' }, (() => { const c = h('input', { type: 'checkbox' }); c.checked = hablarActivo(); c.onchange = () => { localStorage.setItem('costich_voz', c.checked ? '1' : '0'); if (!c.checked && TTS) speechSynthesis.cancel(); }; return c; })(), 'Responder en voz alta');
    const enviar = boton('Enviar', 'primary', () => { desbloquearVoz(); procesar(); });
    const ejemplos = h('div', { class: 'ops-row' }, ['¿Qué tengo hoy?', '¿Qué Hilux tenemos en stock?', '¿A quién tengo que llamar?', '¿Cómo vamos este mes?'].map(t => boton(t, 'sm ghost', () => { caja.value = t; desbloquearVoz(); procesar(); })));
    d.append(h('div', { class: 'ops-sheet-head' }, h('h2', {}, '🎙 Hablar con Costich'), cerrar),
      h('div', { class: 'ops-sheet-body' }, SR ? mic : null, estadoMic, caja, h('div', { class: 'ops-row' }, vozToggle, h('span', { class: 'grow' }), enviar), ejemplos, salida));
    if (!SR) mic.remove();
    document.body.append(d); d.onclose = () => { parar(); clearTimeout(silencio); d.remove(); if (dialogoActual === d) dialogoActual = null; Erick.reanudar('dictado'); }; d.showModal(); dialogoActual = d;
    if (!SR) setTimeout(() => caja.focus(), 50);
    caja.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); desbloquearVoz(); procesar(); } });

    // ── dictado ──
    let rec = null, escuchando = false, base = '', silencio = null, pendiente = false;
    // Abierto con "Erick": se envía solo después de una pausa al hablar.
    const autoEnviar = () => { clearTimeout(silencio); pendiente = !!caja.value.trim(); if (opts.manosLibres && pendiente) silencio = setTimeout(() => { if (d.open && caja.value.trim()) procesar(); }, 1700); };
    function parar() { if (rec && escuchando) { try { rec.stop(); } catch (e) {} } }
    mic.onclick = () => {
      if (escuchando) { parar(); return; }
      desbloquearVoz();
      if (TTS) speechSynthesis.cancel();
      Erick.pausar('dictado');
      rec = new SR(); rec.lang = 'es-AR'; rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 1;
      base = caja.value.trim() ? caja.value.trim() + ' ' : '';
      rec.onstart = () => { escuchando = true; mic.classList.add('on'); estadoMic.textContent = 'Escuchando… tocá de nuevo para terminar.'; };
      rec.onresult = e => { let txt = ''; for (const r of e.results) txt += r[0].transcript; caja.value = L.detectarPalabraClave(base + txt.trim()).resto; autoEnviar(); };
      rec.onerror = e => { estadoMic.textContent = e.error === 'not-allowed' ? 'Sin permiso de micrófono. Habilitalo en Ajustes › Safari › Micrófono, o escribí.' : e.error === 'no-speech' ? 'No te escuché. Probá de nuevo.' : 'El dictado falló (' + e.error + '). Podés escribir el comando.'; };
      rec.onend = () => { escuchando = false; mic.classList.remove('on'); Erick.reanudar('dictado'); if (opts.manosLibres && pendiente) procesar(); if (!/Sin permiso|falló|No te escuché/.test(estadoMic.textContent)) estadoMic.textContent = caja.value ? 'Revisá el texto y tocá Enviar.' : 'Tocá el micrófono y hablá.'; };
      try { rec.start(); } catch (e) { estadoMic.textContent = 'No se pudo iniciar el dictado: ' + e.message; Erick.reanudar('dictado'); }
    };
    if (opts.texto) caja.value = opts.texto;
    if (opts.dictar && SR) setTimeout(() => mic.onclick(), 150);
    if (opts.manosLibres && opts.texto) autoEnviar();

    // ── interpretación y respuesta ──
    function responder(texto, extra) {
      const reproducir = TTS ? h('div', { class: 'ops-player' }, boton('▶ Escuchar', 'sm', () => decir(texto)), boton('⏸', 'sm ghost', () => speechSynthesis.pause()), boton('⏵', 'sm ghost', () => speechSynthesis.resume()), boton('⏹', 'sm ghost', () => speechSynthesis.cancel())) : null;
      salida.replaceChildren(h('div', { class: 'ops-say', 'aria-live': 'polite' }, texto), reproducir, extra || null);
      decir(texto);
    }

    function procesar() {
      clearTimeout(silencio); silencio = null; pendiente = false;
      parar();
      const texto = caja.value.trim();
      if (!texto) { estadoMic.textContent = 'Escribí o dictá un comando.'; return; }
      const r = L.interpretar(texto);
      try {
        if (r.tipo === 'registrar') return mostrarPlan(r);
        if (r.tipo === 'consulta_stock') return responderStock(r.filtro);
        if (r.tipo === 'consulta_agenda') return responderAgenda(r.rango);
        if (r.tipo === 'consulta_seguimientos') return responderSeguimientos();
        if (r.tipo === 'consulta_resultados') return responderResultados();
        if (r.tipo === 'consulta_oportunidades') return responderOportunidades();
        if (r.tipo === 'completar_tarea') return completar(r);
      } catch (e) { console.error(e); return responder('No pude resolverlo: ' + e.message); }
      responder('No entendí el pedido. Probá con: "Anotá a [nombre], busca [vehículo], presupuesto [monto], llamalo el [día] a las [hora]", o preguntá "¿qué tengo hoy?".');
    }

    function mostrarPlan(r) {
      const a = JSON.parse(JSON.stringify(r.acciones));
      if (opts.clienteId && a.cliente && !a.cliente.id && /nota/i.test(texto0())) a.cliente = { id: opts.clienteId };
      const clave = Ops.uuid();
      const card = h('div', { class: 'ops-card' }, h('h3', {}, 'Voy a guardar'));
      const lista = h('ul', { class: 'ops-list' }, r.resumen.map(x => h('li', {}, '• ' + x)));
      card.append(lista);
      if (r.supuestos.length) card.append(h('h4', {}, 'Supuestos'), h('ul', { class: 'ops-list ops-warn' }, r.supuestos.map(x => h('li', {}, '⚠ ' + x))));
      const preguntas = h('div', { style: 'display:grid;gap:10px' });
      for (const q of r.aclaraciones) {
        const campo = h('label', { class: 'ops-field' }, q.pregunta);
        let ctl;
        if (q.campo === 'moneda') { ctl = h('select', {}, h('option', { value: '' }, 'Elegí…'), h('option', { value: 'ARS' }, 'Pesos (ARS)'), h('option', { value: 'USD' }, 'Dólares (USD)')); ctl.onchange = () => { a.busqueda.moneda = ctl.value; }; }
        else if (q.campo === 'fecha') { ctl = h('input', { type: 'date', min: L.hoyAR() }); const hr = h('input', { type: 'time' }); ctl.onchange = () => (a.tareas || []).forEach(t => { if (!t.fecha) t.fecha = ctl.value; }); hr.onchange = () => (a.tareas || []).forEach(t => { if (!t.hora) t.hora = hr.value; }); campo.append(ctl, hr); ctl = null; }
        else if (q.campo === 'hora') { ctl = h('input', { type: 'datetime-local' }); ctl.onchange = () => { const [f, hh] = ctl.value.split('T'); a.tareas.forEach(t => { t.fecha = f; t.hora = hh; }); }; }
        else if (q.campo === 'cliente') { ctl = h('input', { type: 'text', placeholder: 'Nombre y apellido' }); ctl.oninput = () => { a.cliente = Object.assign(a.cliente || {}, { nombre: ctl.value.trim() }); }; }
        else { ctl = h('input', { type: 'text' }); ctl.oninput = () => { a.busqueda = Object.assign(a.busqueda || {}, L.detectarVehiculo(ctl.value), { interes: ctl.value }); }; }
        if (ctl) campo.append(ctl);
        preguntas.append(campo);
      }
      if (r.aclaraciones.length) card.append(h('h4', {}, 'Necesito que me aclares'), preguntas);
      if (r.sugerencias) card.append(h('p', { class: 'ops-muted', style: 'font-size:12.5px' }, r.sugerencias.join(' ')));
      // coincidencias locales (la decisión final la toma el servidor)
      if (a.cliente && !a.cliente.id) {
        const cands = L.buscarClientes(state.clientes, a.cliente);
        if (cands.length === 1) card.append(h('p', { class: 'ops-muted', style: 'font-size:12.5px' }, '↪ Se vinculará con la ficha existente de ' + cands[0].nombre + (Ops.tel(cands[0]) ? ' (' + Ops.tel(cands[0]) + ')' : '') + '.'));
      }
      const guardar = boton('Confirmar y guardar', 'primary', () => { desbloquearVoz(); ejecutar(); });
      const corregir = boton('Corregir texto', 'ghost', () => { salida.replaceChildren(); caja.focus(); });
      card.append(h('div', { class: 'ops-row', style: 'margin-top:10px' }, guardar, corregir));
      salida.replaceChildren(card);
      const pregunta = r.aclaraciones.length ? r.aclaraciones.map(x => x.pregunta).join(' ') : 'Revisá y confirmá.';
      decir(pregunta);

      async function ejecutar(extra = {}) {
        const faltaMoneda = a.busqueda && a.busqueda.presupuesto && !a.busqueda.moneda;
        const faltaFecha = (a.tareas || []).some(t => !t.fecha);
        if (faltaMoneda || faltaFecha || (a.cliente && !a.cliente.id && !a.cliente.nombre && !a.cliente.telefono) || !a.cliente) { Ops.toast('Completá las aclaraciones antes de guardar', 'error'); return; }
        guardar.disabled = true; guardar.textContent = 'Guardando…';
        try {
          const res = await Ops.rpc('asistente_ejecutar', { p: Object.assign({ clave, texto_original: r.texto }, a, extra) });
          if (res.aclaracion) return pedirCliente(res);
          await Ops.recargar();
          const cli = Ops.cliente(res.cliente_id);
          const tarea = (a.tareas || [])[0];
          const frase = (res.duplicada ? 'Esto ya estaba guardado. ' : 'Listo. ') + (cli ? (res.cliente_nuevo ? 'Registré a ' : 'Actualicé a ') + cli.nombre + '. ' : '') +
            (a.busqueda ? 'Busca ' + (a.busqueda.interes || 'vehículo') + (a.busqueda.presupuesto ? ' con presupuesto de ' + L.fmtMonto(a.busqueda.presupuesto, a.busqueda.moneda) : '') + '. ' : '') +
            (a.permuta ? 'Ofrece en permuta ' + L.describirVehiculo(a.permuta) + '. ' : '') +
            (tarea ? 'Te agendé ' + (tarea.tipo === 'llamada' ? 'llamarlo' : tarea.tipo === 'visita' ? 'la visita' : tarea.tipo === 'entrega' ? 'la entrega' : 'la tarea') + ' el ' + L.fechaLarga(tarea.fecha, tarea.hora) + '.' : '') +
            (res.conflictos && res.conflictos.length ? ' Ojo: hay datos distintos a los de la ficha; no los pisé y quedaron para revisar.' : '');
          const detalle = h('div', { class: 'ops-card' }, h('h3', {}, 'Guardado'), h('ul', { class: 'ops-list' }, (res.guardado || []).map(x => h('li', {}, '✔ ' + x))),
            res.conflictos && res.conflictos.length ? h('ul', { class: 'ops-list ops-warn' }, res.conflictos.map(x => h('li', {}, '⚠ ' + x.campo + ': ficha "' + x.actual + '" vs dictado "' + x.nuevo + '"'))) : null,
            h('p', { class: 'ops-muted', style: 'font-size:12.5px' }, 'Origen: asistente (' + (SR ? 'dictado o texto' : 'texto') + ') · ' + Ops.nombreUsuario(Ops.usuario().id) + ' · ' + new Date().toLocaleString('es-AR', { timeZone: L.TZ, dateStyle: 'short', timeStyle: 'short' })),
            h('p', { style: 'font-size:13.5px' }, 'Próximo paso: ' + (tarea ? tarea.detalle + ' · ' + L.fechaLarga(tarea.fecha, tarea.hora) : cli && !Ops.tel(cli) ? 'conseguir el teléfono de ' + cli.nombre : 'dar seguimiento')),
            h('div', { class: 'ops-row' }, cli ? boton('Abrir ficha', 'sm', () => { d.close(); Ops.abrirFichaCliente(cli.id); }) : null, boton('Ver Hoy en Costich', 'sm ghost', () => { d.close(); Ops.irA('ops:hoy'); }), boton('Nuevo comando', 'sm ghost', () => { caja.value = ''; salida.replaceChildren(); caja.focus(); })));
          responder(frase, detalle);
          if (res.lead_id && Ops.secciones.oportunidades) Ops.secciones.oportunidades.cruzarBusqueda(res.lead_id).catch(e => console.warn(e));
        } catch (e) { Ops.err(e); guardar.disabled = false; guardar.textContent = 'Reintentar'; }
      }
      function pedirCliente(res) {
        guardar.disabled = false; guardar.textContent = 'Confirmar y guardar';
        const opciones = h('div', { style: 'display:grid;gap:8px' }, res.candidatos.map(c => boton(c.nombre + ' · ' + (c.telefono || 'sin tel.') + ' · ' + (c.localidad || 's/localidad'), '', () => { a.cliente = { id: c.id }; ejecutar(); })),
          res.permite_nuevo || true ? boton('Es otra persona: crear cliente nuevo', 'ghost', () => ejecutar({ forzar_nuevo: true })) : null);
        salida.replaceChildren(h('div', { class: 'ops-card' }, h('h3', {}, 'Necesito una aclaración'), h('p', {}, res.aclaracion), opciones));
        decir(res.aclaracion);
      }
    }
    const texto0 = () => caja.value;

    function responderStock(f) {
      const disp = state.vehiculos.filter(v => v.estado !== 'Vendido' && (!f.modelo || L.norm(v.modelo) === L.norm(f.modelo)) && (!f.marca || L.norm(v.marca) === L.norm(f.marca)) && (!f.carroceria || v.carroceria === f.carroceria));
      const nombre = f.modelo || f.marca || f.carroceria || 'unidades';
      if (!disp.length) return responder('No tenemos ' + nombre + ' en stock en este momento.' + (state.leads.some(l => f.modelo && L.norm(l.interes || '').includes(L.norm(f.modelo))) ? ' Hay clientes buscando ' + nombre + '.' : ''));
      const txt = 'Tenemos ' + disp.length + ' ' + (disp.length === 1 ? 'unidad' : 'unidades') + (f.modelo || f.marca ? ' ' + nombre : '') + ': ' + disp.slice(0, 5).map(v => L.describirVehiculo(v) + (v.kilometraje ? ', ' + Number(v.kilometraje).toLocaleString('es-AR') + ' km' : '') + ', ' + stockMoney(v.precio, v.moneda) + (v.estado === 'Reservado' ? ' (reservada)' : '')).join('; ') + '.';
      responder(txt, h('div', { class: 'ops-row' }, boton('Ver stock', 'sm', () => { d.close(); Ops.irA('vehiculos'); })));
    }
    function responderAgenda(rango) {
      const hoy = L.hoyAR(), hasta = rango === 'semana' ? L.sumarDias(hoy, 7) : rango === 'manana' ? L.sumarDias(hoy, 1) : hoy, desde = rango === 'manana' ? hasta : hoy;
      const t = state.tareas.filter(x => x.estado === 'Pendiente' && x.fecha >= desde && x.fecha <= hasta).sort((a, b) => (a.fecha + (a.hora || '99')).localeCompare(b.fecha + (b.hora || '99')));
      const cuando = rango === 'semana' ? 'esta semana' : rango === 'manana' ? 'mañana' : 'hoy';
      if (!t.length) return responder('No tenés nada agendado para ' + cuando + '.');
      responder('Para ' + cuando + ' tenés ' + t.length + ': ' + t.slice(0, 6).map(x => (x.hora ? x.hora.slice(0, 5) + ', ' : rango === 'semana' ? L.fechaLarga(x.fecha) + ', ' : '') + x.detalle).join('; ') + '.', h('div', {}, t.slice(0, 8).map(Ops.itemTarea)));
    }
    function responderSeguimientos() {
      const hoy = L.hoyAR();
      const t = state.tareas.filter(x => x.estado === 'Pendiente' && x.fecha <= hoy);
      const atr = t.filter(x => x.fecha < hoy).length;
      if (!t.length) return responder('No tenés seguimientos pendientes. ¡Al día!');
      responder('Tenés ' + t.length + ' seguimientos para hoy' + (atr ? ', ' + atr + ' atrasados' : '') + ': ' + t.slice(0, 5).map(x => x.detalle).join('; ') + '.', h('div', {}, t.slice(0, 8).map(Ops.itemTarea)));
    }
    function responderResultados() {
      if (!Ops.esAdmin()) return responder('Los resultados del negocio solo los puede consultar un administrador.');
      const mes = L.hoyAR().slice(0, 7);
      const v = state.ventas.filter(x => x.estado === 'Concretada' && String(x.fecha).startsWith(mes));
      const porMon = m => v.filter(x => (x.moneda || 'USD') === m);
      const fact = m => porMon(m).reduce((s, x) => s + (+x.importe || 0), 0), gan = m => porMon(m).reduce((s, x) => s + (+x.importe || 0) - (+x.costo || 0), 0);
      const partes = ['ARS', 'USD'].filter(m => porMon(m).length).map(m => L.fmtMonto(fact(m), m) + ' facturados con ' + L.fmtMonto(gan(m), m) + ' de ganancia bruta');
      const stock = state.vehiculos.filter(x => x.estado === 'Disponible').length;
      responder('Este mes llevamos ' + v.length + ' ' + (v.length === 1 ? 'venta' : 'ventas') + (partes.length ? ': ' + partes.join(' y ') : '') + '. Hay ' + stock + ' unidades disponibles y ' + state.tareas.filter(x => x.estado === 'Pendiente' && x.fecha <= L.hoyAR()).length + ' seguimientos pendientes.');
    }
    function responderOportunidades() {
      const o = Ops.datos.oportunidades.filter(x => ['Nueva', 'En análisis'].includes(x.estado));
      if (!o.length) return responder('No hay oportunidades de compra nuevas.');
      responder('Hay ' + o.length + ' oportunidades: ' + o.slice(0, 4).map(x => L.describirVehiculo(x) + ' a ' + L.fmtMonto(x.precio, x.moneda) + ' en ' + (x.ubicacion || 'ubicación sin dato')).join('; ') + '.', h('div', { class: 'ops-row' }, boton('Ver oportunidades', 'sm', () => { d.close(); Ops.irA('ops:oportunidades'); })));
    }
    function completar(r) {
      if (!r.cliente) return responder('¿Qué tarea completaste? Decime el nombre del cliente.');
      const cands = L.buscarClientes(state.clientes, { nombre: r.cliente });
      const tareas = state.tareas.filter(t => t.estado === 'Pendiente' && cands.some(c => c.id === t.cliente)).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
      if (!tareas.length) return responder('No encontré tareas pendientes de ' + r.cliente + '.');
      const hacer = async t => { try { await Ops.rpc('asistente_ejecutar', { p: { clave: Ops.uuid(), texto_original: caja.value, completar_tarea: t.id } }); await Ops.recargar(); responder('Listo, marqué como hecha: ' + t.detalle + '. ¿Querés agendar el próximo paso?'); } catch (e) { Ops.err(e); } };
      if (tareas.length === 1) return responder('¿Marco como hecha "' + tareas[0].detalle + '" (' + Ops.fechaCorta(tareas[0].fecha, tareas[0].hora) + ')?', h('div', { class: 'ops-row' }, boton('Sí, marcar como hecha', 'primary sm', () => hacer(tareas[0]))));
      responder('Hay ' + tareas.length + ' tareas pendientes de ' + r.cliente + '. ¿Cuál completaste?', h('div', { style: 'display:grid;gap:6px' }, tareas.map(t => boton(t.detalle + ' · ' + Ops.fechaCorta(t.fecha, t.hora), 'sm', () => hacer(t)))));
    }
  };


  // ───── "Erick": escucha continua de la palabra clave ─────
  // Funciona con la app abierta y la pantalla encendida (el navegador no permite escuchar en segundo plano).
  // Para activarlo con el teléfono bloqueado: atajo de Siri que abre la app con ?escuchar=1 (ver README).
  const Erick = Asis.erick = (() => {
    const KEY = 'costich_erick';
    let rec = null, corriendo = false, bloqueado = false, reintentos = 0, despierto = null, audio = null, boton = null;
    const pausas = new Set();
    const activo = () => localStorage.getItem(KEY) === '1';
    const puede = () => SR && activo() && !bloqueado && !pausas.size && Ops.usuario() && Ops.disponible && document.visibilityState === 'visible';
    function sonar() {
      try { if (navigator.vibrate) navigator.vibrate(40); if (!audio) return; const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.12, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.18); o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.2); } catch (e) {}
    }
    function despertar(resto) {
      despierto = null; pausas.add('dictado'); detener(); sonar();
      Asis.abrir({ texto: resto, dictar: true, manosLibres: true });
    }
    function iniciar() {
      pintar();
      if (corriendo || !puede()) return;
      rec = new SR(); rec.lang = 'es-AR'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
      rec.onstart = () => { corriendo = true; reintentos = 0; pintar(); };
      rec.onresult = e => {
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = L.detectarPalabraClave(e.results[i][0].transcript);
          if (!r.activado) continue;
          // Espera un instante por si el comando viene en la misma frase ("Erick, ¿qué tengo hoy?").
          if (e.results[i].isFinal) return despertar(r.resto);
          clearTimeout(despierto && despierto.t); despierto = { resto: r.resto, t: setTimeout(() => despierto && despertar(despierto.resto), 900) };
          return;
        }
      };
      rec.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { bloqueado = true; pintar(); } };
      rec.onend = () => { corriendo = false; rec = null; pintar(); if (puede()) { reintentos++; setTimeout(iniciar, Math.min(300 * reintentos, 5000)); } };
      try { rec.start(); } catch (e) { corriendo = false; }
    }
    function detener() { if (rec) { const r = rec; rec = null; try { r.abort(); } catch (e) {} } corriendo = false; pintar(); }
    function pintar() {
      if (!boton) return;
      boton.hidden = !SR || !Ops.usuario() || !document.getElementById('authOverlay').hidden;
      const [txt, cls, tip] = !activo() ? ['👂 Activar «Erick»', '', 'Tocá para que la app escuche la palabra Erick'] :
        bloqueado ? ['🔇 Erick sin micrófono', 'warn', 'Permití el micrófono y tocá de nuevo'] :
        corriendo ? ['👂 Decí «Erick»', 'on', 'Escuchando la palabra clave. Tocá para apagar'] :
        pausas.size ? ['👂 Erick en pausa', 'on', 'Vuelve a escuchar al terminar'] : ['👂 Tocá para escuchar', 'warn', 'El navegador pide un toque para usar el micrófono'];
      boton.textContent = txt; boton.className = 'ops-erick ' + cls; boton.title = tip; boton.setAttribute('aria-pressed', String(activo()));
    }
    function alternar() {
      // El toque habilita el micrófono y el sonido en iPhone.
      try { if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch (e) {}
      desbloquearVoz();
      if (activo() && (corriendo || pausas.size)) { localStorage.setItem(KEY, '0'); detener(); Ops.toast('«Erick» apagado'); return; }
      localStorage.setItem(KEY, '1'); bloqueado = false; pausas.delete('dictado'); iniciar();
      if (activo()) Ops.toast('Decí «Erick» y después tu pedido. Ej.: «Erick, ¿qué tengo hoy?»');
    }
    function instalarBoton() {
      if (!SR || boton) return;
      boton = h('button', { type: 'button', class: 'ops-erick' }); boton.onclick = alternar;
      document.body.append(boton); pintar();
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' ? iniciar() : detener());
    }
    return {
      instalarBoton, iniciar, pintar, detectar: L.detectarPalabraClave, _despertar: despertar,
      pausar(motivo) { pausas.add(motivo); if (rec) detener(); },
      reanudar(motivo) { pausas.delete(motivo); if (!pausas.size) setTimeout(iniciar, 250); },
    };
  })();

  // Abrir la app escuchando (para el atajo de Siri: "Oye Siri, Erick" → abre ?escuchar=1).
  (function abrirEscuchando() {
    const qs = new URLSearchParams(location.search);
    if (!qs.has('escuchar')) return;
    qs.delete('escuchar'); history.replaceState(null, '', location.pathname + (qs.toString() ? '?' + qs : '') + location.hash);
    let n = 0;
    const t = setInterval(() => {
      if (++n > 60) return clearInterval(t);
      if (!Ops.usuario() || !Ops.disponible || !document.getElementById('authOverlay').hidden) return;
      clearInterval(t); Asis.abrir({ dictar: true, manosLibres: true });
    }, 500);
  })();

  // Botón global (y atajo en la barra superior)
  function instalar() {
    if (document.querySelector('.ops-fab')) return;
    const fab = h('button', { class: 'ops-fab', type: 'button', 'aria-label': 'Hablar con Costich' }, h('span', { class: 'dot' }), h('span', { class: 'lbl' }, 'Hablar con Costich'));
    fab.onclick = () => { if (!Ops.usuario()) return; if (!Ops.disponible) { Ops.toast('El asistente necesita la actualización de base de datos (o abrí el modo demo).', 'error'); return; } Asis.abrir(); };
    document.body.append(fab);
    const top = document.getElementById('topbar');
    const quick = document.getElementById('quickClient');
    if (top && quick) { const b = h('button', { class: 'btn secondary quick', type: 'button' }, '🎙 Hablar'); b.onclick = fab.onclick; quick.before(b); }
    Erick.instalarBoton();
    const visible = () => { fab.hidden = !Ops.usuario() || !document.getElementById('authOverlay').hidden; Erick.iniciar(); };
    new MutationObserver(visible).observe(document.getElementById('authOverlay'), { attributes: true });
    visible();
  }
  instalar();
})();
