/* CostichCRM · pedidos hablados de gestión (sin DOM ni red): alta y cambios de vehículos, precios, reservas, ventas, gastos y navegación.
   Lo de clientes, búsquedas, permutas y agenda sigue en costich-logic.js. Acá solo se entiende el pedido: nada se guarda sin confirmación. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./costich-logic.js'));
  else root.CostichVoz = factory(root.CostichLogic);
})(typeof self !== 'undefined' ? self : this, function (L) {
  'use strict';
  const { norm, cap } = L;
  const MONEDAS = [['ARS', 'Pesos'], ['USD', 'Dólares']];
  const CATEGORIAS = ['Preparación del vehículo', 'Taller y repuestos', 'Lavado y detailing', 'Gestoría y trámites', 'Traslados y combustible', 'Publicidad', 'Sueldos y honorarios', 'Alquiler', 'Servicios', 'Impuestos y tasas', 'Comisiones bancarias', 'Otros'];
  const AUTO = [['marca', 'Marca'], ['modelo', 'Modelo'], ['version', 'Versión'], ['anio', 'Año', 'number'], ['kilometraje', 'Kilómetros', 'number'], ['color', 'Color'],
    ['transmision', 'Transmisión', [['', '—'], 'Manual', 'Automática', 'CVT']], ['combustible', 'Combustible', [['', '—'], 'Nafta', 'Diésel', 'Híbrido', 'Eléctrico', 'GNC']], ['patente', 'Patente']];
  // sensible: exige decir o tocar "Confirmar" (un "sí" suelto no alcanza)
  const ACCIONES = {
    vehiculo_nuevo: { titulo: 'Vehículo nuevo en stock', campos: [...AUTO, ['precio', 'Precio de venta', 'number'], ['costo', 'Precio de compra', 'number'], ['moneda', 'Moneda', MONEDAS]] },
    vehiculo_editar: { titulo: 'Cambiar datos del vehículo', campos: [['unidad', 'Vehículo', 'unidad'], ...AUTO.slice(2)] },
    precio: { titulo: 'Cambiar precio', sensible: true, campos: [['unidad', 'Vehículo', 'unidad'], ['precio', 'Precio nuevo', 'number'], ['moneda', 'Moneda', MONEDAS]] },
    reserva: { titulo: 'Reservar vehículo', sensible: true, campos: [['unidad', 'Vehículo', 'unidad'], ['cliente', 'Para quién'], ['senia', 'Seña (queda anotada)', 'number'], ['vence', 'Hasta', 'date']] },
    liberar: { titulo: 'Liberar reserva', sensible: true, campos: [['unidad', 'Vehículo', 'unidad']] },
    venta: { titulo: 'Registrar venta', sensible: true, campos: [['unidad', 'Vehículo', 'unidad'], ['cliente', 'Comprador'], ['importe', 'Precio final', 'number'], ['moneda', 'Moneda', MONEDAS], ['forma_pago', 'Forma de pago', ['Efectivo', 'Transferencia', 'Financiación', 'Permuta', 'Mixto', 'Otro']], ['senia', 'Seña', 'number'], ['fecha', 'Fecha', 'date']] },
    gasto: { titulo: 'Gasto', campos: [['concepto', 'Concepto'], ['monto', 'Monto', 'number'], ['moneda', 'Moneda', MONEDAS], ['categoria', 'Categoría', CATEGORIAS], ['unidad', 'Vehículo (si corresponde)', 'unidad'], ['fecha', 'Fecha', 'date']] },
  };
  const PREGUNTAS = {
    marca: '¿De qué marca es?', modelo: '¿Qué vehículo es? Decime marca y modelo.', unidad: '¿Qué vehículo del stock?', cliente: '¿A quién se lo vendiste?', importe: '¿En cuánto se vendió?',
    precio: '¿Cuál es el precio nuevo?', moneda: '¿En pesos o en dólares?', monto: '¿De cuánto fue el gasto?', concepto: '¿En qué fue el gasto?', cambios: '¿Qué dato cambio? Por ejemplo: color gris, 80 mil kilómetros.',
  };

  // ───────── números ─────────
  const PALABRA = 'un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|doscientos|trescientos|quinientos';
  const N = '(?:\\d{1,3}(?:\\.\\d{3})+|\\d+(?:[.,]\\d+)?|(?:' + PALABRA + ')(?: y (?:' + PALABRA + '))?)';
  const RE_KM = new RegExp('\\b(' + N + ')\\s*(mil)?\\s*(?:de\\s+)?(?:km|kms|kilometros?)\\b|\\b(?:kilometraje|kilometros|km)\\s*(?:de|son|es|a|:)?\\s*(' + N + ')\\s*(mil)?\\b');
  const RE_MONTO = new RegExp('(?:usd|us\\$|u\\$s|\\$)?\\s*\\b' + N + '\\s*(?:millones|millon|palos|palo|mil|lucas|k)?(?:\\s+(?:y medio|(?:con |y )?' + N + ' mil))?\\b(?:\\s*(?:de\\s+)?(?:pesos|dolares|usd|ars))?', 'g');
  const limpio = x => norm(x).replace(/u\$s|us\$|u\$d/g, 'usd ');
  const valor = (n, mil) => { const m = L.parsearMonto(n + (mil ? ' mil' : '') + ' pesos'); return m ? m.valor : 0; };
  function monto(seg) {
    const s = limpio(seg), m = s.match(/^(.*?\b(?:millones|millon|palos|palo)\b)(.*)$/);
    if (!m) return L.parsearMonto(s);
    const base = L.parsearMonto(m[1] + (/dolar|usd/.test(s) ? ' dolares' : /peso|\$/.test(s) ? ' pesos' : ''));
    if (!base) return L.parsearMonto(s);
    if (/^\s+y medio\b/.test(m[2])) base.valor += 500000;
    else { const r = m[2].match(new RegExp('^\\s+(?:con |y )?(' + N + ') mil\\b')); if (r) base.valor += valor(r[1], true); }
    return base;
  }
  const kilometros = t => { if (/\b(0 ?km|cero ?(km|kilometros?))\b/.test(t)) return 0; const m = t.match(RE_KM); return m ? valor(m[1] || m[3], m[2] || m[4]) : null; };
  const sinKm = t => t.replace(/\b(0 ?km|cero ?(km|kilometros?))\b/g, ' , ').replace(RE_KM, ' , ');
  const CORTE = /\b(precio|costo|pague|pagamos|compre|compramos|sena|ano|modelo|color|patente|dominio|lo vendo|la vendo|kilometr\w*)\b|[,;]|\.\s/;
  function tras(t, re) { const m = t.match(re); if (!m) return null; let s = t.slice(m.index + m[0].length); const c = s.search(CORTE); if (c >= 0) s = s.slice(0, c); return monto(s); }

  // ───────── datos de un vehículo ─────────
  const COLOR = /\b(blanc[oa]|negr[oa]|gris|platead[oa]|plata|roj[oa]|azul|verde|amarill[oa]|marron|beige|bordo|naranja|celeste|dorad[oa]|champagne|grafito)( (plata|oscuro|claro|perla|metalizado))?\b/;
  function datosAuto(original) {
    const t = limpio(original), d = L.detectarVehiculo(original), r = {};
    for (const k of ['marca', 'modelo', 'transmision', 'combustible']) if (d[k]) r[k] = d[k];
    const sinModelo = d.modelo === '2008' ? t.replace('2008', ' ') : t;
    const anio = sinKm(sinModelo).match(/(?:^|[^\d.,])(19[89]\d|20[0-3]\d)(?![\d.,]*\d)(?!\s*(?:pesos|dolares|mil|usd))/); if (anio) r.anio = +anio[1];
    const km = kilometros(t); if (km != null) r.kilometraje = km;
    const color = t.match(COLOR); if (color) r.color = cap(color[0]);
    if (/\bhibrid/.test(t)) r.combustible = 'Híbrido'; else if (/\belectric[oa]\b/.test(t)) r.combustible = 'Eléctrico';
    const pat = t.match(/\b(?:patente|dominio|chapa)\s*(?:es|:)?\s*((?:[a-z]\s?){2}(?:\d\s?){3}[a-z]\s?[a-z]|(?:[a-z]\s?){3}(?:\d\s?){2}\d)\b/); if (pat) r.patente = pat[1].replace(/\s/g, '').toUpperCase();
    const ver = original.match(/versi[oó]n\s+([\p{L}\d. ]+?)(?=\s*(?:,|;|$|\b(?:color|a[ñn]o|modelo|con|precio|patente|del?|de)\b|\b(?:19|20)\d\d\b))/iu);
    const extra = d.traccion || (/\b4x2\b/.test(t) ? '4x2' : null);
    if (ver) r.version = ver[1].trim().toUpperCase(); else if (d.version || extra) r.version = [d.version, extra].filter(Boolean).join(' ').toUpperCase();
    if (r.modelo) { const c = L.detectarVehiculo(r.marca + ' ' + r.modelo).carroceria; if (c) r.carroceria = c; else if (/\bsedan\b/.test(t)) r.carroceria = 'Sedán'; else if (/\bsuv\b/.test(t)) r.carroceria = 'SUV'; }
    return r;
  }
  function preciosAuto(original) {
    const t = sinKm(limpio(original)), r = {};
    const costo = tras(t, /\b(costo|pague|pagamos|(?:compre|compramos) (?:en|por|a)|precio de compra)\b/);
    const venta = tras(t.replace(/precio de compra/g, 'costo'), /\b(precio(?: de venta)?|(?:lo |la )?(?:vendo|vendemos)|sale|vale|a la venta (?:en|a|por)|pido|pedimos)\b/);
    if (costo) r.costo = costo.valor; if (venta) r.precio = venta.valor;
    if (!costo && !venta) { const m = monto(t.replace(/\b(19[89]\d|20[0-3]\d)\b(?!\s*(mil|pesos|dolares))/g, ' , ')); if (m) { r.precio = m.valor; r._m = m; } }
    const m = r._m || venta || costo; delete r._m;
    if (m) { const mon = m.moneda || (m.valor >= 1000000 ? 'ARS' : null); if (mon) r.moneda = mon; }
    if (costo && venta && costo.moneda && venta.moneda && costo.moneda !== venta.moneda) { delete r.costo; r.aviso = 'El precio de compra está en otra moneda: cargalo en la ficha.'; }
    return r;
  }

  // ───────── reconocer una unidad del stock ─────────
  const palabras = x => norm(x).split(/[^a-z0-9.]+/).map(w => w.replace(/^\.+|\.+$/g, '')).filter(Boolean);
  function unidades(texto, vehiculos) {
    const t = norm(texto), T = new Set(palabras(t)), d = L.detectarVehiculo(texto);
    for (const m of t.matchAll(/\b([a-z]{1,2}) (\d{1,2})\b/g)) T.add(m[1] + m[2]);
    const anios = [...T].filter(x => /^(19[89]|20[0-3])\d$/.test(x)), color = (t.match(COLOR) || [''])[0].slice(0, 4), junto = t.replace(/\s/g, '');
    const puntos = v => {
      const mod = palabras(v.modelo); let p = 0;
      if (mod.length && mod.every(w => T.has(w))) p = 10 + mod.length;
      else if (d.modelo && norm(v.modelo).startsWith(norm(d.modelo))) p = 10;
      else if (mod.length > 1 && mod[0].length > 2 && T.has(mod[0])) p = 8;
      else if (!d.modelo && d.marca && norm(v.marca) === norm(d.marca)) p = 4;
      if (v.patente && junto.includes(norm(v.patente).replace(/\s/g, ''))) p += 20;
      if (!p) return 0;
      if (anios.length && v.anio && norm(v.modelo) !== anios[0]) p += anios.includes(String(v.anio)) ? 5 : -3;
      if (color && norm(v.color).startsWith(color)) p += 3;
      for (const w of new Set(palabras(v.version))) if (w.length > 1 && T.has(w)) p += 2;
      return p;
    };
    const con = vehiculos.map(v => [puntos(v), v]).filter(x => x[0] > 0), max = Math.max(0, ...con.map(x => x[0]));
    return con.filter(x => x[0] === max).map(x => x[1]);
  }

  // ───────── personas ─────────
  const NO_ES_NOMBRE = new Set('por en el la los las lo un una uno hasta manana hoy ayer pasado de del que con y o pesos dolares millones millon mil a al para efectivo transferencia contado cuotas su precio stock color cliente comprador lunes martes miercoles jueves viernes sabado domingo entrega entregar vender revisar reserva sena financiado permuta dejo pago llamar'.split(' '));
  function persona(original, extra = '') {
    const re = new RegExp(/(?:^|[\s,])(?:a|para|EXTRAcliente|clienta|comprador|compradora|se llama)\s+(?:(?:el|la|un|una)\s+(?:cliente|clienta|se[ñn]ora?)\s+|cliente\s+|don\s+|do[ñn]a\s+|nombre de\s+|es\s+)?(?=([\p{L}']+(?:\s+[\p{L}']+){0,3}))/.source.replace('EXTRA', extra), 'giu');
    for (const m of original.matchAll(re)) {
      const out = [];
      for (const w of m[1].split(/\s+/)) { if (NO_ES_NOMBRE.has(norm(w)) || new RegExp('^(' + PALABRA + ')$').test(norm(w))) break; out.push(w); }
      if (out.length && !L.detectarVehiculo(out.join(' ')).modelo) return cap(out.join(' '));
    }
    return sujeto(original, 'se[ñn][óo]|reserv[óo]|dej[óo]|compr[óo]');
  }
  /** Quién hace la acción: "Juan Pérez señó…", "anotá que Ana Ruiz busca…". */
  function sujeto(original, verbos) {
    const m = original.match(new RegExp('(?:^|\\bque\\s+|\\bclient[ea]\\s+(?:nuev[oa]\\s+)?|\\bnuev[oa]\\s+client[ea]\\s+)((?!(?:el|la|un|una|los|las|se|me|le|que|quien)\\s)[\\p{L}\']+(?:\\s+[\\p{L}\']+){0,2}?)\\s*,?\\s+(?:' + verbos + ')(?=[\\s,.]|$)', 'iu'));
    return m && !new RegExp('\\b(' + 'client[ea]|auto|vehiculo|anot\\w*|agreg\\w*|registr\\w*' + ')\\b').test(norm(m[1])) && !L.detectarVehiculo(m[1]).modelo ? cap(m[1]) : null;
  }
  /** Fichas que pueden ser esa persona: nombre exacto primero; si no, las que contienen todas las palabras. */
  function clientesPorNombre(nombre, clientes) {
    const n = norm(nombre); if (!n) return [];
    const exactos = clientes.filter(c => norm(c.nombre) === n); if (exactos.length) return exactos;
    const w = n.split(' '); return clientes.filter(c => { const p = norm(c.nombre).split(' '); return w.every(x => p.includes(x)); });
  }

  // ───────── gastos ─────────
  const CATEGORIA = [[/publicidad|pauta|anuncio|instagram|facebook|meta ads/, 'Publicidad'], [/nafta|gasoil|combustible|flete|traslado|grua|peaje/, 'Traslados y combustible'], [/lavado|lavar|detailing|pulido|encerado|tapizado/, 'Lavado y detailing'],
    [/cubierta|repuesto|taller|mecanic|aceite|filtro|bateria|freno|service|embrague|chapa|pintura/, 'Taller y repuestos'], [/gestor|transferencia|tramite|patentamiento|verificacion|escriban|formulario|registro/, 'Gestoría y trámites'],
    [/sueldo|honorario|contador|jornal/, 'Sueldos y honorarios'], [/alquiler/, 'Alquiler'], [/luz|agua|gas\b|internet|telefono|seguro|limpieza/, 'Servicios'], [/impuesto|tasa|iibb|monotributo|afip|arca|municipal|patente/, 'Impuestos y tasas'], [/banco|bancari/, 'Comisiones bancarias']];
  function concepto(original, unidad) {
    let t = ' ' + original.replace(/[.,;:!¡]+(?=\s|$)/g, ' ') + ' ';
    const quitar = re => { t = t.replace(re, ' '); };
    quitar(/\s(?:anot|registr|carg|agreg|sum|guard|pon|met)[\p{L}]*(?=\s)/giu); quitar(/\s(?:nuevo\s+)?gast(?:o|os|é|e|amos)(?=\s)/giu); quitar(/\s(?:pagu[eé]|pagamos|compr[eé]|compramos|quiero|necesito|que|hoy|ayer|efectivo)(?=\s)/giu);
    quitar(new RegExp('(?:u\\$s|us\\$|usd|\\$)?\\s*(?<![\\p{L}\\d])' + N + '\\s*(?:millones|millón|millon|mil|lucas|palos|k)(?![\\p{L}])(?:\\s*(?:de\\s+)?(?:pesos|d[oó]lares|usd))?', 'giu'));
    quitar(/(?:u\$s|us\$|usd|\$)?\s*\d[\d.,]*\s*(?:pesos|d[oó]lares|usd)?(?=\s)/giu);
    if (unidad) { const m = String(unidad.modelo).split(/\s+/)[0].replace(/[^\p{L}\d]/gu, ''); quitar(new RegExp('\\s(?:(?:para|en|de|del|al|a)\\s+)?(?:el\\s+|la\\s+)?(?:' + String(unidad.marca).replace(/[^\p{L}\d ]/gu, '.') + '\\s+)?' + m + '(?=\\s).*$', 'iu')); }
    t = t.replace(/\s+/g, ' ').trim();
    for (let a; a !== t;) { a = t; t = t.replace(/^(?:un|una|de|del|en|por|para|la|el|a|al)\s+/i, '').replace(/\s+(?:un|una|de|del|en|por|para|la|el|a|al|con)$/i, '').replace(/^(?:un|una|de|del|en|por|para|la|el|a|al)$/i, ''); }
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : null;
  }

  // ───────── qué está pidiendo ─────────
  const ALTA = /\b(anot\w*|anad\w*|inclu\w*|subi|subir|tengo para cargar|registr\w*|carg\w*|guard\w*|agreg\w*|sum(a|ar|ame|emos)|ingres\w*|met[eé]\w*|pon(e|er|eme|gamos)|crea(r|me)?|dar? de alta|dame de alta|alta|incorpor\w*|compre|compramos|entro|entraron|llego|nuev[oa])\b/;
  const OBJETO = /\b(vehiculos?|autos?|coche|unidad|camioneta|pick ?up|utilitario|moto)\b/;
  const DE_CLIENTE = /\b(client[ea]|busca|buscando|quiere|le interesa|interesad[oa]|presupuesto|tiene un[ao]?|para entregar|llam(e|ar|alo|ala|arlo|arla)|seguimiento|recordame|recordatorio|visita|nota|tarea)\b/;
  const CAMBIO = /\b(cambi\w*|actualiz\w*|modific\w*|correg\w*|corrig\w*|edit\w*|pon(e|er|ele|erle|elo|ela)|dej(a|ar|alo|ala)|pas(a|alo|ala|ar)|baj(a|ar|ale|arle|alo|ala)|sub(i|ir|ile|irle|ilo|ila))\b/;
  const PREGUNTA = /^(que|cuant[oa]s?|hay|cual(es)?|como|donde|cuando|quien|a quien|tenemos|decime)\b/;
  const SECCIONES = [[/\bstock\b|vehiculos|\bautos\b/, 'vehiculos', 'Stock'], [/clientes/, 'clientes', 'Clientes'], [/\bventas\b/, 'ventas', 'Ventas'], [/seguimientos|tareas/, 'tareas', 'Seguimientos'], [/gastos/, 'ops:gastos', 'Gastos'], [/finanzas/, 'ops:finanzas', 'Finanzas'],
    [/alertas/, 'ops:alertas', 'Alertas'], [/bandeja|consultas|mensajes/, 'ops:bandeja', 'Bandeja'], [/publicaciones|la web/, 'ops:publicacion', 'Web y publicaciones'], [/oportunidades/, 'ops:oportunidades', 'Oportunidades'], [/dashboard|inicio|resumen/, 'dashboard', 'Dashboard']];

  function accionDe(t, original, stock) {
    if (/\b(vend(i|imos|io)|se vendio|(una|la|nueva|registr\w*) venta)\b/.test(t)) return 'venta';
    if (/\b(liber\w*|cancel\w*|sac\w*|anul\w*)\b.*\breserva/.test(t) || /\bno esta reservad/.test(t)) return 'liberar';
    if (/\b(reserv(a|ar|ame|amos|ala|alo|e)|senar?on|sena(r|do|da)|dejo sena|dejaron sena|seno|una sena)\b/.test(t)) return 'reserva';
    if (/\bgast(o|os|e|amos)\b/.test(t)) return 'gasto';
    if (/\b(compre|compramos)\b/.test(t) && !L.detectarVehiculo(original).modelo && CATEGORIA.some(x => x[0].test(t)) && monto(sinKm(t))) return 'gasto';
    // "poné que la SW4 tiene…", "el Focus ahora sale…": se habla de una unidad que ya está en el stock
    const dato = !/\b(nuev[oa]|busca|quiere|cliente)\b/.test(t) && t.match(/(?:^|\bque )(?:el|la) .*?\b(tiene|es|sale|vale|cuesta|esta a|queda en)\b/);
    if (dato && unidades(original, stock).length) { if (/sale|vale|cuesta|esta a|queda/.test(dato[1])) { if (monto(sinKm(t))) return 'precio'; } else return 'vehiculo_editar'; }
    const v = L.detectarVehiculo(original), cliente = DE_CLIENTE.test(t);
    if (!cliente && CAMBIO.test(t) && /\b(precio|vale|valor)\b/.test(t) && !(ALTA.test(t) && /\bnuev[oa] (vehiculo|auto|camioneta|unidad)\b/.test(t))) return 'precio';
    if (!cliente && /\b(baj|sub)\w*\b/.test(t) && monto(sinKm(t)) && unidades(original, stock).length) return 'precio';
    if (!cliente && /\b(pon(e|er|eme|gamos)?|dej(a|ar)|pas(a|ar))\b/.test(t) && !/\b(stock|nuev[oa])\b/.test(t) && new RegExp('\\ba\\s+(?:usd\\s*|\\$\\s*)?' + N).test(sinKm(t)) && monto(sinKm(t)) && unidades(original, stock).length === 1) return 'precio';
    const aPersona = /\b(anot|registr|carg|agend|agreg|sum)\w*\s+a\s+(?!(el\s+)?stock|la web|una? )/.test(t) && !/\b(anot|registr|carg|agreg|sum)\w*\s+al?\s+stock/.test(t);
    if (!cliente && !aPersona && ALTA.test(t) && (OBJETO.test(t) || v.modelo || v.marca || /\bstock\b/.test(t))) return 'vehiculo_nuevo';
    if (/\b(pague|pagamos)\b/.test(t) && monto(sinKm(t))) return 'gasto';
    if (!cliente && CAMBIO.test(t) && unidades(original, stock).length) return 'vehiculo_editar';
    return null;
  }

  function extraer(accion, original, ctx) {
    const t = limpio(original), hoy = L.hoyAR(ctx.ahora), stock = ctx.vehiculos || [], r = {};
    if (accion === 'vehiculo_nuevo') return Object.assign(datosAuto(original), preciosAuto(original));
    const u = unidades(original, accion === 'liberar' ? stock.filter(v => v.estado === 'Reservado') : stock);
    if (u.length === 1) r.unidad = u[0].id; else if (u.length > 1) r.candidatos = u.map(v => v.id);
    // el año y el modelo identifican la unidad: no son plata
    const plata = sinKm(t).replace(/\b(19[89]\d|20[0-3]\d)\b(?!\s*(mil|millones|pesos|dolares|usd))/g, ' ');
    const fecha = /\bayer\b/.test(t) ? L.sumarDias(hoy, -1) : null;
    if (accion === 'vehiculo_editar') { const d = datosAuto(original); for (const k of ['marca', 'modelo', 'carroceria']) delete d[k]; if (u[0]) { if (d.anio === u[0].anio) delete d.anio; if (d.version && norm(u[0].version).includes(norm(d.version).split(' ')[0])) delete d.version; if (d.color && norm(d.color) === norm(u[0].color)) delete d.color; } return Object.assign(r, d); }
    if (accion === 'precio') {
      const pct = t.match(new RegExp('\\b(' + N + ')\\s*(?:%|por ciento)')), m = monto(plata), signo = /\bbaj/.test(t) ? -1 : /\bsub/.test(t) ? 1 : 0;
      if (pct && signo) r.ajuste = { pct: signo * valor(pct[1]) };
      else if (m && signo && !new RegExp('\\ba\\s+(?:usd\\s*|\\$\\s*)?' + N).test(plata)) r.ajuste = { monto: signo * m.valor };
      else if (m) { r.precio = m.valor; if (m.moneda) r.moneda = m.moneda; }
    }
    if (accion === 'reserva' || accion === 'venta') { const p = persona(original); if (p) r.cliente = p; }
    if (accion === 'reserva') { const s = /\bsen(a|o)\b/.test(t) && monto(plata); if (s) r.senia = s.valor; const f = L.parsearFecha(original, ctx.ahora); if (f) r.vence = f.fecha; }
    if (accion === 'venta') {
      const s = t.match(new RegExp('\\bsena (?:de |por )?(' + RE_MONTO.source + ')')); let resto = plata;
      if (s) { const m = monto(s[1]); if (m) r.senia = m.valor; resto = plata.replace(s[0], ' '); }
      const m = monto(resto); if (m) { r.importe = m.valor; const mon = m.moneda || (m.valor >= 1000000 ? 'ARS' : null); if (mon) r.moneda = mon; }
      const f = [[/transferencia/, 'Transferencia'], [/financiad|financiacion|cuotas|credito|prendario/, 'Financiación'], [/permuta|parte de pago/, 'Permuta'], [/efectivo|contado/, 'Efectivo']].filter(x => x[0].test(t)); if (f.length) r.forma_pago = f.length > 1 ? 'Mixto' : f[0][1];
      if (fecha) r.fecha = fecha;
    }
    if (accion === 'gasto') {
      const m = monto(plata); if (m) { r.monto = m.valor; if (m.moneda) r.moneda = m.moneda; }
      const c = concepto(original, u[0]); if (c) { r.concepto = c; const cat = CATEGORIA.find(x => x[0].test(norm(c))); if (cat) r.categoria = cat[1]; }
      if (fecha) r.fecha = fecha;
    }
    return r;
  }

  function revisar(b, ctx) {
    const d = b.datos, stock = ctx.vehiculos || [], u = stock.find(v => v.id === d.unidad); b.avisos = [];
    if (d.aviso) b.avisos.push(d.aviso);
    if (u) delete d.candidatos;
    if (b.accion === 'precio' && u) {
      const actual = +(u.precio_publico || u.precio) || 0;
      if (!d.moneda) d.moneda = u.moneda_publica && u.precio_publico ? u.moneda_publica : u.moneda || 'ARS';
      if (d.ajuste && actual) { d.precio = Math.round(d.ajuste.pct ? actual * (1 + d.ajuste.pct / 100) : actual + d.ajuste.monto); delete d.ajuste; }
      if (d.precio && actual && (d.precio < actual * 0.5 || d.precio > actual * 2)) b.avisos.push('Es muy distinto del precio actual (' + L.fmtMonto(actual, d.moneda) + '). Fijate que esté bien.');
    }
    if (b.accion === 'vehiculo_nuevo' && d.modelo) {
      const igual = stock.find(v => v.estado !== 'Vendido' && ((d.patente && norm(v.patente) === norm(d.patente)) || (norm(v.modelo) === norm(d.modelo) && d.anio && v.anio === d.anio)));
      if (igual) b.avisos.push('Ya hay en stock un ' + L.describirVehiculo(igual) + '. Confirmá solo si es otro.');
    }
    if (b.accion === 'vehiculo_nuevo' && !d.precio && !d.costo && !d.moneda) d.moneda = 'ARS';
    if (b.accion === 'gasto') { d.moneda = d.moneda || 'ARS'; d.categoria = d.categoria || 'Otros'; d.fecha = d.fecha || L.hoyAR(ctx.ahora); }
    if (b.accion === 'venta') { d.fecha = d.fecha || L.hoyAR(ctx.ahora); d.forma_pago = d.forma_pago || 'Efectivo'; if (d.senia && d.importe && d.senia > d.importe) b.avisos.push('La seña es mayor que el precio.'); }
    if (b.accion === 'reserva') d.vence = d.vence || L.sumarDias(L.hoyAR(ctx.ahora), ctx.diasReserva || 7);
    const falta = { vehiculo_nuevo: ['modelo', 'marca'], vehiculo_editar: ['unidad'], precio: ['unidad', 'precio'], reserva: ['unidad'], liberar: ['unidad'], venta: ['unidad', 'cliente', 'importe'], gasto: ['monto', 'concepto'] }[b.accion].filter(k => !d[k]);
    if (b.accion === 'vehiculo_editar' && !AUTO.some(([k]) => k !== 'marca' && k !== 'modelo' && d[k] != null && d[k] !== '')) falta.push('cambios');
    if (['vehiculo_nuevo', 'venta'].includes(b.accion) && (d.precio || d.costo || d.importe) && !d.moneda) falta.push('moneda');
    b.falta = falta; b.sensible = !!ACCIONES[b.accion].sensible; b.titulo = ACCIONES[b.accion].titulo; b.campos = ACCIONES[b.accion].campos;
    b.pregunta = falta.length ? (falta[0] === 'modelo' && d.marca ? '¿Qué modelo de ' + d.marca + '?' : falta[0] === 'unidad' && d.candidatos ? '¿Cuál de estos ' + d.candidatos.length + '? Decime el año, la versión o el color.' : PREGUNTAS[falta[0]]) : null;
    const opcionales = b.accion === 'vehiculo_nuevo' ? [['anio', 'año'], ['kilometraje', 'kilómetros'], ['precio', 'precio']].filter(([k]) => d[k] == null).map(x => x[1]) : [];
    b.sugerencia = !falta.length && opcionales.length ? 'Si querés, decime también ' + opcionales.join(', ').replace(/, ([^,]*)$/, ' y $1') + '.' : null;
    return b;
  }

  function gestion(texto, ctx = {}) {
    const original = String(texto || '').trim(), t = limpio(original);
    if (!t || PREGUNTA.test(t) || /\?$/.test(original)) return null;
    const stock = (ctx.vehiculos || []).filter(v => v.estado !== 'Vendido'), c = Object.assign({}, ctx, { vehiculos: stock });
    const accion = accionDe(t, original, stock);
    return accion ? revisar({ tipo: 'gestion', accion, datos: extraer(accion, original, c), textos: [original] }, c) : null;
  }

  /** Suma lo que se dijo después ("80 mil kilómetros", "a Juan Pérez", "la gris") a un pedido que está sin confirmar. */
  function combinar(b, texto, ctx = {}) {
    const original = String(texto || '').trim(), t = limpio(original), d = b.datos, pide = b.falta[0];
    const stock = (ctx.vehiculos || []).filter(v => v.estado !== 'Vendido'), c = Object.assign({}, ctx, { vehiculos: stock });
    const n = extraer(b.accion, original, c);
    const libre = original.replace(/[.,;!¡¿?]+$/, '').replace(/^\s*(es|son|era|fue|se llama|a|para|en|de)\s+/i, '').trim();
    if (d.unidad && !/\b(no,|es el|es la|otr[oa])\b/.test(t)) { delete n.unidad; delete n.candidatos; }
    if (!d.unidad && d.candidatos) { const u = unidades(original + ' ' + (stock.find(v => v.id === d.candidatos[0]) || {}).modelo, stock.filter(v => d.candidatos.includes(v.id))); delete n.candidatos; if (u.length === 1) n.unidad = u[0].id; }
    if (pide === 'cliente' && !n.cliente && /^[\p{L}' ]{2,60}$/u.test(libre) && libre.split(/\s+/).length <= 4) n.cliente = cap(libre);
    if (pide === 'modelo' && !n.modelo && libre && !/\d{4,}/.test(libre)) { const w = libre.split(/\s+/).filter(x => norm(x) !== norm(n.marca || d.marca || '')); if (w.length && w.length <= 4) { const marca = n.marca || d.marca; if (marca) n.modelo = cap(w.join(' ')); else { n.marca = cap(w[0]); if (w.length > 1) n.modelo = cap(w.slice(1).join(' ')); } } }
    if (pide === 'marca' && !n.marca && /^[\p{L} -]{2,25}$/u.test(libre)) n.marca = cap(libre);
    if (pide === 'moneda' || (d.moneda && !n.moneda)) { if (/\bdolar|\busd|verdes/.test(t)) n.moneda = 'USD'; else if (/\bpesos?\b/.test(t)) n.moneda = 'ARS'; }
    if (b.accion === 'gasto' && pide !== 'concepto' && d.concepto && !/\b(concepto|es|fue)\b/.test(t)) { delete n.concepto; delete n.categoria; }
    if (b.accion === 'vehiculo_nuevo' && n.precio && !n.costo && /\b(compra|costo|pague)\b/.test(t) && !/\bventa\b/.test(t)) { n.costo = n.precio; delete n.precio; }
    delete d.aviso;
    for (const [k, v] of Object.entries(n)) if (v != null && v !== '') d[k] = v;
    b.textos.push(original);
    return revisar(b, c);
  }

  const CONFIRMA = /^(confirm(ar|o|ado|alo|ala|emos)|si,? confirm\w*|dale,? confirm\w*)( y guard\w*)?[.!]*$/, SI = /^(si|si si|dale|ok|okey|listo|correcto|perfecto|esta bien|guardar|guarda(lo|la)?|si,? guarda(lo|la)?|de una)[.!]*$/;
  const esConfirmar = (texto, sensible) => { const t = norm(texto); return CONFIRMA.test(t) || (!sensible && SI.test(t)); };
  const esSi = texto => SI.test(norm(texto));
  const esCancelar = texto => /^(no|cancel(ar|a|alo|ala)|no,? cancel\w*|olvidalo|dejalo|dejala|nada|borralo|no guardes( nada)?)[.!]*$/.test(norm(texto));
  /** Con un pedido abierto, solo se cambia de tema si se pide claramente otra cosa. */
  const cambiaDeTema = (texto, accion) => { const t = norm(texto); return PREGUNTA.test(t) || /\?$/.test(texto) || (accion !== 'venta' && /\b(vendi|vendimos|venta nueva|una venta)\b/.test(t)) || (accion !== 'gasto' && /\bgasto\b/.test(t)) || (accion !== 'reserva' && /^reserv/.test(t)) || (accion !== 'cliente' && /\b(nuevo cliente|cliente nuevo|un cliente)\b/.test(t)) || (accion !== 'vehiculo_nuevo' && /\bnuev[oa] (vehiculo|auto|camioneta|unidad)\b/.test(t)) || /^((anota|agenda)(me)? (a|una?) |recordame|abri|mostrame)/.test(t); };

  /** "Anotá un seguimiento para…", "agendá una visita con…", "recordame…": tarea con o sin cliente. */
  function agenda(original, ctx) {
    const t = norm(original), recordar = /^(por favor )?(recorda|avisa)/.test(t);
    if (/\b(busca|presupuesto|permuta|quiere|interesad[oa]|para entregar|telefono|como hech|completad)/.test(t)) return null;
    if (!recordar && !(/\b(anot|agend|carg|registr|agreg|pon|program)\w*\b/.test(t) && /\b(seguimiento|visita|llamad[ao]|llamar|entrega|turno|reunion|recordatorio|tarea)\b/.test(t))) return null;
    if (/\b(anot|agend|carg|registr|agreg)\w* a (?!las?\b)/.test(t)) return null;
    const tipo = /\bllam(ar|ad[ao]|arlo|arla|arle)\b/.test(t) ? 'llamada' : /\b(visita|turno|reunion)\b/.test(t) ? 'visita' : /\bentrega\b/.test(t) ? 'entrega' : /\bseguimiento\b/.test(t) ? 'seguimiento' : 'recordatorio';
    let nombre = persona(original, tipo === 'recordatorio' ? '' : 'con|de|');
    if (nombre) { const c = clientesPorNombre(nombre, ctx.clientes || []); if (c.length === 1) nombre = c[0].nombre; else if (tipo === 'recordatorio') nombre = null; }
    const f = L.parsearFecha(original, ctx.ahora), hora = L.parsearHora(original);
    const que = original.replace(/^.*?(?:record[aá]\S*|av[ií]s[aá]\S*|recordatorio|tarea)\s*(?:que\s+|de\s+|para\s+)?/i, '').replace(/\s*(?:,|\b)?(?:para\s+)?(?:(?:el\s+d[ií]a\s+(?:de\s+)?)?(?:hoy|pasado mañana|mañana)|(?:el|este|pr[oó]ximo)\s+(?:pr[oó]ximo\s+)?(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)|a\s+las?\s+\S+(?:\s+(?:y\s+\S+|de\s+la\s+(?:mañana|tarde|noche)|horas|hs))*)(?=[\s,.]|$)/gi, ' ').replace(/\s+/g, ' ').trim();
    const tarea = { tipo, detalle: tipo === 'recordatorio' ? 'Recordatorio: ' + (que || 'sin detalle') : { llamada: 'Llamar a ', visita: 'Visita de ', entrega: 'Entrega a ', seguimiento: 'Seguimiento de ' }[tipo] + (nombre || 'cliente') };
    const acciones = { tareas: [tarea] }, r = { tipo: 'registrar', acciones, aclaraciones: [], supuestos: [], texto: original };
    if (nombre) acciones.cliente = { nombre };
    else if (tipo !== 'recordatorio') { acciones.cliente = {}; r.aclaraciones.push({ campo: 'cliente', pregunta: '¿Con qué cliente?' }); }
    if (f) { tarea.fecha = f.fecha; if (f.supuesto) r.supuestos.push(f.supuesto); } else r.aclaraciones.push({ campo: 'fecha', pregunta: '¿Para qué día?' });
    if (hora) { tarea.hora = hora.hora; if (hora.supuesto) r.supuestos.push(hora.supuesto); }
    r.resumen = L.resumirAcciones(acciones);
    return r;
  }

  function navegar(original, ctx) {
    const t = norm(original); if (!/^(abri(me|r)?|anda a|ir a|vamos a|mostra(me|r)?|lleva(me)? a|ver|quiero ver)\b/.test(t)) return null;
    const s = SECCIONES.find(x => x[0].test(t)); if (s) return { tipo: 'navegar', seccion: s[1], nombre: s[2] };
    const u = unidades(original, (ctx.vehiculos || []).filter(v => v.estado !== 'Vendido')); if (u.length === 1) return { tipo: 'abrir_unidad', id: u[0].id };
    const nom = original.replace(/^.*?\b(?:ficha|cliente|clienta)\b\s*(?:de|a)?\s*/i, '').replace(/[.!]+$/, ''), c = clientesPorNombre(nom, ctx.clientes || []); if (c.length === 1) return { tipo: 'abrir_cliente', id: c[0].id };
    if (u.length > 1) return { tipo: 'consulta_unidades', ids: u.map(v => v.id) };
    return null;
  }

  function interpretar(texto, ctx = {}) {
    const original = String(texto || '').trim(), t = limpio(original);
    const nav = navegar(original, ctx); if (nav) return nav;
    if (/\b(cuanto (sale|vale|cuesta|esta|piden|pedimos)|que precio|a cuanto|precio (del?|de la)|tenes|tenemos|cuantos (km|kilometros)|que color)\b/.test(t) && !CAMBIO.test(t)) {
      const u = unidades(original, (ctx.vehiculos || []).filter(v => v.estado !== 'Vendido')); if (u.length) return { tipo: 'consulta_unidades', ids: u.map(v => v.id) };
    }
    const ag = agenda(original, ctx); if (ag) return ag;
    const g = gestion(original, ctx); if (g) return g;
    // "Quiere vender su Amarok" es un usado que ofrece, no uno que busca.
    let r = L.interpretar(original.replace(/quiere\s+(?:vender|entregar)\s+(?:su|un|una)\s+/i, 'tiene para entregar un '), ctx);
    if (r.tipo === 'registrar' && !(r.acciones.cliente && r.acciones.cliente.nombre)) {
      const n = sujeto(original, 'busca|quiere|tiene|necesita|est[áa]|tel[ée]fono|whatsapp|celular'); if (n) r = L.interpretar(original.replace(/quiere\s+(?:vender|entregar)\s+(?:su|un|una)\s+/i, 'tiene para entregar un ') + ', cliente ' + n, ctx);
    }
    if (r.tipo === 'registrar' && !r.acciones.cliente && !r.aclaraciones.some(a => a.campo === 'cliente')) r.aclaraciones.unshift({ campo: 'cliente', pregunta: '¿Cómo se llama el cliente?' });
    // "Anotá…" sin decir qué: se pregunta, no se supone que es un cliente.
    const c = r.acciones && r.acciones.cliente;
    if (r.tipo === 'desconocido' || (r.tipo === 'registrar' && c && !c.nombre && !c.telefono && !/\bclient[ea]\b/.test(t) && !r.acciones.busqueda && !r.acciones.permuta && !r.acciones.tareas)) return { tipo: 'elegir', texto: original };
    return r;
  }
  return { interpretar, gestion, combinar, revisar, unidades, clientesPorNombre, persona, esConfirmar, esSi, esCancelar, cambiaDeTema, ACCIONES };
});
