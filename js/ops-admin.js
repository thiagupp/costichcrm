/* CostichCRM · Administración: Gastos, Finanzas, Comisiones, Consignaciones y Expedientes.
   Completa los módulos del menú que estaban "próximamente". Tablas: supabase/migrations/20261210120000_administracion.sql.
   Montos en ARS y USD siempre por separado: no se convierte entre monedas. */
(function () {
  'use strict';
  const Ops = window.Ops, L = Ops.L, h = Ops.h;
  const SECC = { finanzas: '🏦 Finanzas', gastos: '💸 Gastos', comisiones: '💵 Comisiones', consignaciones: '🤝 Consignaciones', expedientes: '📁 Expedientes' };
  const TABLAS = ['gastos', 'comisiones', 'consignaciones', 'expedientes'];
  const A = Ops.admin = { gastos: [], comisiones: [], consignaciones: [], expedientes: [], cargado: false, falta: false };
  const CATEGORIAS = ['Preparación del vehículo', 'Taller y repuestos', 'Lavado y detailing', 'Gestoría y trámites', 'Traslados y combustible', 'Publicidad',
    'Sueldos y honorarios', 'Alquiler', 'Servicios', 'Impuestos y tasas', 'Comisiones bancarias', 'Otros'];
  const MEDIOS = ['Efectivo', 'Transferencia', 'Tarjeta', 'Cheque', 'Otro'];
  const TRAMITES = {
    'Transferencia': ['Formulario 08 firmado y certificado', 'Informe de dominio', 'Verificación policial', 'Libre deuda de patentes', 'Libre deuda de infracciones', 'Turno en el registro', 'Título y cédula nuevos', 'Documentación entregada al cliente'],
    'Inscripción 0km': ['Factura y certificado de fabricación', 'Formulario 01', 'Pago de aranceles', 'Placas', 'Título y cédula', 'Documentación entregada al cliente'],
    'Informe de dominio': ['Pedido', 'Recibido y revisado'],
    'Verificación policial': ['Turno', 'Verificación realizada', 'Constancia archivada'],
    'VTV': ['Turno', 'Revisión aprobada'],
    'Cédula / título': ['Trámite iniciado', 'Documentación recibida'],
    'Prenda': ['Documentación del cliente', 'Aprobación', 'Inscripción de la prenda'],
    'Baja': ['Formulario 04', 'Placas entregadas', 'Constancia de baja'],
    'Otro': []
  };
  const ESTADOS_EXP = ['Pendiente', 'En trámite', 'Observado', 'Listo'];

  // ───────── utilidades ─────────
  const btn = (t, c, f) => { const b = h('button', { class: 'ops-btn ' + (c || ''), type: 'button' }, t); b.onclick = f; return b; };
  const num = x => (x === '' || x === null || x === undefined || isNaN(Number(x)) ? 0 : Number(x));
  const mon = m => (m === 'USD' ? 'USD' : 'ARS');
  const fmt = (v, m) => { const n = num(v), base = x => (typeof stockMoney === 'function' ? stockMoney(x, mon(m)) : Ops.fmt(x, mon(m))); return n < 0 ? '− ' + base(-n) : base(n); };
  const suma = (filas, valor, moneda) => { const r = { ARS: 0, USD: 0 }; for (const f of filas) r[mon(moneda(f))] += num(valor(f)); return r; };
  const montos = (o, vacio) => { const p = ['ARS', 'USD'].filter(m => Math.round(o[m] || 0) !== 0).map(m => fmt(o[m], m)); return p.length ? p.join(' · ') : (vacio || fmt(0, 'ARS')); };
  const mesDe = f => String(f || '').slice(0, 7);
  const mesActual = () => L.hoyAR().slice(0, 7);
  const nombreMes = m => { if (!m) return ''; const [a, n] = m.split('-').map(Number); return new Date(a, n - 1, 15).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }); };
  const fechaCorta = f => (f ? String(f).slice(0, 10).split('-').reverse().join('/') : '—');
  const vehiculoTxt = id => { const v = id && Ops.vehiculo(id); return v ? L.describirVehiculo(v) + (v.patente ? ' · ' + v.patente : '') : (id ? 'Unidad eliminada' : '—'); };
  const clienteTxt = id => { const c = id && Ops.cliente(id); return c ? c.nombre : '—'; };
  const ventasValidas = () => state.ventas.filter(v => v.estado !== 'Cancelada');
  const kpi = (t, v, sub) => h('div', { class: 'ops-kpi' }, h('span', {}, t), h('b', {}, v), sub ? h('div', { class: 'ops-muted', style: 'font-size:12px;margin-top:4px' }, sub) : null);
  const pagina = (titulo, texto, ...acciones) => h('div', { class: 'ops-page-head' }, h('div', { style: 'flex:1;min-width:220px' }, h('h2', {}, titulo), texto ? h('p', {}, texto) : null), ...acciones);
  const selectorMes = (valor, cambio) => { const i = h('input', { type: 'month', class: 'ops-input', value: valor, style: 'width:auto' }); i.onchange = () => cambio(i.value || mesActual()); return i; };
  const tabla = (cols, filas, vacio) => h('div', { class: 'ops-card ops-scroll' }, h('table', { class: 'ops-table' }, h('thead', {}, h('tr', {}, cols.map(c => h('th', {}, c)))),
    h('tbody', {}, filas.length ? filas : h('tr', {}, h('td', { colspan: cols.length, class: 'ops-empty' }, vacio || 'Sin registros.')))));
  const estadoTag = (txt, tipo) => h('span', { class: 'ops-state ' + (tipo || '') }, txt);
  const dias = f => (f ? Math.round((new Date(f + 'T12:00:00') - new Date(L.hoyAR() + 'T12:00:00')) / 86400000) : null);
  const vencimiento = f => { const d = dias(f); if (d === null) return null; return d < 0 ? estadoTag('Vencido hace ' + -d + ' d', 'bad') : d <= 7 ? estadoTag(d === 0 ? 'Vence hoy' : 'Vence en ' + d + ' d', 'warn') : h('span', { class: 'ops-muted', style: 'font-size:12px' }, 'Vence ' + fechaCorta(f)); };
  const vendedores = () => (window.teamProfiles || []).map(p => [p.id, p.nombre || 'Equipo']);
  const csv = (nombre, filas) => { const t = filas.map(r => r.map(x => '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"').join(';')).join('\r\n'); const a = h('a', { href: URL.createObjectURL(new Blob(['﻿' + t], { type: 'text/csv' })), download: nombre }); document.body.append(a); a.click(); a.remove(); };

  async function cargar() {
    if (!Ops.disponible || !Ops.usuario()) return;
    const res = await Promise.all(TABLAS.map(t => db.from(t).select('*').order('created_at', { ascending: false }).limit(5000)));
    A.falta = false;
    TABLAS.forEach((t, i) => { if (res[i].error) { console.warn('CostichCRM admin', t, res[i].error); if (/does not exist|schema cache|relation/i.test(res[i].error.message || '')) A.falta = true; } else A[t] = res[i].data || []; });
    A.cargado = true;
  }
  async function refrescar() { try { await cargar(); } catch (e) { Ops.err(e); } render(); }

  // Formulario genérico en hoja (dialog). campos: [clave, etiqueta, tipo, opciones, ayuda]
  function hoja(titulo, campos, valores, guardar, extras) {
    const d = h('dialog', { class: 'ops-sheet' }), x = h('button', { class: 'ops-x', type: 'button' }, '×'); x.onclick = () => d.close();
    const inputs = {};
    const opcionesDe = (tipo, op) => tipo === 'vehiculo' ? [['', '—']].concat(state.vehiculos.map(v => [v.id, L.describirVehiculo(v) + (v.patente ? ' · ' + v.patente : '') + (v.estado !== 'Disponible' ? ' (' + v.estado + ')' : '')]))
      : tipo === 'cliente' ? [['', '—']].concat(state.clientes.map(c => [c.id, c.nombre || 'Cliente'])).sort((a, b) => (a[0] === '' ? -1 : b[0] === '' ? 1 : a[1].localeCompare(b[1])))
      : tipo === 'vendedor' ? [['', '—']].concat(vendedores())
      : (op || []).map(o => (Array.isArray(o) ? o : [o, o]));
    const campo = ([k, label, tipo, op, ayuda]) => {
      let c;
      const val = valores[k] == null ? '' : valores[k];
      if (['select', 'vehiculo', 'cliente', 'vendedor'].includes(tipo)) { c = h('select', {}, opcionesDe(tipo, op).map(([v, t]) => h('option', { value: v }, t))); c.value = val; }
      else if (tipo === 'textarea') c = h('textarea', { rows: 3 }, val);
      else if (tipo === 'file') c = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp' });
      else c = h('input', { type: tipo || 'text', value: val, step: tipo === 'number' ? 'any' : null, inputmode: tipo === 'number' ? 'decimal' : null });
      inputs[k] = c;
      return h('label', { class: 'ops-field' + (tipo === 'textarea' ? ' full' : '') }, label, c, ayuda ? h('small', { class: 'ops-muted', style: 'font-size:12px' }, ayuda) : null);
    };
    const leer = () => { const o = {}; for (const [k, , tipo] of campos) { if (tipo === 'file') continue; const v = inputs[k].value; o[k] = tipo === 'number' ? (v === '' ? null : Number(String(v).replace(',', '.'))) : (v === '' ? null : v); } return o; };
    const ok = btn('Guardar', 'primary', async () => {
      ok.disabled = true;
      try { const archivo = Object.entries(inputs).find(([, c]) => c.type === 'file' && c.files && c.files[0]); await guardar(leer(), archivo ? archivo[1].files[0] : null, inputs); d.close(); }
      catch (e) { ok.disabled = false; Ops.err(e); }
    });
    d.append(h('div', { class: 'ops-sheet-head' }, h('h2', {}, titulo), x),
      h('div', { class: 'ops-sheet-body' }, h('div', { class: 'ops-form' }, campos.map(campo)), extras ? extras(inputs) : null, h('div', { class: 'ops-row' }, ok, btn('Cancelar', 'ghost', () => d.close()))));
    document.body.append(d); d.onclose = () => d.remove(); d.showModal();
    return { d, inputs };
  }
  const guardarFila = async (tabla, fila, id) => { if (id) return Ops.q(db.from(tabla).update(fila).eq('id', id).select('id').maybeSingle()); return Ops.q(db.from(tabla).insert(fila).select('id').maybeSingle()); };
  const borrarFila = async (tabla, id, pregunta) => { if (!confirm(pregunta + '\nNo se puede deshacer.')) return false; await Ops.q(db.from(tabla).delete().eq('id', id).select('id').maybeSingle()); return true; };

  // ───────── menú: los módulos "próximamente" pasan a ser secciones reales ─────────
  for (const id of Object.keys(SECC)) if (!sections.includes(id)) sections.push(id);
  const renderPrev = render;
  render = function () {
    if (typeof section === 'string' && SECC[section]) section = 'ops:' + section;
    renderPrev();
    const id = typeof section === 'string' && section.startsWith('ops:') ? section.slice(4) : null;
    if (id && SECC[id]) {
      document.getElementById('title').textContent = SECC[id].replace(/^\S+\s/, '');
      document.querySelectorAll('#nav button.nav').forEach(b => { if (b.textContent.trim() === SECC[id]) b.classList.add('active'); });
    }
  };
  const loadPrev = loadRemote;
  loadRemote = async function () {
    await loadPrev();
    try { await cargar(); if (A.cargado && !A.falta && Ops.generarAlertasOperativas) await Ops.generarAlertasOperativas(); } catch (e) { console.warn('CostichCRM admin', e); }
    render();
  };

  function avisoTablas(root) {
    if (!A.falta) return false;
    root.append(h('div', { class: 'ops-card' }, h('h3', {}, 'Falta activar este módulo en la base de datos'),
      h('p', { class: 'ops-muted' }, 'Hay que aplicar supabase/migrations/20261210120000_administracion.sql. El resto del CRM sigue funcionando igual.')));
    return true;
  }

  // Resúmenes que usa el Dashboard
  Ops.gastosMesTexto = () => (A.cargado && !A.falta ? montos(suma(A.gastos.filter(g => mesDe(g.fecha) === mesActual()), g => g.monto, g => g.moneda)) : '—');
  Ops.gastosMesSub = () => (A.cargado && !A.falta ? A.gastos.filter(g => mesDe(g.fecha) === mesActual()).length + ' gastos cargados' + (Ops.esAdmin() ? '' : ' por vos') : 'Ver Gastos');

  // ═════════ GASTOS ═════════
  let gMes = mesActual(), gCat = '';
  Ops.secciones.gastos = {
    render(root) {
      if (avisoTablas(root)) return;
      const delMes = A.gastos.filter(g => mesDe(g.fecha) === gMes);
      const lista = delMes.filter(g => !gCat || g.categoria === gCat).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
      const porCat = CATEGORIAS.map(c => [c, suma(delMes.filter(g => g.categoria === c), g => g.monto, g => g.moneda)]).filter(([, o]) => o.ARS || o.USD).sort((a, b) => (b[1].ARS + b[1].USD * 1000) - (a[1].ARS + a[1].USD * 1000));
      const maxARS = Math.max(1, ...porCat.map(([, o]) => o.ARS)), maxUSD = Math.max(1, ...porCat.map(([, o]) => o.USD));
      const anterior = (() => { const [a, m] = gMes.split('-').map(Number); const d = new Date(a, m - 2, 15); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); })();
      const fCat = h('select', { class: 'ops-input', style: 'width:auto' }, h('option', { value: '' }, 'Todas las categorías'), CATEGORIAS.map(c => h('option', { value: c }, c))); fCat.value = gCat; fCat.onchange = () => { gCat = fCat.value; render(); };
      const filas = lista.map(g => h('tr', {},
        h('td', {}, fechaCorta(g.fecha)),
        h('td', {}, h('strong', {}, g.concepto), g.proveedor ? h('div', { class: 'ops-muted', style: 'font-size:12px' }, g.proveedor) : null, g.comprobante_url ? h('a', { href: g.comprobante_url, target: '_blank', rel: 'noopener', style: 'font-size:12px' }, '🧾 comprobante') : null),
        h('td', {}, g.categoria), h('td', {}, g.vehiculo_id ? vehiculoTxt(g.vehiculo_id) : h('span', { class: 'ops-muted' }, 'General')),
        h('td', {}, g.medio_pago || '—'), h('td', { style: 'text-align:right;white-space:nowrap' }, h('strong', {}, fmt(g.monto, g.moneda))),
        h('td', { class: 'ops-muted', style: 'font-size:12px' }, Ops.nombreUsuario(g.created_by)),
        h('td', {}, btn('Editar', 'sm', () => editarGasto(g)))));
      root.append(h('div', { class: 'ops-page' },
        pagina('Gastos', 'Todo lo que sale de la agencia: preparación de unidades, gestoría, publicidad, sueldos, alquiler. Los gastos asociados a una unidad se descuentan de su rentabilidad en Finanzas.' + (Ops.esAdmin() ? '' : ' Ves solo los gastos que cargaste vos.'),
          selectorMes(gMes, m => { gMes = m; render(); }), btn('+ Nuevo gasto', 'primary', () => editarGasto(null))),
        h('div', { class: 'ops-kpis' }, kpi('Total ' + nombreMes(gMes), montos(suma(delMes, g => g.monto, g => g.moneda))),
          kpi('Mes anterior', montos(suma(A.gastos.filter(g => mesDe(g.fecha) === anterior), g => g.monto, g => g.moneda))),
          kpi('De unidades', montos(suma(delMes.filter(g => g.vehiculo_id), g => g.monto, g => g.moneda)), 'preparación, taller, trámites'),
          kpi('Cantidad', delMes.length, porCat[0] ? 'Mayor: ' + porCat[0][0] : '')),
        porCat.length ? h('div', { class: 'ops-card' }, h('h3', {}, 'Por categoría'), porCat.map(([c, o]) => h('div', { style: 'margin:8px 0' },
          h('div', { class: 'ops-row', style: 'justify-content:space-between;font-size:13.5px' }, h('span', {}, c), h('strong', {}, montos(o))),
          o.ARS ? h('div', { style: 'height:6px;border-radius:4px;background:linear-gradient(90deg,#e0303a,#7a0b12);width:' + Math.max(2, o.ARS / maxARS * 100) + '%' }) : null,
          o.USD ? h('div', { style: 'height:6px;margin-top:3px;border-radius:4px;background:linear-gradient(90deg,#3a8ee0,#123d7a);width:' + Math.max(2, o.USD / maxUSD * 100) + '%' }) : null))) : null,
        h('div', { class: 'ops-row' }, fCat, lista.length ? btn('Descargar planilla (CSV)', 'sm ghost', () => csv('gastos-' + gMes + '.csv', [['Fecha', 'Concepto', 'Categoría', 'Unidad', 'Proveedor', 'Medio de pago', 'Moneda', 'Monto', 'Cargado por']]
          .concat(lista.map(g => [g.fecha, g.concepto, g.categoria, g.vehiculo_id ? vehiculoTxt(g.vehiculo_id) : 'General', g.proveedor, g.medio_pago, g.moneda, String(g.monto).replace('.', ','), Ops.nombreUsuario(g.created_by)])))) : null),
        tabla(['Fecha', 'Concepto', 'Categoría', 'Unidad', 'Medio', 'Monto', 'Cargó', ''], filas, 'No hay gastos en ' + nombreMes(gMes) + '.')));
    }
  };
  function editarGasto(g) {
    const v = g || { fecha: L.hoyAR(), moneda: 'ARS', categoria: 'Preparación del vehículo', medio_pago: 'Transferencia' };
    hoja(g ? 'Editar gasto' : 'Nuevo gasto', [
      ['concepto', 'Concepto *', 'text', null, 'Ej.: Cambio de cubiertas, pauta de Instagram, alquiler de diciembre'],
      ['monto', 'Monto *', 'number'], ['moneda', 'Moneda', 'select', ['ARS', 'USD']],
      ['fecha', 'Fecha', 'date'], ['categoria', 'Categoría', 'select', CATEGORIAS],
      ['vehiculo_id', 'Unidad (si corresponde a un auto)', 'vehiculo'], ['medio_pago', 'Medio de pago', 'select', [['', '—']].concat(MEDIOS)],
      ['proveedor', 'Proveedor', 'text'], ['comprobante', g && g.comprobante_url ? 'Cambiar foto del comprobante' : 'Foto del comprobante (opcional)', 'file'],
      ['notas', 'Notas', 'textarea']
    ], v, async (o, archivo) => {
      if (!o.concepto || o.concepto.trim().length < 2) throw Error('Escribí el concepto del gasto.');
      if (!(o.monto > 0)) throw Error('El monto tiene que ser mayor a cero.');
      if (archivo) { if (archivo.size > 5242880) throw Error('La foto debe pesar menos de 5 MB.'); o.comprobante_url = await uploadVehiclePhoto(archivo); }
      o.fecha = o.fecha || L.hoyAR();
      await guardarFila('gastos', o, g && g.id);
      Ops.toast(g ? 'Gasto actualizado' : 'Gasto registrado'); gMes = mesDe(o.fecha); await refrescar();
    }, () => (g && Ops.esAdmin() ? h('div', { class: 'ops-row' }, btn('Eliminar gasto', 'sm ghost', async () => { try { if (await borrarFila('gastos', g.id, '¿Eliminar el gasto "' + g.concepto + '"?')) { document.querySelector('dialog[open]')?.close(); await refrescar(); } } catch (e) { Ops.err(e); } })) : null));
  }

  // ═════════ FINANZAS ═════════
  let fMes = mesActual();
  function resumenMes(m) {
    const ventas = ventasValidas().filter(v => mesDe(v.fecha) === m);
    const ids = new Set(ventas.map(v => v.id));
    const fact = suma(ventas, v => v.importe, v => v.moneda), costo = suma(ventas, v => v.costo, v => v.moneda);
    const bruta = { ARS: fact.ARS - costo.ARS, USD: fact.USD - costo.USD };
    const gastos = suma(A.gastos.filter(g => mesDe(g.fecha) === m), g => g.monto, g => g.moneda);
    const comis = suma(A.comisiones.filter(c => ids.has(c.venta_id) && c.estado !== 'Anulada'), c => c.monto, c => c.moneda);
    return { ventas, fact, costo, bruta, gastos, comis, neto: { ARS: bruta.ARS - gastos.ARS - comis.ARS, USD: bruta.USD - gastos.USD - comis.USD } };
  }
  Ops.netoMesTexto = () => (Ops.esAdmin() && A.cargado && !A.falta ? montos(resumenMes(mesActual()).neto) : null);
  Ops.secciones.finanzas = {
    render(root) {
      if (avisoTablas(root)) return;
      if (!Ops.esAdmin()) { root.append(h('div', { class: 'ops-card' }, h('h3', {}, 'Solo para administradores'), h('p', { class: 'ops-muted' }, 'Finanzas muestra resultados de toda la agencia. Pedile acceso al dueño si lo necesitás.'))); return; }
      const r = resumenMes(fMes);
      const stock = state.vehiculos.filter(v => ['Disponible', 'Reservado'].includes(v.estado));
      const propios = stock.filter(v => v.tipo_operacion !== 'Consignación' && !v.consignado);
      const capital = suma(propios, v => v.costo, v => v.moneda);
      const sinCosto = propios.filter(v => !num(v.costo)).length;
      const diasProm = stock.filter(v => v.fecha_ingreso).length ? Math.round(stock.filter(v => v.fecha_ingreso).reduce((s, v) => s + daysStock(v.fecha_ingreso), 0) / stock.filter(v => v.fecha_ingreso).length) : null;
      const pendCom = suma(A.comisiones.filter(c => c.estado === 'Pendiente'), c => c.monto, c => c.moneda);
      const senias = suma(ventasValidas().filter(v => num(v.senia) && v.estado !== 'Entregada' && mesDe(v.fecha) >= mesDe(L.sumarDias(L.hoyAR(), -90))), v => v.senia, v => v.moneda);
      const meses = []; { const [a, m] = fMes.split('-').map(Number); for (let i = 5; i >= 0; i--) { const d = new Date(a, m - 1 - i, 15); meses.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')); } }
      const linea = (t, o, fuerte, signo) => h('tr', {}, h('td', {}, fuerte ? h('strong', {}, t) : t), ...['ARS', 'USD'].map(mn => h('td', { style: 'text-align:right;white-space:nowrap' + (fuerte ? ';font-weight:700' : '') + (fuerte && o[mn] < 0 ? ';color:#ff6b74' : '') }, (signo && o[mn] ? '− ' : '') + fmt(o[mn], mn))));
      const unidades = r.ventas.map(v => {
        const gu = suma(A.gastos.filter(g => g.vehiculo_id && g.vehiculo_id === v.vehiculo), g => g.monto, g => g.moneda)[mon(v.moneda)];
        const cu = suma(A.comisiones.filter(c => c.venta_id === v.id && c.estado !== 'Anulada'), c => c.monto, c => c.moneda)[mon(v.moneda)];
        const neto = num(v.importe) - num(v.costo) - gu - cu;
        return h('tr', {}, h('td', {}, vehiculoTxt(v.vehiculo), h('div', { class: 'ops-muted', style: 'font-size:12px' }, fechaCorta(v.fecha) + ' · ' + clienteTxt(v.cliente))),
          ...[v.importe, v.costo, gu, cu].map(x => h('td', { style: 'text-align:right;white-space:nowrap' }, fmt(num(x), v.moneda))),
          h('td', { style: 'text-align:right;white-space:nowrap;font-weight:700' + (neto < 0 ? ';color:#ff6b74' : '') }, fmt(neto, v.moneda)),
          h('td', { style: 'text-align:right' }, num(v.importe) ? Math.round(neto / num(v.importe) * 1000) / 10 + '%' : '—'));
      });
      root.append(h('div', { class: 'ops-page' },
        pagina('Finanzas', 'Resultado de la agencia con lo cargado en Ventas, Gastos y Comisiones. Pesos y dólares por separado, sin convertir.', selectorMes(fMes, m => { fMes = m; render(); })),
        h('div', { class: 'ops-kpis' }, kpi('Resultado neto · ' + nombreMes(fMes), montos(r.neto)), kpi('Ventas del mes', r.ventas.length, montos(r.fact) + ' facturado'),
          kpi('Capital en stock', montos(capital), propios.length + ' unidades propias' + (sinCosto ? ' · ' + sinCosto + ' sin costo cargado' : '')),
          kpi('Comisiones a pagar', montos(pendCom, '—')), kpi('Días promedio en stock', diasProm == null ? '—' : diasProm, stock.length + ' unidades en venta'),
          kpi('Señas de ventas sin entregar', montos(senias, '—'), 'últimos 90 días')),
        h('div', { class: 'ops-card ops-scroll' }, h('h3', {}, 'Estado de resultados · ' + nombreMes(fMes)), h('table', { class: 'ops-table' },
          h('thead', {}, h('tr', {}, h('th', {}, 'Concepto'), h('th', { style: 'text-align:right' }, 'Pesos'), h('th', { style: 'text-align:right' }, 'Dólares'))),
          h('tbody', {}, linea('Facturación (' + r.ventas.length + ' ventas)', r.fact), linea('Costo de las unidades vendidas', r.costo, false, true), linea('Ganancia bruta', r.bruta, true),
            linea('Gastos del mes', r.gastos, false, true), linea('Comisiones de esas ventas', r.comis, false, true), linea('Resultado neto', r.neto, true))),
          h('p', { class: 'ops-muted', style: 'font-size:12px' }, 'No incluye impuestos sobre la ganancia. Si una venta no tiene costo cargado, la ganancia queda sobrestimada: completalo en Ventas o en Stock.')),
        h('h3', { style: 'margin:6px 0 0' }, 'Últimos 6 meses'),
        tabla(['Mes', 'Ventas', 'Facturación', 'Ganancia bruta', 'Gastos', 'Comisiones', 'Neto'], meses.map(m => { const x = resumenMes(m); return h('tr', {}, h('td', {}, nombreMes(m)), h('td', {}, x.ventas.length), ...[x.fact, x.bruta, x.gastos, x.comis].map(o => h('td', { style: 'white-space:nowrap' }, montos(o, '—'))), h('td', { style: 'white-space:nowrap;font-weight:700' }, montos(x.neto, '—'))); })),
        h('h3', { style: 'margin:6px 0 0' }, 'Rentabilidad por unidad vendida · ' + nombreMes(fMes)),
        tabla(['Unidad', 'Precio', 'Costo', 'Gastos de la unidad', 'Comisión', 'Neto', 'Margen'], unidades, 'Sin ventas en ' + nombreMes(fMes) + '.')));
    }
  };

  // ═════════ COMISIONES ═════════
  const reglaComision = () => Object.assign({ base: 'ganancia', porcentaje: 10 }, (Ops.datos.parametros || {}).comisiones || {});
  function propuesta(v, regla) {
    const base = regla.base === 'precio' ? num(v.importe) : Math.max(0, num(v.importe) - num(v.costo));
    return Math.round(base * num(regla.porcentaje) / 100);
  }
  Ops.secciones.comisiones = {
    render(root) {
      if (avisoTablas(root)) return;
      const admin = Ops.esAdmin(), yo = (Ops.usuario() || {}).id, regla = reglaComision();
      const coms = A.comisiones.slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      const venta = id => state.ventas.find(v => v.id === id) || {};
      const sinComision = admin ? ventasValidas().filter(v => !A.comisiones.some(c => c.venta_id === v.id)).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).slice(0, 30) : [];
      const pagadoMes = suma(coms.filter(c => c.estado === 'Pagada' && mesDe(c.pagada_at) === mesActual()), c => c.monto, c => c.moneda);
      const porVendedor = {}; coms.filter(c => c.estado === 'Pendiente').forEach(c => { const k = c.vendedor_id; porVendedor[k] = porVendedor[k] || { ARS: 0, USD: 0 }; porVendedor[k][mon(c.moneda)] += num(c.monto); });
      const filas = coms.map(c => { const v = venta(c.venta_id); return h('tr', {},
        h('td', {}, fechaCorta(v.fecha)), h('td', {}, vehiculoTxt(v.vehiculo), h('div', { class: 'ops-muted', style: 'font-size:12px' }, clienteTxt(v.cliente))),
        h('td', {}, Ops.nombreUsuario(c.vendedor_id)), h('td', { class: 'ops-muted', style: 'font-size:12px' }, c.base === 'fijo' ? 'Monto fijo' : c.porcentaje + '% de la ' + (c.base === 'precio' ? 'venta' : 'ganancia')),
        h('td', { style: 'text-align:right;white-space:nowrap' }, h('strong', {}, fmt(c.monto, c.moneda))),
        h('td', {}, estadoTag(c.estado, c.estado === 'Pagada' ? 'ok' : c.estado === 'Anulada' ? 'off' : 'warn'), c.pagada_at ? h('div', { class: 'ops-muted', style: 'font-size:12px' }, fechaCorta(c.pagada_at)) : null),
        h('td', {}, admin ? h('div', { class: 'ops-row' }, c.estado === 'Pendiente' ? btn('Marcar pagada', 'sm primary', async () => {
          if (!confirm('¿Registrar como pagada la comisión de ' + Ops.nombreUsuario(c.vendedor_id) + ' por ' + fmt(c.monto, c.moneda) + '?\nSolo queda anotado en el CRM; el pago lo hacés vos.')) return;
          try { await guardarFila('comisiones', { estado: 'Pagada', pagada_at: L.hoyAR() }, c.id); Ops.toast('Comisión registrada como pagada'); await refrescar(); } catch (e) { Ops.err(e); } }) : null,
          btn('Editar', 'sm', () => editarComision(c, v))) : null)); });
      root.append(h('div', { class: 'ops-page' },
        pagina('Comisiones', admin ? 'Comisión de cada vendedor por venta. El CRM propone el monto con la regla de abajo; vos lo confirmás o lo cambiás.' : 'Tus comisiones por venta y su estado de pago.',
          admin ? btn('Regla: ' + (regla.base === 'precio' ? regla.porcentaje + '% del precio' : regla.porcentaje + '% de la ganancia'), 'sm ghost', editarRegla) : null),
        h('div', { class: 'ops-kpis' }, kpi('Pendiente de pago', montos(suma(coms.filter(c => c.estado === 'Pendiente'), c => c.monto, c => c.moneda), '—')),
          kpi('Pagado este mes', montos(pagadoMes, '—')), kpi('Comisiones registradas', coms.filter(c => c.estado !== 'Anulada').length),
          ...(admin ? Object.entries(porVendedor).map(([id, o]) => kpi('Debés a ' + Ops.nombreUsuario(id), montos(o))) : [])),
        sinComision.length ? h('div', { class: 'ops-card' }, h('h3', {}, 'Ventas sin comisión registrada'), sinComision.map(v => {
          const p = propuesta(v, regla);
          return h('div', { class: 'ops-row', style: 'align-items:center;border-top:1px solid #2c2c30;padding:8px 0' },
            h('div', { style: 'flex:1;min-width:200px' }, h('strong', {}, vehiculoTxt(v.vehiculo)), h('div', { class: 'ops-muted', style: 'font-size:12px' }, fechaCorta(v.fecha) + ' · ' + (v.vendedor_id ? Ops.nombreUsuario(v.vendedor_id) : 'sin vendedor asignado') + ' · venta ' + fmt(num(v.importe), v.moneda))),
            v.vendedor_id ? h('span', { class: 'ops-muted', style: 'font-size:13px' }, 'Sugerida: ' + fmt(p, v.moneda)) : null,
            btn(v.vendedor_id ? 'Registrar comisión' : 'Asignar vendedor y registrar', 'sm', () => editarComision(null, v)));
        })) : null,
        tabla(['Venta', 'Unidad', 'Vendedor', 'Cálculo', 'Monto', 'Estado', ''], filas, admin ? 'Todavía no registraste comisiones.' : 'No tenés comisiones registradas.')));
    }
  };
  function editarComision(c, v) {
    const regla = reglaComision();
    const val = c ? Object.assign({}, c) : { vendedor_id: v.vendedor_id || '', base: regla.base, porcentaje: regla.porcentaje, moneda: mon(v.moneda), monto: propuesta(v, regla), estado: 'Pendiente' };
    hoja((c ? 'Editar comisión · ' : 'Comisión · ') + vehiculoTxt(v.vehiculo), [
      ['vendedor_id', 'Vendedor *', 'vendedor'], ['base', 'Se calcula sobre', 'select', [['ganancia', 'Ganancia (precio − costo)'], ['precio', 'Precio de venta'], ['fijo', 'Monto fijo']]],
      ['porcentaje', 'Porcentaje', 'number'], ['monto', 'Monto *', 'number', null, 'Se recalcula al cambiar base o porcentaje; podés escribir otro.'], ['moneda', 'Moneda', 'select', ['ARS', 'USD']],
      ['estado', 'Estado', 'select', ['Pendiente', 'Pagada', 'Anulada']], ['pagada_at', 'Fecha de pago', 'date'], ['notas', 'Notas', 'textarea']
    ], val, async o => {
      if (!o.vendedor_id) throw Error('Elegí el vendedor.');
      if (o.monto == null || o.monto < 0) throw Error('Revisá el monto.');
      if (o.base === 'fijo') o.porcentaje = null;
      if (o.estado === 'Pagada' && !o.pagada_at) o.pagada_at = L.hoyAR();
      if (o.estado !== 'Pagada') o.pagada_at = null;
      if (!c) o.venta_id = v.id;
      await guardarFila('comisiones', o, c && c.id); Ops.toast('Comisión guardada'); await refrescar();
    }, inputs => {
      const recalcular = () => { if (inputs.base.value === 'fijo') return; inputs.monto.value = propuesta(v, { base: inputs.base.value, porcentaje: inputs.porcentaje.value }); };
      inputs.base.addEventListener('change', recalcular); inputs.porcentaje.addEventListener('input', recalcular);
      return h('p', { class: 'ops-muted', style: 'font-size:12px' }, 'Venta ' + fmt(num(v.importe), v.moneda) + ' · costo ' + (num(v.costo) ? fmt(num(v.costo), v.moneda) : 'sin cargar') + '. Registrar la comisión no hace ningún pago.');
    });
  }
  function editarRegla() {
    const r = reglaComision();
    hoja('Regla de comisión sugerida', [['base', 'Se calcula sobre', 'select', [['ganancia', 'Ganancia (precio − costo)'], ['precio', 'Precio de venta']]], ['porcentaje', 'Porcentaje', 'number']], r, async o => {
      if (o.porcentaje == null || o.porcentaje < 0 || o.porcentaje > 100) throw Error('El porcentaje va de 0 a 100.');
      await Ops.q(db.from('parametros').upsert({ clave: 'comisiones', valor: { base: o.base, porcentaje: o.porcentaje } }, { onConflict: 'clave' }).select('clave').maybeSingle());
      Ops.datos.parametros.comisiones = { base: o.base, porcentaje: o.porcentaje }; Ops.toast('Regla actualizada (solo cambia las sugerencias)'); render();
    });
  }

  // ═════════ CONSIGNACIONES ═════════
  const esConsignado = v => v && (v.consignado === true || v.tipo_operacion === 'Consignación');
  const comisionDe = (k, precio) => (k.comision_tipo === 'fijo' ? num(k.comision_valor) : Math.round(num(precio) * num(k.comision_valor) / 100));
  Ops.secciones.consignaciones = {
    render(root) {
      if (avisoTablas(root)) return;
      const activas = A.consignaciones.filter(k => k.estado === 'Activa');
      const sinAcuerdo = state.vehiculos.filter(v => esConsignado(v) && v.estado !== 'Vendido' && !activas.some(k => k.vehiculo_id === v.id));
      const historial = A.consignaciones.filter(k => k.estado !== 'Activa');
      const tarjeta = k => {
        const v = Ops.vehiculo(k.vehiculo_id) || {}, cli = k.propietario_id && Ops.cliente(k.propietario_id);
        const dueno = cli ? cli.nombre : k.propietario_nombre || 'Dueño sin cargar', tel = (cli && Ops.tel(cli)) || k.propietario_telefono;
        const venta = v.estado === 'Vendido' ? ventasValidas().find(x => x.vehiculo === v.id) : null;
        const precioRef = venta ? venta.importe : (v.precio || k.precio_pretendido);
        return h('div', { class: 'ops-card' },
          h('div', { class: 'ops-row', style: 'justify-content:space-between;align-items:flex-start' }, h('div', {}, h('h3', { style: 'margin:0' }, vehiculoTxt(k.vehiculo_id)), h('div', { class: 'ops-muted', style: 'font-size:13px' }, 'Dueño: ' + dueno + (tel ? ' · ' + tel : ''))),
            h('div', { class: 'ops-row' }, estadoTag(v.estado || '—', v.estado === 'Vendido' ? 'ok' : v.estado === 'Reservado' ? 'warn' : ''), vencimiento(k.vence))),
          h('div', { class: 'ops-kpis', style: 'margin-top:10px' }, kpi('Pretende recibir', k.precio_pretendido ? fmt(k.precio_pretendido, k.moneda) : '—'), kpi('Publicado', v.precio ? fmt(v.precio, v.moneda) : '—'),
            kpi('Comisión agencia', k.comision_tipo === 'fijo' ? fmt(num(k.comision_valor), k.moneda) : num(k.comision_valor) + '%', precioRef ? '≈ ' + fmt(comisionDe(k, precioRef), k.moneda) : ''),
            kpi('En consignación', (v.fecha_ingreso ? daysStock(v.fecha_ingreso) : daysStock(k.fecha_inicio)) + ' días')),
          k.notas ? h('p', { class: 'ops-muted', style: 'font-size:13px' }, k.notas) : null,
          h('div', { class: 'ops-row' }, btn('Editar acuerdo', 'sm', () => editarConsignacion(k)),
            tel ? h('a', { class: 'ops-btn sm', href: Ops.waLink(tel, 'Hola ' + dueno.split(' ')[0] + ', te escribo de Costich Automotores por tu ' + vehiculoTxt(k.vehiculo_id) + '.'), target: '_blank', rel: 'noopener' }, 'WhatsApp al dueño') : null,
            venta ? btn('Liquidar al dueño', 'sm primary', () => liquidar(k, venta)) : null,
            !venta ? btn('Devolver auto', 'sm ghost', async () => { if (!confirm('¿Marcar la consignación como devuelta al dueño?')) return; try { await guardarFila('consignaciones', { estado: 'Devuelta' }, k.id); await refrescar(); } catch (e) { Ops.err(e); } }) : null));
      };
      root.append(h('div', { class: 'ops-page' },
        pagina('Consignaciones', 'Autos de terceros que vendés por cuenta del dueño: lo que pretende recibir, la comisión de la agencia, vencimiento del acuerdo y liquidación al vender.', btn('+ Nueva consignación', 'primary', () => editarConsignacion(null))),
        h('div', { class: 'ops-kpis' }, kpi('Activas', activas.length), kpi('Valor publicado', montos(suma(activas.map(k => Ops.vehiculo(k.vehiculo_id) || {}), v => v.precio, v => v.moneda), '—')),
          kpi('Comisión esperada', montos(suma(activas, k => comisionDe(k, (Ops.vehiculo(k.vehiculo_id) || {}).precio || k.precio_pretendido), k => k.moneda), '—')),
          kpi('Por vencer o vencidas', activas.filter(k => k.vence && dias(k.vence) <= 7).length)),
        sinAcuerdo.length ? h('div', { class: 'ops-banner' }, h('strong', {}, sinAcuerdo.length + ' unidad(es) en consignación sin acuerdo cargado: '), sinAcuerdo.map(v => btn(L.describirVehiculo(v), 'sm', () => editarConsignacion(null, v.id)))) : null,
        activas.length ? activas.map(tarjeta) : h('div', { class: 'ops-card ops-empty' }, 'No hay consignaciones activas.'),
        historial.length ? h('h3', { style: 'margin:6px 0 0' }, 'Historial') : null,
        historial.length ? tabla(['Unidad', 'Dueño', 'Estado', 'Liquidado', ''], historial.map(k => h('tr', {}, h('td', {}, vehiculoTxt(k.vehiculo_id)), h('td', {}, k.propietario_id ? clienteTxt(k.propietario_id) : k.propietario_nombre || '—'),
          h('td', {}, estadoTag(k.estado, k.estado === 'Vendida' ? 'ok' : 'off')), h('td', {}, k.monto_liquidado ? fmt(k.monto_liquidado, k.moneda) + ' · ' + fechaCorta(k.liquidado_at) : '—'), h('td', {}, btn('Ver', 'sm', () => editarConsignacion(k)))))) : null));
    }
  };
  function editarConsignacion(k, vehiculoId) {
    const v0 = k || { vehiculo_id: vehiculoId || '', moneda: 'ARS', comision_tipo: 'porcentaje', comision_valor: 5, fecha_inicio: L.hoyAR(), vence: L.sumarDias(L.hoyAR(), 60), estado: 'Activa' };
    hoja(k ? 'Acuerdo de consignación' : 'Nueva consignación', [
      ['vehiculo_id', 'Unidad *', 'vehiculo', null, 'Si el auto todavía no está en Stock, cargalo primero ahí.'], ['propietario_id', 'Dueño (cliente)', 'cliente'],
      ['propietario_nombre', 'Dueño (si no es cliente)', 'text'], ['propietario_telefono', 'Teléfono del dueño', 'tel'],
      ['precio_pretendido', 'Pretende recibir', 'number'], ['moneda', 'Moneda', 'select', ['ARS', 'USD']],
      ['comision_tipo', 'Comisión de la agencia', 'select', [['porcentaje', 'Porcentaje del precio de venta'], ['fijo', 'Monto fijo']]], ['comision_valor', 'Valor de la comisión', 'number'],
      ['fecha_inicio', 'Inicio', 'date'], ['vence', 'Vence el acuerdo', 'date'], ['estado', 'Estado', 'select', ['Activa', 'Vendida', 'Devuelta', 'Vencida']], ['notas', 'Condiciones y notas', 'textarea']
    ], v0, async o => {
      if (!o.vehiculo_id) throw Error('Elegí la unidad.');
      if (!o.propietario_id && !o.propietario_nombre) throw Error('Indicá quién es el dueño.');
      if (o.estado === 'Activa' && A.consignaciones.some(x => x.estado === 'Activa' && x.vehiculo_id === o.vehiculo_id && (!k || x.id !== k.id))) throw Error('Esa unidad ya tiene una consignación activa.');
      await guardarFila('consignaciones', o, k && k.id);
      const v = Ops.vehiculo(o.vehiculo_id);
      if (v && !esConsignado(v)) { try { await Ops.q(db.from('vehiculos').update({ consignado: true, tipo_operacion: 'Consignación' }).eq('id', v.id).select('id').maybeSingle()); v.tipo_operacion = 'Consignación'; v.consignado = true; } catch (e) { console.warn('No se pudo marcar la unidad como consignada', e); } }
      Ops.toast('Consignación guardada'); await refrescar();
    });
  }
  function liquidar(k, venta) {
    const comision = comisionDe(k, venta.importe), aPagar = num(venta.importe) - comision;
    const gastosUnidad = suma(A.gastos.filter(g => g.vehiculo_id === k.vehiculo_id), g => g.monto, g => g.moneda)[mon(k.moneda)];
    hoja('Liquidación al dueño', [['monto_liquidado', 'Monto a pagarle al dueño', 'number', null, 'Venta ' + fmt(num(venta.importe), venta.moneda) + ' − comisión ' + fmt(comision, k.moneda) + (gastosUnidad ? '. Hay ' + fmt(gastosUnidad, k.moneda) + ' de gastos de la unidad: descontalos si así lo acordaron.' : '.')],
      ['liquidado_at', 'Fecha', 'date'], ['notas', 'Notas', 'textarea']], { monto_liquidado: aPagar, liquidado_at: L.hoyAR(), notas: k.notas }, async o => {
      if (!confirm('¿Registrar que se le liquidan ' + fmt(o.monto_liquidado, k.moneda) + ' al dueño y cerrar la consignación?\nSolo queda anotado; el pago lo hacés vos.')) throw Error('Liquidación cancelada.');
      await guardarFila('consignaciones', Object.assign(o, { estado: 'Vendida' }), k.id); Ops.toast('Consignación liquidada y cerrada'); await refrescar();
    });
  }

  // ═════════ EXPEDIENTES ═════════
  let eFiltro = 'abiertos';
  Ops.secciones.expedientes = {
    render(root) {
      if (avisoTablas(root)) return;
      const abiertos = A.expedientes.filter(x => x.estado !== 'Listo');
      const lista = (eFiltro === 'abiertos' ? abiertos : eFiltro === 'todos' ? A.expedientes : A.expedientes.filter(x => x.estado === eFiltro))
        .slice().sort((a, b) => (a.vence || '9999').localeCompare(b.vence || '9999'));
      const desde = L.sumarDias(L.hoyAR(), -120);
      const sinExp = ventasValidas().filter(v => v.fecha >= desde && !A.expedientes.some(x => x.venta_id === v.id && x.tipo === 'Transferencia'));
      const chips = h('div', { class: 'ops-row' }, [['abiertos', 'Abiertos (' + abiertos.length + ')'], ...ESTADOS_EXP.map(s => [s, s + ' (' + A.expedientes.filter(x => x.estado === s).length + ')']), ['todos', 'Todos']]
        .map(([k, t]) => btn(t, 'sm' + (eFiltro === k ? ' primary' : ' ghost'), () => { eFiltro = k; render(); })));
      const fila = x => { const ch = Array.isArray(x.checklist) ? x.checklist : [], hechos = ch.filter(i => i.ok).length;
        return h('tr', {}, h('td', {}, h('strong', {}, x.tipo), h('div', { class: 'ops-muted', style: 'font-size:12px' }, x.gestor ? 'Gestor: ' + x.gestor : '')),
          h('td', {}, vehiculoTxt(x.vehiculo_id), h('div', { class: 'ops-muted', style: 'font-size:12px' }, clienteTxt(x.cliente_id))),
          h('td', {}, estadoTag(x.estado, x.estado === 'Listo' ? 'ok' : x.estado === 'Observado' ? 'bad' : x.estado === 'En trámite' ? 'warn' : '')),
          h('td', {}, ch.length ? h('div', {}, hechos + '/' + ch.length, h('div', { style: 'height:5px;border-radius:3px;background:#2c2c30;margin-top:4px;width:90px' }, h('div', { style: 'height:5px;border-radius:3px;background:#3fbf7f;width:' + (hechos / ch.length * 100) + '%' }))) : '—'),
          h('td', {}, x.estado === 'Listo' ? h('span', { class: 'ops-muted', style: 'font-size:12px' }, 'Terminado') : vencimiento(x.vence) || '—'),
          h('td', {}, Ops.nombreUsuario(x.responsable_id)), h('td', {}, btn('Abrir', 'sm', () => editarExpediente(x)))); };
      root.append(h('div', { class: 'ops-page' },
        pagina('Expedientes', 'Papeles y trámites de cada unidad: transferencias, informes, verificación, VTV. Con lista de pasos, responsable y vencimiento.', btn('+ Nuevo expediente', 'primary', () => editarExpediente(null))),
        h('div', { class: 'ops-kpis' }, kpi('Abiertos', abiertos.length), kpi('Observados', A.expedientes.filter(x => x.estado === 'Observado').length),
          kpi('Vencidos', abiertos.filter(x => x.vence && dias(x.vence) < 0).length), kpi('Terminados este mes', A.expedientes.filter(x => x.estado === 'Listo' && mesDe(x.completado_at) === mesActual()).length)),
        sinExp.length ? h('div', { class: 'ops-card' }, h('h3', {}, 'Ventas sin transferencia iniciada'), sinExp.slice(0, 15).map(v => h('div', { class: 'ops-row', style: 'align-items:center;border-top:1px solid #2c2c30;padding:8px 0' },
          h('div', { style: 'flex:1' }, h('strong', {}, vehiculoTxt(v.vehiculo)), h('div', { class: 'ops-muted', style: 'font-size:12px' }, fechaCorta(v.fecha) + ' · ' + clienteTxt(v.cliente))),
          btn('Iniciar transferencia', 'sm', () => editarExpediente(null, { tipo: 'Transferencia', venta_id: v.id, vehiculo_id: v.vehiculo || null, cliente_id: v.cliente || null, responsable_id: v.vendedor_id || (Ops.usuario() || {}).id, vence: L.sumarDias(L.hoyAR(), 30) }))))) : null,
        chips, tabla(['Trámite', 'Unidad / cliente', 'Estado', 'Avance', 'Vencimiento', 'Responsable', ''], lista.map(fila), 'No hay expedientes en esta vista.')));
    }
  };
  function editarExpediente(x, previo) {
    const base = x || Object.assign({ tipo: 'Transferencia', estado: 'Pendiente', moneda: 'ARS', responsable_id: (Ops.usuario() || {}).id }, previo || {});
    let checklist = Array.isArray(base.checklist) && base.checklist.length ? base.checklist.map(i => Object.assign({}, i)) : (TRAMITES[base.tipo] || []).map(t => ({ t, ok: false }));
    const caja = h('div', { class: 'ops-card' });
    const dibujar = () => {
      caja.replaceChildren(h('h3', { style: 'margin-top:0' }, 'Pasos (' + checklist.filter(i => i.ok).length + '/' + checklist.length + ')'),
        ...checklist.map((i, n) => { const c = h('input', { type: 'checkbox' }); c.checked = !!i.ok; c.onchange = () => { i.ok = c.checked; dibujar(); };
          const quitar = h('button', { class: 'ops-btn sm ghost', type: 'button', title: 'Quitar paso' }, '×'); quitar.onclick = () => { checklist.splice(n, 1); dibujar(); };
          return h('div', { class: 'ops-row', style: 'align-items:center;gap:10px;padding:4px 0' }, h('label', { style: 'display:flex;gap:10px;align-items:center;flex:1;cursor:pointer' }, c, h('span', { style: i.ok ? 'text-decoration:line-through;opacity:.6' : '' }, i.t)), quitar); }),
        (() => { const nuevo = h('input', { class: 'ops-input', placeholder: 'Agregar paso…' }); const add = btn('Agregar', 'sm', () => { if (nuevo.value.trim()) { checklist.push({ t: nuevo.value.trim(), ok: false }); dibujar(); } }); nuevo.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); add.click(); } }; return h('div', { class: 'ops-row', style: 'margin-top:8px' }, nuevo, add); })());
    };
    hoja(x ? x.tipo + ' · ' + vehiculoTxt(x.vehiculo_id) : 'Nuevo expediente', [
      ['tipo', 'Trámite', 'select', Object.keys(TRAMITES)], ['estado', 'Estado', 'select', ESTADOS_EXP], ['vehiculo_id', 'Unidad', 'vehiculo'], ['cliente_id', 'Cliente', 'cliente'],
      ['responsable_id', 'Responsable', 'vendedor'], ['vence', 'Fecha límite', 'date'], ['gestor', 'Gestor / registro', 'text'],
      ['costo', 'Costo del trámite', 'number', null, 'Para que cuente en Finanzas, cargalo también en Gastos (categoría Gestoría).'], ['moneda', 'Moneda', 'select', ['ARS', 'USD']], ['notas', 'Notas', 'textarea']
    ], base, async o => {
      o.checklist = checklist;
      if (checklist.length && checklist.every(i => i.ok) && o.estado !== 'Listo' && confirm('Todos los pasos están hechos. ¿Marcar el expediente como Listo?')) o.estado = 'Listo';
      o.completado_at = o.estado === 'Listo' ? (x && x.completado_at) || new Date().toISOString() : null;
      if (!x && previo && previo.venta_id) o.venta_id = previo.venta_id;
      await guardarFila('expedientes', o, x && x.id); Ops.toast('Expediente guardado'); await refrescar();
    }, inputs => {
      inputs.tipo.addEventListener('change', () => { if (!checklist.some(i => i.ok) && confirm('¿Cargar los pasos típicos de ' + inputs.tipo.value + '?')) { checklist = (TRAMITES[inputs.tipo.value] || []).map(t => ({ t, ok: false })); dibujar(); } });
      dibujar();
      return h('div', {}, caja, x && Ops.esAdmin() ? h('div', { class: 'ops-row' }, btn('Eliminar expediente', 'sm ghost', async () => { try { if (await borrarFila('expedientes', x.id, '¿Eliminar este expediente?')) { document.querySelector('dialog[open]')?.close(); await refrescar(); } } catch (e) { Ops.err(e); } })) : null);
    });
  }

  // ═════════ Abrir desde una alerta ═════════
  Ops.secciones.consignaciones.abrir = id => { Ops.irA('ops:consignaciones'); const k = A.consignaciones.find(x => x.id === id); if (!k) return; const v = Ops.vehiculo(k.vehiculo_id); const venta = v && v.estado === 'Vendido' ? ventasValidas().find(x => x.vehiculo === v.id) : null; if (venta && k.estado === 'Activa') liquidar(k, venta); else editarConsignacion(k); };
  Ops.secciones.expedientes.abrir = id => { Ops.irA('ops:expedientes'); const x = A.expedientes.find(e => e.id === id); if (x) editarExpediente(x); };
  Ops.secciones.expedientes.iniciarTransferencia = ventaId => {
    Ops.irA('ops:expedientes');
    const v = state.ventas.find(x => x.id === ventaId); if (!v) return;
    const ya = A.expedientes.find(x => x.venta_id === v.id && x.tipo === 'Transferencia'); if (ya) return editarExpediente(ya);
    editarExpediente(null, { tipo: 'Transferencia', venta_id: v.id, vehiculo_id: v.vehiculo || null, cliente_id: v.cliente || null, responsable_id: v.vendedor_id || (Ops.usuario() || {}).id, vence: L.sumarDias(L.hoyAR(), 30) });
  };
  Ops.secciones.comisiones.abrir = () => Ops.irA('ops:comisiones');

  // ═════════ Configuración de avisos (en la sección Alertas, solo administrador) ═════════
  const AVISOS = [
    ['stock', 'dias_alerta', 'Auto sin venderse: avisar a los … días en stock', 60],
    ['reservas', 'avisar_dias_antes', 'Reserva: avisar … días antes de que venza', 2],
    ['consultas', 'horas_sin_atender', 'Consulta web sin atender: avisar a las … horas', 2],
    ['avisos', 'consignacion_dias', 'Consignación: avisar … días antes de que venza', 7],
    ['avisos', 'expediente_dias', 'Trámite: avisar … días antes de la fecha límite', 3],
    ['avisos', 'transferencia_dias', 'Venta sin transferencia iniciada: avisar a los … días', 7],
    ['avisos', 'comision_dias', 'Comisión sin pagar: avisar a los … días', 30],
    ['avisos', 'busqueda_dias', 'Cliente que busca un auto: cruzar con unidades que entraron hace … días', 15],
    ['presupuestos', 'seguimiento_dias', 'Presupuesto sin respuesta: avisar a los … días', 2],
    ['presupuestos', 'vigencia_dias', 'Presupuestos: validez de … días', 7],
    ['posventa', 'seguimiento_dias', 'Posventa: preguntar cómo le va a los … días de la compra (0 = no)', 30],
    ['posventa', 'service_meses', 'Service: recordar cada … meses desde la compra (0 = no)', 6],
    ['posventa', 'cumpleanios', 'Cumpleaños de clientes: …', true, 'si/no']
  ];
  const valorAviso = ([clave, campo, , def]) => { const v = ((Ops.datos.parametros || {})[clave] || {})[campo]; return v == null ? def : v; };
  const textoAviso = a => a[2].replace('…', a[4] === 'si/no' ? (valorAviso(a) ? 'avisar' : 'no avisar') : valorAviso(a));
  function configurarAvisos() {
    const campos = AVISOS.map((a, i) => a[4] === 'si/no' ? ['a' + i, a[2].replace(': …', ''), 'select', [['1', 'Avisar'], ['0', 'No avisar']]] : ['a' + i, a[2], 'number']);
    const valores = Object.fromEntries(AVISOS.map((a, i) => ['a' + i, a[4] === 'si/no' ? (valorAviso(a) ? '1' : '0') : valorAviso(a)]));
    hoja('Configurar avisos', campos, valores, async o => {
      const nuevos = {};
      AVISOS.forEach(([clave, campo, , , tipo], i) => {
        if (tipo === 'si/no') { nuevos[clave] = Object.assign({}, (Ops.datos.parametros || {})[clave] || {}, nuevos[clave] || {}, { [campo]: o['a' + i] === '1' }); return; }
        const n = o['a' + i];
        if (n == null || !(n >= 0) || n > 3650) throw Error('Revisá los valores: tienen que ser números entre 0 y 3650.');
        nuevos[clave] = Object.assign({}, (Ops.datos.parametros || {})[clave] || {}, nuevos[clave] || {}, { [campo]: Math.round(n) });
      });
      for (const [clave, valor] of Object.entries(nuevos)) await Ops.q(db.from('parametros').upsert({ clave, valor }, { onConflict: 'clave' }).select('clave').maybeSingle());
      Object.assign(Ops.datos.parametros, nuevos);
      // Si cambió un umbral que forma parte de la clave del aviso, el aviso anterior queda resuelto para no duplicarlo.
      const umbral = { stock_demorado: ':' + nuevos.stock.dias_alerta, comision_impaga: ':' + nuevos.avisos.comision_dias, posventa_seguimiento: ':' + nuevos.posventa.seguimiento_dias };
      for (const al of Ops.alertasActivas()) if (umbral[al.tipo] && !al.clave_unica.endsWith(umbral[al.tipo])) await Ops.actualizarAlerta(al, { estado: 'Resuelta' }).catch(() => {});
      const n = await Ops.generarAlertasOperativas();
      Ops.toast('Avisos actualizados' + (n ? ' · ' + n + ' alertas nuevas' : '')); render();
    }, () => h('p', { class: 'ops-muted', style: 'font-size:12.5px' }, 'Los avisos se revisan cada vez que alguien abre el CRM y con "Revisar ahora". Los que ya resolviste no vuelven a aparecer, salvo que cambie la fecha.'));
  }
  const renderAlertas = Ops.secciones.alertas.render;
  Ops.secciones.alertas.render = root => {
    renderAlertas(root);
    const head = root.querySelector('.ops-page-head');
    if (head && Ops.esAdmin()) head.append(btn('⚙ Configurar avisos', 'sm ghost', configurarAvisos));
    const page = root.querySelector('.ops-page');
    if (page) page.insertBefore(h('div', { class: 'ops-card' }, h('h3', { style: 'margin-top:0' }, 'Qué se avisa'),
      h('p', { class: 'ops-muted', style: 'font-size:13px;margin:0' }, AVISOS.map(textoAviso).join(' · '))), page.children[2] || null);
  };
})();
