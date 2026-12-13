// CostichCRM — Estadísticas de la web: contactos por día, autos con más interés, de dónde llegan y qué buscan que no hay en stock.
// Usa solo lo que ya registra la web (consultas, toques de WhatsApp y búsquedas). No mide visitas: mide gente que pidió algo.
(function () {
  'use strict';
  if (!window.Ops) return;
  const { h } = Ops, L = Ops.L;
  if (Ops.menu && !Ops.menu.some(m => m[0] === 'estadisticas')) Ops.menu.push(['estadisticas', '📈 Estadísticas de la web']);

  const PERIODOS = [['7', 'Últimos 7 días'], ['30', 'Últimos 30 días'], ['mes', 'Este mes'], ['90', 'Últimos 3 meses']];
  let periodo = '30';
  const rango = p => { const hoy = L.hoyAR(); return p === 'mes' ? { desde: hoy.slice(0, 8) + '01', hasta: hoy } : { desde: L.sumarDias(hoy, 1 - Number(p)), hasta: hoy }; };
  const fechaCorta = f => f.slice(8, 10) + '/' + f.slice(5, 7);
  const n = (x, uno, varios) => x + ' ' + (x === 1 ? uno : varios);

  // Barras por día: una sola serie (contactos), con el detalle en el tooltip y en el texto accesible.
  function grafico(porDia) {
    const max = Math.max(1, ...porDia.map(d => d.whatsapp + d.formularios));
    const info = h('div', { class: 'ops-muted', style: 'font-size:12.5px;min-height:18px', 'aria-live': 'polite' }, 'Tocá una barra para ver el día.');
    const barras = porDia.map(d => {
      const t = d.whatsapp + d.formularios, texto = fechaCorta(d.fecha) + ': ' + n(t, 'contacto', 'contactos') + ' (' + d.whatsapp + ' WhatsApp, ' + d.formularios + ' formularios)';
      const b = h('button', { type: 'button', title: texto, 'aria-label': texto, style: 'flex:1;min-width:0;height:100%;display:flex;align-items:flex-end;background:none;border:0;padding:0 1px;cursor:pointer' },
        h('span', { style: 'display:block;width:100%;border-radius:4px 4px 0 0;background:' + (t ? 'var(--ops-accent,#c8102e)' : '#ffffff1a') + ';height:' + (t ? Math.max(4, Math.round(t / max * 100)) + '%' : '2px') }));
      b.onclick = b.onmouseenter = b.onfocus = () => { info.textContent = texto; };
      return b;
    });
    return h('div', {},
      h('div', { style: 'display:flex;align-items:stretch;gap:0;height:120px;border-bottom:1px solid #ffffff26', role: 'group', 'aria-label': 'Contactos por día' }, barras),
      h('div', { class: 'ops-muted', style: 'display:flex;justify-content:space-between;font-size:11.5px;margin-top:4px' }, h('span', {}, fechaCorta(porDia[0].fecha)), h('span', {}, 'máx. ' + max + ' por día'), h('span', {}, fechaCorta(porDia[porDia.length - 1].fecha))),
      info);
  }

  Ops.secciones.estadisticas = {
    render(root) {
      const { desde, hasta } = rango(periodo);
      const r = L.estadisticasWeb({ consultas: Ops.datos.consultas, vehiculos: state.vehiculos, ventas: state.ventas, desde, hasta });
      const selector = h('div', { class: 'ops-row' }, PERIODOS.map(([k, t]) => { const b = h('button', { class: 'ops-btn sm' + (k === periodo ? ' primary' : ' ghost'), type: 'button' }, t); b.onclick = () => { periodo = k; render(); }; return b; }));
      const kpi = (v, t, s) => h('div', { class: 'ops-kpi' }, h('span', {}, t), h('b', {}, v), s ? h('small', { class: 'ops-muted', style: 'display:block;font-size:12px' }, s) : null);
      const fila = (izq, der, sub) => h('div', { class: 'ops-row', style: 'justify-content:space-between;align-items:center;border-top:1px solid #2c2c30;padding:8px 0;flex-wrap:nowrap' },
        h('div', { style: 'min-width:0' }, izq, sub ? h('div', { class: 'ops-muted', style: 'font-size:12px' }, sub) : null), h('b', { style: 'white-space:nowrap' }, der));
      const card = (titulo, ayuda, cuerpo) => h('div', { class: 'ops-card' }, h('h3', { style: 'margin:0 0 4px' }, titulo), ayuda ? h('p', { class: 'ops-muted', style: 'font-size:12.5px;margin:0 0 6px' }, ayuda) : null, cuerpo);
      const vacio = t => h('div', { class: 'ops-empty' }, t);
      const dias = v => v.fecha_ingreso ? Math.max(0, Math.round((new Date(L.hoyAR()) - new Date(v.fecha_ingreso)) / 864e5)) : null;

      const top = r.unidades.slice(0, 8);
      const maxU = Math.max(1, ...top.map(u => u.total));
      const unidades = top.length ? top.map(u => {
        const b = h('div', { style: 'border-top:1px solid #2c2c30;padding:8px 0;cursor:pointer' },
          h('div', { class: 'ops-row', style: 'justify-content:space-between;flex-wrap:nowrap' }, h('strong', { style: 'min-width:0' }, L.describirVehiculo(u.vehiculo)), h('b', {}, u.total)),
          h('div', { style: 'height:6px;border-radius:4px;background:#ffffff14;margin:6px 0;overflow:hidden' }, h('div', { style: 'height:100%;border-radius:4px;width:' + Math.round(u.total / maxU * 100) + '%;background:var(--ops-accent,#c8102e)' })),
          h('div', { class: 'ops-muted', style: 'font-size:12px' }, n(u.whatsapp, 'toque', 'toques') + ' de WhatsApp · ' + n(u.formularios, 'formulario', 'formularios') + (u.vehiculo.estado !== 'Disponible' ? ' · ' + u.vehiculo.estado.toLowerCase() : '')));
        b.onclick = () => Ops.secciones.publicacion && Ops.secciones.publicacion.abrir(u.vehiculo_id);
        return b;
      }) : [vacio('Nadie consultó por un auto puntual en este período.')];

      const sinInteres = r.sinInteres.slice().sort((a, b) => (dias(b) || 0) - (dias(a) || 0));
      const totalOrigen = r.origen.reduce((s, o) => s + o.n, 0) || 1;

      root.append(h('div', { class: 'ops-page' },
        h('div', { class: 'ops-page-head' }, h('div', { class: 'grow' }, h('h2', {}, 'Estadísticas de la web'),
          h('p', {}, 'Personas que te contactaron desde la web: toques del botón de WhatsApp y formularios enviados. No cuenta visitas sin contacto.'))),
        selector,
        h('div', { class: 'ops-kpis' },
          kpi(r.total, 'Contactos', fechaCorta(desde) + ' al ' + fechaCorta(hasta)),
          kpi(r.whatsapp, 'Toques de WhatsApp', 'la charla sigue en el teléfono'),
          kpi(r.formularios, 'Formularios', [r.tipos.consulta && n(r.tipos.consulta, 'consulta', 'consultas'), r.tipos.permuta && n(r.tipos.permuta, 'permuta', 'permutas'), r.tipos.visita && n(r.tipos.visita, 'visita', 'visitas'), r.tipos.busqueda && n(r.tipos.busqueda, 'búsqueda', 'búsquedas')].filter(Boolean).join(' · ') || 'ninguno'),
          kpi(r.ventasWeb, 'Ventas a clientes web', 'clientes que antes escribieron por la web')),
        card('Contactos por día', null, grafico(r.porDia)),
        card('Autos con más interés', 'Tocá uno para abrir su ficha.', h('div', {}, unidades)),
        card('Publicados sin ningún contacto', sinInteres.length ? 'Revisá fotos, precio o descripción: nadie preguntó por estos en el período.' : null,
          h('div', {}, sinInteres.length ? sinInteres.slice(0, 10).map(v => { const b = fila(L.describirVehiculo(v), dias(v) != null ? dias(v) + ' días en stock' : '', v.precio_publico ? Ops.fmt(v.precio_publico, v.moneda_publica || v.moneda) : 'sin precio público'); b.style.cursor = 'pointer'; b.onclick = () => Ops.secciones.publicacion.abrir(v.id); return b; })
            : [vacio('Todos los autos publicados tuvieron al menos un contacto.')])),
        card('Lo que piden y no hay', 'Búsquedas de "Avisame si entra uno así". Útil para saber qué salir a comprar.',
          h('div', {}, r.busquedas.length ? r.busquedas.slice(0, 12).map(b => fila(b.busqueda, n(b.pedidos, 'pedido', 'pedidos'), b.en_stock ? '✓ ' + n(b.en_stock, 'unidad', 'unidades') + ' en stock' : '✗ sin stock')) : [vacio('Sin búsquedas en este período.')])),
        card('De dónde llegan', 'Según el enlace con el que entraron. Los anuncios de Meta y Google se reconocen solos.',
          h('div', {}, r.origen.length ? r.origen.map(o => fila(o.fuente, o.n + ' (' + Math.round(o.n / totalOrigen * 100) + '%)')) : [vacio('Sin contactos en este período.')]))));
    },
  };
})();
