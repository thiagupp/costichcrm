// CostichCRM — Tasador de permutas: compara con autos parecidos y sugiere cuánto ofrecer.
// Fuentes: ventas propias del mismo modelo (automático), precios pegados de avisos y, si está configurado,
// búsqueda en MercadoLibre desde el servidor. La tasación es interna: no se envía nada al cliente.
(function () {
  'use strict';
  if (!window.Ops) return;
  const { h } = Ops, L = Ops.L;
  const num = v => Number(v) || 0;
  const ars = v => (v == null ? '—' : L.fmtMonto(v, 'ARS'));
  const btn = (t, c, f) => { const b = h('button', { class: 'ops-btn ' + (c || ''), type: 'button' }, t); b.onclick = f; return b; };
  const slug = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const mismoModelo = (a, b) => slug(a.marca) === slug(b.marca) && slug(a.modelo).split('-')[0] === slug(b.modelo).split('-')[0];
  const CONDICIONES = ['Muy bueno', 'Bueno', 'Regular', 'Para reparar'];

  if (Ops.menu && !Ops.menu.some(m => m[0] === 'permutas')) Ops.menu.splice(3, 0, ['permutas', '🔁 Tasador de permutas']);

  let tc = null;
  async function cotizacion() {
    if (tc) return tc;
    for (const tipo of ['blue', 'oficial']) { try { const q = await loadFx(tipo); tc = { valor: q.rate, tipo }; return tc; } catch (e) {} }
    return null;
  }
  const parametros = () => {
    const c = (Ops.datos.parametros || {}).costos_compra || {};
    return { margen_objetivo_pct: c.margen_objetivo_pct != null ? num(c.margen_objetivo_pct) : 12, acondicionamiento_ars: c.acondicionamiento_ars != null ? num(c.acondicionamiento_ars) : 450000, gestoria_ars: c.gestoria_ars != null ? num(c.gestoria_ars) : 350000 };
  };

  // Ventas propias del mismo modelo en los últimos 24 meses: precio real cerrado.
  function ventasPropias(auto) {
    const desde = L.sumarDias(L.hoyAR(), -730);
    return (state.ventas || []).filter(v => v.estado !== 'Cancelada' && v.fecha >= desde).map(v => ({ v, x: Ops.vehiculo(v.vehiculo) })).filter(({ x }) => x && mismoModelo(x, auto))
      .map(({ v, x }) => ({ precio: num(v.importe), moneda: v.moneda || 'ARS', anio: x.anio, kilometraje: x.kilometraje, titulo: L.describirVehiculo(x) + ' · vendida el ' + String(v.fecha).split('-').reverse().join('/'), fuente: 'Venta propia', tipo: 'venta propia', auto: true }));
  }

  let mercadoDisponible = null; // null = sin consultar
  async function buscarMercado(auto) {
    let token = '';
    try { const s = await db.auth.getSession(); token = s && s.data && s.data.session ? s.data.session.access_token : ''; } catch (e) {}
    const r = await fetch('/api/mercado?' + new URLSearchParams({ q: [auto.marca, auto.modelo, auto.version].filter(Boolean).join(' '), anio: auto.anio || '' }), { headers: token ? { Authorization: 'Bearer ' + token } : {} });
    if (!r.ok && r.status !== 502) throw new Error(r.status === 404 ? 'La búsqueda automática no está disponible en este entorno' : 'No se pudo consultar (' + r.status + ')');
    const j = await r.json();
    mercadoDisponible = !!j.disponible;
    if (!j.disponible) return null;
    if (j.error) throw new Error(j.error);
    return j.items || [];
  }
  const enlaceML = a => 'https://autos.mercadolibre.com.ar/' + [slug(a.marca), slug(a.modelo), a.anio].filter(Boolean).join('/') + '/';

  // ───────── hoja del tasador ─────────
  function tasar(perm) {
    const p = perm || {}, previo = p.tasacion || {};
    const d = h('dialog', { class: 'ops-sheet' }), x = h('button', { class: 'ops-x', type: 'button' }, '×'); x.onclick = () => d.close();
    const inp = (k, tipo, v) => h('input', { type: tipo || 'text', value: v == null ? '' : v, step: tipo === 'number' ? 'any' : null, inputmode: tipo === 'number' ? 'decimal' : null, 'data-k': k });
    const sel = (opts, v) => { const s = h('select', {}, opts.map(([k, t]) => h('option', { value: k }, t))); s.value = v == null ? '' : v; return s; };
    const f = {
      cliente_id: sel([['', '—']].concat(state.clientes.map(c => [c.id, c.nombre || 'Cliente']).sort((a, b) => a[1].localeCompare(b[1]))), p.cliente_id),
      marca: inp('marca', 'text', p.marca), modelo: inp('modelo', 'text', p.modelo), version: inp('version', 'text', p.version),
      anio: inp('anio', 'number', p.anio), kilometraje: inp('kilometraje', 'number', p.kilometraje), patente: inp('patente', 'text', p.patente),
      condicion: sel(CONDICIONES.map(c => [c, c]), p.condicion || 'Bueno'), reparaciones_ars: inp('reparaciones_ars', 'number', previo.reparaciones_ars || ''),
      valor_pretendido: inp('valor_pretendido', 'number', p.valor_pretendido), notas: h('textarea', { rows: 2 }, p.notas || ''),
    };
    const campo = (label, c, ayuda) => h('label', { class: 'ops-field' + (c.tagName === 'TEXTAREA' ? ' full' : '') }, label, c, ayuda ? h('small', { class: 'ops-muted', style: 'font-size:12px' }, ayuda) : null);
    const auto = () => ({ marca: f.marca.value.trim(), modelo: f.modelo.value.trim(), version: f.version.value.trim(), anio: num(f.anio.value) || null, kilometraje: f.kilometraje.value === '' ? null : num(f.kilometraje.value), condicion: f.condicion.value, reparaciones_ars: num(f.reparaciones_ars.value), valor_pretendido: num(f.valor_pretendido.value) || null });

    // Comparables: los cargados a mano/MercadoLibre se guardan; las ventas propias se recalculan siempre.
    let manuales = (previo.comparables || []).filter(c => !c.auto);
    let resultado = null;
    const listaComp = h('div', {}), caja = h('div', { class: 'ops-card', style: 'margin:10px 0' });
    const estadoML = h('span', { class: 'ops-muted', style: 'font-size:12.5px' });

    const pegado = h('textarea', { rows: 3, placeholder: 'Pegá precios de avisos parecidos. Ej.: "$ 32.500.000", "30,5 millones", "US$ 24.000"…' });
    const pegAnio = h('input', { type: 'number', placeholder: 'Año (opcional)', class: 'ops-input', style: 'max-width:140px' });
    const pegKm = h('input', { type: 'number', placeholder: 'Km (opcional)', class: 'ops-input', style: 'max-width:140px' });
    const agregarPegados = btn('+ Agregar precios', 'sm', () => {
      const precios = L.extraerPrecios(pegado.value);
      if (!precios.length) return Ops.toast('No encontré precios en el texto', 'error');
      manuales = manuales.concat(precios.map(pr => Object.assign(pr, { anio: num(pegAnio.value) || null, kilometraje: pegKm.value === '' ? null : num(pegKm.value), fuente: 'Aviso (pegado)', tipo: 'publicado' })));
      pegado.value = ''; Ops.toast(precios.length + ' precio' + (precios.length > 1 ? 's' : '') + ' agregado' + (precios.length > 1 ? 's' : '')); recalcular();
    });
    const traer = btn('⚡ Traer de MercadoLibre', 'sm', async () => {
      const a = auto(); if (!a.marca || !a.modelo) return Ops.toast('Completá marca y modelo', 'error');
      traer.disabled = true; estadoML.textContent = 'Buscando…';
      try {
        const items = await buscarMercado(a);
        if (items == null) { estadoML.textContent = 'La búsqueda automática todavía no está activada. Usá "Ver en MercadoLibre" y pegá los precios.'; traer.hidden = true; return; }
        const nuevos = items.filter(i => !manuales.some(m => m.url && m.url === i.url));
        manuales = manuales.concat(nuevos); estadoML.textContent = nuevos.length + ' avisos agregados de MercadoLibre.'; recalcular();
      } catch (e) { estadoML.textContent = e.message; }
      finally { traer.disabled = false; }
    });
    if (mercadoDisponible === false) traer.hidden = true;
    const verML = h('a', { class: 'ops-btn sm ghost', target: '_blank', rel: 'noopener' }, '🔎 Ver en MercadoLibre');

    async function recalcular() {
      const a = auto();
      verML.href = enlaceML(a);
      const propias = a.marca && a.modelo ? ventasPropias(a) : [];
      const todos = propias.concat(manuales);
      const cot = todos.some(c => c.moneda === 'USD') ? await cotizacion() : null;
      resultado = L.tasarPermuta(a, todos, parametros(), cot ? cot.valor : null);
      resultado.tc_tipo = cot ? cot.tipo : null;
      dibujar(a, todos);
    }
    function dibujar(a, todos) {
      const r = resultado;
      listaComp.replaceChildren(todos.length ? h('div', { class: 'ops-scroll' }, h('table', { class: 'ops-table' },
        h('thead', {}, h('tr', {}, ['Fuente', 'Año', 'Km', 'Precio', 'Ajustado', ''].map(t => h('th', {}, t)))),
        h('tbody', {}, todos.map(c => {
          const u = r.comparables.find(z => z.precio === c.precio && z.fuente === c.fuente && z.anio === c.anio && z.url === c.url);
          const des = r.descartados.find(z => z.precio === c.precio && z.fuente === c.fuente && z.anio === c.anio && z.url === c.url);
          const quitar = c.auto ? h('span', { class: 'ops-muted', style: 'font-size:12px' }, 'auto') : btn('✕', 'sm ghost', () => { manuales = manuales.filter(m => m !== c); recalcular(); });
          return h('tr', {}, h('td', {}, c.url ? h('a', { href: c.url, target: '_blank', rel: 'noopener' }, c.fuente) : c.fuente, c.titulo ? h('div', { class: 'ops-muted', style: 'font-size:12px' }, c.titulo) : null),
            h('td', {}, c.anio || '—'), h('td', {}, c.kilometraje != null ? num(c.kilometraje).toLocaleString('es-AR') : '—'), h('td', {}, L.fmtMonto(c.precio, c.moneda)),
            h('td', {}, u ? ars(u.ajustado) : h('span', { class: 'ops-state warn' }, des ? des.motivo : '—')), h('td', {}, quitar));
        })))) : h('p', { class: 'ops-empty' }, a.marca && a.modelo ? 'Sin comparables todavía: pegá precios de avisos o traelos de MercadoLibre.' : 'Completá marca y modelo para buscar comparables.'));
      const kpi = (v, t, s) => h('div', { class: 'ops-kpi' }, h('b', {}, v), h('span', {}, t), s ? h('small', { class: 'ops-muted', style: 'display:block;font-size:12px' }, s) : null);
      const conf = { alta: ['ok', 'Confianza alta'], media: ['warn', 'Confianza media'], baja: ['bad', 'Confianza baja: sumá más comparables'] }[r.confianza];
      caja.replaceChildren(
        h('h3', { style: 'margin-top:0' }, 'Resultado'),
        r.valor_mercado == null ? h('p', { class: 'ops-muted' }, 'Falta: ' + r.faltan.join(', ') + '.') : h('div', {},
          h('div', { class: 'ops-kpis' },
            kpi(ars(r.oferta_inicial), 'Oferta para abrir', 'deja margen para negociar'),
            kpi(ars(r.oferta_maxima), 'Tope a pagar', 'con ' + r.margen_objetivo_pct + '% de margen'),
            kpi(ars(r.valor_mercado), 'Valor de mercado', r.rango ? ars(r.rango.desde) + ' a ' + ars(r.rango.hasta) : ''),
            kpi(ars(r.reventa_esperada), 'Reventa esperada', 'estado ' + r.condicion.toLowerCase())),
          h('p', { style: 'font-size:13px;margin:8px 0 0' }, conf ? h('span', { class: 'ops-state ' + conf[0] }, conf[1] + ' · ' + r.comparables.length + ' comparables') : null,
            ' Gastos descontados: acondicionamiento ' + ars(r.gastos.acondicionamiento) + ', gestoría ' + ars(r.gastos.gestoria) + (r.gastos.reparaciones ? ', reparaciones ' + ars(r.gastos.reparaciones) : '') + '.' + (r.tc ? ' Dólar ' + (r.tc_tipo || '') + ': ' + ars(r.tc) + '.' : '')),
          r.diferencia_pretendido != null ? h('div', { class: 'ops-banner', style: 'margin-top:8px' }, r.diferencia_pretendido > 0 ? 'El cliente pide ' + ars(r.diferencia_pretendido) + ' más que el tope. Conviene negociar o no tomarla.' : 'Lo que pide el cliente está dentro del tope (' + ars(-r.diferencia_pretendido) + ' por debajo).') : null,
          r.faltan.length ? h('p', { class: 'ops-muted', style: 'font-size:12.5px' }, 'Para afinar: falta ' + r.faltan.join(', ') + '.') : null));
    }
    ['marca', 'modelo', 'version', 'anio', 'kilometraje', 'reparaciones_ars', 'valor_pretendido'].forEach(k => { f[k].oninput = () => { clearTimeout(f._t); f._t = setTimeout(recalcular, 300); }; });
    f.condicion.onchange = recalcular;

    const guardar = btn('Guardar tasación', 'primary', async () => {
      const a = auto();
      if (!a.marca || !a.modelo) return Ops.toast('Completá marca y modelo', 'error');
      guardar.disabled = true;
      try {
        const r = resultado || {};
        const fila = {
          cliente_id: f.cliente_id.value || null, marca: a.marca, modelo: a.modelo, version: a.version || null, anio: a.anio, kilometraje: a.kilometraje, patente: f.patente.value.trim().toUpperCase() || null,
          condicion: a.condicion, valor_pretendido: a.valor_pretendido, notas: f.notas.value.trim() || null, moneda: 'ARS',
          valor_tasado: r.oferta_maxima != null ? r.oferta_maxima : null,
          tasacion_fuente: r.oferta_maxima != null ? 'Tasador CostichCRM · ' + r.comparables.length + ' comparables · confianza ' + r.confianza : null,
          tasacion_fecha: r.oferta_maxima != null ? L.hoyAR() : null,
          estado: p.estado && p.estado !== 'A tasar' ? p.estado : (r.oferta_maxima != null ? 'Tasada' : 'A tasar'),
          tasacion: Object.assign({}, r, { reparaciones_ars: a.reparaciones_ars, comparables: manuales, usados: r.comparables || [] }),
        };
        const q = p.id ? db.from('permutas').update(fila).eq('id', p.id) : db.from('permutas').insert(Object.assign({ origen: 'tasador' }, fila));
        const data = await Ops.q(q.select('*').maybeSingle());
        if (p.id) Object.assign(perm, data || fila); else Ops.datos.permutas.unshift(data);
        d.close(); Ops.toast('Tasación guardada'); render();
      } catch (e) { guardar.disabled = false; Ops.err(e); }
    });
    const cancelar = btn('Cancelar', 'ghost', () => d.close());
    d.append(h('div', { class: 'ops-sheet-head' }, h('h2', {}, p.id ? 'Tasación · ' + L.describirVehiculo(p) : 'Tasar un auto en permuta'), x),
      h('div', { class: 'ops-sheet-body' },
        h('div', { class: 'ops-form' }, campo('Cliente', f.cliente_id), campo('Marca', f.marca), campo('Modelo', f.modelo), campo('Versión', f.version), campo('Año', f.anio), campo('Kilometraje', f.kilometraje),
          campo('Dominio', f.patente), campo('Estado general', f.condicion), campo('Reparaciones estimadas ($)', f.reparaciones_ars, 'Cubiertas, chapa, service, etc.'), campo('Cuánto pide el cliente ($)', f.valor_pretendido)),
        h('h3', {}, 'Autos parecidos'),
        h('p', { class: 'ops-muted', style: 'font-size:12.5px;margin-top:0' }, 'Las ventas propias del mismo modelo entran solas. Cada precio se ajusta por año y kilómetros; los avisos publicados se toman 3% abajo porque se negocian.'),
        h('div', { class: 'ops-row' }, traer, verML, estadoML),
        pegado, h('div', { class: 'ops-row' }, pegAnio, pegKm, agregarPegados),
        listaComp, caja, campo('Notas', f.notas),
        h('p', { class: 'ops-muted', style: 'font-size:12px' }, 'Es una referencia interna: no se envía nada al cliente. Revisá el auto en persona y el informe de dominio antes de ofrecer.'),
        h('div', { class: 'ops-row' }, guardar, cancelar)));
    document.body.append(d); d.onclose = () => d.remove(); d.showModal();
    recalcular();
  }

  // ───────── sección ─────────
  Ops.secciones.permutas = {
    abrir: id => { Ops.irA('ops:permutas'); const p = Ops.datos.permutas.find(x => x.id === id); if (p) tasar(p); },
    tasar,
    render(root) {
      const lista = Ops.datos.permutas.slice().sort((a, b) => String(b.updated_at || b.created_at).localeCompare(String(a.updated_at || a.created_at)));
      const estadoCls = { 'A tasar': 'warn', Tasada: 'ok', Aceptada: 'ok', Rechazada: 'off', Recibida: 'ok' };
      const cambiarEstado = (p, estado) => async () => {
        if (estado === 'Aceptada' && !confirm('¿Marcar la permuta como aceptada por ' + ars(p.valor_tasado) + '? Esto solo queda registrado en el CRM; la oferta al cliente la hacés vos.')) return;
        try { const data = await Ops.q(db.from('permutas').update({ estado }).eq('id', p.id).select('*').maybeSingle()); Object.assign(p, data || { estado }); render(); } catch (e) { Ops.err(e); }
      };
      root.append(h('div', { class: 'ops-page' },
        h('div', { class: 'ops-page-head' }, h('div', { class: 'grow' }, h('h2', {}, 'Tasador de permutas'), h('p', {}, 'Compará con autos parecidos y calculá cuánto ofrecer, descontando preparación, gestoría y tu margen.')), btn('+ Tasar un auto', 'primary', () => tasar(null))),
        h('div', { class: 'ops-card' }, lista.length ? h('div', { class: 'ops-scroll' }, h('table', { class: 'ops-table' },
          h('thead', {}, h('tr', {}, ['Auto', 'Cliente', 'Pide', 'Tope sugerido', 'Estado', ''].map(t => h('th', {}, t)))),
          h('tbody', {}, lista.map(p => h('tr', {},
            h('td', {}, L.describirVehiculo(p) || '—', h('div', { class: 'ops-muted', style: 'font-size:12px' }, [p.kilometraje != null ? num(p.kilometraje).toLocaleString('es-AR') + ' km' : null, p.patente, p.condicion].filter(Boolean).join(' · '))),
            h('td', {}, (Ops.cliente(p.cliente_id) || {}).nombre || '—'),
            h('td', {}, p.valor_pretendido ? L.fmtMonto(p.valor_pretendido, p.moneda || 'ARS') : '—'),
            h('td', {}, p.valor_tasado ? L.fmtMonto(p.valor_tasado, p.moneda || 'ARS') : '—', p.tasacion_fecha ? h('div', { class: 'ops-muted', style: 'font-size:12px' }, String(p.tasacion_fecha).split('-').reverse().join('/')) : null),
            h('td', {}, h('span', { class: 'ops-state ' + (estadoCls[p.estado] || 'off') }, p.estado)),
            h('td', {}, h('div', { class: 'ops-row' }, btn(p.valor_tasado ? 'Abrir' : 'Tasar', 'sm', () => tasar(p)),
              p.estado === 'Tasada' ? btn('Aceptada', 'sm ghost', cambiarEstado(p, 'Aceptada')) : null,
              p.estado === 'Tasada' ? btn('Rechazada', 'sm ghost', cambiarEstado(p, 'Rechazada')) : null,
              p.estado === 'Aceptada' ? btn('Recibida', 'sm ghost', cambiarEstado(p, 'Recibida')) : null))))))) : h('div', { class: 'ops-empty' }, 'Todavía no hay permutas. Las que cargue el asistente o lleguen por la web aparecen acá para tasar.'))));
    },
  };
})();
