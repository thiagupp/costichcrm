// CostichCRM — Ranking de vendedores: ventas, consultas atendidas y tiempo de respuesta por período.
// Los importes (facturación, ganancia, comisiones) los ve solo el administrador; el resto del equipo ve cantidades y tiempos.
(function () {
  'use strict';
  if (!window.Ops) return;
  const { h } = Ops, L = Ops.L;
  if (Ops.menu && !Ops.menu.some(m => m[0] === 'ranking')) Ops.menu.push(['ranking', '🏆 Ranking de vendedores']);

  const PERIODOS = [['mes', 'Este mes'], ['anterior', 'Mes pasado'], ['3m', 'Últimos 3 meses'], ['anio', 'Este año']];
  let periodo = 'mes';
  function rango(p) {
    const hoy = L.hoyAR(), [y, m] = hoy.split('-').map(Number);
    const primero = (yy, mm) => { const t = new Date(Date.UTC(yy, mm - 1, 1)); return t.toISOString().slice(0, 10); };
    const ultimo = (yy, mm) => new Date(Date.UTC(yy, mm, 0)).toISOString().slice(0, 10);
    if (p === 'anterior') return { desde: primero(y, m - 1), hasta: ultimo(y, m - 1) };
    if (p === '3m') return { desde: primero(y, m - 2), hasta: hoy };
    if (p === 'anio') return { desde: y + '-01-01', hasta: hoy };
    return { desde: primero(y, m), hasta: hoy };
  }
  const horas = v => (v == null ? '—' : v < 1 ? Math.round(v * 60) + ' min' : v < 48 ? (Math.round(v * 10) / 10).toString().replace('.', ',') + ' h' : Math.round(v / 24) + ' días');
  const plata = o => [o.ARS ? L.fmtMonto(o.ARS, 'ARS') : null, o.USD ? L.fmtMonto(o.USD, 'USD') : null].filter(Boolean).join(' + ') || '—';

  Ops.secciones.ranking = {
    render(root) {
      const admin = Ops.esAdmin(), { desde, hasta } = rango(periodo);
      const objetivo = ((Ops.datos.parametros || {}).consultas || {}).horas_sin_atender || 2;
      const vendedores = (window.teamProfiles || []).map(p => ({ id: p.id, nombre: p.nombre || 'Sin nombre' }));
      const lista = L.rankingVendedores({ ventas: state.ventas, consultas: Ops.datos.consultas, vendedores, desde, hasta, horasObjetivo: objetivo });
      const comisiones = (Ops.admin && Ops.admin.comisiones) || [];
      const debe = id => comisiones.filter(c => c.vendedor_id === id && c.estado === 'Pendiente').reduce((s, c) => { s[c.moneda === 'USD' ? 'USD' : 'ARS'] += Number(c.monto) || 0; return s; }, { ARS: 0, USD: 0 });
      const max = Math.max(1, ...lista.map(r => r.ventas));
      const medalla = i => ['🥇', '🥈', '🥉'][i] || (i + 1) + '.';
      const yo = (Ops.usuario() || {}).id;

      const selector = h('div', { class: 'ops-row' }, PERIODOS.map(([k, t]) => { const b = h('button', { class: 'ops-btn sm' + (k === periodo ? ' primary' : ' ghost'), type: 'button' }, t); b.onclick = () => { periodo = k; render(); }; return b; }));
      const tot = lista.reduce((s, r) => ({ ventas: s.ventas + r.ventas, consultas: s.consultas + r.consultas, atendidas: s.atendidas + r.atendidas }), { ventas: 0, consultas: 0, atendidas: 0 });
      const sinAsignar = lista.find(r => !r.id && r.consultas);
      const kpi = (v, t, s) => h('div', { class: 'ops-kpi' }, h('b', {}, v), h('span', {}, t), s ? h('small', { class: 'ops-muted', style: 'display:block;font-size:12px' }, s) : null);

      const tarjeta = (r, i) => h('div', { class: 'ops-card', style: (r.id === yo ? 'outline:1px solid var(--ops-accent,#c8102e);' : '') + 'margin:0' },
        h('div', { class: 'ops-row', style: 'justify-content:space-between;align-items:baseline' }, h('h3', { style: 'margin:0' }, (r.ventas ? medalla(i) + ' ' : '') + r.nombre + (r.id === yo ? ' (vos)' : '')), h('b', { style: 'font-size:20px' }, r.ventas + (r.ventas === 1 ? ' venta' : ' ventas'))),
        h('div', { style: 'height:8px;border-radius:6px;background:#ffffff14;margin:8px 0;overflow:hidden' }, h('div', { style: 'height:100%;width:' + Math.round(r.ventas / max * 100) + '%;background:var(--ops-accent,#c8102e)' })),
        h('div', { class: 'ops-muted', style: 'font-size:13px;display:flex;flex-wrap:wrap;gap:4px 14px' },
          h('span', {}, '💬 ' + r.atendidas + '/' + r.consultas + ' consultas atendidas'),
          h('span', {}, '⏱ responde en ' + horas(r.respuesta_horas) + ' (mediana)'),
          r.pct_en_objetivo != null ? h('span', {}, '🎯 ' + r.pct_en_objetivo + '% en menos de ' + objetivo + ' h') : null),
        admin ? h('div', { style: 'font-size:13px;margin-top:6px;display:flex;flex-wrap:wrap;gap:4px 14px' },
          h('span', {}, 'Facturó ' + plata(r.facturacion)), h('span', {}, 'Ganancia ' + plata(r.ganancia)),
          r.id ? (() => { const d = debe(r.id); return d.ARS || d.USD ? h('span', { class: 'ops-state warn' }, 'Comisiones a pagar ' + plata(d)) : null; })() : null) : null);

      root.append(h('div', { class: 'ops-page' },
        h('div', { class: 'ops-page-head' }, h('div', { class: 'grow' }, h('h2', {}, 'Ranking de vendedores'),
          h('p', {}, 'Ventas concretadas, consultas de la web atendidas y cuánto tardan en responder. ' + (admin ? 'Los importes los ves solo vos.' : 'Los importes los ve solo el administrador.')))),
        selector,
        h('div', { class: 'ops-kpis' }, kpi(tot.ventas, 'Ventas del equipo', String(desde).split('-').reverse().join('/') + ' al ' + String(hasta).split('-').reverse().join('/')),
          kpi(tot.atendidas + '/' + tot.consultas, 'Consultas atendidas'),
          kpi(horas(L.rankingVendedores({ ventas: [], consultas: Ops.datos.consultas.map(c => Object.assign({}, c, { responsable_id: 'equipo' })), vendedores: [], desde, hasta, horasObjetivo: objetivo }).map(r => r.respuesta_horas)[0]), 'Respuesta del equipo', 'mediana')),
        sinAsignar ? h('div', { class: 'ops-banner' }, sinAsignar.consultas + ' consultas del período no tienen responsable asignado. Asignalas desde la Bandeja para que cuenten.') : null,
        lista.filter(r => r.id || r.ventas).length ? h('div', { style: 'display:grid;gap:10px;margin-top:10px' }, lista.filter(r => r.id || r.ventas).map(tarjeta)) : h('div', { class: 'ops-empty' }, 'Sin datos en este período.'),
        h('p', { class: 'ops-muted', style: 'font-size:12.5px' }, 'Orden: cantidad de ventas; a igualdad, facturación y luego tiempo de respuesta. Las ventas sin vendedor asignado aparecen como "Sin asignar": cargá el vendedor en cada venta para que el ranking sea justo.')));
    },
  };
})();
