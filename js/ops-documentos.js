// CostichCRM — Documentos de venta: boleto de compraventa y recibo de seña, listos para imprimir o guardar en PDF.
// Se arman en el navegador con los datos de la venta: no se envían a ningún servicio externo.
(function () {
  'use strict';
  if (!window.Ops) return;
  const { h } = Ops, L = Ops.L;
  const num = v => Number(v) || 0;
  const mon = m => (m === 'USD' ? 'USD' : 'ARS');
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (v, m) => (mon(m) === 'USD' ? 'USD ' : '$ ') + num(v).toLocaleString('es-AR', { maximumFractionDigits: 2 });
  const moneda = m => (mon(m) === 'USD' ? 'dólares estadounidenses' : 'pesos');
  // "un millón de pesos", "treinta y un mil quinientos pesos"
  const enLetras = (v, m) => { const n = num(v), t = L.numeroALetras(n); return t + (Math.floor(n) % 1e6 === 0 && Math.floor(n) >= 1e6 && n === Math.floor(n) ? ' de ' : ' ') + moneda(m); };
  const fechaLarga = f => { if (!f) return '—'; const [y, m, d] = String(f).slice(0, 10).split('-').map(Number); return d + ' de ' + ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][m - 1] + ' de ' + y; };

  const AGENCIA_DEF = { nombre: 'Costich Automotores', titular: '', dni_cuit: '', domicilio: 'Carolina Marchessi y Costanera Sur', localidad: 'Puerto San Julián, Santa Cruz', jurisdiccion: 'Puerto San Julián, provincia de Santa Cruz' };
  const agencia = () => {
    const p = Ops.datos.parametros || {}, w = p.web || {};
    return Object.assign({}, AGENCIA_DEF, w.direccion ? { domicilio: w.direccion } : {}, p.agencia || {});
  };

  // ───────── textos ─────────
  function boleto(d) {
    const a = d.agencia, v = d.vehiculo, saldo = Math.max(0, num(d.precio) - num(d.senia));
    const auto = [v.marca, v.modelo, v.version].filter(Boolean).join(' ');
    return `
      <h1>Boleto de compraventa de automotor</h1>
      <p class="lugar">${esc(a.localidad)}, ${esc(fechaLarga(d.fecha))}</p>
      <p>Entre <b>${esc(a.titular || a.nombre)}</b>${a.dni_cuit ? ', DNI/CUIT ' + esc(a.dni_cuit) : ''}, en nombre de <b>${esc(a.nombre)}</b>, con domicilio en ${esc(a.domicilio)}, ${esc(a.localidad)}, en adelante <b>EL VENDEDOR</b>, y <b>${esc(d.comprador)}</b>, DNI/CUIT ${esc(d.dni || '________________')}, con domicilio en ${esc(d.domicilio || '________________________________')}${d.localidad ? ', ' + esc(d.localidad) : ''}, en adelante <b>EL COMPRADOR</b>, se celebra el presente boleto de compraventa sujeto a las siguientes cláusulas:</p>
      <p><b>PRIMERA — Objeto.</b> EL VENDEDOR vende y EL COMPRADOR adquiere el automotor que se describe a continuación:</p>
      <table class="datos">
        <tr><th>Marca y modelo</th><td>${esc(auto || '—')}</td><th>Año</th><td>${esc(v.anio || '—')}</td></tr>
        <tr><th>Dominio</th><td>${esc(v.patente || '—')}</td><th>Color</th><td>${esc(v.color || '—')}</td></tr>
        <tr><th>N.º de motor</th><td>${esc(v.motor || '—')}</td><th>N.º de chasis</th><td>${esc(v.chasis || '—')}</td></tr>
        <tr><th>Kilometraje</th><td>${v.kilometraje ? num(v.kilometraje).toLocaleString('es-AR') + ' km' : '—'}</td><th>Combustible</th><td>${esc(v.combustible || '—')}</td></tr>
      </table>
      <p><b>SEGUNDA — Precio.</b> El precio total y convenido es de <b>${fmt(d.precio, d.moneda)}</b> (${esc(enLetras(d.precio, d.moneda))}).${num(d.senia) ? ` EL VENDEDOR declara haber recibido con anterioridad la suma de ${fmt(d.senia, d.moneda)} (${esc(enLetras(d.senia, d.moneda))}) en concepto de seña y a cuenta de precio.` : ''} ${saldo ? `El saldo de <b>${fmt(saldo, d.moneda)}</b> (${esc(enLetras(saldo, d.moneda))}) se abona de la siguiente forma: ${esc(d.forma_saldo || d.forma_pago || '________________')}.` : 'El precio se encuentra totalmente abonado, sirviendo el presente de suficiente recibo.'}</p>
      ${d.permuta ? `<p><b>TERCERA — Permuta.</b> Como parte de pago, EL COMPRADOR entrega el siguiente vehículo: ${esc(d.permuta)}, que EL VENDEDOR recibe en el estado en que se encuentra, garantizando EL COMPRADOR que está libre de deudas, gravámenes e inhibiciones y que su documentación es auténtica.</p>` : ''}
      <p><b>${d.permuta ? 'CUARTA' : 'TERCERA'} — Entrega y estado.</b> La entrega de la unidad se realiza el ${esc(fechaLarga(d.entrega || d.fecha))}, junto con la documentación correspondiente. EL COMPRADOR declara haber revisado la unidad y recibirla en el estado en que se encuentra, que conoce y acepta${d.garantia ? `, con la siguiente garantía: ${esc(d.garantia)}` : ''}.</p>
      <p><b>${d.permuta ? 'QUINTA' : 'CUARTA'} — Transferencia.</b> EL COMPRADOR se obliga a realizar la transferencia de dominio a su nombre ante el Registro Nacional de la Propiedad del Automotor dentro de los ${esc(d.plazo_transferencia || 10)} días hábiles desde la entrega. Los gastos de transferencia están a cargo de ${esc(d.gastos_a_cargo || 'EL COMPRADOR')}. EL VENDEDOR garantiza que la unidad se encuentra libre de deudas de patentes, multas, gravámenes e inhibiciones hasta la fecha de entrega.</p>
      <p><b>${d.permuta ? 'SEXTA' : 'QUINTA'} — Responsabilidad.</b> Desde la entrega, EL COMPRADOR asume la responsabilidad civil y penal por el uso de la unidad, así como los impuestos, multas y gastos que se generen a partir de esa fecha.</p>
      ${d.otras ? `<p><b>${d.permuta ? 'SÉPTIMA' : 'SEXTA'} — Otras condiciones.</b> ${esc(d.otras)}</p>` : ''}
      <p><b>Jurisdicción.</b> Para cualquier controversia, las partes se someten a los tribunales ordinarios de ${esc(a.jurisdiccion)}, constituyendo domicilio en los indicados arriba.</p>
      <p>En prueba de conformidad se firman dos ejemplares de un mismo tenor y a un solo efecto, en el lugar y fecha indicados.</p>
      <div class="firmas"><div>Firma y aclaración<br><b>EL VENDEDOR</b></div><div>Firma y aclaración<br><b>EL COMPRADOR</b></div></div>`;
  }

  function recibo(d) {
    const a = d.agencia, v = d.vehiculo, saldo = Math.max(0, num(d.precio) - num(d.senia));
    const auto = [v.marca, v.modelo, v.version, v.anio].filter(Boolean).join(' ');
    const arrepentimiento = d.tipo_senia === 'penitencial';
    return `
      <h1>Recibo de seña</h1>
      <p class="lugar">${esc(a.localidad)}, ${esc(fechaLarga(d.fecha))} · Recibo N.º ${esc(d.numero)}</p>
      <div class="monto">${fmt(d.senia, d.moneda)}</div>
      <p>Recibí de <b>${esc(d.comprador)}</b>, DNI/CUIT ${esc(d.dni || '________________')}, la suma de <b>${esc(enLetras(d.senia, d.moneda))}</b> (${fmt(d.senia, d.moneda)}), en ${esc(d.medio_senia || 'efectivo')}, en concepto de <b>seña y a cuenta de precio</b> por el automotor ${esc(auto || '—')}${v.patente ? ', dominio <b>' + esc(v.patente) + '</b>' : ''}.</p>
      <table class="datos">
        <tr><th>Precio total convenido</th><td>${fmt(d.precio, d.moneda)}</td></tr>
        <tr><th>Seña recibida</th><td>${fmt(d.senia, d.moneda)}</td></tr>
        <tr><th>Saldo a abonar</th><td><b>${fmt(saldo, d.moneda)}</b></td></tr>
        <tr><th>Plazo para completar la operación</th><td>hasta el ${esc(fechaLarga(d.vence))}</td></tr>
      </table>
      <p>${arrepentimiento
        ? 'Las partes se reservan el derecho de arrepentirse hasta la fecha indicada: si EL COMPRADOR desiste, pierde la seña entregada; si desiste EL VENDEDOR, deberá devolverla duplicada (art. 1059 del Código Civil y Comercial).'
        : 'La seña se entrega como confirmatoria de la operación (art. 1059 del Código Civil y Comercial). Si EL COMPRADOR no abona el saldo dentro del plazo indicado, EL VENDEDOR podrá dar por terminada la reserva y retener la seña en concepto de indemnización.'}
      Durante ese plazo la unidad queda reservada a nombre de EL COMPRADOR.</p>
      ${d.otras ? `<p><b>Condiciones:</b> ${esc(d.otras)}</p>` : ''}
      <div class="firmas"><div>Firma y aclaración<br><b>${esc(a.nombre)}</b></div><div>Firma y aclaración<br><b>EL COMPRADOR</b></div></div>`;
  }

  const CSS = `
    @page { size: A4; margin: 18mm 16mm; }
    * { box-sizing: border-box; }
    body { font: 11.5pt/1.5 Georgia, 'Times New Roman', serif; color: #111; margin: 0; padding: 24px; background: #fff; }
    .cab { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #8f1018; padding-bottom: 10px; margin-bottom: 14px; font-family: Arial, sans-serif; }
    .cab b { font-size: 15pt; letter-spacing: .5px; } .cab small { color: #555; font-size: 9pt; text-align: right; }
    h1 { font-size: 15pt; text-transform: uppercase; text-align: center; letter-spacing: 1px; margin: 8px 0 2px; }
    .lugar { text-align: right; color: #333; margin-top: 0; }
    p { text-align: justify; margin: 0 0 9px; }
    table.datos { width: 100%; border-collapse: collapse; margin: 6px 0 12px; font-size: 10.5pt; }
    table.datos th, table.datos td { border: 1px solid #bbb; padding: 5px 8px; text-align: left; vertical-align: top; }
    table.datos th { background: #f3f3f3; font-weight: normal; color: #444; width: 22%; }
    .monto { font: bold 18pt Arial, sans-serif; text-align: center; border: 2px solid #111; padding: 8px; margin: 10px auto 14px; width: 60%; }
    .firmas { display: flex; gap: 40px; margin-top: 70px; } .firmas div { flex: 1; border-top: 1px solid #111; padding-top: 6px; text-align: center; font-size: 10pt; }
    .copia { page-break-before: always; }
    @media screen { body { width: 794px; min-height: 1123px; margin: 0 auto; padding: 48px 56px; } }
    @media print { body { padding: 0; } }`;

  function documentoHtml(tipo, d) {
    const a = d.agencia;
    const cab = `<div class="cab"><b>${esc(a.nombre.toUpperCase())}</b><small>${esc(a.domicilio)}<br>${esc(a.localidad)}${a.dni_cuit ? '<br>CUIT ' + esc(a.dni_cuit) : ''}</small></div>`;
    const cuerpo = tipo === 'boleto' ? boleto(d) : recibo(d);
    const titulo = (tipo === 'boleto' ? 'Boleto ' : 'Recibo de seña ') + [d.vehiculo.marca, d.vehiculo.modelo, d.vehiculo.patente].filter(Boolean).join(' ') + ' - ' + d.comprador;
    // Recibo: original y duplicado en la misma impresión.
    const paginas = tipo === 'recibo' ? cab + cuerpo + '<div class="copia">' + cab + cuerpo.replace('Recibo de seña</h1>', 'Recibo de seña — duplicado</h1>') + '</div>' : cab + cuerpo;
    return `<!DOCTYPE html><html lang="es-AR"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>${CSS}</style></head><body>${paginas}</body></html>`;
  }

  // ───────── vista previa e impresión ─────────
  function vistaPrevia(html, titulo) {
    const d = h('dialog', { class: 'ops-sheet ops-doc' }), x = h('button', { class: 'ops-x', type: 'button' }, '×'); x.onclick = () => d.close();
    const marco = h('iframe', { title: titulo, style: 'width:100%;height:68vh;border:1px solid var(--line,#333);border-radius:8px;background:#fff' });
    const imprimir = h('button', { class: 'ops-btn primary', type: 'button' }, '🖨 Imprimir o guardar PDF');
    imprimir.onclick = () => { try { marco.contentWindow.focus(); marco.contentWindow.print(); } catch (e) { Ops.err(e); } };
    const bajar = h('button', { class: 'ops-btn ghost', type: 'button' }, '⇩ Descargar HTML');
    bajar.onclick = () => { const a = h('a', { href: URL.createObjectURL(new Blob([html], { type: 'text/html' })), download: titulo.replace(/[^\wáéíóúñÁÉÍÓÚÑ .-]+/g, '') + '.html' }); document.body.append(a); a.click(); a.remove(); };
    d.append(h('div', { class: 'ops-sheet-head' }, h('h2', {}, titulo), x),
      h('div', { class: 'ops-sheet-body' }, marco,
        h('p', { class: 'ops-muted', style: 'font-size:12.5px' }, 'En el diálogo de impresión elegí "Guardar como PDF". En iPhone: Compartir → Imprimir, y abrí la vista previa con dos dedos para guardarla.'),
        h('div', { class: 'ops-row' }, imprimir, bajar)));
    document.body.append(d); d.onclose = () => d.remove(); d.showModal();
    // Se ve como una hoja A4 completa, achicada para entrar en pantalla; al imprimir vuelve al tamaño real.
    marco.onload = () => {
      const w = marco.contentWindow, raiz = marco.contentDocument.documentElement;
      const ajustar = () => { raiz.style.zoom = Math.min(1, (marco.clientWidth - 4) / 800); };
      ajustar(); w.addEventListener('beforeprint', () => { raiz.style.zoom = 1; }); w.addEventListener('afterprint', ajustar);
    };
    marco.srcdoc = html;
  }

  Ops.vistaPreviaDocumento = vistaPrevia;
  Ops.agenciaDatos = agencia;
  Ops.estiloDocumento = () => CSS;

  // ───────── formulario previo ─────────
  function campo(label, input, ayuda) { return h('label', { class: 'ops-field' + (input.tagName === 'TEXTAREA' ? ' full' : '') }, label, input, ayuda ? h('small', { class: 'ops-muted', style: 'font-size:12px' }, ayuda) : null); }
  const inp = (v, tipo) => h('input', { type: tipo || 'text', value: v == null ? '' : v });
  const area = v => h('textarea', { rows: 2 }, v || '');
  const sel = (ops, v) => { const s = h('select', {}, ops.map(([k, t]) => h('option', { value: k }, t))); s.value = v; return s; };

  Ops.documentosVenta = function (venta, tipoInicial) {
    const v = Ops.vehiculo(venta.vehiculo) || {}, c = Ops.cliente(venta.cliente) || {};
    const ag = agencia(), hoy = L.hoyAR();
    const d = h('dialog', { class: 'ops-sheet' }), x = h('button', { class: 'ops-x', type: 'button' }, '×'); x.onclick = () => d.close();
    const f = {
      tipo: sel([['boleto', 'Boleto de compraventa'], ['recibo', 'Recibo de seña']], tipoInicial || (venta.estado === 'Pendiente' && num(venta.senia) ? 'recibo' : 'boleto')),
      comprador: inp(c.nombre), dni: inp(c.dni_cuit), domicilio: inp(''), localidad: inp([c.localidad, c.provincia].filter(Boolean).join(', ')),
      fecha: inp(venta.fecha || hoy, 'date'), precio: inp(venta.importe, 'number'), senia: inp(venta.senia, 'number'), moneda: sel([['ARS', 'Pesos'], ['USD', 'Dólares']], mon(venta.moneda)),
      forma_saldo: inp({ Transferencia: 'mediante transferencia bancaria antes de la entrega', Financiación: 'mediante crédito prendario / financiación aprobada', Permuta: 'con la unidad entregada en permuta', Mixto: 'parte en efectivo y parte mediante transferencia' }[venta.forma_pago] || 'en efectivo o transferencia contra entrega de la unidad'),
      permuta: inp(''), entrega: inp(venta.fecha || hoy, 'date'), plazo_transferencia: inp(10, 'number'),
      gastos_a_cargo: sel([['EL COMPRADOR', 'El comprador'], ['EL VENDEDOR', 'El vendedor'], ['ambas partes, en partes iguales', 'Mitad cada uno']], 'EL COMPRADOR'),
      garantia: inp(''), medio_senia: inp('efectivo'), vence: inp(v.reserva_vence || L.sumarDias(hoy, 7), 'date'),
      tipo_senia: sel([['confirmatoria', 'Confirmatoria (la habitual)'], ['penitencial', 'Con derecho a arrepentirse']], 'confirmatoria'),
      otras: area('')
    };
    const fa = { nombre: inp(ag.nombre), titular: inp(ag.titular), dni_cuit: inp(ag.dni_cuit), domicilio: inp(ag.domicilio), localidad: inp(ag.localidad), jurisdiccion: inp(ag.jurisdiccion) };
    const soloBoleto = [campo('Domicilio del comprador', f.domicilio), campo('Forma de pago del saldo', f.forma_saldo), campo('Permuta (si entrega un auto)', f.permuta, 'Marca, modelo, año, dominio y valor tomado.'), campo('Fecha de entrega', f.entrega), campo('Días hábiles para transferir', f.plazo_transferencia), campo('Gastos de transferencia a cargo de', f.gastos_a_cargo), campo('Garantía', f.garantia, 'Opcional. Ej.: 3 meses de motor y caja.')].map(n => (n.dataset.solo = 'boleto', n));
    const soloRecibo = [campo('Seña pagada en', f.medio_senia), campo('Plazo para pagar el saldo', f.vence), campo('Tipo de seña', f.tipo_senia)].map(n => (n.dataset.solo = 'recibo', n));
    const form = h('div', { class: 'ops-form' }, campo('Documento', f.tipo), campo('Comprador', f.comprador), campo('DNI / CUIT', f.dni), campo('Localidad', f.localidad), campo('Fecha', f.fecha), campo('Moneda', f.moneda), campo('Precio total', f.precio), campo('Seña', f.senia), ...soloBoleto, ...soloRecibo, campo('Otras condiciones', f.otras));
    const mostrar = () => form.querySelectorAll('[data-solo]').forEach(n => { n.hidden = n.dataset.solo !== f.tipo.value; });
    f.tipo.onchange = mostrar; mostrar();
    const datosAgencia = h('details', {}, h('summary', { class: 'ops-muted' }, 'Datos de la agencia (vendedor)'),
      h('div', { class: 'ops-form' }, campo('Nombre comercial', fa.nombre), campo('Titular que firma', fa.titular), campo('DNI / CUIT', fa.dni_cuit), campo('Domicilio', fa.domicilio), campo('Localidad', fa.localidad), campo('Jurisdicción', fa.jurisdiccion)),
      Ops.esAdmin() ? h('p', { class: 'ops-muted', style: 'font-size:12px' }, 'Se guardan para los próximos documentos.') : null);
    const generar = h('button', { class: 'ops-btn primary', type: 'button' }, '📄 Ver documento');
    generar.onclick = async () => {
      const val = Object.fromEntries(Object.entries(f).map(([k, e]) => [k, e.value.trim ? e.value.trim() : e.value]));
      const a = Object.fromEntries(Object.entries(fa).map(([k, e]) => [k, e.value.trim()]));
      if (!val.comprador) return Ops.toast('Falta el nombre del comprador', 'error');
      if (!(num(val.precio) > 0)) return Ops.toast('Falta el precio total', 'error');
      if (val.tipo === 'recibo' && !(num(val.senia) > 0)) return Ops.toast('Para el recibo hace falta el monto de la seña', 'error');
      if (num(val.senia) > num(val.precio)) return Ops.toast('La seña no puede superar el precio', 'error');
      generar.disabled = true;
      try {
        // Guardar lo que faltaba (sin pisar datos existentes) y los datos de la agencia.
        const cambiosCliente = {};
        if (c.id && !c.dni_cuit && val.dni) cambiosCliente.dni_cuit = val.dni;
        if (c.id && !c.localidad && val.localidad) cambiosCliente.localidad = val.localidad;
        if (Object.keys(cambiosCliente).length) { const { error } = await db.from('clientes').update(cambiosCliente).eq('id', c.id).select('id').maybeSingle(); if (!error) Object.assign(c, cambiosCliente); }
  
        if (Ops.esAdmin() && (!(Ops.datos.parametros || {}).agencia || Object.keys(a).some(k => a[k] !== (ag[k] || '')))) {
          const { error } = await db.from('parametros').upsert({ clave: 'agencia', valor: a, descripcion: 'Datos de la agencia para boletos y recibos' }, { onConflict: 'clave' }).select('clave').maybeSingle();
          if (!error) Ops.datos.parametros.agencia = a;
        }
        const datos = Object.assign(val, { agencia: a, vehiculo: v, forma_pago: venta.forma_pago, numero: String(venta.id || '').slice(0, 8).toUpperCase() });
        const html = documentoHtml(val.tipo, datos);
        d.close();
        vistaPrevia(html, (val.tipo === 'boleto' ? 'Boleto de compraventa' : 'Recibo de seña') + ' · ' + val.comprador);
      } catch (e) { generar.disabled = false; Ops.err(e); }
    };
    const cancelar = h('button', { class: 'ops-btn ghost', type: 'button' }, 'Cancelar'); cancelar.onclick = () => d.close();
    d.append(h('div', { class: 'ops-sheet-head' }, h('h2', {}, 'Documentos de la venta'), x),
      h('div', { class: 'ops-sheet-body' },
        h('p', { class: 'ops-muted', style: 'font-size:13px;margin-top:0' }, L.describirVehiculo(v) + (v.patente ? ' · ' + v.patente : '') + (v.motor && v.chasis ? '' : ' · ⚠ faltan n.º de motor o chasis en la ficha del auto')),
        form, datosAgencia,
        h('p', { class: 'ops-muted', style: 'font-size:12px' }, 'Modelo orientativo: revisalo con tu escribano, abogado o gestor antes de usarlo por primera vez.'),
        h('div', { class: 'ops-row' }, generar, cancelar)));
    document.body.append(d); d.onclose = () => d.remove(); d.showModal();
  };

  Ops.documentos = { documentoHtml, boleto, recibo, enLetras };
})();
