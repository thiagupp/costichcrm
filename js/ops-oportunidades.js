/* CostichCRM · Oportunidades de compra y tasación (fase 2) */
(function () {
  'use strict';
  const Ops = window.Ops, L = Ops.L, h = Ops.h;
  const ESTADOS = ['Nueva', 'En análisis', 'Contactada', 'Ofertada', 'Comprada', 'Descartada', 'No disponible'];
  const SENSIBLES = ['Ofertada', 'Comprada'];
  const btn = (t, c, f) => { const b = h('button', { class: 'ops-btn ' + (c || ''), type: 'button' }, t); b.onclick = f; return b; };
  const tag = tipo => tipo ? h('span', { class: 'ops-tag ' + tipo }, tipo) : null;

  async function cotizacion() {
    for (const tipo of ['blue', 'oficial']) { try { const q = await loadFx(tipo); return { valor: q.rate, tipo, fecha: q.updated || new Date().toISOString() }; } catch (e) {} }
    return null;
  }
  // Comparables propios (stock publicado y ventas concretadas del mismo modelo) además de los cargados a mano.
  function comparablesDe(op) {
    const manual = (op.comparables || []).map(c => Object.assign({ tipo: 'publicado' }, c));
    const propios = [];
    for (const v of state.vehiculos) if (L.norm(v.modelo) === L.norm(op.modelo) && v.precio > 0 && v.estado !== 'Vendido' && (!op.anio || !v.anio || Math.abs(v.anio - op.anio) <= 2)) propios.push({ precio: +v.precio, moneda: v.moneda || 'ARS', fuente: 'Stock propio · ' + L.describirVehiculo(v), fecha: v.fecha_ingreso || '', tipo: 'publicado' });
    for (const s of state.ventas) { const v = Ops.vehiculo(s.vehiculo); if (s.estado === 'Concretada' && v && L.norm(v.modelo) === L.norm(op.modelo)) propios.push({ precio: +s.importe, moneda: s.moneda || 'ARS', fuente: 'Venta propia · ' + L.describirVehiculo(v), fecha: s.fecha, tipo: 'confirmado' }); }
    return manual.concat(propios.filter(p => !manual.some(m => m.fuente === p.fuente)));
  }
  async function analizar(op) {
    const tc = await cotizacion();
    const comps = comparablesDe(op);
    const calculo = L.calcularCompra(op, Ops.datos.parametros.costos_compra || {}, comps, tc && tc.valor);
    calculo.tc_tipo = tc && tc.tipo; calculo.tc_fecha = tc && tc.fecha;
    const capital = Ops.datos.parametros.capital && Ops.datos.parametros.capital.disponible_ars;
    if (capital && calculo.costo_total) calculo.capital = { disponible: capital, alcanza: calculo.costo_total <= capital, tipo: 'configurado' };
    const match = L.coincidencias(op, { leads: Ops.leadsConPermuta(), clientes: state.clientes, vehiculos: state.vehiculos, tc: tc && tc.valor, calculo });
    calculo.coincidencias = match.clientes.map(m => ({ lead_id: m.lead_id, cliente_id: m.cliente_id, cliente: m.cliente, score: m.score, razones: m.razones, faltan: m.faltan }));
    calculo.stock_mismo_modelo = match.stock_mismo_modelo; calculo.vendidos_mismo_modelo = match.vendidos_mismo_modelo;
    calculo.comparables_detalle = comps;
    return calculo;
  }
  function textoAlerta(op, m, c) {
    return [
      'Por qué coincide: ' + m.razones.join(' · '),
      m.faltan.length ? 'Falta confirmar: ' + m.faltan.join(', ') : null,
      'Aviso: ' + L.fmtMonto(op.precio, op.moneda) + ' en ' + (op.ubicacion || 'ubicación sin dato') + ' (' + op.origen + ')',
      c.costo_total ? 'Costo puesto en San Julián (estimado): ' + L.fmtMonto(c.costo_total) : null,
      c.precio_maximo_compra ? 'Precio máximo de compra: ' + L.fmtMonto(c.precio_maximo_compra) + ' (margen objetivo ' + c.margen_objetivo_pct + '%)' : 'Sin comparables suficientes para el precio máximo',
    ].filter(Boolean).join('\n');
  }
  async function alertar(op, c) {
    const lista = c.coincidencias.map(m => ({ tipo: 'oportunidad_coincide', prioridad: m.score >= 70 ? 'alta' : 'normal', titulo: L.describirVehiculo(op) + ' a ' + L.fmtMonto(op.precio, op.moneda) + ' coincide con ' + m.cliente,
      detalle: textoAlerta(op, m, c), entidad: 'oportunidades', entidad_id: op.id, clave_unica: 'op:' + op.id + ':lead:' + m.lead_id,
      datos: { cliente_id: m.cliente_id, lead_id: m.lead_id, mensaje: 'Hola ' + (m.cliente || '').split(' ')[0] + ', te escribo de Costich Automotores. Apareció una ' + L.describirVehiculo(op) + ' que puede interesarte. ¿Querés que te pase los detalles?' } }));
    if (!lista.length && c.conviene) lista.push({ tipo: 'oportunidad_conviene', prioridad: 'normal', titulo: L.describirVehiculo(op) + ' está por debajo del precio máximo de compra', detalle: textoAlerta(op, { razones: ['Precio por debajo del máximo calculado'], faltan: c.faltan }, c), entidad: 'oportunidades', entidad_id: op.id, clave_unica: 'op:' + op.id + ':conviene' });
    return Ops.crearAlertas(lista);
  }
  async function guardarAnalisis(op) {
    const calculo = await analizar(op);
    const data = await Ops.q(db.from('oportunidades').update({ calculo }).eq('id', op.id).select('*').maybeSingle());
    Object.assign(op, data || { calculo });
    await alertar(op, calculo);
    return op;
  }

  const Sec = Ops.secciones.oportunidades = {};
  Sec.cruzarBusqueda = async leadId => {
    const abiertas = Ops.datos.oportunidades.filter(o => ['Nueva', 'En análisis', 'Contactada'].includes(o.estado));
    let n = 0;
    for (const op of abiertas) { const c = await analizar(op); if (c.coincidencias.some(m => m.lead_id === leadId)) { await Ops.q(db.from('oportunidades').update({ calculo: c }).eq('id', op.id).select('id').maybeSingle()); op.calculo = c; n += await alertar(op, c); } }
    if (n) Ops.toast(n + ' oportunidad(es) de compra coinciden con esta búsqueda');
    return n;
  };

  Sec.render = root => {
    const lista = Ops.datos.oportunidades;
    const ultimaVerif = lista.map(o => o.verificada_at || o.detectada_at).filter(Boolean).sort().pop();
    const filtro = h('select', { class: 'ops-input', style: 'max-width:220px' }, h('option', { value: 'abiertas' }, 'Abiertas'), h('option', { value: '' }, 'Todas'), ESTADOS.map(e => h('option', { value: e }, e)));
    filtro.value = Sec.filtro || 'abiertas';
    const cont = h('div', { class: 'ops-grid' });
    const dibujar = () => {
      Sec.filtro = filtro.value; cont.replaceChildren();
      const items = lista.filter(o => filtro.value === 'abiertas' ? ['Nueva', 'En análisis', 'Contactada', 'Ofertada'].includes(o.estado) : !filtro.value || o.estado === filtro.value);
      if (!items.length) cont.append(h('div', { class: 'ops-empty' }, 'Sin oportunidades. Ingresá un enlace o importá una lista.'));
      for (const o of items) {
        const c = o.calculo || {}, baja = L.bajaDePrecio(o.precio_historial, o.precio);
        cont.append(h('div', { class: 'ops-card' }, h('h3', {}, L.describirVehiculo(o) || 'Vehículo sin identificar'),
          h('div', { class: 'ops-row', style: 'gap:6px;margin-bottom:6px' }, h('span', { class: 'ops-state ' + (o.estado === 'Nueva' ? 'warn' : o.estado === 'Descartada' || o.estado === 'No disponible' ? 'off' : 'ok') }, o.estado), baja ? h('span', { class: 'ops-state ok' }, '↓ ' + baja.pct + '%') : null, o.duplicado_de ? h('span', { class: 'ops-state bad' }, 'Posible duplicado') : null),
          h('div', { style: 'font-size:20px;font-weight:700' }, o.precio ? L.fmtMonto(o.precio, o.moneda) : 'Sin precio'),
          h('div', { class: 'ops-muted', style: 'font-size:12.5px;line-height:1.5' }, [o.kilometraje ? Number(o.kilometraje).toLocaleString('es-AR') + ' km' : null, o.ubicacion, o.origen].filter(Boolean).join(' · '), h('br'), 'Detectada ' + new Date(o.detectada_at).toLocaleDateString('es-AR', { timeZone: L.TZ }) + (o.verificada_at ? ' · verificada ' + new Date(o.verificada_at).toLocaleString('es-AR', { timeZone: L.TZ, dateStyle: 'short', timeStyle: 'short' }) : ' · sin verificar')),
          c.precio_maximo_compra ? h('div', { style: 'margin-top:6px;font-size:13.5px' }, 'Máximo de compra: ', h('strong', { class: c.conviene ? 'ops-ok' : 'ops-bad' }, L.fmtMonto(c.precio_maximo_compra))) : null,
          c.coincidencias && c.coincidencias.length ? h('div', { style: 'margin-top:4px;font-size:13.5px' }, '👥 ' + c.coincidencias.map(m => m.cliente).join(', ')) : null,
          h('div', { class: 'ops-row', style: 'margin-top:8px' }, btn('Ver análisis', 'sm primary', () => Sec.abrir(o.id)), o.url ? h('a', { class: 'ops-btn sm ghost', href: o.url, target: '_blank', rel: 'noopener noreferrer' }, 'Aviso ↗') : null)));
      }
    };
    filtro.onchange = dibujar;
    root.append(h('div', { class: 'ops-page' },
      h('div', { class: 'ops-page-head' }, h('div', { class: 'grow', style: 'flex:1' }, h('h2', {}, 'Oportunidades de compra'), h('p', {}, lista.length + ' registradas · última verificación ' + (ultimaVerif ? new Date(ultimaVerif).toLocaleString('es-AR', { timeZone: L.TZ, dateStyle: 'short', timeStyle: 'short' }) : '—'))), filtro, btn('＋ Ingresar enlace', 'primary', () => Sec.nueva()), btn('Importar lista (CSV)', '', () => Sec.importar())),
      h('div', { class: 'ops-card' }, h('h3', {}, 'Fuentes'), h('div', { class: 'ops-row' },
        h('span', { class: 'ops-state ok' }, 'Enlace manual'), h('span', { class: 'ops-state ok' }, 'Lista CSV de proveedores'),
        h('span', { class: 'ops-state off' }, 'MercadoLibre API · no conectada'), h('span', { class: 'ops-state off' }, 'Avisos por correo · no conectados')),
        h('p', { class: 'ops-muted', style: 'font-size:12.5px;margin:8px 0 0' }, 'Las fuentes automáticas necesitan autorización (app de MercadoLibre con token, o una casilla de correo conectada). Mientras tanto: pegá el enlace y el texto del aviso, o importá la lista de tu proveedor.')),
      cont));
    dibujar();
  };

  // ───── Ingreso ─────
  Sec.nueva = (prefill = {}) => {
    const d = h('dialog', { class: 'ops-sheet' }), cerrar = h('button', { class: 'ops-x' }, '×'); cerrar.onclick = () => d.close();
    const url = h('input', { class: 'ops-input', type: 'url', placeholder: 'https://auto.mercadolibre.com.ar/MLA-…', value: prefill.url || '' });
    const txt = h('textarea', { placeholder: 'Pegá el título, precio, km y ubicación del aviso (lo que se vea en la publicación).' });
    const form = h('div', { class: 'ops-form' }), aviso = h('div');
    const campos = [['marca', 'Marca'], ['modelo', 'Modelo'], ['version', 'Versión'], ['anio', 'Año', 'number'], ['kilometraje', 'Km', 'number'], ['transmision', 'Transmisión', ['', 'Manual', 'Automática']], ['precio', 'Precio', 'number'], ['moneda', 'Moneda', ['ARS', 'USD']], ['ubicacion', 'Ubicación'], ['distancia_km', 'Distancia a San Julián (km)', 'number'], ['vendedor_nombre', 'Vendedor'], ['vendedor_contacto', 'Contacto del vendedor']];
    const ctl = {}, marcas = {}; let calidad = {};
    for (const [k, label, tipo] of campos) {
      const c = Array.isArray(tipo) ? h('select', {}, tipo.map(o => h('option', { value: o }, o || '—'))) : h('input', { type: tipo || 'text' });
      c.oninput = c.onchange = () => { calidad[k] = 'confirmado'; marcas[k].replaceChildren(tag('confirmado')); };
      ctl[k] = c; marcas[k] = h('span');
      form.append(h('label', { class: 'ops-field' }, h('span', {}, label, marcas[k]), c));
    }
    function leer() {
      const p = L.parsearAviso(url.value.trim(), txt.value);
      calidad = Object.assign({}, p.calidad_datos);
      for (const [k] of campos) { if (p[k] != null) ctl[k].value = p[k]; marcas[k].replaceChildren(tag(calidad[k])); }
      if (!ctl.moneda.value) ctl.moneda.value = 'ARS';
      const dup = L.posibleDuplicado(Object.assign({}, p), Ops.datos.oportunidades);
      aviso.replaceChildren(dup ? h('div', { class: 'ops-banner' }, '⚠ ' + dup.motivo + '. ', btn('Ver la existente', 'sm', () => { d.close(); Sec.abrir(dup.id); })) : '');
    }
    const guardar = btn('Guardar y analizar', 'primary', async () => {
      const p = L.parsearAviso(url.value.trim(), '');
      const reg = { url: url.value.trim() || null, url_normalizada: p.url_normalizada, origen: p.origen || 'manual', estado: 'Nueva', calidad_datos: calidad, verificada_at: new Date().toISOString(), created_by: Ops.usuario().id };
      for (const [k, , tipo] of campos) { const v = ctl[k].value.trim(); reg[k] = v === '' ? null : tipo === 'number' ? Number(v) : v; }
      if (!reg.modelo && !reg.marca) { Ops.toast('Indicá al menos marca o modelo', 'error'); return; }
      if (reg.distancia_km == null && reg.ubicacion) reg.distancia_km = L.distanciaKm(L.detectarLocalidad(reg.ubicacion));
      guardar.disabled = true;
      try {
        const existente = reg.url_normalizada && Ops.datos.oportunidades.find(o => o.url_normalizada === reg.url_normalizada);
        let op;
        if (existente) op = await Sec.verificar(existente, reg.precio, reg.moneda);
        else {
          const dup = L.posibleDuplicado(reg, Ops.datos.oportunidades);
          if (dup) reg.duplicado_de = dup.id;
          reg.precio_historial = reg.precio ? [{ precio: reg.precio, moneda: reg.moneda, fecha: L.hoyAR() }] : [];
          op = await Ops.q(db.from('oportunidades').insert(reg).select('*').single());
          Ops.datos.oportunidades.unshift(op);
          await guardarAnalisis(op);
        }
        d.close(); await Ops.recargar(); Sec.abrir(op.id);
      } catch (e) { Ops.err(e); guardar.disabled = false; }
    });
    d.append(h('div', { class: 'ops-sheet-head' }, h('h2', {}, 'Ingresar oportunidad'), cerrar), h('div', { class: 'ops-sheet-body' },
      h('label', { class: 'ops-field' }, 'Enlace del aviso', url), h('label', { class: 'ops-field' }, 'Texto del aviso (opcional)', txt), btn('Leer datos del aviso', '', leer), aviso,
      h('p', { class: 'ops-muted', style: 'font-size:12.5px;margin:0' }, 'Cada dato indica si es publicado (del aviso), confirmado (lo verificaste) o estimado.'), form, h('div', { class: 'ops-row' }, guardar)));
    document.body.append(d); d.onclose = () => d.remove(); d.showModal();
    if (prefill.url) leer();
  };

  Sec.verificar = async (op, precioNuevo, moneda) => {
    const cambios = { verificada_at: new Date().toISOString() };
    const baja = L.bajaDePrecio(op.precio_historial, precioNuevo);
    if (precioNuevo && precioNuevo !== +op.precio) { cambios.precio = precioNuevo; cambios.moneda = moneda || op.moneda; cambios.precio_historial = (op.precio_historial || []).concat([{ precio: precioNuevo, moneda: cambios.moneda, fecha: L.hoyAR() }]); }
    const data = await Ops.q(db.from('oportunidades').update(cambios).eq('id', op.id).select('*').maybeSingle());
    Object.assign(op, data || cambios);
    if (baja) await Ops.crearAlertas([{ tipo: 'baja_precio', prioridad: 'alta', titulo: L.describirVehiculo(op) + ' bajó ' + baja.pct + '%', detalle: 'De ' + L.fmtMonto(baja.anterior, op.moneda) + ' a ' + L.fmtMonto(baja.nuevo, op.moneda) + ' (' + op.origen + ')', entidad: 'oportunidades', entidad_id: op.id, clave_unica: 'baja:' + op.id + ':' + baja.nuevo }]);
    await guardarAnalisis(op);
    return op;
  };

  // ───── Importación CSV ─────
  Sec.importar = () => {
    const d = h('dialog', { class: 'ops-sheet' }), cerrar = h('button', { class: 'ops-x' }, '×'); cerrar.onclick = () => d.close();
    const archivo = h('input', { type: 'file', accept: '.csv,text/csv' });
    const res = h('div');
    archivo.onchange = async () => {
      const texto = await archivo.files[0].text();
      const lineas = texto.split(/\r?\n/).filter(x => x.trim());
      const sep = (lineas[0].match(/;/g) || []).length > (lineas[0].match(/,/g) || []).length ? ';' : ',';
      const cab = lineas[0].split(sep).map(x => L.norm(x).replace(/[^a-z_]/g, ''));
      const alias = { ano: 'anio', año: 'anio', km: 'kilometraje', kms: 'kilometraje', link: 'url', enlace: 'url', ciudad: 'ubicacion', localidad: 'ubicacion' };
      let nuevas = 0, actualizadas = 0, dups = 0;
      for (const l of lineas.slice(1)) {
        const vals = l.split(sep); const fila = {};
        cab.forEach((c, i) => { fila[alias[c] || c] = (vals[i] || '').trim(); });
        const reg = { url: fila.url || null, url_normalizada: L.normalizarUrl(fila.url), origen: fila.origen || 'Lista CSV', estado: 'Nueva', marca: fila.marca || null, modelo: fila.modelo || null, version: fila.version || null,
          anio: +fila.anio || null, kilometraje: +String(fila.kilometraje || '').replace(/\D/g, '') || null, transmision: fila.transmision || null, precio: +String(fila.precio || '').replace(/[^\d]/g, '') || null,
          moneda: /usd|u\$s|dol/i.test(fila.moneda || '') ? 'USD' : 'ARS', ubicacion: fila.ubicacion || null, verificada_at: new Date().toISOString(), created_by: Ops.usuario().id,
          calidad_datos: { marca: 'publicado', modelo: 'publicado', precio: 'publicado' } };
        if (!reg.modelo) { const v = L.detectarVehiculo([fila.titulo, fila.vehiculo].join(' ')); Object.assign(reg, { marca: reg.marca || v.marca, modelo: v.modelo, anio: reg.anio || v.anio }); }
        reg.distancia_km = L.distanciaKm(L.detectarLocalidad(reg.ubicacion || ''));
        const ex = reg.url_normalizada && Ops.datos.oportunidades.find(o => o.url_normalizada === reg.url_normalizada);
        try {
          if (ex) { await Sec.verificar(ex, reg.precio, reg.moneda); actualizadas++; continue; }
          const dup = L.posibleDuplicado(reg, Ops.datos.oportunidades); if (dup) { reg.duplicado_de = dup.id; dups++; }
          reg.precio_historial = reg.precio ? [{ precio: reg.precio, moneda: reg.moneda, fecha: L.hoyAR() }] : [];
          const op = await Ops.q(db.from('oportunidades').insert(reg).select('*').single());
          Ops.datos.oportunidades.unshift(op); await guardarAnalisis(op); nuevas++;
        } catch (e) { console.warn('CSV fila', l, e); }
      }
      res.replaceChildren(h('div', { class: 'ops-banner' }, nuevas + ' nuevas · ' + actualizadas + ' actualizadas · ' + dups + ' posibles duplicados'));
      await Ops.recargar();
    };
    d.append(h('div', { class: 'ops-sheet-head' }, h('h2', {}, 'Importar lista'), cerrar), h('div', { class: 'ops-sheet-body' },
      h('p', { class: 'ops-muted' }, 'CSV con columnas: url, marca, modelo, version, anio, km, transmision, precio, moneda, ubicacion. Separador coma o punto y coma. Las URLs repetidas actualizan el precio (y avisan si bajó).'), archivo, res));
    document.body.append(d); d.onclose = () => d.remove(); d.showModal();
  };

  // ───── Ficha / análisis ─────
  Sec.abrir = id => {
    const op = Ops.datos.oportunidades.find(o => o.id === id);
    if (!op) { Ops.irA('ops:oportunidades'); return; }
    if (section !== 'ops:oportunidades') Ops.irA('ops:oportunidades');
    const d = h('dialog', { class: 'ops-sheet' }), cerrar = h('button', { class: 'ops-x' }, '×'); cerrar.onclick = () => d.close();
    const c = op.calculo || {}, cal = op.calidad_datos || {};
    const dato = (label, k, valor) => h('li', {}, label + ': ' + (valor != null && valor !== '' ? valor : 'sin dato'), tag(valor != null && valor !== '' ? cal[k] || 'confirmado' : null));
    const estado = h('select', { class: 'ops-input', style: 'max-width:200px' }, ESTADOS.map(e => h('option', { value: e }, e))); estado.value = op.estado;
    estado.onchange = async () => {
      const nuevo = estado.value;
      if (SENSIBLES.includes(nuevo)) {
        if (!Ops.esAdmin()) { Ops.toast('Solo el responsable (administrador) puede registrar ofertas o compras.', 'error'); estado.value = op.estado; return; }
        if (!confirm('¿Confirmás marcar como "' + nuevo + '" la ' + L.describirVehiculo(op) + '?')) { estado.value = op.estado; return; }
      }
      try { await Ops.q(db.from('oportunidades').update({ estado: nuevo }).eq('id', op.id).select('id').maybeSingle()); op.estado = nuevo; Ops.toast('Estado actualizado'); render(); } catch (e) { Ops.err(e); estado.value = op.estado; }
    };
    const nuevoPrecio = h('input', { class: 'ops-input', type: 'number', placeholder: 'Precio actual', style: 'max-width:180px' });
    const reverificar = btn('Registrar verificación', 'sm', async () => { try { await Sec.verificar(op, nuevoPrecio.value ? +nuevoPrecio.value : null, op.moneda); d.close(); render(); Sec.abrir(op.id); } catch (e) { Ops.err(e); } });
    const comp = { precio: h('input', { class: 'ops-input', type: 'number', placeholder: 'Precio' }), moneda: h('select', { class: 'ops-input' }, h('option', {}, 'ARS'), h('option', {}, 'USD')), fuente: h('input', { class: 'ops-input', placeholder: 'Fuente (ej. MercadoLibre, agencia X)' }), fecha: h('input', { class: 'ops-input', type: 'date', value: L.hoyAR() }) };
    const addComp = btn('Agregar comparable', 'sm', async () => {
      if (!comp.precio.value || !comp.fuente.value) { Ops.toast('Indicá precio y fuente', 'error'); return; }
      const comparables = (op.comparables || []).concat([{ precio: +comp.precio.value, moneda: comp.moneda.value, fuente: comp.fuente.value, fecha: comp.fecha.value, tipo: 'publicado' }]);
      try { await Ops.q(db.from('oportunidades').update({ comparables }).eq('id', op.id).select('id').maybeSingle()); op.comparables = comparables; await guardarAnalisis(op); d.close(); Sec.abrir(op.id); } catch (e) { Ops.err(e); }
    });
    const tabla = (filas) => h('table', { class: 'ops-table' }, h('tbody', {}, filas.map(f => h('tr', {}, f.map(x => h('td', {}, x))))));
    const contactoVend = op.vendedor_contacto && /\d{8,}/.test(op.vendedor_contacto.replace(/\D/g, '')) ? h('a', { class: 'ops-btn sm', href: Ops.waLink(op.vendedor_contacto, 'Hola, vi tu publicación de la ' + L.describirVehiculo(op) + '. ¿Sigue disponible?'), target: '_blank', rel: 'noopener' }, '💬 Escribir al vendedor') : null;
    d.append(h('div', { class: 'ops-sheet-head' }, h('h2', {}, L.describirVehiculo(op) || 'Oportunidad'), cerrar), h('div', { class: 'ops-sheet-body' },
      h('div', { class: 'ops-row' }, estado, op.url ? h('a', { class: 'ops-btn sm', href: op.url, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir aviso ↗') : null, contactoVend),
      h('div', { class: 'ops-card' }, h('h3', {}, 'Datos del vehículo'), h('ul', { class: 'ops-list' },
        dato('Precio', 'precio', op.precio ? L.fmtMonto(op.precio, op.moneda) : null), dato('Año', 'anio', op.anio), dato('Kilometraje', 'kilometraje', op.kilometraje ? Number(op.kilometraje).toLocaleString('es-AR') + ' km' : null),
        dato('Transmisión', 'transmision', op.transmision), dato('Ubicación', 'ubicacion', op.ubicacion), dato('Distancia', 'distancia_km', op.distancia_km != null ? op.distancia_km + ' km' : null)),
        h('p', { class: 'ops-muted', style: 'font-size:12.5px' }, 'Fuente: ' + op.origen + ' · detectada ' + new Date(op.detectada_at).toLocaleString('es-AR', { timeZone: L.TZ, dateStyle: 'short', timeStyle: 'short' }) + ' · última verificación ' + (op.verificada_at ? new Date(op.verificada_at).toLocaleString('es-AR', { timeZone: L.TZ, dateStyle: 'short', timeStyle: 'short' }) : '—')),
        (op.precio_historial || []).length > 1 ? h('p', { style: 'font-size:13px' }, 'Historial de precio: ' + op.precio_historial.map(x => L.fmtMonto(x.precio, x.moneda) + ' (' + x.fecha + ')').join(' → ')) : null,
        h('div', { class: 'ops-row' }, nuevoPrecio, reverificar)),
      h('div', { class: 'ops-card' }, h('h3', {}, 'Costo puesto en Puerto San Julián'),
        c.precio_aviso_ars != null ? tabla([
          ['Precio del aviso' + (op.moneda === 'USD' && c.tc ? ' (US$ × ' + Math.round(c.tc) + ' ' + (c.tc_tipo || '') + ')' : ''), L.fmtMonto(c.precio_aviso_ars), tag('publicado')],
          ...Object.entries(c.gastos || {}).map(([k, g]) => [k.charAt(0).toUpperCase() + k.slice(1) + (g.nota ? ' · ' + g.nota : ''), g.valor != null ? L.fmtMonto(g.valor) : 'sin dato', tag(g.tipo)]),
          [h('strong', {}, 'Costo total'), h('strong', {}, c.costo_total != null ? L.fmtMonto(c.costo_total) : '—'), tag('estimado')]]) : h('p', { class: 'ops-muted' }, 'Falta: ' + (c.faltan || ['precio']).join(', ')),
        c.capital ? h('p', { class: c.capital.alcanza ? 'ops-ok' : 'ops-bad', style: 'font-size:13px' }, (c.capital.alcanza ? '✔ Alcanza' : '✖ No alcanza') + ' el capital disponible configurado (' + L.fmtMonto(c.capital.disponible) + ')') : null),
      h('div', { class: 'ops-card' }, h('h3', {}, 'Margen estimado y precio máximo'),
        c.escenarios ? tabla(Object.entries(c.escenarios).map(([k, e]) => [k, 'Venta ' + L.fmtMonto(e.venta), h('span', { class: e.margen >= 0 ? 'ops-ok' : 'ops-bad' }, L.fmtMonto(e.margen) + ' (' + e.pct + '%)')])) : h('p', { class: 'ops-muted' }, 'Faltan comparables para estimar el precio de venta.'),
        c.precio_maximo_compra ? h('p', { style: 'font-size:15px' }, 'Precio máximo de compra: ', h('strong', { class: c.conviene ? 'ops-ok' : 'ops-bad' }, L.fmtMonto(c.precio_maximo_compra)), ' ', tag('estimado'), h('br'), h('span', { class: 'ops-muted', style: 'font-size:12.5px' }, 'Venta base ÷ (1 + ' + c.margen_objetivo_pct + '% de margen objetivo) − gastos. ' + (c.conviene ? 'El aviso está por debajo: conviene analizarlo.' : 'El aviso está por encima del máximo.'))) : null,
        c.faltan && c.faltan.length ? h('p', { class: 'ops-warn', style: 'font-size:13px' }, 'Falta confirmar: ' + c.faltan.join(', ')) : null,
        h('p', { class: 'ops-muted', style: 'font-size:12px' }, 'Valores configurables en Parámetros › costos de compra. Calculado ' + (c.calculado_at ? new Date(c.calculado_at).toLocaleString('es-AR', { timeZone: L.TZ, dateStyle: 'short', timeStyle: 'short' }) : '—') + '. En stock: ' + (c.stock_mismo_modelo || 0) + ' del mismo modelo · vendidos: ' + (c.vendidos_mismo_modelo || 0) + '.')),
      h('div', { class: 'ops-card' }, h('h3', {}, 'Comparables'), (c.comparables_detalle || []).length ? tabla(c.comparables_detalle.map(x => [L.fmtMonto(x.precio, x.moneda), x.fuente, x.fecha || '—', tag(x.tipo)])) : h('p', { class: 'ops-muted' }, 'Sin comparables.'),
        h('div', { class: 'ops-form', style: 'margin-top:8px' }, comp.precio, comp.moneda, comp.fuente, comp.fecha), h('div', { class: 'ops-row', style: 'margin-top:8px' }, addComp)),
      h('div', { class: 'ops-card' }, h('h3', {}, 'Clientes que podrían comprarla'), (c.coincidencias || []).length ? c.coincidencias.map(m => {
        const cli = Ops.cliente(m.cliente_id);
        return h('div', { class: 'ops-item' }, h('div', { class: 't' }, m.cliente + ' · puntaje ' + m.score), h('div', { style: 'font-size:13.5px' }, '✔ ' + m.razones.join(' · ')), m.faltan.length ? h('div', { class: 'ops-warn', style: 'font-size:13px' }, 'Falta: ' + m.faltan.join(', ')) : null,
          h('div', { class: 'ops-row' }, cli && Ops.tel(cli) ? h('a', { class: 'ops-btn sm', href: Ops.waLink(Ops.tel(cli), 'Hola ' + cli.nombre.split(' ')[0] + ', te escribo de Costich Automotores. Conseguimos una ' + L.describirVehiculo(op) + ' que puede interesarte. ¿Querés que te pase fotos y condiciones?'), target: '_blank', rel: 'noopener' }, '💬 Preparar mensaje') : null, btn('Ficha', 'sm ghost', () => { d.close(); Ops.abrirFichaCliente(m.cliente_id); })));
      }) : h('p', { class: 'ops-muted' }, 'Ninguna búsqueda activa coincide.'))));
    document.body.append(d); d.onclose = () => d.remove(); d.showModal();
  };
})();
