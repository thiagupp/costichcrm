// CostichCRM — Presupuestos para clientes: auto, permuta, anticipo, saldo y cuotas estimadas.
// Se envían por WhatsApp (el vendedor toca Enviar en su teléfono) o se imprimen. Quedan guardados para hacer seguimiento.
// Descuentos: solo el administrador (lo controla también la base). Nunca se muestran costo ni el tope interno de toma.
(function () {
  'use strict';
  if (!window.Ops) return;
  const { h } = Ops, L = Ops.L;
  if (Ops.menu && !Ops.menu.some(m => m[0] === 'presupuestos')) Ops.menu.push(['presupuestos', '🧾 Presupuestos']);
  const btn = (t, c, f) => { const b = h('button', { class: 'ops-btn ' + (c || ''), type: 'button' }, t); b.onclick = f; return b; };
  const num = v => { const n = Number(String(v == null ? '' : v).replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : 0; };
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fechaAR = f => f ? String(f).slice(0, 10).split('-').reverse().join('/') : '—';
  const ESTADOS = { Borrador: 'off', Enviado: 'warn', Aceptado: 'ok', Rechazado: 'bad', Vencido: 'off' };
  const autoDe = v => v ? [v.marca, v.modelo, v.version, v.anio].filter(Boolean).join(' ') : 'Vehículo';
  const planes = () => L.planesValidos(((Ops.datos.parametros || {}).web || {}).planes);
  const vigencia = () => Math.max(1, +(((Ops.datos.parametros || {}).presupuestos || {}).vigencia_dias) || 7);
  const calculoDe = p => L.calcularPresupuesto({ precio: p.precio, moneda: p.moneda, descuento: p.descuento, toma: p.toma_valor, anticipo: p.anticipo,
    plan: p.plan && p.plan.nombre ? { nombre: p.plan.nombre, tna: p.plan.tna, cuotas: [p.plan.cuotas], max_pct: 100 } : null, cuotas: p.plan && p.plan.cuotas });

  function documento(p) {
    const a = Ops.agenciaDatos ? Ops.agenciaDatos() : { nombre: 'Costich Automotores', domicilio: '', localidad: 'Puerto San Julián' };
    const c = Ops.cliente(p.cliente_id), v = Ops.vehiculo(p.vehiculo_id), k = calculoDe(p), m = x => L.fmtMonto(x, p.moneda);
    const filas = [['Precio', m(k.precio)], k.descuento ? ['Descuento', '− ' + m(k.descuento)] : null, k.descuento ? ['Precio final', '<b>' + m(k.final) + '</b>'] : null,
      k.toma ? ['Toma de usado' + (p.toma_descripcion ? '<br><small>' + esc(p.toma_descripcion) + '</small>' : ''), '− ' + m(k.toma)] : null, k.anticipo ? ['Anticipo', '− ' + m(k.anticipo)] : null,
      k.a_favor ? ['Diferencia a favor del cliente', '<b>' + m(k.a_favor) + '</b>'] : ['Saldo', '<b>' + m(k.saldo) + '</b>']].filter(Boolean);
    const fin = p.plan && p.plan.nombre && p.plan.cuota ? `<p><b>Financiación estimada:</b> ${esc(p.plan.cuotas)} cuotas fijas de ${esc(L.fmtMonto(p.plan.cuota, 'ARS'))} (${esc(p.plan.nombre)}, TNA ${esc(p.plan.tna)}%). Cuota estimada sin IVA, seguros ni gastos de otorgamiento; sujeta a aprobación crediticia.</p>` : '';
    const veh = v ? [['Vehículo', esc(autoDe(v))], ['Kilometraje', v.kilometraje ? Number(v.kilometraje).toLocaleString('es-AR') + ' km' : '—'], ['Combustible / transmisión', esc([v.combustible, v.transmision].filter(Boolean).join(' · ') || '—')], ['Color', esc(v.color || '—')]] : [];
    const tabla = rows => '<table class="datos">' + rows.map(([t, d]) => `<tr><th>${t}</th><td>${d}</td></tr>`).join('') + '</table>';
    const css = (Ops.estiloDocumento ? Ops.estiloDocumento() : '') + ' table.datos td:last-child{text-align:right} .nota{font-size:9.5pt;color:#444}';
    return `<!DOCTYPE html><html lang="es-AR"><head><meta charset="utf-8"><title>Presupuesto ${esc(autoDe(v))} - ${esc(c ? c.nombre : '')}</title><style>${css}</style></head><body>
      <div class="cab"><b>${esc(String(a.nombre || '').toUpperCase())}</b><small>${esc(a.domicilio || '')}<br>${esc(a.localidad || '')}</small></div>
      <h1>Presupuesto</h1><p class="lugar">${esc(fechaAR(String(p.created_at || L.hoyAR()).slice(0, 10)))}</p>
      <p><b>Cliente:</b> ${esc(c ? c.nombre : '—')}</p>
      ${tabla(veh)}${tabla(filas)}${fin}
      ${p.notas ? '<p>' + esc(p.notas) + '</p>' : ''}
      <p class="nota">Presupuesto válido hasta el <b>${esc(fechaAR(p.vence))}</b>. Precio y valor de toma sujetos a la revisión del vehículo y a disponibilidad al momento de concretar. No constituye reserva ni boleto de compraventa.</p>
      </body></html>`;
  }
  const textoWa = p => { const c = Ops.cliente(p.cliente_id), v = Ops.vehiculo(p.vehiculo_id); return L.textoPresupuesto({ cliente: c ? c.nombre : '', vehiculo: autoDe(v), moneda: p.moneda, calculo: calculoDe(p), tomaDescripcion: p.toma_descripcion, vence: p.vence }); };

  // ───────── formulario ─────────
  Ops.nuevoPresupuesto = function ({ vehiculo_id = null, cliente_id = null } = {}) {
    const admin = Ops.esAdmin();
    const d = h('dialog', { class: 'ops-sheet' }), x = h('button', { class: 'ops-x', type: 'button' }, '×'); x.onclick = () => d.close();
    const sel = (opts, val) => { const s = h('select', {}, opts.map(([k, t]) => h('option', { value: k }, t))); s.value = val == null ? '' : val; return s; };
    const inp = (val, extra) => h('input', Object.assign({ value: val == null ? '' : val, inputmode: 'numeric' }, extra || {}));
    const autos = state.vehiculos.filter(v => v.estado !== 'Vendido').sort((a, b) => autoDe(a).localeCompare(autoDe(b)));
    const f = {
      cliente: sel([['', 'Elegir cliente…']].concat(state.clientes.slice().sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '')).map(c => [c.id, c.nombre + (Ops.tel(c) ? '' : ' (sin teléfono)')])), cliente_id),
      vehiculo: sel([['', 'Elegir vehículo…']].concat(autos.map(v => [v.id, autoDe(v) + (v.estado !== 'Disponible' ? ' · ' + v.estado : '')])), vehiculo_id),
      precio: inp(''), moneda: sel([['ARS', 'Pesos'], ['USD', 'Dólares']], 'ARS'),
      descuento: inp('', admin ? {} : { disabled: '', placeholder: 'Solo el administrador' }),
      toma: sel([['', 'Sin permuta']]), toma_desc: h('input', { placeholder: 'Ej.: VW Gol Trend 2015, 120.000 km' }), toma_valor: inp(''),
      anticipo: inp(''), plan: sel([['', 'Sin financiación']].concat(planes().map((p, i) => [String(i), p.nombre + ' · TNA ' + p.tna + '%']))), cuotas: sel([['', '—']]),
      vence: h('input', { type: 'date', value: L.sumarDias(L.hoyAR(), vigencia()), min: L.hoyAR() }), notas: h('textarea', { rows: 2, placeholder: 'Opcional: condiciones, accesorios incluidos, etc.' }),
    };
    const resumen = h('div', { class: 'ops-card', style: 'margin:0', 'aria-live': 'polite' });
    const fmtIn = i => { const n = num(i.value); i.value = n ? n.toLocaleString('es-AR') : ''; };
    [f.precio, f.descuento, f.toma_valor, f.anticipo].forEach(i => i.addEventListener('change', () => { fmtIn(i); actualizar(); }));
    function cargarAuto() {
      const v = Ops.vehiculo(f.vehiculo.value); if (!v) return;
      const precio = v.precio_publico || v.precio, moneda = v.precio_publico ? (v.moneda_publica || v.moneda) : v.moneda;
      f.precio.value = precio ? Number(precio).toLocaleString('es-AR') : ''; f.moneda.value = moneda === 'USD' ? 'USD' : 'ARS';
    }
    function cargarPermutas() {
      const lista = Ops.datos.permutas.filter(p => p.cliente_id === f.cliente.value && !['Rechazada', 'Recibida'].includes(p.estado));
      f.toma.replaceChildren(...[['', lista.length ? 'Sin permuta' : 'El cliente no tiene permutas cargadas']].concat(lista.map(p => [p.id, L.describirVehiculo(p) + ' · ' + p.estado])).map(([k, t]) => h('option', { value: k }, t)));
    }
    f.toma.onchange = () => {
      const p = Ops.datos.permutas.find(z => z.id === f.toma.value); if (!p) return;
      f.toma_desc.value = [L.describirVehiculo(p), p.kilometraje ? Number(p.kilometraje).toLocaleString('es-AR') + ' km' : null].filter(Boolean).join(', ');
      // Se propone la oferta inicial de la tasación (nunca el tope interno). El vendedor la ajusta.
      const ini = p.tasacion && p.tasacion.oferta_inicial; f.toma_valor.value = ini ? Number(ini).toLocaleString('es-AR') : '';
      actualizar();
    };
    f.cliente.onchange = () => { cargarPermutas(); actualizar(); };
    f.vehiculo.onchange = () => { cargarAuto(); actualizar(); };
    f.plan.onchange = () => { const p = planes()[+f.plan.value]; f.cuotas.replaceChildren(...(p ? p.cuotas.map(n => h('option', { value: n }, n + ' cuotas')) : [h('option', { value: '' }, '—')])); actualizar(); };
    [f.moneda, f.cuotas, f.vence].forEach(i => i.addEventListener('change', actualizar));
    let actual = null;
    function datos() {
      const plan = f.plan.value !== '' ? planes()[+f.plan.value] : null;
      const k = L.calcularPresupuesto({ precio: num(f.precio.value), moneda: f.moneda.value, descuento: admin ? num(f.descuento.value) : 0, toma: f.toma_desc.value.trim() ? num(f.toma_valor.value) : 0, anticipo: num(f.anticipo.value), plan, cuotas: num(f.cuotas.value) });
      return { k, fila: { cliente_id: f.cliente.value || null, vehiculo_id: f.vehiculo.value || null, moneda: f.moneda.value, precio: k.precio, descuento: k.descuento, toma_descripcion: k.toma ? f.toma_desc.value.trim() : null, toma_valor: k.toma, anticipo: k.anticipo, saldo: k.saldo,
        plan: k.financiacion || {}, vence: f.vence.value, notas: f.notas.value.trim() || null } };
    }
    function actualizar() {
      actual = datos(); const { k } = actual, m = v => L.fmtMonto(v, f.moneda.value);
      const fila = (t, v, fuerte) => h('div', { class: 'ops-row', style: 'justify-content:space-between;padding:3px 0' + (fuerte ? ';font-weight:700;font-size:17px' : '') }, h('span', {}, t), h('span', {}, v));
      resumen.replaceChildren(...[h('h3', { style: 'margin:0 0 6px' }, 'Resumen'),
        k.precio ? fila('Precio', m(k.precio)) : null, k.descuento ? fila('Descuento', '− ' + m(k.descuento)) : null, k.toma ? fila('Toma', '− ' + m(k.toma)) : null, k.anticipo ? fila('Anticipo', '− ' + m(k.anticipo)) : null,
        k.precio ? (k.a_favor ? fila('A favor del cliente', m(k.a_favor), true) : fila(k.toma || k.anticipo ? 'Saldo' : 'Total', m(k.saldo), true)) : h('p', { class: 'ops-muted', style: 'margin:0' }, 'Elegí el vehículo y el precio.'),
        k.financiacion ? fila(k.financiacion.cuotas + ' cuotas de', L.fmtMonto(k.financiacion.cuota, 'ARS')) : null,
        ...k.errores.filter(e => k.precio || e !== 'Falta el precio').map(e => h('div', { class: 'ops-banner', style: 'margin-top:6px' }, e))].filter(Boolean));
    }
    const listo = () => {
      const { k, fila } = actual || datos();
      if (!fila.cliente_id) throw new Error('Elegí el cliente.');
      if (!fila.vehiculo_id) throw new Error('Elegí el vehículo.');
      if (k.errores.length) throw new Error(k.errores[0]);
      if (!fila.vence || fila.vence < L.hoyAR()) throw new Error('Revisá la fecha de validez.');
      if (k.descuento && !confirm('Vas a ofrecer un descuento de ' + L.fmtMonto(k.descuento, fila.moneda) + '. ¿Confirmás?')) return null;
      return fila;
    };
    async function guardar(fila, estado) {
      const data = await Ops.q(db.from('presupuestos').insert(Object.assign({}, fila, { estado })).select('*').maybeSingle());
      Ops.datos.presupuestos = [data].concat(Ops.datos.presupuestos || []);
      return data;
    }
    const enviar = btn('💬 Guardar y enviar por WhatsApp', 'primary', async () => {
      let fila; try { fila = listo(); } catch (e) { return Ops.toast(e.message, 'error'); } if (!fila) return;
      const c = Ops.cliente(fila.cliente_id); if (!Ops.tel(c)) return Ops.toast('El cliente no tiene teléfono cargado: guardalo y descargá el PDF.', 'error');
      const tmp = Object.assign({ created_at: new Date().toISOString() }, fila);
      const ventana = window.open(Ops.waLink(Ops.tel(c), textoWa(tmp)), '_blank', 'noopener'); // en el mismo toque, para que el navegador no lo bloquee
      try { await guardar(fila, 'Enviado'); d.close(); Ops.toast(ventana ? 'Presupuesto guardado. Revisalo y tocá Enviar en WhatsApp.' : 'Presupuesto guardado.'); if (section === 'ops:presupuestos') render(); }
      catch (e) { Ops.err(e); }
    });
    const soloGuardar = btn('Guardar sin enviar', '', async () => {
      let fila; try { fila = listo(); } catch (e) { return Ops.toast(e.message, 'error'); } if (!fila) return;
      try { const p = await guardar(fila, 'Borrador'); d.close(); Ops.toast('Presupuesto guardado'); Sec.abrir(p.id); } catch (e) { Ops.err(e); }
    });
    const ver = btn('📄 Vista previa / PDF', 'ghost', () => { const { fila, k } = actual || datos(); if (!fila.vehiculo_id || !k.precio) return Ops.toast('Elegí vehículo y precio.', 'error'); Ops.vistaPreviaDocumento(documento(Object.assign({ created_at: new Date().toISOString() }, fila)), 'Presupuesto'); });
    const campo = (t, i, ayuda) => h('label', { class: 'ops-field' }, t, i, ayuda ? h('small', { class: 'ops-muted', style: 'font-size:12px' }, ayuda) : null);
    d.append(h('div', { class: 'ops-sheet-head' }, h('h2', {}, 'Nuevo presupuesto'), x), h('div', { class: 'ops-sheet-body' }, h('div', { class: 'ops-form' },
      campo('Cliente', f.cliente), campo('Vehículo', f.vehiculo), campo('Precio', f.precio, 'Se propone el precio público.'), campo('Moneda', f.moneda),
      campo('Descuento', f.descuento, admin ? 'Solo lo ves y aplicás vos (administrador).' : null),
      campo('Permuta del cliente', f.toma, 'Las tasaciones se cargan en el Tasador de permutas.'), campo('Usado que entrega', f.toma_desc), campo('Valor de toma', f.toma_valor, 'Se propone la oferta inicial de la tasación, nunca el tope.'),
      campo('Anticipo en efectivo', f.anticipo), campo('Financiación', f.plan, planes().length ? null : 'Cargá planes en Web y publicaciones → Simulador de cuotas.'), campo('Cuotas', f.cuotas),
      campo('Válido hasta', f.vence), h('label', { class: 'ops-field full' }, 'Notas para el cliente', f.notas)),
      resumen, h('div', { class: 'ops-row', style: 'margin-top:10px' }, enviar, soloGuardar, ver),
      h('p', { class: 'ops-muted', style: 'font-size:12px' }, 'WhatsApp se abre con el mensaje armado: lo revisás y lo enviás vos. Nunca se muestran costo ni tope de toma.')));
    document.body.append(d); d.onclose = () => d.remove(); d.showModal();
    if (cliente_id) cargarPermutas(); if (vehiculo_id) cargarAuto(); actualizar();
  };

  // ───────── sección ─────────
  let filtro = 'abiertos';
  const Sec = Ops.secciones.presupuestos = {
    abrir(id) {
      const p = (Ops.datos.presupuestos || []).find(z => z.id === id); if (!p) return Ops.irA('ops:presupuestos');
      const c = Ops.cliente(p.cliente_id), v = Ops.vehiculo(p.vehiculo_id), k = calculoDe(p);
      const d = h('dialog', { class: 'ops-sheet' }), x = h('button', { class: 'ops-x', type: 'button' }, '×'); x.onclick = () => d.close();
      const cambiar = async (estado, extra) => { try { const data = await Ops.q(db.from('presupuestos').update(Object.assign({ estado }, extra || {})).eq('id', p.id).select('*').maybeSingle()); Object.assign(p, data); d.close(); Ops.toast('Presupuesto ' + estado.toLowerCase()); render(); } catch (e) { Ops.err(e); } };
      const acciones = h('div', { class: 'ops-row' },
        c && Ops.tel(c) ? (() => { const a = h('a', { class: 'ops-btn primary', href: Ops.waLink(Ops.tel(c), textoWa(p)), target: '_blank', rel: 'noopener' }, p.estado === 'Borrador' ? '💬 Enviar por WhatsApp' : '💬 Reenviar'); a.addEventListener('click', () => { if (p.estado === 'Borrador') cambiar('Enviado'); }); return a; })() : null,
        btn('📄 PDF', 'ghost', () => Ops.vistaPreviaDocumento(documento(p), 'Presupuesto')),
        ['Borrador', 'Enviado', 'Vencido'].includes(p.estado) ? btn('✔ Aceptado', '', () => { if (confirm('¿El cliente aceptó el presupuesto? Después registrá la venta o la seña.')) cambiar('Aceptado'); }) : null,
        ['Borrador', 'Enviado', 'Vencido'].includes(p.estado) ? btn('✕ Rechazado', 'ghost', () => cambiar('Rechazado')) : null,
        p.estado === 'Aceptado' && typeof openForm === 'function' ? btn('Registrar venta', '', () => { d.close(); section = 'ventas'; render(); openForm({ cliente: p.cliente_id, vehiculo: p.vehiculo_id, costo: v && v.costo, importe: k.final, moneda: p.moneda }); editing = null; }) : null,
        btn('Duplicar con precio actual', 'ghost', () => { d.close(); Ops.nuevoPresupuesto({ vehiculo_id: p.vehiculo_id, cliente_id: p.cliente_id }); }));
      d.append(h('div', { class: 'ops-sheet-head' }, h('h2', {}, 'Presupuesto · ' + (c ? c.nombre : 'Cliente')), x), h('div', { class: 'ops-sheet-body' },
        h('div', { class: 'ops-row', style: 'gap:8px;align-items:center' }, h('span', { class: 'ops-state ' + (ESTADOS[p.estado] || 'off') }, p.estado), h('span', { class: 'ops-muted' }, 'creado ' + fechaAR(String(p.created_at).slice(0, 10)) + ' por ' + Ops.nombreUsuario(p.created_by) + ' · válido hasta ' + fechaAR(p.vence))),
        h('pre', { class: 'ops-card', style: 'white-space:pre-wrap;font:inherit;margin:10px 0' }, textoWa(p)), acciones));
      document.body.append(d); d.onclose = () => d.remove(); d.showModal();
    },
    render(root) {
      const hoy = L.hoyAR(), todos = (Ops.datos.presupuestos || []).slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      const estadoVisible = p => (p.estado === 'Enviado' && p.vence < hoy ? 'Vencido' : p.estado);
      const lista = todos.filter(p => filtro === 'todos' || (filtro === 'abiertos' ? ['Borrador', 'Enviado'].includes(estadoVisible(p)) : estadoVisible(p) === filtro));
      const cuenta = e => todos.filter(p => estadoVisible(p) === e).length;
      const FILTROS = [['abiertos', 'Abiertos (' + (cuenta('Borrador') + cuenta('Enviado')) + ')'], ['Aceptado', 'Aceptados (' + cuenta('Aceptado') + ')'], ['Rechazado', 'Rechazados'], ['Vencido', 'Vencidos'], ['todos', 'Todos']];
      const selector = h('div', { class: 'ops-row' }, FILTROS.map(([k, t]) => btn(t, 'sm ' + (k === filtro ? 'primary' : 'ghost'), () => { filtro = k; render(); })));
      const enviados = todos.filter(p => p.estado !== 'Borrador'), aceptados = enviados.filter(p => p.estado === 'Aceptado').length;
      const filas = lista.map(p => {
        const c = Ops.cliente(p.cliente_id), v = Ops.vehiculo(p.vehiculo_id), k = calculoDe(p), e = estadoVisible(p);
        const dias = Math.round((new Date(p.vence) - new Date(hoy)) / 864e5);
        const tr = h('tr', { style: 'cursor:pointer' }, h('td', {}, h('strong', {}, c ? c.nombre : '—'), h('div', { class: 'ops-muted', style: 'font-size:12px' }, autoDe(v))),
          h('td', {}, L.fmtMonto(k.final, p.moneda), k.toma || k.anticipo ? h('div', { class: 'ops-muted', style: 'font-size:12px' }, 'saldo ' + L.fmtMonto(k.saldo, p.moneda)) : null),
          h('td', {}, h('span', { class: 'ops-state ' + (ESTADOS[e] || 'off') }, e), ['Borrador', 'Enviado'].includes(e) ? h('div', { class: 'ops-muted', style: 'font-size:12px' }, dias === 0 ? 'vence hoy' : 'vence en ' + dias + (dias === 1 ? ' día' : ' días')) : null));
        tr.onclick = () => Sec.abrir(p.id); return tr;
      });
      root.append(h('div', { class: 'ops-page' },
        h('div', { class: 'ops-page-head' }, h('div', { class: 'grow' }, h('h2', {}, 'Presupuestos'), h('p', {}, 'Armá el presupuesto con permuta y cuotas, mandalo por WhatsApp y el CRM te avisa cuándo hacer seguimiento.')), btn('+ Nuevo presupuesto', 'primary', () => Ops.nuevoPresupuesto())),
        enviados.length ? h('div', { class: 'ops-kpis' }, h('div', { class: 'ops-kpi' }, h('span', {}, 'Enviados'), h('b', {}, enviados.length)), h('div', { class: 'ops-kpi' }, h('span', {}, 'Aceptados'), h('b', {}, aceptados)), h('div', { class: 'ops-kpi' }, h('span', {}, 'Cierre'), h('b', {}, Math.round(aceptados / enviados.length * 100) + '%'))) : null,
        selector,
        h('div', { class: 'ops-card ops-scroll' }, filas.length ? h('table', { class: 'ops-table' }, h('thead', {}, h('tr', {}, ['Cliente', 'Total', 'Estado'].map(t => h('th', {}, t)))), h('tbody', {}, filas)) : h('div', { class: 'ops-empty' }, todos.length ? 'No hay presupuestos en este filtro.' : 'Todavía no hay presupuestos. Tocá "+ Nuevo presupuesto" o abrí un auto en Web y publicaciones.'))));
    },
  };
})();
