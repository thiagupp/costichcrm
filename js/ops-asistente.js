/* CostichCRM · "Hablar con Costich"
   1) Transcripción: dictado del navegador (Web Speech API) o teclado (incluye el dictado del teclado del iPhone).
   2) Interpretación: local, en el navegador (js/costich-voz.js y js/costich-logic.js). Si falta un dato lo pregunta y sigue escuchando.
      Nada se guarda sin confirmar; precios, reservas y ventas piden la palabra «confirmar». No se envían datos a terceros.
   3) Ejecución: acciones tipadas en el servidor (rpc asistente_ejecutar), con clave de idempotencia. */
(function () {
  'use strict';
  const Ops = window.Ops, L = Ops.L, h = Ops.h, V = window.CostichVoz;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const TTS = 'speechSynthesis' in window;
  let voz = null;

  function elegirVoz() {
    if (!TTS) return null;
    const voces = speechSynthesis.getVoices();
    return voces.find(v => /es[-_]AR/i.test(v.lang)) || voces.find(v => /es[-_](US|MX|419)/i.test(v.lang)) || voces.find(v => /^es/i.test(v.lang)) || null;
  }
  if (TTS) { voz = elegirVoz(); speechSynthesis.onvoiceschanged = () => { voz = elegirVoz(); }; }
  const esIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  // En iPhone, después de que la página emite sonido el dictado puede quedar sordo sin avisar (WebKit 317741 y 321436): ahí la voz viene apagada.
  const hablarActivo = () => { const v = localStorage.getItem('costich_voz'); return v ? v !== '0' : !esIOS(); };
  let turno = 0;
  function decir(texto, alTerminar) {
    const mio = ++turno, fin = () => { if (alTerminar && mio === turno) { turno++; alTerminar(); } };
    if (!TTS || !hablarActivo() || !texto) { setTimeout(fin, 300); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texto.replace(/(US)?\$\s?([\d.]+)/g, (_, usd, n) => { const v = Number(n.replace(/\./g, '')), m = usd ? 'dólares' : 'pesos', fin = n.endsWith('.') ? '.' : ''; return (v >= 1e6 && v % 1e5 === 0 ? String(v / 1e6).replace('.', ',') + (v === 1e6 ? ' millón de ' : ' millones de ') : v + ' ') + m + fin; }).replace(/·/g, ', '));
    u.lang = (voz && voz.lang) || 'es-AR'; if (voz) u.voice = voz; u.rate = 1.03; u.onend = u.onerror = fin;
    speechSynthesis.speak(u);
  }
  // iOS solo habilita la voz si se inicia durante un toque del usuario.
  function desbloquearVoz() { if (TTS && hablarActivo()) { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) {} } }

  function boton(txt, cls, fn) { const b = h('button', { class: 'ops-btn ' + (cls || ''), type: 'button' }, txt); b.onclick = fn; return b; }

  const Asis = Ops.secciones.asistente = {};
  let dialogoActual = null, micRoto = false;
  Asis.abrir = function (opts = {}) {
    if (dialogoActual) dialogoActual.close();
    const d = h('dialog', { class: 'ops-sheet', 'aria-label': 'Hablar con Costich' });
    const cerrar = h('button', { class: 'ops-x', 'aria-label': 'Cerrar' }, '×'); cerrar.onclick = () => d.close();
    const caja = h('textarea', { placeholder: 'Ej.: Anotá un vehículo nuevo, Toyota Hilux 2020 gris, 80 mil kilómetros, precio 35 millones', 'aria-label': 'Comando para el asistente', enterkeyhint: 'send' });
    if (opts.clienteId) { const c = Ops.cliente(opts.clienteId); if (c) caja.value = 'Agregá una nota a ' + c.nombre + ': '; }
    const AYUDA_TECLADO = 'Tocá el cuadro de texto, después el micrófono 🎤 del teclado, y hablá. Cuando hacés una pausa, te respondo.';
    const mic = h('button', { class: 'ops-mic', type: 'button', 'aria-label': 'Dictar' }, '🎙');
    const estadoMic = h('div', { class: 'ops-hint', 'aria-live': 'polite' }, SR && !micRoto ? 'Tocá el micrófono y hablá. Cuando hacés una pausa, te respondo.' : AYUDA_TECLADO);
    const reintentar = boton('Reintentar con el micrófono', 'sm ghost', () => { teclado = micRoto = false; reintentar.hidden = true; mic.onclick(); }); reintentar.hidden = !(SR && micRoto); reintentar.style.margin = '0 auto';
    const salida = h('div', { class: 'ops-sheet-body', style: 'padding:0' });
    const vozToggle = h('label', { class: 'ops-row ops-muted', style: 'font-size:13px;gap:6px' }, (() => { const c = h('input', { type: 'checkbox' }); c.checked = hablarActivo(); c.onchange = () => { localStorage.setItem('costich_voz', c.checked ? '1' : '0'); if (c.checked) desbloquearVoz(); else if (TTS) speechSynthesis.cancel(); }; return c; })(), 'Responder en voz alta');
    const enviar = boton('Enviar', 'primary', () => { desbloquearVoz(); procesar(); });
    const ejemplos = h('div', { class: 'ops-row' }, [['🚗 Vehículo nuevo', 'Anotá un vehículo nuevo'], ['✅ Venta', 'Registrá una venta'], ['💲 Cambiar precio', 'Cambiá el precio'], ['💸 Gasto', 'Anotá un gasto'], ['👤 Cliente', 'Anotá un cliente nuevo'], ['☀️ ¿Qué tengo hoy?', '¿Qué tengo hoy?'], ['📈 ¿Cómo vamos?', '¿Cómo vamos este mes?']].map(([t, pedido]) => boton(t, 'sm ghost', () => { desbloquearVoz(); procesar(pedido); })));
    d.append(h('div', { class: 'ops-sheet-head' }, h('h2', {}, '🎙 Hablar con Costich'), cerrar),
      h('div', { class: 'ops-sheet-body' }, mic, estadoMic, reintentar, caja, h('div', { class: 'ops-row' }, vozToggle, h('span', { class: 'grow' }), enviar), ejemplos, salida));
    document.body.append(d); d.onclose = () => { turno++; if (TTS) speechSynthesis.cancel(); soltarMic(); d.remove(); if (dialogoActual === d) dialogoActual = null; }; d.showModal(); dialogoActual = d;
    if (!SR) setTimeout(() => caja.focus(), 50);
    caja.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); desbloquearVoz(); procesar(); } });

    // ── dictado ──
    let rec = null, escuchando = false, base = '', silencio = null, vigia = null, hablado = false, teclado = !SR || micRoto;
    // Lo que quedó sin confirmar: lo próximo que se diga lo completa, lo confirma o lo cancela.
    let abierto = null, ultimo = '';
    const contexto = () => ({ vehiculos: state.vehiculos, clientes: state.clientes, diasReserva: (Ops.datos.parametros.reservas && Ops.datos.parametros.reservas.dias_vigencia) || 7 });
    // Con el dictado del teclado entran palabras enteras: se envía solo tras una pausa. Tecleando letra por letra, con Enviar.
    let largo = 0;
    caja.addEventListener('input', e => {
      clearTimeout(silencio); hablado = false;
      const entro = caja.value.length - largo; largo = caja.value.length;
      if (teclado && (entro > 1 || e.inputType === 'insertDictationResult') && !/Paste|Replacement|delete/.test(e.inputType || '')) silencio = setTimeout(() => { if (d.open && caja.value.trim()) procesar(); }, 2500);
    });
    function soltarMic() { clearTimeout(silencio); clearTimeout(vigia); const r = rec; rec = null; escuchando = false; mic.classList.remove('on'); if (r) { try { r.abort(); } catch (e) {} } }
    const seguirEscuchando = () => { if (hablado && abierto && !teclado && d.open && !rec) setTimeout(() => { if (hablado && abierto && d.open && !rec) escuchar(true); }, esIOS() ? 400 : 0); };
    function parar() { if (rec && escuchando) { try { rec.stop(); } catch (e) {} } }
    /** El micrófono de la página no anda en este teléfono: se sigue con el dictado del teclado, que funciona siempre. */
    function pasarATeclado(motivo) {
      soltarMic(); teclado = micRoto = true; reintentar.hidden = !SR;
      estadoMic.textContent = motivo + ' ' + AYUDA_TECLADO; caja.focus();
    }
    mic.onclick = () => {
      if (escuchando) { parar(); return; }
      turno++; if (TTS) speechSynthesis.cancel();
      if (teclado) { estadoMic.textContent = AYUDA_TECLADO; caja.focus(); return; }
      soltarMic(); escuchar(false);
    };
    // Nunca se emite sonido justo antes de escuchar. `intento` 1 = segundo arranque después de quedar sordo.
    function escuchar(solo, intento = 0) {
      const yo = rec = new SR(), mia = f => e => { if (rec === yo) f(e); };
      rec.lang = 'es-AR'; rec.interimResults = true; rec.continuous = !esIOS(); rec.maxAlternatives = 1;
      base = caja.value.trim() ? caja.value.trim() + ' ' : '';
      const vigilar = (ms, motivo) => { clearTimeout(vigia); vigia = setTimeout(mia(() => {
        soltarMic();
        if (!intento) { estadoMic.textContent = 'No te escuché. Hablá de nuevo…'; setTimeout(() => { if (d.open && !rec && !teclado) escuchar(solo, 1); }, 500); } else pasarATeclado(motivo);
      }), ms); };
      vigilar(4000, 'El micrófono no arrancó.');
      rec.onstart = mia(() => { escuchando = true; mic.classList.add('on'); estadoMic.textContent = 'Te escucho…'; vigilar(8000, 'El micrófono no me está pasando tu voz.'); });
      rec.onresult = mia(e => { clearTimeout(vigia); let txt = ''; for (const r of e.results) txt += r[0].transcript; if (!txt.trim()) return; caja.value = base + txt.trim(); largo = caja.value.length; hablado = true; clearTimeout(silencio); silencio = setTimeout(() => { if (d.open && caja.value.trim()) procesar(); }, 1800); });
      rec.onerror = mia(e => {
        clearTimeout(vigia);
        if (e.error === 'no-speech' || e.error === 'aborted') { estadoMic.textContent = 'No te escuché. Tocá el micrófono y probá de nuevo.'; return; }
        if (solo && e.error === 'not-allowed') { estadoMic.textContent = 'Tocá el micrófono para seguir.'; return; }
        pasarATeclado(e.error === 'not-allowed' ? 'El teléfono no dio permiso para el micrófono.' : 'El dictado no está disponible en este teléfono (' + e.error + ').');
      });
      rec.onend = mia(() => { clearTimeout(vigia); const mudo = escuchando; rec = null; escuchando = false; mic.classList.remove('on'); if (hablado && caja.value.trim()) return procesar(); if (mudo && estadoMic.textContent === 'Te escucho…') estadoMic.textContent = 'No te escuché. Tocá el micrófono y probá de nuevo.'; });
      try { rec.start(); } catch (e) { pasarATeclado('No se pudo iniciar el micrófono.'); }
    }
    if (opts.texto) caja.value = opts.texto;
    if (opts.dictar) setTimeout(() => mic.onclick(), 150);

    // ── interpretación y respuesta ──
    function responder(texto, extra) {
      const reproducir = TTS ? h('div', { class: 'ops-player' }, boton('▶ Escuchar', 'sm', () => decir(texto)), boton('⏸', 'sm ghost', () => speechSynthesis.pause()), boton('⏵', 'sm ghost', () => speechSynthesis.resume()), boton('⏹', 'sm ghost', () => speechSynthesis.cancel())) : null;
      salida.replaceChildren(h('div', { class: 'ops-say', 'aria-live': 'polite' }, texto), reproducir, extra || null);
      decir(texto, seguirEscuchando);
    }

    function procesar(directo) {
      soltarMic();
      const texto = typeof directo === 'string' ? directo : caja.value.trim();
      if (!texto) { estadoMic.textContent = 'Escribí o dictá un comando.'; return; }
      caja.value = ''; largo = 0; ultimo = texto; estadoMic.textContent = 'Entendí: «' + texto + '»';
      try {
        if (abierto) {
          if (V.esCancelar(texto)) { abierto = null; return responder('Listo, no guardé nada.'); }
          if (V.esConfirmar(texto, abierto.sensible)) return abierto.guardar();
          if (V.esSi(texto)) return decir(abierto.pregunta || 'Para guardarlo decí: confirmar.', seguirEscuchando);
          if (abierto.tipo === 'gestion' && !V.cambiaDeTema(texto, abierto.accion)) return mostrarGestion(V.combinar(abierto, texto, contexto()));
          if (abierto.tipo === 'registrar' && !V.cambiaDeTema(texto, 'cliente')) {
            const pideNombre = abierto.aclaraciones.length && abierto.aclaraciones[0].campo === 'cliente';
            const junto = V.interpretar(abierto.texto + (pideNombre ? ', cliente ' + L.cap(texto.replace(/^\s*(es|se llama|con|a)\s+/i, '')) : ', ' + texto), contexto());
            if (junto.tipo === 'registrar') return mostrarPlan(junto);
          }
          abierto = null;
        }
        const r = V.interpretar(texto, contexto());
        if (r.tipo === 'gestion') return mostrarGestion(r);
        if (r.tipo === 'consulta_unidades') return responderUnidades(r.ids);
        if (r.tipo === 'navegar') { d.close(); Ops.irA(r.seccion); return Ops.toast(r.nombre); }
        if (r.tipo === 'abrir_unidad') { d.close(); return Ops.secciones.publicacion.abrir(r.id); }
        if (r.tipo === 'abrir_cliente') { d.close(); return Ops.abrirFichaCliente(r.id); }
        if (r.tipo === 'elegir') return responder('No estoy seguro de qué querés hacer. ¿Es un vehículo, una venta, un precio, un gasto, un cliente o un recordatorio? Tocá una opción de arriba o decímelo de otra forma.');
        if (r.tipo === 'registrar') return mostrarPlan(r);
        if (r.tipo === 'consulta_stock') return responderStock(r.filtro);
        if (r.tipo === 'consulta_agenda') return responderAgenda(r.rango);
        if (r.tipo === 'consulta_seguimientos') return responderSeguimientos();
        if (r.tipo === 'consulta_resultados') return responderResultados();
        if (r.tipo === 'consulta_oportunidades') return responderOportunidades();
        if (r.tipo === 'completar_tarea') return completar(r);
      } catch (e) { console.error(e); return responder('No pude resolverlo: ' + e.message); }
      responder('No entendí el pedido. Decímelo de otra forma, por ejemplo: «anotá un vehículo nuevo» o «¿qué tengo hoy?».');
    }

    // ── vehículos, precios, reservas, ventas y gastos ──
    const autoDe = id => { const v = Ops.vehiculo(id); return v ? L.describirVehiculo(v) : ''; };
    function describir(b) {
      const x = b.datos, $ = n => L.fmtMonto(n, x.moneda), km = x.kilometraje != null ? Number(x.kilometraje).toLocaleString('es-AR') + ' km' : null;
      if (b.accion === 'vehiculo_nuevo') return 'Cargo al stock: ' + [L.describirVehiculo(x), x.color, km, x.precio ? 'a la venta en ' + $(x.precio) : null, x.costo ? 'comprado en ' + $(x.costo) : null].filter(Boolean).join(', ');
      if (b.accion === 'vehiculo_editar') return 'Cambio en ' + autoDe(x.unidad) + ': ' + b.campos.slice(1).filter(([k]) => x[k] != null && x[k] !== '').map(([k, n]) => n.toLowerCase() + ' ' + (k === 'kilometraje' ? km : x[k])).join(', ');
      if (b.accion === 'precio') return 'El precio de ' + autoDe(x.unidad) + ' pasa a ' + $(x.precio);
      if (b.accion === 'reserva') return 'Reservo ' + autoDe(x.unidad) + (x.cliente ? ' para ' + x.cliente : '') + (x.senia ? ' con seña de ' + $(x.senia) : '') + ' hasta el ' + L.fechaLarga(x.vence);
      if (b.accion === 'liberar') return 'Libero la reserva de ' + autoDe(x.unidad);
      if (b.accion === 'venta') return 'Venta de ' + autoDe(x.unidad) + ' a ' + x.cliente + ' por ' + $(x.importe) + ', ' + x.forma_pago.toLowerCase() + (x.senia ? ', seña de ' + $(x.senia) : '');
      return 'Gasto de ' + $(x.monto) + ' en ' + x.concepto + (x.unidad ? ', para ' + autoDe(x.unidad) : '');
    }
    function mostrarGestion(b, callado) {
      const x = b.datos, avisos = [...b.avisos], u = Ops.vehiculo(x.unidad), extra = [];
      abierto = b; b.clave = b.clave || Ops.uuid();
      if (b.accion === 'venta' && x.cliente && !x.cliente_id) {
        const c = V.clientesPorNombre(x.cliente, state.clientes);
        if (c.length === 1) { x.cliente_id = c[0].id; x.cliente = c[0].nombre; x._nombre = x.cliente; }
        else if (c.length > 1) extra.push(h('p', {}, '¿Cuál es?'), h('div', { class: 'ops-row' }, c.slice(0, 6).map(k => boton(k.nombre + (Ops.tel(k) ? ' · ' + Ops.tel(k) : ''), 'sm', () => { x.cliente = x._nombre = k.nombre; x.cliente_id = k.id; mostrarGestion(b, true); }))));
      }
      if (x.cliente_id && x._nombre !== x.cliente) { delete x.cliente_id; delete x._nombre; return mostrarGestion(b, callado); }
      if (b.accion === 'venta' && x.cliente) extra.push(h('p', { class: 'ops-muted', style: 'font-size:12.5px' }, x.cliente_id ? '↪ Se vincula con la ficha de ' + x.cliente + '.' : '↪ Si no elegís una ficha, se crea el cliente ' + x.cliente + '.'));
      if (b.accion === 'precio' && u) extra.push(h('p', { class: 'ops-muted', style: 'font-size:12.5px' }, 'Precio actual: ' + L.fmtMonto(u.precio_publico || u.precio, u.moneda_publica || u.moneda) + (u.publicar_web ? '. Se actualiza en la web al instante.' : '.')));
      if (x.candidatos && !x.unidad) extra.push(h('div', { class: 'ops-row' }, x.candidatos.map(id => { const v = Ops.vehiculo(id); return boton(L.describirVehiculo(v) + (v.color ? ' · ' + v.color : ''), 'sm', () => { x.unidad = id; mostrarGestion(V.revisar(b, contexto())); }); })));
      const campos = h('div', { class: 'ops-form' }, b.campos.map(([k, nombre, tipo]) => {
        let c;
        if (tipo === 'unidad') c = h('select', {}, h('option', { value: '' }, '—'), state.vehiculos.filter(v => v.estado !== 'Vendido').map(v => h('option', { value: v.id }, L.describirVehiculo(v) + (v.color ? ' · ' + v.color : ''))));
        else if (Array.isArray(tipo)) c = h('select', {}, (tipo.some(o => Array.isArray(o) ? o[0] === (x[k] || '') : o === x[k]) ? [] : [['', '—']]).concat(tipo).map(o => Array.isArray(o) ? h('option', { value: o[0] }, o[1]) : h('option', { value: o }, o)));
        else c = h('input', { type: tipo || 'text', min: tipo === 'number' ? '0' : undefined });
        if (!(tipo === 'number' || tipo === 'date' || Array.isArray(tipo) || tipo === 'unidad')) c.autocomplete = 'off';
        c.value = x[k] == null ? '' : x[k];
        c.onchange = () => { if (c.value === '') delete x[k]; else x[k] = tipo === 'number' ? Number(c.value) : c.value; mostrarGestion(V.revisar(b, contexto()), true); };
        return h('label', { class: 'ops-field' }, nombre, c);
      }));
      const ok = boton('Confirmar', 'primary', () => { hablado = false; desbloquearVoz(); b.guardar(); });
      b.guardar = async () => {
        if (b.falta.length) return decir(b.pregunta, seguirEscuchando);
        if (b.guardando) return; b.guardando = true; ok.disabled = true; ok.textContent = 'Guardando…';
        try { const r = await guardarGestion(b, u); abierto = null; responder(r.texto, h('div', { class: 'ops-row' }, r.ver || null)); }
        catch (e) { Ops.err(e); b.guardando = false; ok.disabled = false; ok.textContent = 'Reintentar'; }
      };
      const listo = !b.falta.length; ok.disabled = !listo;
      const frase = listo ? describir(b) + '.' : b.pregunta;
      salida.replaceChildren(h('div', { class: 'ops-say', 'aria-live': 'polite' }, frase, listo ? h('div', { class: 'ops-muted', style: 'font-size:13px;margin-top:6px' }, (b.sugerencia ? b.sugerencia + ' ' : '') + 'Decí o tocá «confirmar» para guardarlo, o «cancelar».') : null),
        h('div', { class: 'ops-card' }, h('h3', {}, b.titulo), avisos.length ? h('ul', { class: 'ops-list ops-warn' }, avisos.map(a => h('li', {}, '⚠ ' + a))) : null, extra, campos,
          h('div', { class: 'ops-row', style: 'margin-top:10px' }, ok, boton('Cancelar', 'ghost', () => { abierto = null; hablado = false; responder('Listo, no guardé nada.'); }))));
      if (!callado) decir(frase + (listo ? ' ' + (avisos.length ? 'Atención: ' + avisos.join(' ') + ' ' : '') + (b.sugerencia ? b.sugerencia + ' ' : '') + '¿Confirmar?' : ''), seguirEscuchando);
    }
    async function guardarGestion(b, u) {
      const x = b.datos, yo = Ops.usuario().id;
      if (b.accion !== 'vehiculo_nuevo' && b.accion !== 'gasto' && !u) throw Error('Esa unidad ya no está en el stock.');
      if (['precio', 'reserva', 'liberar'].includes(b.accion) && !(Ops.esAdmin() || u.responsable_id === yo)) throw Error('Solo el responsable de la unidad o un administrador puede hacer este cambio.');
      const cambiar = async cambios => { const r = await Ops.q(db.from('vehiculos').update(cambios).eq('id', u.id).select('id').maybeSingle()); if (!r) throw Error('No se pudo actualizar la unidad (permiso o unidad inexistente).'); await Ops.recargar(); if (u.publicar_web) await Ops.secciones.publicacion.marcarWeb(u, 'Publicado').catch(e => console.warn('CostichCRM web', e)); };
      const verUnidad = id => boton('Abrir el vehículo', 'sm', () => { d.close(); Ops.secciones.publicacion.abrir(id); });
      if (b.accion === 'vehiculo_nuevo') {
        const fila = { created_by: yo, estado: 'Disponible', fecha_ingreso: L.hoyAR(), moneda: x.moneda || 'ARS', precio: x.precio || 0, costo: x.costo || 0, kilometraje: x.kilometraje || 0 };
        for (const k of ['marca', 'modelo', 'version', 'anio', 'color', 'transmision', 'combustible', 'carroceria', 'patente']) if (x[k]) fila[k] = x[k];
        const r = await Ops.q(db.from('vehiculos').insert(fila).select('id').maybeSingle()); await Ops.recargar();
        return { texto: 'Listo, ' + L.describirVehiculo(x) + ' ya está en el stock. Para publicarlo en la web faltan las fotos y el precio público.', ver: r && verUnidad(r.id) };
      }
      if (b.accion === 'vehiculo_editar') { const c = {}; for (const [k] of b.campos.slice(1)) if (x[k] != null && x[k] !== '') c[k] = x[k]; await cambiar(c); return { texto: 'Listo, actualicé ' + autoDe(u.id) + '.', ver: verUnidad(u.id) }; }
      if (b.accion === 'precio') {
        const c = {}, iguales = !u.precio_publico || (+u.precio === +u.precio_publico && (u.moneda_publica || u.moneda) === u.moneda);
        if (u.precio_publico) { c.precio_publico = x.precio; c.moneda_publica = x.moneda; }
        if (iguales) { c.precio = x.precio; if (x.moneda !== u.moneda) { c.moneda = x.moneda; if (+u.costo) throw Error('El costo de esa unidad está en otra moneda. Cambiá el precio desde la ficha.'); } }
        await cambiar(c); return { texto: 'Listo, ' + autoDe(u.id) + ' ahora vale ' + L.fmtMonto(x.precio, x.moneda) + '.' + (iguales ? '' : ' Cambié el precio de la web; el precio interno sigue en ' + L.fmtMonto(u.precio, u.moneda) + '.'), ver: verUnidad(u.id) };
      }
      if (b.accion === 'reserva') {
        if (u.estado === 'Reservado') throw Error('Esa unidad ya está reservada.');
        const c = { estado: 'Reservado', reserva_vence: x.vence, etapa: 'Reservado' }; if (x.cliente || x.senia) c.observaciones = [u.observaciones, 'Reservado' + (x.cliente ? ' para ' + x.cliente : '') + (x.senia ? ' con seña de ' + L.fmtMonto(x.senia, x.moneda) : '') + ' el ' + L.hoyAR().split('-').reverse().join('/')].filter(Boolean).join('\n');
        await cambiar(c); return { texto: 'Listo, reservé ' + autoDe(u.id) + (x.cliente ? ' para ' + x.cliente : '') + ' hasta el ' + L.fechaLarga(x.vence) + '.', ver: verUnidad(u.id) };
      }
      if (b.accion === 'liberar') { if (u.estado !== 'Reservado') throw Error('Esa unidad no está reservada.'); await cambiar({ estado: 'Disponible', reserva_vence: null, etapa: u.publicar_web ? 'Publicado' : u.etapa === 'Reservado' ? 'Ingreso' : u.etapa }); return { texto: 'Listo, ' + autoDe(u.id) + ' está disponible de nuevo.', ver: verUnidad(u.id) }; }
      if (b.accion === 'venta') {
        if (!x.cliente_id) {
          const r = await Ops.rpc('asistente_ejecutar', { p: { clave: b.clave, texto_original: b.textos.join('. '), cliente: { nombre: x.cliente } } });
          if (r.aclaracion) throw Error(r.aclaracion); x.cliente_id = r.cliente_id; x._nombre = x.cliente;
        }
        const mismaMoneda = x.moneda === (u.moneda || 'ARS');
        await saveRecord('ventas', { cliente: x.cliente_id, vehiculo: u.id, fecha: x.fecha, importe: x.importe, costo: mismaMoneda ? +u.costo || 0 : 0, moneda: x.moneda, forma_pago: x.forma_pago, senia: x.senia || 0, vendedor_id: yo, observaciones: 'Cargada con el asistente', estado: 'Concretada' });
        return { texto: '¡Felicitaciones! Registré la venta de ' + L.describirVehiculo(u) + ' a ' + x.cliente + ' por ' + L.fmtMonto(x.importe, x.moneda) + '.' + (mismaMoneda || !+u.costo ? '' : ' Falta cargar el costo en la misma moneda.'), ver: boton('Ver ventas', 'sm', () => { d.close(); Ops.irA('ventas'); }) };
      }
      await Ops.q(db.from('gastos').insert({ concepto: x.concepto, monto: x.monto, moneda: x.moneda, categoria: x.categoria, fecha: x.fecha, vehiculo_id: x.unidad || null }).select('id').maybeSingle()); await Ops.recargar();
      return { texto: 'Listo, anoté el gasto de ' + L.fmtMonto(x.monto, x.moneda) + ' en ' + x.concepto + '.', ver: boton('Ver gastos', 'sm', () => { d.close(); Ops.irA('ops:gastos'); }) };
    }
    function responderUnidades(ids) {
      const v = ids.map(Ops.vehiculo).filter(Boolean);
      responder((v.length > 1 ? 'Hay ' + v.length + ': ' : '') + v.slice(0, 5).map(x => L.describirVehiculo(x) + (x.color ? ', ' + x.color.toLowerCase() : '') + (x.kilometraje ? ', ' + Number(x.kilometraje).toLocaleString('es-AR') + ' km' : '') + ', ' + (+x.precio_publico || +x.precio ? L.fmtMonto(+x.precio_publico || x.precio, x.precio_publico ? x.moneda_publica || x.moneda : x.moneda) : 'sin precio cargado') + (x.estado === 'Reservado' ? ' (reservada)' : '')).join('; ') + '.',
        h('div', { class: 'ops-row' }, v.slice(0, 5).map(x => boton('Abrir ' + x.modelo + ' ' + (x.anio || ''), 'sm', () => { d.close(); Ops.secciones.publicacion.abrir(x.id); }))));
    }

    function mostrarPlan(r) {
      const a = JSON.parse(JSON.stringify(r.acciones));
      if (opts.clienteId && a.cliente && !a.cliente.id && /nota/i.test(r.texto)) a.cliente = { id: opts.clienteId };
      const clave = Ops.uuid();
      const card = h('div', { class: 'ops-card' }, h('h3', {}, 'Voy a guardar'));
      const lista = h('ul', { class: 'ops-list' }, [].concat(r.resumen).map(x => h('li', {}, '• ' + x)));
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
      const guardar = boton('Confirmar y guardar', 'primary', () => { hablado = false; desbloquearVoz(); ejecutar(); });
      abierto = r; r.guardar = () => ejecutar();
      const corregir = boton('Corregir texto', 'ghost', () => { abierto = null; caja.value = r.texto; salida.replaceChildren(); caja.focus(); });
      card.append(h('div', { class: 'ops-row', style: 'margin-top:10px' }, guardar, corregir));
      salida.replaceChildren(card);
      const pregunta = r.aclaraciones.length ? r.aclaraciones[0].pregunta : 'Voy a guardar: ' + [].concat(r.resumen).join('. ') + '. ¿Confirmar?';
      r.pregunta = r.aclaraciones.length ? pregunta : null;
      decir(pregunta, seguirEscuchando);

      async function ejecutar(extra = {}) {
        const faltaMoneda = a.busqueda && a.busqueda.presupuesto && !a.busqueda.moneda;
        const faltaFecha = (a.tareas || []).some(t => !t.fecha);
        if (faltaMoneda || faltaFecha || (a.cliente && !a.cliente.id && !a.cliente.nombre && !a.cliente.telefono) || (!a.cliente && !(a.tareas && !a.busqueda && !a.permuta && a.tareas.every(t => t.tipo === 'recordatorio')))) { Ops.toast('Completá las aclaraciones antes de guardar', 'error'); if (r.pregunta) decir(r.pregunta, seguirEscuchando); return; }
        guardar.disabled = true; guardar.textContent = 'Guardando…';
        try {
          const res = await Ops.rpc('asistente_ejecutar', { p: Object.assign({ clave, texto_original: r.texto }, a, extra) });
          if (res.aclaracion) return pedirCliente(res);
          abierto = null; await Ops.recargar();
          const cli = Ops.cliente(res.cliente_id);
          const tarea = (a.tareas || [])[0];
          const frase = (res.duplicada ? 'Esto ya estaba guardado. ' : 'Listo. ') + (cli ? (res.cliente_nuevo ? 'Registré a ' : 'Actualicé a ') + cli.nombre + '. ' : '') +
            (a.busqueda ? 'Busca ' + (a.busqueda.interes || 'vehículo') + (a.busqueda.presupuesto ? ' con presupuesto de ' + L.fmtMonto(a.busqueda.presupuesto, a.busqueda.moneda) : '') + '. ' : '') +
            (a.permuta ? 'Ofrece en permuta ' + L.describirVehiculo(a.permuta) + '. ' : '') +
            (tarea ? 'Te agendé ' + (tarea.tipo === 'llamada' ? 'llamarlo' : tarea.tipo === 'visita' ? 'la visita' : tarea.tipo === 'entrega' ? 'la entrega' : tarea.tipo === 'seguimiento' ? 'el seguimiento' : 'la tarea') + ' el ' + L.fechaLarga(tarea.fecha, tarea.hora) + '.' : '') +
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
      const hacer = async t => { try { await Ops.rpc('asistente_ejecutar', { p: { clave: Ops.uuid(), texto_original: ultimo, completar_tarea: t.id } }); await Ops.recargar(); responder('Listo, marqué como hecha: ' + t.detalle + '. ¿Querés agendar el próximo paso?'); } catch (e) { Ops.err(e); } };
      if (tareas.length === 1) return responder('¿Marco como hecha "' + tareas[0].detalle + '" (' + Ops.fechaCorta(tareas[0].fecha, tareas[0].hora) + ')?', h('div', { class: 'ops-row' }, boton('Sí, marcar como hecha', 'primary sm', () => hacer(tareas[0]))));
      responder('Hay ' + tareas.length + ' tareas pendientes de ' + r.cliente + '. ¿Cuál completaste?', h('div', { style: 'display:grid;gap:6px' }, tareas.map(t => boton(t.detalle + ' · ' + Ops.fechaCorta(t.fecha, t.hora), 'sm', () => hacer(t)))));
    }
  };


  // Botón global (y atajo en la barra superior)
  function instalar() {
    if (document.querySelector('.ops-fab')) return;
    const fab = h('button', { class: 'ops-fab', type: 'button', 'aria-label': 'Hablar con Costich' }, h('span', { class: 'dot' }), h('span', { class: 'lbl' }, 'Hablar con Costich'));
    fab.onclick = () => { if (!Ops.usuario()) return; if (!Ops.disponible) { Ops.toast('El asistente necesita la actualización de base de datos (o abrí el modo demo).', 'error'); return; } Asis.abrir(); };
    document.body.append(fab);
    const top = document.getElementById('topbar');
    const quick = document.getElementById('quickClient');
    if (top && quick) { const b = h('button', { class: 'btn secondary quick', type: 'button' }, '🎙 Hablar'); b.onclick = fab.onclick; quick.before(b); }
    const visible = () => { fab.hidden = !Ops.usuario() || !document.getElementById('authOverlay').hidden; };
    new MutationObserver(visible).observe(document.getElementById('authOverlay'), { attributes: true });
    visible();
  }
  instalar();
})();
