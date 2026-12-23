/* CostichCRM · lógica pura (sin DOM ni red). Se usa en el navegador y en las pruebas de Node.
   - Interpretación de comandos en español argentino → acciones tipadas.
   - Fechas y horas en hora de Argentina (UTC-3, sin horario de verano).
   - Oportunidades de compra: lectura de avisos, duplicados, costos y coincidencias. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CostichLogic = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TZ = 'America/Argentina/Buenos_Aires';
  const sinAcentos = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const norm = s => sinAcentos(s).toLowerCase().replace(/\s+/g, ' ').trim();
  const cap = s => String(s || '').split(/(\s+)/).map((w, i) => i > 0 && /^(de|del|la|las|los|y)$/i.test(w) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1)).join('');

  // ───────────── Fechas (Argentina) ─────────────
  function partesAR(ahora = new Date()) {
    const f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' });
    const p = Object.fromEntries(f.formatToParts(ahora).map(x => [x.type, x.value]));
    const dows = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute, dow: dows[p.weekday] };
  }
  const iso = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.toISOString().slice(0, 10); };
  function sumarDias(fechaIso, n) { const t = new Date(fechaIso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  function hoyAR(ahora) { const p = partesAR(ahora); return iso(p.y, p.m, p.d); }
  function dowDe(fechaIso) { return new Date(fechaIso + 'T12:00:00Z').getUTCDay(); }
  const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  const DIAS_TXT = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function fechaLarga(fechaIso, hora) {
    if (!fechaIso) return '';
    const [y, m, d] = fechaIso.split('-').map(Number);
    return DIAS_TXT[dowDe(fechaIso)] + ' ' + d + ' de ' + MESES[m - 1] + (hora ? ' a las ' + hora.slice(0, 5) : '') + (y !== partesAR().y ? ' de ' + y : '');
  }

  const NUM = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500 };
  function numeroDe(token) {
    if (token == null) return null;
    let t = norm(token);
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
    else t = t.replace(',', '.');
    if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
    // "treinta y cinco", "cuarenta"
    const parts = t.split(/\s+y\s+|\s+/).filter(Boolean);
    let total = 0, ok = false;
    for (const w of parts) { if (NUM[w] != null) { total += NUM[w]; ok = true; } else return null; }
    return ok ? total : null;
  }
  const PAL_NUM = '(?:\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?|' + Object.keys(NUM).sort((a, b) => b.length - a.length).join('|') + ')(?:\\s+y\\s+(?:' + Object.keys(NUM).join('|') + '))?';

  /** Interpreta fecha relativa. Devuelve {fecha, supuesto?} o null. */
  function parsearFecha(texto, ahora) {
    const t = norm(texto), hoy = hoyAR(ahora), dowHoy = dowDe(hoy);
    if (/\bpasado manana\b/.test(t)) return { fecha: sumarDias(hoy, 2) };
    if (/\bmanana\b/.test(t) && !/\b(a|de|por) la manana\b/.test(t.replace(/\bmanana\b(?=.*\bmanana\b)/, ''))) {
      if (/\b(?:para |el dia de )?manana\b(?! a la| de la)/.test(t) || /\bmanana (a|al|por)\b/.test(t)) return { fecha: sumarDias(hoy, 1) };
    }
    if (/\bhoy\b/.test(t)) return { fecha: hoy };
    let m = t.match(/\ben (\w+(?: y \w+)?) dias\b/) || t.match(/\bdentro de (\w+(?: y \w+)?) dias\b/);
    if (m && numeroDe(m[1]) != null) return { fecha: sumarDias(hoy, numeroDe(m[1])) };
    if (/\b(dentro de una semana|en una semana)\b/.test(t)) return { fecha: sumarDias(hoy, 7) };
    m = t.match(/\b(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?\b/);
    if (m) {
      const d = +m[1], mes = +m[2]; let y = m[3] ? +m[3] : partesAR(ahora).y; if (y < 100) y += 2000;
      let f = iso(y, mes, d); if (!m[3] && f < hoy) f = iso(y + 1, mes, d);
      return { fecha: f };
    }
    m = t.match(new RegExp('\\b(?:el )?(\\d{1,2}|' + Object.keys(NUM).join('|') + ') de (' + MESES.join('|') + ')\\b'));
    if (m) {
      const d = numeroDe(m[1]), mes = MESES.indexOf(m[2]) + 1; let y = partesAR(ahora).y; let f = iso(y, mes, d); if (f < hoy) f = iso(y + 1, mes, d);
      return { fecha: f };
    }
    m = t.match(/\b(?:el |este |el proximo |proximo |para el )?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)( que viene| proximo)?\b/);
    if (m) {
      const objetivo = DIAS.indexOf(m[1]);
      let diff = (objetivo - dowHoy + 7) % 7; let supuesto;
      if (diff === 0) { diff = 7; supuesto = 'Hoy es ' + DIAS_TXT[dowHoy] + ': lo agendé para el de la semana que viene.'; }
      if (m[2] && diff < 7 && /que viene|proximo/.test(m[2]) && false) diff += 7;
      return { fecha: sumarDias(hoy, diff), supuesto };
    }
    m = t.match(/\bel (\d{1,2})\b(?! de la| hs| horas| millones| mil)/);
    if (m && +m[1] >= 1 && +m[1] <= 31) {
      const p = partesAR(ahora); let f = iso(p.y, p.m, +m[1]); if (f < hoy) f = p.m === 12 ? iso(p.y + 1, 1, +m[1]) : iso(p.y, p.m + 1, +m[1]);
      return { fecha: f };
    }
    if (/\b(la semana que viene|la proxima semana)\b/.test(t)) return { fecha: sumarDias(hoy, ((8 - dowHoy) % 7) || 7), supuesto: 'Tomé el lunes de la semana que viene.' };
    return null;
  }

  /** Interpreta hora. Devuelve {hora:'HH:MM', supuesto?} o null. */
  function parsearHora(texto) {
    const t = norm(texto);
    if (/\b(al )?mediodia\b/.test(t)) return { hora: '12:00' };
    let m = t.match(new RegExp('\\b(?:a las|a la|tipo|tipo a las|sobre las|desde las|las) (' + PAL_NUM + ')(?:(?::|\\.|\\s?hs?\\s?)(\\d{2}))?(?: (y media|y cuarto|menos cuarto))?(?: (?:hs|horas|h))?(?: (de la manana|de la tarde|de la noche|am|pm))?'));
    if (!m) m = t.match(/\b(\d{1,2})(?::(\d{2}))\s*(?:hs|h)?\b()()/);
    if (!m) m = t.match(/\b(\d{1,2})\s?(?:hs|horas)\b()()()/);
    if (!m) return null;
    let h = numeroDe(m[1]); if (h == null || h > 23) return null;
    let min = m[2] ? +m[2] : 0; let supuesto;
    if (m[3] === 'y media') min = 30; else if (m[3] === 'y cuarto') min = 15; else if (m[3] === 'menos cuarto') { h -= 1; min = 45; }
    const franja = m[4] || '';
    if (/tarde|noche|pm/.test(franja) && h < 12) h += 12;
    else if (!franja && h >= 1 && h <= 7) { h += 12; supuesto = 'Entendí ' + String(h).padStart(2, '0') + ':' + String(min).padStart(2, '0') + ' (por la tarde).'; }
    return { hora: String(h).padStart(2, '0') + ':' + String(min).padStart(2, '0'), supuesto };
  }

  // ───────────── Montos ─────────────
  /** "40 millones de pesos" → {valor:40000000, moneda:'ARS'}; moneda null si no se dijo. */
  function parsearMonto(texto) {
    const t = norm(texto).replace(/u\$s|us\$|u\$d/g, ' usd ');
    const re = new RegExp('(usd|\\$|ars)?\\s*(' + PAL_NUM + ')(?:\\s*(millones|millon|palos|palo|mil|lucas|luca|k|m)\\b)?(?:\\s*(?:de\\s+)?(pesos|peso|ars|dolares|dolar|usd|verdes|billetes))?', 'g');
    let best = null, m;
    while ((m = re.exec(t))) {
      if (!m[2]) continue;
      if (/^\s*(km|kms|kilometros)\b/.test(t.slice(m.index + m[0].length)) || /\s(km|kms)$/.test(m[0])) continue;
      if (/^\s*(km|kms|kilometros)/.test(t.slice(m.index + m[0].length)) || /\s(km|kms)$/.test(m[0])) continue;
      const base = numeroDe(m[2]); if (base == null) continue;
      const pre = m[1] || '', mult = m[3] || '', post = m[4] || '';
      if (!pre && !mult && !post) {
        // número suelto: solo cuenta si tiene formato de monto (ej. 40.000.000)
        if (!/^\d{1,3}(\.\d{3})+$/.test(m[2]) && !(base >= 100000)) continue;
      }
      if (/^(19|20)\d{2}$/.test(m[2]) && !pre && !mult && !post) continue; // es un año
      let valor = base;
      if (/^(millones|millon|palos|palo|m)$/.test(mult)) valor = base * 1e6;
      else if (/^(mil|lucas|luca|k)$/.test(mult)) valor = base * 1e3;
      let moneda = null;
      if (/usd|dolar|verdes|billetes/.test(pre + ' ' + post)) moneda = 'USD';
      else if (/\$|ars|peso/.test(pre + ' ' + post)) moneda = 'ARS';
      else if (/palos|lucas|luca/.test(mult)) moneda = 'ARS';
      const cand = { valor: Math.round(valor), moneda };
      if (!best || cand.valor > best.valor) best = cand;
    }
    return best;
  }

  // ───────────── Vehículos ─────────────
  const MODELOS = {
    Toyota: ['Hilux', 'SW4', 'Corolla Cross', 'Corolla', 'Etios', 'Yaris', 'RAV4', 'Hiace', 'Land Cruiser'],
    Volkswagen: ['Amarok', 'Saveiro', 'Gol Trend', 'Gol', 'Polo', 'Virtus', 'Vento', 'Taos', 'T-Cross', 'Nivus', 'Tiguan', 'Suran', 'Fox', 'Up'],
    Ford: ['Ranger', 'Maverick', 'F-150', 'EcoSport', 'Territory', 'Kuga', 'Focus', 'Fiesta', 'Ka', 'Bronco', 'Transit'],
    Chevrolet: ['S10', 'Montana', 'Onix', 'Prisma', 'Cruze', 'Tracker', 'Spin', 'Equinox', 'Trailblazer', 'Corsa', 'Agile', 'Classic'],
    Fiat: ['Toro', 'Strada', 'Cronos', 'Argo', 'Mobi', 'Pulse', 'Fastback', 'Fiorino', 'Palio', 'Siena', 'Uno', 'Titano'],
    Renault: ['Alaskan', 'Oroch', 'Duster', 'Kangoo', 'Sandero Stepway', 'Sandero', 'Logan', 'Kwid', 'Captur', 'Koleos', 'Clio', 'Fluence'],
    Peugeot: ['Partner', '208', '2008', '3008', '308', '408', '207', 'Expert', 'Boxer'],
    Nissan: ['Frontier', 'Kicks', 'Versa', 'Sentra', 'March', 'X-Trail'],
    Jeep: ['Renegade', 'Compass', 'Commander', 'Wrangler', 'Grand Cherokee', 'Gladiator'],
    RAM: ['1500', '2500', 'Rampage', '700'],
    Mitsubishi: ['L200', 'Outlander', 'Montero'],
    Citroen: ['Berlingo', 'C3 Aircross', 'C3', 'C4 Cactus', 'C4', 'Jumper'],
    Honda: ['HR-V', 'CR-V', 'WR-V', 'Civic', 'City', 'Fit'],
    Hyundai: ['Tucson', 'Creta', 'Santa Fe', 'HB20', 'H1'],
    Kia: ['Sportage', 'Seltos', 'Sorento', 'Rio', 'Picanto'],
    'Mercedes-Benz': ['Sprinter', 'Clase A', 'Clase C', 'GLA', 'Vito'],
    Iveco: ['Daily'],
    BAIC: ['BJ40'], Chery: ['Tiggo'], BYD: ['Song', 'Dolphin', 'Yuan'], Haval: ['Jolion', 'H6'], 'Great Wall': ['Poer', 'Wingle'], JAC: ['T8'], Suzuki: ['Jimny', 'Vitara', 'Swift'], Audi: ['A3', 'A4', 'Q3', 'Q5'], BMW: ['X1', 'X3', 'Serie 3'],
  };
  const ALIAS_MARCA = { vw: 'Volkswagen', volkswagen: 'Volkswagen', volks: 'Volkswagen', chevy: 'Chevrolet', chevrolet: 'Chevrolet', mercedes: 'Mercedes-Benz', 'mercedes benz': 'Mercedes-Benz', citroen: 'Citroen', ram: 'RAM', dodge: 'RAM' };
  const ALIAS_MODELO = { 'sw 4': 'SW4', 's 10': 'S10', 's-10': 'S10', 'l 200': 'L200', 'eco sport': 'EcoSport', 'ecosport': 'EcoSport', 'hr v': 'HR-V', 'hrv': 'HR-V', 'crv': 'CR-V', 'cr v': 'CR-V', 'tcross': 'T-Cross', 't cross': 'T-Cross', 'f150': 'F-150', 'f 150': 'F-150', 'stepway': 'Sandero Stepway', 'hylux': 'Hilux', 'hailux': 'Hilux', 'amarock': 'Amarok' };
  const INDICE = [];
  for (const [marca, modelos] of Object.entries(MODELOS)) for (const modelo of modelos) INDICE.push({ marca, modelo, clave: norm(modelo) });
  INDICE.sort((a, b) => b.clave.length - a.clave.length);
  const escapar = s => s.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');

  /** Detecta marca/modelo/versión/año/km/transmisión en un fragmento. */
  function detectarVehiculo(fragmento) {
    let t = ' ' + norm(fragmento).replace(/[^\p{L}\p{N}\s.-]/gu, ' ') + ' ';
    for (const [a, b] of Object.entries(ALIAS_MODELO)) t = t.replace(new RegExp('\\b' + escapar(a) + '\\b', 'g'), norm(b));
    const r = {};
    for (const it of INDICE) {
      if (new RegExp('(^|\\s)' + escapar(it.clave) + '(\\s|$)').test(t)) { r.marca = it.marca; r.modelo = it.modelo; break; }
    }
    if (!r.marca) {
      for (const [a, b] of Object.entries(ALIAS_MARCA)) if (new RegExp('\\b' + escapar(a) + '\\b').test(t)) { r.marca = b; break; }
      if (!r.marca) for (const marca of Object.keys(MODELOS)) if (new RegExp('\\b' + escapar(norm(marca)) + '\\b').test(t)) { r.marca = marca; break; }
    }
    if (/\b(automatica|automatico|aut|at|caja automatica|cvt|dsg)\b/.test(t)) r.transmision = 'Automática';
    else if (/\b(manual|mt|caja manual)\b/.test(t)) r.transmision = 'Manual';
    if (/\b(diesel|gasoil|tdi|td|turbo diesel)\b/.test(t)) r.combustible = 'Diésel';
    else if (/\bnafta\b/.test(t)) r.combustible = 'Nafta';
    else if (/\bgnc\b/.test(t)) r.combustible = 'GNC';
    if (/\b4x4\b/.test(t)) r.traccion = '4x4';
    const vers = t.match(/\b(srx|srv|sr|dx|gr-sport|gr sport|highline|comfortline|trendline|v6|extreme|xlt|xls|limited|ltz|lt|high country|volcano|ranch|freedom|endurance|intense|zen|life|iconic|allure|feline|gt|titanium)\b/);
    if (vers) r.version = vers[1].toUpperCase();
    const anio = t.match(/\b(?:modelo |del |ano |año )?((?:19[89]\d|20[0-3]\d))\b(?:\s*(en adelante|para arriba|o mas nuevo|o superior))?/);
    if (anio) { r.anio = +anio[1]; if (anio[2]) r.anio_min = +anio[1]; }
    const desde = t.match(/\b(?:desde|a partir del?|mayor a)\s+(?:el\s+)?((?:19|20)\d{2})\b/);
    if (desde) { r.anio_min = +desde[1]; }
    const km = t.match(/\b(\d{1,3}(?:[.\s]\d{3})+|\d+(?:[.,]\d+)?\s*mil)\s*(?:km|kms|kilometros)\b/);
    if (km) r.kilometraje = /mil/.test(km[1]) ? Math.round(parseFloat(km[1].replace(',', '.')) * 1000) : +km[1].replace(/[.\s]/g, '');
    if (/\b(pick ?up|camioneta|chata)\b/.test(t)) r.carroceria = 'Pick-up';
    else if (/\b(suv)\b/.test(t)) r.carroceria = 'SUV';
    else if (/\bsedan\b/.test(t)) r.carroceria = 'Sedán';
    if (!r.carroceria && r.modelo && ['Hilux', 'Amarok', 'Ranger', 'S10', 'Frontier', 'Alaskan', 'Toro', 'Strada', 'Saveiro', 'Oroch', 'L200', 'Maverick', 'Montana', 'F-150', 'Titano', 'Poer', 'Gladiator', 'Rampage', '1500', '2500'].includes(r.modelo)) r.carroceria = 'Pick-up';
    return r;
  }
  const describirVehiculo = v => [v.marca, v.modelo, v.version, v.anio, v.transmision && v.transmision.toLowerCase()].filter(Boolean).join(' ');

  // ───────────── Teléfonos ─────────────
  /** Igual que public.normalizar_telefono en SQL. */
  function normalizarTelefono(t) {
    if (!t) return null;
    let d = String(t).replace(/\D/g, '');
    if (!d) return null;
    if (d.startsWith('00')) d = d.slice(2);
    if (d.startsWith('54')) d = d.slice(2);
    if (d.startsWith('9') && d.length === 11) d = d.slice(1);
    if (d.startsWith('0')) d = d.slice(1);
    if (d.length === 12 && d.substr(3, 2) === '15') d = d.slice(0, 3) + d.slice(5);
    else if (d.length === 12 && d.substr(4, 2) === '15') d = d.slice(0, 4) + d.slice(6);
    else if (d.length === 12 && d.substr(2, 2) === '15') d = d.slice(0, 2) + d.slice(4);
    if (d.length === 10) return '+549' + d;
    return '+' + d;
  }

  // ───────────── Localidades ─────────────
  const LOCALIDADES = { 'Puerto San Julián': 0, 'Comandante Luis Piedra Buena': 125, 'Puerto Santa Cruz': 160, 'Gobernador Gregores': 230, 'Puerto Deseado': 290, 'Pico Truncado': 330, 'Caleta Olivia': 360, 'Río Gallegos': 360, 'Las Heras': 390, 'El Calafate': 420, 'Comodoro Rivadavia': 440, 'Perito Moreno': 560, 'Los Antiguos': 620, 'Río Turbio': 620, 'Trelew': 800, 'Puerto Madryn': 860, 'Bahía Blanca': 1600, 'Neuquén': 1300, 'Córdoba': 2000, 'Rosario': 2100, 'Buenos Aires': 2250, 'Mendoza': 2100 };
  const ALIAS_LOC = { 'san julian': 'Puerto San Julián', 'puerto san julian': 'Puerto San Julián', 'piedra buena': 'Comandante Luis Piedra Buena', 'piedrabuena': 'Comandante Luis Piedra Buena', 'caleta': 'Caleta Olivia', 'gallegos': 'Río Gallegos', 'comodoro': 'Comodoro Rivadavia', 'deseado': 'Puerto Deseado', 'truncado': 'Pico Truncado', 'calafate': 'El Calafate', 'gregores': 'Gobernador Gregores', 'capital': 'Buenos Aires', 'caba': 'Buenos Aires', 'bs as': 'Buenos Aires', 'buenos aires': 'Buenos Aires' };
  function detectarLocalidad(texto) {
    const t = ' ' + norm(texto) + ' ';
    const keys = [...Object.keys(LOCALIDADES).map(k => [norm(k), k]), ...Object.entries(ALIAS_LOC)].sort((a, b) => b[0].length - a[0].length);
    for (const [k, v] of keys) if (t.includes(' ' + k + ' ') || t.includes(' ' + k + ',') || t.includes(' ' + k + '.')) return v;
    return null;
  }
  const distanciaKm = loc => (loc && LOCALIDADES[loc] != null ? LOCALIDADES[loc] : null);

  // ───────────── Intérprete de comandos ─────────────
  const VERBO_ALTA = /\b(anota|anotame|anote|registra|registrame|carga|cargame|guarda|guardame|agenda|agendame|agrega|agregame|suma|sumame|nuevo cliente|nueva clienta|alta de)\b/;
  function extraerNombre(original) {
    const pats = [
      /(?:anot[aá]|anotame|registr[aá]|carg[aá]|guard[aá]|agend[aá]|agreg[aá]|sum[aá])(?:me)?\s+(?:a\s+|al\s+cliente\s+|a\s+la\s+clienta\s+|al\s+|el\s+cliente\s+|la\s+clienta\s+|como\s+cliente\s+a\s+)?((?:[A-ZÁÉÍÓÚÑ][a-záéíóúñü']+)(?:\s+(?:de\s+la\s+|del\s+|de\s+)?[A-ZÁÉÍÓÚÑ][a-záéíóúñü']+){0,3})/,
      /(?:cliente|clienta|se llama|nombre(?: es)?:?)\s+((?:[A-ZÁÉÍÓÚÑ][a-záéíóúñü']+)(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñü']+){0,3})/,
      /(?:anot[aá]|anotame|registr[aá]|carg[aá]|guard[aá]|agend[aá])(?:me)?\s+(?:a\s+)?([a-záéíóúñ]+(?:\s+[a-záéíóúñ]+)?)(?=[.,]|\s+(?:busca|quiere|tiene|de|que|su|y)\b)/i,
    ];
    const NO_NOMBRE = /^(una?|el|la|que|para|llamar|llamada|visita|nota|recordatorio|tarea|cliente|clienta|hoy|manana|mañana)$/i;
    for (const re of pats) {
      const m = original.match(re);
      if (m) {
        const palabras = m[1].split(/\s+/).filter(w => !NO_NOMBRE.test(w));
        // corta en palabras que son vehículos o verbos
        const out = [];
        const resto = palabras.join(' ').match(/^(.*?)\s+de\s+(.+)$/);
        if (resto && detectarLocalidad(resto[2])) palabras.splice(0, palabras.length, ...resto[1].split(' '));
        for (const w of palabras) { if (detectarVehiculo(w).marca || /^(busca|quiere|tiene)$/i.test(w)) break; out.push(w); }
        if (out.length) return cap(out.join(' '));
      }
    }
    return null;
  }
  function extraerTelefono(original) {
    const m = original.match(/(?:tel[eé]fono|cel(?:ular)?|whats?app|wsp|wpp|n[uú]mero|contacto)\D{0,15}(\+?\d[\d\s\-().]{7,18}\d)/i) || original.match(/(\+?\b\d[\d\s\-().]{8,18}\d)\b/);
    if (!m) return null;
    const digits = m[1].replace(/\D/g, '');
    if (digits.length < 8 || /^(19|20)\d{2}$/.test(digits) || /^\d{1,3}(\.\d{3})+$/.test(m[1].trim())) return null;
    return m[1].trim();
  }
  function fragmentos(texto) {
    // separa en cláusulas por puntuación y conectores
    return texto.split(/[.;]|,\s*|\s+y\s+(?=(?:tiene|su|quiere|que|el|la|lo|le|busca|necesita|vive|es de|paga|entrega|ofrece|pide|anda|me)\b)/i).map(s => s.trim()).filter(Boolean);
  }

  function interpretar(texto, ctx = {}) {
    const original = String(texto || '').trim();
    const t = norm(original);
    const ahora = ctx.ahora || new Date();
    const r = { tipo: 'desconocido', acciones: {}, aclaraciones: [], supuestos: [], texto: original };
    if (!t) return r;

    // Consultas (no modifican datos)
    if (/^(que|cuant[oa]s?|hay|tenemos|quedan?|mostrame|decime|cual(es)?|como|donde)\b/.test(t) || /\?$/.test(original)) {
      if (/\b(como (vamos|venimos|estamos|va el mes|viene el mes)|cuanto (vendimos|facturamos|ganamos)|resultados?|facturacion|ganancia|rentabilidad|ventas del mes)\b/.test(t)) {
        r.tipo = 'consulta_resultados'; r.periodo = /\b(ano|año)\b/.test(t) ? 'anio' : 'mes'; return r;
      }
      if (/\b(agenda|tengo hoy|tengo manana|tengo para|tengo esta semana|que hay hoy|que hay para|visitas|entregas|llamadas)\b/.test(t)) {
        r.tipo = 'consulta_agenda'; r.rango = /semana/.test(t) ? 'semana' : /\bmanana\b/.test(t) ? 'manana' : 'hoy'; return r;
      }
      if (/\b(seguimientos?|a quien (tengo que )?llamar|pendientes|atrasad)/.test(t)) { r.tipo = 'consulta_seguimientos'; return r; }
      if (/\b(stock|tenemos|hay|quedan?|disponibles?|unidades|camionetas|autos)\b/.test(t)) {
        r.tipo = 'consulta_stock'; r.filtro = detectarVehiculo(original); return r;
      }
      if (/\b(oportunidad|compra|comprar)\b/.test(t)) { r.tipo = 'consulta_oportunidades'; return r; }
    }

    // Completar tarea
    if (/\b(ya (lo |la )?(llame|hable|visite|entregue|hice)|marca(la|lo)? como (hech|realizad|completad)|completa la tarea|termine (con|la))\b/.test(t)) {
      r.tipo = 'completar_tarea'; r.cliente = extraerNombre(original.replace(/^.*?\b(a|con)\s+(?=[A-ZÁÉÍÓÚ])/, 'anotá a ')) || (original.match(/\b(?:a|con)\s+([A-ZÁÉÍÓÚÑ][\wáéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][\wáéíóúñ]+)?)/) || [])[1] || null;
      if (!r.cliente) r.aclaraciones.push({ campo: 'cliente', pregunta: '¿Qué tarea o con qué cliente?' });
      return r;
    }

    // Nota
    let mNota = original.match(/(?:agreg[aá]|anot[aá]|sum[aá])(?:le)?\s+(?:una\s+)?nota\s+(?:a|para|en(?:\s+la\s+ficha\s+de)?)\s+([A-ZÁÉÍÓÚÑ][\wáéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][\wáéíóúñ]+){0,2})\s*[:,-]?\s*(.+)$/i);
    if (mNota) { r.tipo = 'registrar'; r.acciones = { cliente: { nombre: cap(mNota[1]) }, nota: mNota[2].trim() }; r.resumen = 'Nota para ' + cap(mNota[1]); return r; }

    // Registro de cliente / búsqueda / permuta / agenda
    const a = {};
    const nombre = extraerNombre(original);
    const tel = extraerTelefono(original);
    const loc = (original.match(/\b(?:es de|vive en|est[aá] en|desde)\s+([A-ZÁÉÍÓÚ][\wáéíóú]+(?:\s+[A-ZÁÉÍÓÚ][\wáéíóú]+){0,3})/) || [])[1];
    if (nombre || tel || VERBO_ALTA.test(t)) {
      a.cliente = {};
      if (nombre) a.cliente.nombre = nombre;
      if (tel) a.cliente.telefono = tel;
      const primera = fragmentos(original)[0] || '';
      const localidad = detectarLocalidad(loc || '') || (loc ? cap(loc) : null) || (/\bde\s/i.test(primera) && !detectarVehiculo(primera).modelo ? detectarLocalidad(primera.replace(/^.*?\bde\s+/i, '')) : null);
      if (localidad) a.cliente.localidad = localidad;
    }
    const partes = fragmentos(original);
    let busqueda = null, permuta = null;
    for (const p of partes) {
      const pn = norm(p);
      if (/\b(para entregar|en parte de pago|como parte de pago|en permuta|permuta|entrega como|la entrega|lo entrega|deja|para dar)\b/.test(pn) || /\btiene una?\b/.test(pn)) {
        const v = detectarVehiculo(p);
        if (v.marca || v.modelo) {
          permuta = { ...(permuta || {}), marca: v.marca, modelo: v.modelo, version: v.version, anio: v.anio, kilometraje: v.kilometraje };
          const mv = /pretende|quiere por ella|pide/.test(pn) ? parsearMonto(p) : null;
          if (mv) { permuta.valor_pretendido = mv.valor; permuta.moneda = mv.moneda || undefined; }
          continue;
        }
      }
      if (/\b(busca|buscando|anda buscando|quiere(?! que)|le interesa|interesad[oa]|necesita una?|pregunto por|consulta por)\b/.test(pn)) {
        const v = detectarVehiculo(p);
        if (v.marca || v.modelo || v.carroceria) {
          busqueda = { ...(busqueda || {}), ...v };
          const m = pn.match(/\b(?:hasta|menos de|no mas de)\s+(\d{1,3}(?:[.\s]\d{3})+|\d+\s*mil)\s*(?:km|kms)\b/);
          if (m) busqueda.km_max = /mil/.test(m[1]) ? parseInt(m[1]) * 1000 : +m[1].replace(/\D/g, '');
          delete busqueda.kilometraje;
          if (busqueda.anio && !busqueda.anio_min) { busqueda.anio_min = busqueda.anio; } delete busqueda.anio;
        }
      }
    }
    // presupuesto
    const segPres = partes.find(p => /presupuesto|tiene hasta|puede (gastar|poner|pagar)|cuenta con|hasta \$|hasta u|maximo|tope/i.test(norm(p))) || (busqueda ? partes.find(p => parsearMonto(p) && !/pretende|pide por/.test(norm(p))) : null);
    if (segPres) {
      const m = parsearMonto(segPres);
      if (m) {
        busqueda = busqueda || {};
        busqueda.presupuesto = m.valor;
        if (m.moneda) busqueda.moneda = m.moneda;
        else if (m.valor >= 1000000) { busqueda.moneda = 'ARS'; r.supuestos.push('Tomé el presupuesto en pesos.'); }
        else r.aclaraciones.push({ campo: 'moneda', pregunta: '¿El presupuesto de ' + m.valor.toLocaleString('es-AR') + ' es en pesos o en dólares?', opciones: ['ARS', 'USD'] });
      }
    }
    if (/\bfinanciaci|financiad|en cuotas|credito|prendario\b/.test(t)) (busqueda = busqueda || {}).financiacion = !/\bsin financ|no necesita financ/.test(t);
    else if (/\b(de contado|al contado|efectivo)\b/.test(t)) (busqueda = busqueda || {}).financiacion = false;
    if (busqueda) {
      if (a.cliente && a.cliente.localidad) busqueda.ciudad = a.cliente.localidad;
      busqueda.interes = describirVehiculo({ marca: busqueda.marca, modelo: busqueda.modelo, version: busqueda.version, transmision: busqueda.transmision }) + (busqueda.anio_min ? ' desde ' + busqueda.anio_min : '') || busqueda.carroceria || 'Vehículo';
      a.busqueda = busqueda;
    }
    if (permuta) a.permuta = permuta;

    // agenda
    const tareas = [];
    const reTarea = [
      ['llamada', /\b(llam(e|a|ar|alo|ala|arlo|arla|enlo)|que lo llame|que la llame|llamado|llamada|lo llamo|la llamo)\b/],
      ['visita', /\b(visita|viene a ver|pasa por la agencia|venga|vendra|viene el|viene a la agencia|lo espero|la espero|turno para ver|test drive|prueba de manejo)\b/],
      ['entrega', /\b(entrega de la unidad|entrega del auto|entrega de la camioneta|agenda la entrega|entregarle|la entrega es|entrega el)\b/],
      ['mensaje', /\b(escribile|escribirle|mandale|mandarle|enviale|whatsapp(e|ea)?le|mensaje)\b/],
      ['recordatorio', /\b(recordame|recorda(me|rme)|recordatorio|avisame)\b/],
    ];
    for (const [tipo, re] of reTarea) {
      const frag = partes.find(p => re.test(norm(p)));
      if (!frag) continue;
      if (tipo === 'entrega' && permuta && /para entregar/.test(norm(frag))) continue;
      const idx = partes.indexOf(frag);
      const contexto = [frag, partes[idx + 1] || ''].join(' ');
      const f = parsearFecha(contexto, ahora) || parsearFecha(original, ahora);
      const h = parsearHora(contexto) || parsearHora(original);
      const quien = (a.cliente && a.cliente.nombre) || 'cliente';
      const verbo = { llamada: 'Llamar a ', visita: 'Visita de ', entrega: 'Entrega a ', mensaje: 'Escribir a ', recordatorio: 'Recordatorio: ' }[tipo];
      const tarea = { tipo, detalle: tipo === 'recordatorio' ? 'Recordatorio: ' + frag.replace(/^.*?(recordame|record[aá]rme|avisame)\s*/i, '') : verbo + quien + (busqueda && busqueda.modelo && tipo !== 'entrega' ? ' (' + busqueda.modelo + ')' : '') };
      if (f) { tarea.fecha = f.fecha; if (f.supuesto) r.supuestos.push(f.supuesto); }
      else r.aclaraciones.push({ campo: 'fecha', pregunta: '¿Qué día ' + { llamada: 'lo llamo', visita: 'es la visita', entrega: 'es la entrega', mensaje: 'le escribo', recordatorio: 'te lo recuerdo' }[tipo] + '?' });
      if (h) { tarea.hora = h.hora; if (h.supuesto) r.supuestos.push(h.supuesto); }
      else if (tipo !== 'recordatorio' && f) r.supuestos.push('Sin horario: queda para todo el día.');
      if (f && f.fecha === hoyAR(ahora) && h) {
        const p = partesAR(ahora); if (h.hora < String(p.h).padStart(2, '0') + ':' + String(p.min).padStart(2, '0')) r.aclaraciones.push({ campo: 'hora', pregunta: 'Las ' + h.hora + ' de hoy ya pasaron. ¿Para cuándo lo agendo?' });
      }
      tareas.push(tarea);
    }
    if (tareas.length) a.tareas = tareas;

    if (a.cliente || a.busqueda || a.permuta || a.tareas) {
      r.tipo = 'registrar'; r.acciones = a;
      if (a.cliente && !a.cliente.nombre && !a.cliente.telefono) r.aclaraciones.push({ campo: 'cliente', pregunta: '¿Cómo se llama el cliente?' });
      if (!a.cliente && (a.busqueda || a.permuta || a.tareas)) r.aclaraciones.push({ campo: 'cliente', pregunta: '¿Para qué cliente es?' });
      if (a.busqueda && !a.busqueda.modelo && !a.busqueda.marca && !a.busqueda.carroceria) r.aclaraciones.push({ campo: 'busqueda', pregunta: '¿Qué vehículo busca?' });
      if (a.cliente && !a.cliente.telefono) r.sugerencias = ['Falta el teléfono: podés dictarlo o cargarlo en la ficha.'];
      r.resumen = resumirAcciones(a);
    }
    return r;
  }

  function fmtMonto(v, moneda) {
    if (v == null || v === '') return '';
    return (moneda === 'USD' ? 'US$ ' : '$ ') + Number(v).toLocaleString('es-AR', { maximumFractionDigits: 0 });
  }
  function resumirAcciones(a) {
    const out = [];
    if (a.cliente) out.push('Cliente: ' + (a.cliente.nombre || a.cliente.telefono || '—') + (a.cliente.telefono && a.cliente.nombre ? ' · ' + a.cliente.telefono : '') + (a.cliente.localidad ? ' · ' + a.cliente.localidad : ''));
    if (a.busqueda) out.push('Busca: ' + (a.busqueda.interes || '—') + (a.busqueda.presupuesto ? ' · presupuesto ' + fmtMonto(a.busqueda.presupuesto, a.busqueda.moneda) : '') + (a.busqueda.financiacion ? ' · con financiación' : ''));
    if (a.permuta) out.push('Permuta: ' + describirVehiculo(a.permuta) + (a.permuta.kilometraje ? ' · ' + a.permuta.kilometraje.toLocaleString('es-AR') + ' km' : ''));
    for (const t of a.tareas || []) out.push((t.detalle || t.tipo) + (t.fecha ? ' · ' + fechaLarga(t.fecha, t.hora) : ' · sin fecha'));
    if (a.nota) out.push('Nota: ' + a.nota);
    return out;
  }

  /** Busca clientes compatibles localmente (vista previa; la decisión final la toma el servidor). */
  function buscarClientes(clientes, { nombre, telefono }) {
    const tn = normalizarTelefono(telefono);
    if (tn) { const porTel = clientes.filter(c => normalizarTelefono(c.whatsapp || c.telefono) === tn); if (porTel.length) return porTel; }
    if (!nombre) return [];
    const n = norm(nombre);
    return clientes.filter(c => norm(c.nombre) === n);
  }

  // ───────────── Oportunidades de compra ─────────────
  function normalizarUrl(url) {
    if (!url) return null;
    try {
      const u = new URL(String(url).trim());
      const ml = (u.hostname + u.pathname).match(/MLA-?(\d{6,})/i);
      if (ml) return 'mercadolibre:MLA' + ml[1];
      return (u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/+$/, '')).toLowerCase();
    } catch (e) { return null; }
  }
  function origenDeUrl(url) {
    const n = normalizarUrl(url) || '';
    if (n.startsWith('mercadolibre:')) return 'MercadoLibre';
    if (/facebook\.com/.test(n)) return 'Facebook Marketplace';
    if (/kavak/.test(n)) return 'Kavak';
    if (/autocosmos/.test(n)) return 'Autocosmos';
    if (/deruedas|demotores/.test(n)) return n.split('.')[0];
    return n ? n.split('/')[0] : 'manual';
  }
  /** Lee datos del aviso desde la URL y/o el texto pegado. Todo lo leído queda como "publicado". */
  function parsearAviso(url, texto = '') {
    let slug = '';
    try { const u = new URL(url); slug = decodeURIComponent(u.pathname).replace(/MLA-?\d+/i, ' ').replace(/[-_/]+/g, ' ').replace(/\bjm\b/i, ' '); } catch (e) {}
    const fuente = slug + ' ' + texto;
    const v = detectarVehiculo(fuente);
    const tn = norm(texto);
    const precio = parsearMonto(texto.replace(/\b(19|20)\d{2}\b/g, ' '));
    const km = tn.match(/(\d{1,3}(?:\.\d{3})+|\d{4,6})\s*km/);
    const loc = detectarLocalidad(texto);
    const datos = { ...v };
    if (km) datos.kilometraje = +km[1].replace(/\./g, '');
    if (precio) { datos.precio = precio.valor; datos.moneda = precio.moneda || (precio.valor < 200000 ? 'USD' : 'ARS'); }
    if (loc) { datos.ubicacion = loc; datos.distancia_km = distanciaKm(loc); }
    const calidad = {};
    for (const k of ['marca', 'modelo', 'version', 'anio', 'kilometraje', 'transmision', 'precio', 'ubicacion']) if (datos[k] != null) calidad[k] = 'publicado';
    if (datos.distancia_km != null) calidad.distancia_km = 'estimado';
    if (precio && !precio.moneda) calidad.moneda = 'estimado';
    return { url, url_normalizada: normalizarUrl(url), origen: origenDeUrl(url), ...datos, calidad_datos: calidad };
  }
  function posibleDuplicado(op, existentes) {
    const u = op.url_normalizada || normalizarUrl(op.url);
    for (const e of existentes) {
      if (e.id === op.id) continue;
      if (u && e.url_normalizada === u) return { id: e.id, motivo: 'Mismo aviso (misma URL)' };
      if (op.marca && op.modelo && op.anio && e.modelo === op.modelo && e.marca === op.marca && +e.anio === +op.anio) {
        const kmOk = op.kilometraje && e.kilometraje && Math.abs(op.kilometraje - e.kilometraje) / Math.max(op.kilometraje, 1) < 0.03;
        const precioOk = op.precio && e.precio && op.moneda === e.moneda && Math.abs(op.precio - e.precio) / op.precio < 0.12;
        if (kmOk && (precioOk || (op.ubicacion && op.ubicacion === e.ubicacion))) return { id: e.id, motivo: 'Mismo vehículo publicado en otro sitio (mismo año y km similares)' };
      }
    }
    return null;
  }
  function bajaDePrecio(historial, precioNuevo) {
    const prev = (historial || []).filter(h => h && h.precio).slice(-1)[0];
    if (!prev || !precioNuevo || precioNuevo >= prev.precio) return null;
    return { anterior: prev.precio, nuevo: precioNuevo, pct: Math.round((1 - precioNuevo / prev.precio) * 1000) / 10 };
  }
  const aARS = (v, moneda, tc) => (v == null ? null : moneda === 'USD' ? (tc ? v * tc : null) : v);
  const percentil = (arr, p) => { if (!arr.length) return null; const s = [...arr].sort((a, b) => a - b); const i = (s.length - 1) * p; const lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };

  /**
   * Costo de llegada a Puerto San Julián, margen por escenario y precio máximo de compra.
   * Cada valor indica su tipo: publicado | confirmado | estimado | configurado.
   */
  function calcularCompra(op, params = {}, comparables = [], tc = null) {
    const p = Object.assign({ traslado_ars_por_km: 1800, acondicionamiento_ars: 450000, gestoria_ars: 350000, otros_ars: 0, margen_objetivo_pct: 12 }, params);
    const faltan = [];
    const precio = aARS(op.precio, op.moneda, tc);
    if (precio == null) faltan.push(op.precio == null ? 'precio del aviso' : 'cotización del dólar');
    const dist = op.distancia_km != null ? op.distancia_km : distanciaKm(op.ubicacion);
    const traslado = dist != null ? Math.round(dist * p.traslado_ars_por_km) : null;
    if (traslado == null) faltan.push('ubicación (para calcular traslado)');
    const gastos = { traslado: { valor: traslado, tipo: op.costo_traslado_confirmado ? 'confirmado' : 'estimado', nota: dist != null ? dist + ' km × ' + fmtMonto(p.traslado_ars_por_km, 'ARS') : 'sin ubicación' },
      acondicionamiento: { valor: p.acondicionamiento_ars, tipo: 'configurado' }, gestoria: { valor: p.gestoria_ars, tipo: 'configurado' }, otros: { valor: p.otros_ars, tipo: 'configurado' } };
    const totalGastos = Object.values(gastos).reduce((s, g) => s + (g.valor || 0), 0);
    const costoTotal = precio != null ? precio + totalGastos : null;
    const vals = comparables.map(c => aARS(c.precio, c.moneda, tc)).filter(v => v != null && v > 0);
    const escenarios = vals.length ? { pesimista: percentil(vals, 0.25), base: percentil(vals, 0.5), optimista: percentil(vals, 0.75) } : null;
    if (!escenarios) faltan.push('comparables de venta');
    const margen = escenarios && costoTotal != null ? Object.fromEntries(Object.entries(escenarios).map(([k, v]) => [k, { venta: Math.round(v), margen: Math.round(v - costoTotal), pct: Math.round((v - costoTotal) / costoTotal * 1000) / 10 }])) : null;
    const precioMaximo = escenarios ? Math.round(escenarios.base / (1 + p.margen_objetivo_pct / 100) - totalGastos) : null;
    return {
      moneda: 'ARS', tc, precio_aviso_ars: precio != null ? Math.round(precio) : null, gastos, total_gastos: totalGastos,
      costo_total: costoTotal != null ? Math.round(costoTotal) : null, escenarios: margen, precio_maximo_compra: precioMaximo,
      margen_objetivo_pct: p.margen_objetivo_pct, comparables_usados: comparables.length, faltan,
      conviene: precioMaximo != null && precio != null ? precio <= precioMaximo : null, calculado_at: new Date().toISOString(),
    };
  }

  /**
   * Tasación de una permuta a partir de comparables (avisos publicados, ventas propias o precios cargados a mano).
   * Ajusta cada comparable por año y kilometraje, descarta valores atípicos y calcula:
   *  - valor de mercado (mediana) y rango (percentiles 25–75)
   *  - precio de reventa esperado según el estado de la unidad
   *  - oferta máxima = reventa / (1 + margen) − acondicionamiento − gestoría − reparaciones
   *  - oferta inicial sugerida (un escalón por debajo, para negociar)
   * Todo en pesos; los comparables en dólares se convierten con tc (si falta, se descartan y se avisa).
   */
  function tasarPermuta(auto, comparables = [], params = {}, tc = null) {
    const p = Object.assign({ margen_objetivo_pct: 12, acondicionamiento_ars: 450000, gestoria_ars: 350000, ajuste_anio_pct: 6, ajuste_10mil_km_pct: 1.2, descuento_inicial_pct: 6 }, params);
    const FACTOR = { 'Muy bueno': 1, 'Bueno': 0.96, 'Regular': 0.9, 'Para reparar': 0.8 };
    const faltan = [], descartados = [];
    const anio = Number(auto.anio) || null, km = Number(auto.kilometraje) || null;
    const ajustados = [];
    for (const c of comparables) {
      const base = aARS(Number(c.precio), c.moneda, tc);
      if (!(base > 0)) { descartados.push(Object.assign({ motivo: c.moneda === 'USD' && !tc ? 'falta cotización del dólar' : 'sin precio' }, c)); continue; }
      let f = 1;
      if (anio && c.anio) f *= Math.pow(1 + p.ajuste_anio_pct / 100, anio - Number(c.anio));
      if (km != null && c.kilometraje != null && c.kilometraje !== '') f *= 1 - Math.max(-0.15, Math.min(0.15, (km - Number(c.kilometraje)) / 10000 * p.ajuste_10mil_km_pct / 100));
      // Las ventas propias son precio real cerrado; los avisos publicados suelen negociarse a la baja.
      if (c.tipo !== 'venta propia') f *= 0.97;
      ajustados.push(Object.assign({}, c, { precio_ars: Math.round(base), ajustado: Math.round(base * f), factor: Math.round(f * 1000) / 1000 }));
    }
    let usados = ajustados;
    if (ajustados.length >= 4) {
      const vals = ajustados.map(c => c.ajustado), q1 = percentil(vals, 0.25), q3 = percentil(vals, 0.75);
      // Margen mínimo de ±15% de la mediana: con precios muy parecidos, el rango intercuartil solo descartaría valores normales.
      const margen = Math.max(1.5 * (q3 - q1), 0.15 * percentil(vals, 0.5));
      usados = ajustados.filter(c => c.ajustado >= q1 - margen && c.ajustado <= q3 + margen);
      for (const c of ajustados) if (!usados.includes(c)) descartados.push(Object.assign({ motivo: 'precio atípico' }, c));
    }
    if (!usados.length) faltan.push('comparables con precio');
    if (!anio) faltan.push('año de la unidad');
    if (km == null) faltan.push('kilometraje');
    const vals = usados.map(c => c.ajustado);
    const mercado = vals.length ? Math.round(percentil(vals, 0.5)) : null;
    const rango = vals.length ? { desde: Math.round(percentil(vals, 0.25)), hasta: Math.round(percentil(vals, 0.75)) } : null;
    const factorEstado = FACTOR[auto.condicion] || FACTOR.Bueno;
    const reparaciones = Number(auto.reparaciones_ars) || 0;
    const gastos = p.acondicionamiento_ars + p.gestoria_ars + reparaciones;
    const reventa = mercado != null ? Math.round(mercado * factorEstado) : null;
    const redondear = v => Math.max(0, Math.floor(v / 50000) * 50000);
    const ofertaMaxima = reventa != null ? redondear(reventa / (1 + p.margen_objetivo_pct / 100) - gastos) : null;
    const ofertaInicial = ofertaMaxima != null ? redondear(ofertaMaxima * (1 - p.descuento_inicial_pct / 100)) : null;
    const confianza = usados.length >= 5 ? 'alta' : usados.length >= 3 ? 'media' : usados.length ? 'baja' : null;
    const pretendido = Number(auto.valor_pretendido) || null;
    return {
      moneda: 'ARS', tc, valor_mercado: mercado, rango, condicion: auto.condicion || 'Bueno', factor_estado: factorEstado, reventa_esperada: reventa,
      gastos: { acondicionamiento: p.acondicionamiento_ars, gestoria: p.gestoria_ars, reparaciones, total: gastos },
      margen_objetivo_pct: p.margen_objetivo_pct, oferta_maxima: ofertaMaxima, oferta_inicial: ofertaInicial,
      diferencia_pretendido: pretendido && ofertaMaxima != null ? Math.round(pretendido - ofertaMaxima) : null,
      confianza, comparables: usados, descartados, faltan, calculado_at: new Date().toISOString(),
    };
  }

  /** Lee precios pegados de un listado: "$ 25.500.000", "25,5 millones", "US$ 18.000", "18 mil dólares". */
  function extraerPrecios(texto) {
    const out = [];
    const re = /(u\$s|us\$|usd|u\$d|\$)?\s*(\d{1,3}(?:[.\s]\d{3})+|\d+(?:[.,]\d+)?)\s*(millones|millón|millon|mil|m\b)?\s*(d[oó]lares|usd)?/gi;
    let m;
    while ((m = re.exec(String(texto || '')))) {
      const [, pre, numero, escala, post] = m;
      let n = /^\d{1,3}(?:[.\s]\d{3})+$/.test(numero) ? Number(numero.replace(/[.\s]/g, '')) : Number(numero.replace(',', '.'));
      const e = (escala || '').toLowerCase();
      if (e.startsWith('mill') || e === 'm') n *= 1e6; else if (e === 'mil') n *= 1e3;
      const usd = /u/i.test(pre || '') || !!post;
      if (usd ? n >= 1000 && n <= 500000 : n >= 500000 && n <= 900000000) out.push({ precio: Math.round(n), moneda: usd ? 'USD' : 'ARS' });
    }
    return out;
  }

  /** Cruza una oportunidad con búsquedas activas. Devuelve coincidencias explicadas. */
  function coincidencias(op, { leads = [], clientes = [], vehiculos = [], tc = null, calculo = null } = {}) {
    const out = [];
    const costo = calculo && calculo.costo_total;
    for (const l of leads) {
      if (l.activa === false || ['Venta', 'Perdido', 'Cerrado'].includes(l.etapa)) continue;
      const lv = l.modelo || l.marca ? l : detectarVehiculo(l.interes || '');
      const razones = [], faltan = [];
      let score = 0;
      if (lv.modelo) { if (norm(lv.modelo) !== norm(op.modelo)) continue; score += 50; razones.push('Busca ' + lv.modelo); }
      else if (lv.marca) { if (norm(lv.marca) !== norm(op.marca)) continue; score += 25; razones.push('Busca ' + lv.marca); }
      else if (lv.carroceria) { if (lv.carroceria !== detectarVehiculo((op.marca || '') + ' ' + (op.modelo || '')).carroceria) continue; score += 15; razones.push('Busca ' + lv.carroceria); }
      else continue;
      if (l.transmision) { if (!op.transmision) faltan.push('confirmar transmisión (' + l.transmision.toLowerCase() + ')'); else if (op.transmision === l.transmision) { score += 15; razones.push('Transmisión ' + l.transmision.toLowerCase()); } else { score -= 40; razones.push('⚠ Transmisión distinta'); } }
      if (l.anio_min) { if (!op.anio) faltan.push('confirmar año'); else if (op.anio >= l.anio_min) { score += 10; razones.push('Año ' + op.anio + ' ≥ ' + l.anio_min); } else { score -= 20; razones.push('⚠ Más viejo que lo pedido (' + l.anio_min + ')'); } }
      if (l.km_max) { if (!op.kilometraje) faltan.push('confirmar kilometraje'); else if (op.kilometraje <= l.km_max) score += 5; else { score -= 10; razones.push('⚠ Más km que lo pedido'); } }
      if (l.presupuesto) {
        const pres = aARS(+l.presupuesto, l.moneda || 'ARS', tc);
        const ref = costo != null ? costo * 1.1 : aARS(op.precio, op.moneda, tc);
        if (pres != null && ref != null) {
          if (pres >= ref) { score += 20; razones.push('Presupuesto ' + fmtMonto(l.presupuesto, l.moneda) + ' alcanza'); }
          else if (pres >= ref * 0.8) { score += 5; razones.push('Presupuesto ajustado (' + fmtMonto(l.presupuesto, l.moneda) + ')'); }
          else { score -= 10; razones.push('⚠ Presupuesto bajo (' + fmtMonto(l.presupuesto, l.moneda) + ')'); }
        } else faltan.push('cotización del dólar para comparar presupuesto');
      }
      if (l.permuta) razones.push('Ofrece permuta: ' + describirVehiculo(l.permuta));
      if (l.financiacion) faltan.push('ver financiación');
      const cli = clientes.find(c => c.id === l.cliente_id);
      out.push({ lead_id: l.id, cliente_id: l.cliente_id, cliente: cli ? cli.nombre : 'Cliente', telefono: cli && (cli.whatsapp || cli.telefono), score, razones, faltan });
    }
    out.sort((a, b) => b.score - a.score);
    const enStock = vehiculos.filter(v => v.estado !== 'Vendido' && norm(v.modelo) === norm(op.modelo));
    const vendidos = vehiculos.filter(v => v.estado === 'Vendido' && norm(v.modelo) === norm(op.modelo));
    return { clientes: out.filter(x => x.score > 0), stock_mismo_modelo: enStock.length, vendidos_mismo_modelo: vendidos.length };
  }

  /** Estadísticas de la web en un período (fechas AAAA-MM-DD, hora Argentina): contactos, autos con más interés, origen y búsquedas sin stock. */
  function estadisticasWeb({ consultas = [], vehiculos = [], ventas = [], desde, hasta } = {}) {
    const dia = f => { const p = partesAR(new Date(f)); return iso(p.y, p.m, p.d); };
    const enRango = c => { if (!c.created_at) return false; const d = dia(c.created_at); return d >= desde && d <= hasta; };
    const lista = consultas.filter(c => (c.canal || 'web') === 'web' && c.estado !== 'Spam' && enRango(c));
    const tipos = { whatsapp_click: 0, consulta: 0, permuta: 0, visita: 0, busqueda: 0 };
    for (const c of lista) if (c.tipo in tipos) tipos[c.tipo]++;
    const formularios = lista.length - tipos.whatsapp_click;
    // Serie diaria (todos los días del período, aunque estén en cero).
    const porDia = [];
    for (let d = desde; d <= hasta; d = sumarDias(d, 1)) porDia.push({ fecha: d, whatsapp: 0, formularios: 0 });
    const idx = Object.fromEntries(porDia.map((x, i) => [x.fecha, i]));
    for (const c of lista) { const x = porDia[idx[dia(c.created_at)]]; if (x) x[c.tipo === 'whatsapp_click' ? 'whatsapp' : 'formularios']++; }
    // Interés por unidad.
    const porVeh = new Map();
    for (const c of lista) { if (!c.vehiculo_id) continue; const r = porVeh.get(c.vehiculo_id) || { vehiculo_id: c.vehiculo_id, whatsapp: 0, formularios: 0 }; r[c.tipo === 'whatsapp_click' ? 'whatsapp' : 'formularios']++; porVeh.set(c.vehiculo_id, r); }
    const unidades = [...porVeh.values()].map(r => Object.assign(r, { total: r.whatsapp + r.formularios, vehiculo: vehiculos.find(v => v.id === r.vehiculo_id) || null })).filter(r => r.vehiculo).sort((a, b) => b.total - a.total || b.formularios - a.formularios);
    const sinInteres = vehiculos.filter(v => v.publicar_web && v.estado === 'Disponible' && !porVeh.has(v.id));
    // Origen de las visitas que terminaron en contacto.
    const origen = {};
    for (const c of lista) {
      const k = c.campania || {}, fuente = norm(k.utm_source || '');
      const o = k.fbclid || /facebook|instagram|^fb$|^ig$|meta/.test(fuente) ? 'Facebook / Instagram' : k.gclid || /google/.test(fuente) ? 'Google' : /whatsapp/.test(fuente) ? 'WhatsApp (enlace compartido)' : fuente ? cap(k.utm_source) : 'Directo / sin campaña';
      origen[o] = (origen[o] || 0) + 1;
    }
    // Búsquedas pedidas y si hay stock que las cubra.
    const disponibles = vehiculos.filter(v => v.estado === 'Disponible');
    const busq = {};
    for (const c of lista.filter(x => x.tipo === 'busqueda')) {
      const d = c.datos || {}, nombre = d.modelo ? [d.marca, d.modelo].filter(Boolean).join(' ') : String(d.busca || c.mensaje || '').replace(/^Busca:\s*/i, '').slice(0, 60);
      if (!nombre) continue;
      const k = norm(nombre), r = busq[k] || (busq[k] = { busqueda: nombre, pedidos: 0, en_stock: 0 });
      r.pedidos++;
      r.en_stock = d.modelo ? disponibles.filter(v => norm(v.modelo) === norm(d.modelo)).length : disponibles.filter(v => k.includes(norm(v.modelo || '#'))).length;
    }
    const busquedas = Object.values(busq).sort((a, b) => (a.en_stock ? 1 : 0) - (b.en_stock ? 1 : 0) || b.pedidos - a.pedidos);
    // Ventas a clientes que llegaron por la web (contacto anterior a la venta, venta dentro del período).
    const primerContacto = {};
    for (const c of consultas) if (c.cliente_id && c.created_at && (!primerContacto[c.cliente_id] || c.created_at < primerContacto[c.cliente_id])) primerContacto[c.cliente_id] = c.created_at;
    const ventasWeb = ventas.filter(v => { if (v.estado === 'Cancelada') return false; const f = String(v.fecha || '').slice(0, 10), pc = primerContacto[v.cliente]; return f >= desde && f <= hasta && pc && dia(pc) <= f; }).length;
    return { total: lista.length, whatsapp: tipos.whatsapp_click, formularios, tipos, porDia, unidades, sinInteres, origen: Object.entries(origen).map(([fuente, n]) => ({ fuente, n })).sort((a, b) => b.n - a.n), busquedas, ventasWeb };
  }

  /** Presupuesto: precio final y saldo después de permuta y anticipo. Las cuotas no se calculan: la tasa del banco cambia y se consulta en el momento. */
  function calcularPresupuesto({ precio, descuento = 0, toma = 0, anticipo = 0, financiar = false } = {}) {
    precio = Number(precio) || 0; descuento = Math.max(0, Number(descuento) || 0); toma = Math.max(0, Number(toma) || 0); anticipo = Math.max(0, Number(anticipo) || 0);
    const errores = [];
    if (!(precio > 0)) errores.push('Falta el precio');
    if (descuento >= precio && precio > 0) errores.push('El descuento no puede ser mayor o igual al precio');
    const final = Math.max(0, precio - descuento), entrega = toma + anticipo, saldo = Math.max(0, final - entrega), aFavor = Math.max(0, entrega - final);
    return { precio, descuento, final, toma, anticipo, entrega, saldo, a_favor: aFavor, financiar: !!financiar && saldo > 0, errores };
  }

  /** Texto del presupuesto para WhatsApp (sin datos internos: ni costo ni valor máximo de toma). */
  function textoPresupuesto({ cliente = '', vehiculo = '', moneda = 'ARS', calculo, tomaDescripcion = '', vence = '', agencia = 'Costich Automotores' } = {}) {
    const m = x => fmtMonto(x, moneda), c = calculo || {};
    const nombre = String(cliente || '').trim().split(/\s+/)[0];
    const lineas = ['Hola' + (nombre ? ' ' + nombre : '') + ', te paso el presupuesto de ' + agencia + ':', '', '🚗 ' + vehiculo, '💲 Precio: ' + m(c.precio)];
    if (c.descuento) lineas.push('🎁 Descuento: −' + m(c.descuento), '✅ Precio final: ' + m(c.final));
    if (c.toma) lineas.push('🔁 Tu usado' + (tomaDescripcion ? ' (' + tomaDescripcion + ')' : '') + ': −' + m(c.toma));
    if (c.anticipo) lineas.push('💵 Anticipo: −' + m(c.anticipo));
    if (c.a_favor) lineas.push('➡ Diferencia a tu favor: ' + m(c.a_favor));
    else if (c.toma || c.anticipo) lineas.push('➡ Saldo: ' + m(c.saldo));
    if (c.financiar) lineas.push('📆 El saldo se puede financiar: te paso las cuotas con la tasa vigente del día (sujeto a aprobación).');
    if (vence) { const [y, mm, d] = String(vence).split('-'); lineas.push('', 'Válido hasta el ' + d + '/' + mm + '/' + y + '. Precio y toma sujetos a revisión del vehículo.'); }
    lineas.push('', '¿Lo charlamos? Cualquier duda, acá estoy.');
    return lineas.join('\n');
  }

  /** Seguimiento de presupuestos enviados: llamar a los N días y avisar el día antes de que venzan. */
  function alertasPresupuestos({ presupuestos = [], clientes = [], vehiculos = [], params = {}, ahora } = {}) {
    const hoy = hoyAR(ahora), seguir = Math.max(1, +((params.presupuestos || {}).seguimiento_dias) || 2), out = [];
    for (const p of presupuestos) {
      if (p.estado !== 'Enviado' || !p.created_at) continue;
      const c = clientes.find(x => x.id === p.cliente_id); if (c && c.no_contactar) continue;
      const v = vehiculos.find(x => x.id === p.vehiculo_id), auto = v ? [v.marca, v.modelo, v.anio].filter(Boolean).join(' ') : 'el auto';
      const quien = c ? c.nombre : 'el cliente', nombre = c ? String(c.nombre || '').split(/\s+/)[0] : '';
      const enviado = String(p.created_at).slice(0, 10), dias = Math.round((new Date(hoy) - new Date(enviado)) / 864e5);
      if (p.vence && p.vence < hoy) { out.push({ tipo: 'presupuesto_vencido', prioridad: 'baja', titulo: 'Venció el presupuesto de ' + quien + ' (' + auto + ')', detalle: 'Marcalo como rechazado o renovalo con precio actualizado.', entidad: 'presupuestos', entidad_id: p.id, clave_unica: 'presu-venc:' + p.id, datos: { cliente_id: p.cliente_id } }); continue; }
      if (p.vence && sumarDias(hoy, 1) === p.vence) out.push({ tipo: 'presupuesto_vence', prioridad: 'alta', titulo: 'Mañana vence el presupuesto de ' + quien + ' (' + auto + ')', detalle: 'Buen momento para un último contacto.', entidad: 'presupuestos', entidad_id: p.id, clave_unica: 'presu-vence:' + p.id,
        datos: { cliente_id: p.cliente_id, mensaje: 'Hola ' + nombre + ', ¿cómo estás? Te recuerdo que el presupuesto del ' + auto + ' vence mañana. ¿Pudiste pensarlo? Si querés lo vemos juntos.' } });
      else if (dias >= seguir) out.push({ tipo: 'presupuesto_seguimiento', prioridad: 'normal', titulo: 'Seguimiento: presupuesto de ' + quien + ' (' + auto + ')', detalle: 'Se envió hace ' + dias + ' días y sigue sin respuesta.', entidad: 'presupuestos', entidad_id: p.id, clave_unica: 'presu-seg:' + p.id,
        datos: { cliente_id: p.cliente_id, mensaje: 'Hola ' + nombre + ', ¿cómo estás? ¿Pudiste ver el presupuesto del ' + auto + '? Si tenés alguna duda o querés ajustar algo, avisame.' } });
    }
    return out;
  }

  /** Planes de financiación válidos (vienen de la configuración pública; se ignora lo que no tenga sentido). */
  function planesValidos(planes) {
    return (Array.isArray(planes) ? planes : []).map(p => ({
      nombre: String((p && p.nombre) || '').trim().slice(0, 60),
      tna: Number(p && p.tna),
      cuotas: [...new Set((Array.isArray(p && p.cuotas) ? p.cuotas : String((p && p.cuotas) || '').split(/[^\d]+/)).map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 120))].sort((a, b) => a - b),
      max_pct: Math.min(100, Math.max(1, Number(p && p.max_pct) || 100)),
      monto_max: Number(p && p.monto_max) > 0 ? Number(p.monto_max) : null,
      nota: String((p && p.nota) || '').trim().slice(0, 200),
    })).filter(p => p.nombre && Number.isFinite(p.tna) && p.tna >= 0 && p.tna <= 500 && p.cuotas.length);
  }

  /** Cuotas estimadas con sistema francés (cuota fija) sobre el saldo a financiar. No incluye IVA, seguros ni gastos. */
  function simularCuotas({ precio, anticipo = 0, plan }) {
    precio = Number(precio) || 0; anticipo = Math.max(0, Number(anticipo) || 0);
    const saldo = Math.max(0, precio - anticipo);
    if (!precio || !plan) return { saldo, opciones: [], error: precio ? null : 'precio' };
    const maxPorPct = precio * plan.max_pct / 100;
    const maximo = plan.monto_max ? Math.min(maxPorPct, plan.monto_max) : maxPorPct;
    if (!saldo) return { saldo, opciones: [], error: null };
    if (saldo > maximo + 0.5) return { saldo, opciones: [], error: 'anticipo', anticipo_minimo: Math.ceil(precio - maximo), maximo };
    const i = plan.tna / 100 / 12;
    const opciones = plan.cuotas.map(n => {
      const cuota = i ? saldo * i / (1 - Math.pow(1 + i, -n)) : saldo / n;
      return { cuotas: n, cuota: Math.round(cuota), total: Math.round(cuota * n) };
    });
    return { saldo, opciones, error: null, maximo };
  }

  /** "Avisame si entra uno así": cruza búsquedas activas con unidades disponibles que entraron (o búsquedas que llegaron) hace pocos días. */
  function alertasBusquedas({ vehiculos = [], leads = [], clientes = [], params = {}, tc = null, urlWeb = '', ahora } = {}) {
    const dias = Math.max(1, +((params.avisos || {}).busqueda_dias) || 15);
    const limite = (ahora ? new Date(ahora) : new Date()).getTime() - dias * 864e5;
    const reciente = f => f && new Date(f).getTime() >= limite;
    const out = [];
    for (const v of vehiculos) {
      if (v.estado !== 'Disponible' || !v.modelo) continue;
      const candidatos = leads.filter(l => reciente(v.created_at) || reciente(l.created_at));
      if (!candidatos.length) continue;
      const r = coincidencias(v, { leads: candidatos, clientes, vehiculos: [], tc });
      for (const m of r.clientes) {
        if (m.score < 25 || m.razones.some(x => x.includes('Transmisión distinta'))) continue;
        const c = clientes.find(x => x.id === m.cliente_id);
        if (!c || c.no_contactar) continue;
        const auto = [v.marca, v.modelo, v.version, v.anio].filter(Boolean).join(' ');
        const nombre = String(c.nombre || '').trim().split(/\s+/)[0] || '';
        const enlace = urlWeb && v.publicar_web && v.slug ? ' Lo podés ver acá: ' + urlWeb.replace(/\/$/, '') + '/web/?unidad=' + encodeURIComponent(v.slug) : '';
        out.push({ tipo: 'busqueda_coincide', prioridad: m.score >= 60 ? 'alta' : 'normal',
          titulo: 'Entró un ' + auto + ' para ' + c.nombre, detalle: m.razones.concat(m.faltan.map(x => 'Falta: ' + x)).join(' · '),
          entidad: 'vehiculos', entidad_id: v.id, clave_unica: 'busq:' + m.lead_id + ':' + v.id,
          datos: { cliente_id: c.id, lead_id: m.lead_id, vehiculo_id: v.id, puntaje: m.score,
            mensaje: 'Hola ' + nombre + ', ¿cómo estás? Te escribo de Costich Automotores: entró un ' + auto + ', parecido a lo que estabas buscando.' + enlace + ' ¿Querés que te pase fotos y precio?' } });
      }
    }
    return out.sort((a, b) => b.datos.puntaje - a.datos.puntaje);
  }

  /** Alertas operativas calculadas sobre los datos cargados (sin duplicar: cada una tiene clave única). */
  /**
   * Avisos de administración: consignaciones que vencen o hay que liquidar, trámites vencidos u observados,
   * ventas sin transferencia iniciada y comisiones impagas. clave_unica evita repetir el mismo aviso.
   * Los avisos no incluyen montos: las alertas las ve todo el equipo.
   */
  /**
   * Recordatorios de posventa: "¿cómo te fue?" a los N días, service cada M meses (hasta 3 años) y cumpleaños.
   * Solo avisa dentro de una ventana desde la fecha (para no llenar de avisos viejos), salta a quien pidió no ser
   * contactado y deja un mensaje sugerido: el equipo lo revisa y lo envía por WhatsApp (nada se manda solo).
   */
  function alertasPosventa({ ventas = [], clientes = [], vehiculos = [], params = {}, ahora } = {}) {
    const hoy = hoyAR(ahora), out = [];
    const p = Object.assign({ seguimiento_dias: 30, service_meses: 6, cumpleanios: true, ventana_dias: 14 }, params.posventa || {});
    const dif = f => Math.round((new Date(hoy) - new Date(f)) / 864e5); // días desde f (positivo = ya pasó)
    const enVentana = f => { const d = dif(f); return d >= 0 && d <= p.ventana_dias; };
    const sumarMeses = (f, m) => { const [y, mm, d] = f.split('-').map(Number); const t = new Date(Date.UTC(y, mm - 1 + m, 1)); const ultimo = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, Math.min(d, ultimo)); };
    const pila = n => String(n || '').trim().split(/\s+/)[0] || '';
    const cli = id => clientes.find(c => c.id === id);
    const contactable = c => c && !c.no_contactar;
    // Una sola venta válida por cliente y unidad (la más reciente)
    const validas = ventas.filter(v => v.estado !== 'Cancelada' && v.fecha && v.cliente);
    for (const v of validas) {
      const c = cli(v.cliente); if (!contactable(c)) continue;
      const x = vehiculos.find(u => u.id === v.vehiculo), modelo = x ? [x.marca, x.modelo].filter(Boolean).join(' ') : '', tu = modelo ? 'tu ' + modelo : 'el auto', su = modelo ? 'su ' + modelo : 'el auto';
      const fecha = String(v.fecha).slice(0, 10), nombre = pila(c.nombre);
      if (p.seguimiento_dias > 0) {
        const f = sumarDias(fecha, p.seguimiento_dias);
        if (enVentana(f)) out.push({ tipo: 'posventa_seguimiento', prioridad: 'normal', titulo: 'Posventa: preguntale a ' + c.nombre + ' cómo le va con ' + su, detalle: 'Compró hace ' + dif(fecha) + ' días. Un mensaje corto suma confianza y referidos.', entidad: 'clientes', entidad_id: c.id, clave_unica: 'posventa:' + v.id + ':' + p.seguimiento_dias,
          datos: { cliente_id: c.id, venta_id: v.id, mensaje: 'Hola ' + nombre + ', ¿cómo estás? Te escribo de Costich Automotores. ¿Cómo te está yendo con ' + tu + '? Si necesitás algo, acá estamos. ¡Saludos!' } });
      }
      if (p.service_meses > 0) {
        for (let m = p.service_meses; m <= 36; m += p.service_meses) {
          const f = sumarMeses(fecha, m);
          if (!enVentana(f)) continue;
          out.push({ tipo: 'posventa_service', prioridad: 'normal', titulo: 'Service: ' + (modelo || 'el auto') + ' de ' + c.nombre + ' cumple ' + (m % 12 === 0 ? m / 12 + (m === 12 ? ' año' : ' años') : m + ' meses'), detalle: 'Recordale el service o la revisión. Buena excusa para saber si piensa cambiar el auto.', entidad: 'clientes', entidad_id: c.id, clave_unica: 'service:' + v.id + ':' + m,
            datos: { cliente_id: c.id, venta_id: v.id, mensaje: 'Hola ' + nombre + ', ¿cómo va todo? Te escribo de Costich Automotores: ya pasaron ' + (m % 12 === 0 ? (m === 12 ? 'un año' : m / 12 + ' años') : m + ' meses') + ' desde que te llevaste ' + tu + '. Es buen momento para el service. Si querés, te recomendamos dónde hacerlo. ¡Saludos!' } });
        }
      }
    }
    if (p.cumpleanios) {
      const [y] = hoy.split('-');
      for (const c of clientes) {
        if (!contactable(c) || !c.fecha_nacimiento) continue;
        const [, mm, dd] = String(c.fecha_nacimiento).slice(0, 10).split('-');
        const f = y + '-' + mm + '-' + (mm === '02' && dd === '29' ? '28' : dd);
        const d = dif(f);
        if (d < 0 || d > 1) continue; // el día del cumpleaños (o al día siguiente si no se abrió el CRM)
        out.push({ tipo: 'cumpleanios', prioridad: 'normal', titulo: (d === 0 ? 'Hoy cumple años ' : 'Ayer cumplió años ') + c.nombre, detalle: 'Un saludo personal mantiene el vínculo.', entidad: 'clientes', entidad_id: c.id, clave_unica: 'cumple:' + c.id + ':' + y,
          datos: { cliente_id: c.id, mensaje: '¡Feliz cumpleaños, ' + pila(c.nombre) + '! Te saludamos desde Costich Automotores. Que tengas un gran día.' } });
      }
    }
    return out;
  }

  /**
   * Ranking de vendedores en un período [desde, hasta] (fechas ISO, inclusive).
   * Por vendedor: ventas, facturación y ganancia por moneda (USD convertido con el tc de cada venta para ordenar),
   * consultas web asignadas y atendidas, tiempo de respuesta (mediana) y conversión ventas / consultas.
   * Orden: cantidad de ventas, luego facturación equivalente en pesos, luego tiempo de respuesta.
   */
  function rankingVendedores({ ventas = [], consultas = [], vendedores = [], desde, hasta, horasObjetivo = 2 } = {}) {
    const fila = id => ({ id, nombre: (vendedores.find(v => v.id === id) || {}).nombre || 'Sin asignar', ventas: 0, facturacion: { ARS: 0, USD: 0 }, ganancia: { ARS: 0, USD: 0 }, equivalente_ars: 0, consultas: 0, atendidas: 0, en_objetivo: 0, tiempos: [] });
    const filas = new Map(vendedores.map(v => [v.id, fila(v.id)]));
    const de = id => { const k = id || null; if (!filas.has(k)) filas.set(k, fila(k)); return filas.get(k); };
    const enPeriodo = f => { const d = String(f || '').slice(0, 10); return d && (!desde || d >= desde) && (!hasta || d <= hasta); };
    for (const v of ventas) {
      if (v.estado === 'Cancelada' || !enPeriodo(v.fecha)) continue;
      const r = de(v.vendedor_id), m = v.moneda === 'USD' ? 'USD' : 'ARS', imp = Number(v.importe) || 0;
      r.ventas++; r.facturacion[m] += imp; r.ganancia[m] += imp - (Number(v.costo) || 0);
      r.equivalente_ars += m === 'USD' ? imp * (Number(v.tc_valor) || 0) : imp;
    }
    for (const c of consultas) {
      if (c.tipo === 'whatsapp_click' || !c.created_at || !enPeriodo(hoyAR(new Date(c.created_at)))) continue;
      const r = de(c.responsable_id);
      r.consultas++;
      if (c.atendida_at) {
        const horas = (new Date(c.atendida_at) - new Date(c.created_at)) / 3600e3;
        if (horas >= 0) { r.atendidas++; r.tiempos.push(horas); if (horas <= horasObjetivo) r.en_objetivo++; }
      }
    }
    const lista = [...filas.values()].filter(r => r.id || r.ventas || r.consultas).map(r => {
      const t = r.tiempos.length ? percentil(r.tiempos, 0.5) : null;
      const out = Object.assign({}, r, { respuesta_horas: t == null ? null : Math.round(t * 10) / 10, pct_en_objetivo: r.consultas ? Math.round(r.en_objetivo / r.consultas * 100) : null, conversion_pct: r.consultas ? Math.round(r.ventas / r.consultas * 100) : null });
      delete out.tiempos; return out;
    });
    lista.sort((a, b) => b.ventas - a.ventas || b.equivalente_ars - a.equivalente_ars || (a.respuesta_horas == null) - (b.respuesta_horas == null) || (a.respuesta_horas || 0) - (b.respuesta_horas || 0));
    lista.forEach((r, i) => { r.puesto = i + 1; });
    return lista;
  }

  /**
   * Convierte un enlace pegado en una foto o video que la web puede mostrar.
   *  - Google Drive (archivo compartido "cualquiera con el enlace"): foto → lh3.googleusercontent.com/d/ID=w1600,
   *    video → drive.google.com/file/d/ID/preview
   *  - YouTube (watch, youtu.be, shorts) → youtube-nocookie.com/embed/ID
   *  - Enlaces directos a .jpg/.png/.webp (foto) o .mp4/.webm/.mov (video)
   * Devuelve null si no se reconoce. Las carpetas de Drive no sirven: hay que compartir cada archivo o subirlo.
   */
  function medioDesdeEnlace(texto, preferir) {
    const t = String(texto || '').trim();
    if (!/^https:\/\//i.test(t)) return null;
    let u; try { u = new URL(t); } catch (e) { return null; }
    const host = u.hostname.replace(/^www\./, '');
    if (host === 'drive.google.com' || host === 'docs.google.com') {
      if (/\/folders\//.test(u.pathname)) return { error: 'carpeta' };
      const id = (u.pathname.match(/\/d\/([\w-]{20,})/) || [])[1] || (/^[\w-]{20,}$/.test(u.searchParams.get('id') || '') ? u.searchParams.get('id') : null);
      if (!id) return null;
      return preferir === 'video' ? { tipo: 'video', url: 'https://drive.google.com/file/d/' + id + '/preview', fuente: 'drive' } : { tipo: 'foto', url: 'https://lh3.googleusercontent.com/d/' + id + '=w1600', fuente: 'drive' };
    }
    if (host === 'lh3.googleusercontent.com') return { tipo: 'foto', url: t, fuente: 'drive' };
    const yt = host === 'youtu.be' ? u.pathname.slice(1) : /(^|\.)youtube(-nocookie)?\.com$/.test(host) ? (u.searchParams.get('v') || (u.pathname.match(/\/(?:shorts|embed|live)\/([\w-]{6,})/) || [])[1]) : null;
    if (yt && /^[\w-]{6,20}$/.test(yt)) return { tipo: 'video', url: 'https://www.youtube-nocookie.com/embed/' + yt, fuente: 'youtube' };
    if (/\.(mp4|webm|mov)$/i.test(u.pathname)) return { tipo: 'video', url: t, fuente: 'directo' };
    if (/\.(jpe?g|png|webp|avif)$/i.test(u.pathname) || /\/storage\/v1\/object\/public\//.test(u.pathname)) return { tipo: 'foto', url: t, fuente: 'directo' };
    return preferir === 'foto' ? { tipo: 'foto', url: t, fuente: 'otro' } : null;
  }

  /** Importe en letras para documentos: 1250000 → "un millón doscientos cincuenta mil". Centavos como "con 50/100". */
  function numeroALetras(valor) {
    const U = ['', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiún', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
    const D = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
    const C = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
    const menorMil = n => {
      if (n === 0) return '';
      if (n === 100) return 'cien';
      const c = Math.floor(n / 100), r = n % 100;
      const resto = r < 30 ? U[r] : D[Math.floor(r / 10)] + (r % 10 ? ' y ' + U[r % 10] : '');
      return [C[c], resto].filter(Boolean).join(' ');
    };
    const num = Math.abs(Number(valor) || 0), entero = Math.floor(num + 1e-9), cent = Math.round((num - entero) * 100);
    if (entero === 0) return 'cero' + (cent ? ' con ' + String(cent).padStart(2, '0') + '/100' : '');
    const partes = [];
    const milesMillon = Math.floor(entero / 1e9), millones = Math.floor((entero % 1e9) / 1e6), miles = Math.floor((entero % 1e6) / 1e3), resto = entero % 1e3;
    const millonesTotal = milesMillon * 1000 + millones;
    if (millonesTotal) {
      const t = milesMillon ? (milesMillon === 1 ? 'mil' : menorMil(milesMillon) + ' mil') + (millones ? ' ' + menorMil(millones) : '') : menorMil(millones);
      partes.push(millonesTotal === 1 ? 'un millón' : t + ' millones');
    }
    if (miles) partes.push(miles === 1 ? 'mil' : menorMil(miles) + ' mil');
    if (resto) partes.push(menorMil(resto));
    let txt = partes.join(' ');
    if (resto % 10 === 1 && resto % 100 !== 11 && !miles && !millonesTotal && entero === 1) txt = 'un';
    return txt + (cent ? ' con ' + String(cent).padStart(2, '0') + '/100' : '');
  }

  function alertasAdministracion({ consignaciones = [], expedientes = [], ventas = [], vehiculos = [], comisiones = [], params = {}, ahora } = {}) {
    const hoy = hoyAR(ahora), out = [];
    const a = Object.assign({ consignacion_dias: 7, expediente_dias: 3, transferencia_dias: 7, comision_dias: 30 }, params.avisos || {});
    const dif = f => Math.round((new Date(String(f).slice(0, 10)) - new Date(hoy)) / 864e5);
    const veh = id => vehiculos.find(v => v.id === id);
    const nombre = id => { const v = veh(id); return v ? describirVehiculo(v) : 'Unidad'; };
    const cuando = d => (d < 0 ? 'venció hace ' + -d + (d === -1 ? ' día' : ' días') : d === 0 ? 'vence hoy' : 'vence en ' + d + (d === 1 ? ' día' : ' días'));
    for (const k of consignaciones) {
      if (k.estado !== 'Activa') continue;
      const v = veh(k.vehiculo_id);
      if (v && v.estado === 'Vendido') {
        out.push({ tipo: 'consignacion_liquidar', prioridad: 'alta', titulo: 'Liquidar al dueño: ' + nombre(k.vehiculo_id) + ' ya se vendió', detalle: 'Registrá la liquidación en Consignaciones para cerrar el acuerdo con ' + (k.propietario_nombre || 'el dueño') + '.', entidad: 'consignaciones', entidad_id: k.id, clave_unica: 'consig-liq:' + k.id });
        continue;
      }
      if (k.vence) {
        const d = dif(k.vence);
        if (d <= a.consignacion_dias) out.push({ tipo: 'consignacion_vence', prioridad: d <= 2 ? 'alta' : 'normal', titulo: 'Consignación de ' + nombre(k.vehiculo_id) + ' ' + cuando(d), detalle: 'Renová el acuerdo con ' + (k.propietario_nombre || 'el dueño') + ', ajustá el precio o coordiná la devolución.', entidad: 'consignaciones', entidad_id: k.id, clave_unica: 'consig:' + k.id + ':' + k.vence + (d < 0 ? ':vencida' : '') });
      }
    }
    for (const x of expedientes) {
      if (x.estado === 'Listo') continue;
      const que = x.tipo + (x.vehiculo_id ? ' · ' + nombre(x.vehiculo_id) : '');
      if (x.estado === 'Observado') out.push({ tipo: 'tramite_observado', prioridad: 'alta', titulo: 'Trámite observado: ' + que, detalle: 'El registro o la gestoría marcó un problema. Revisá las notas del expediente.', entidad: 'expedientes', entidad_id: x.id, clave_unica: 'exp-obs:' + x.id + ':' + String(x.updated_at || '').slice(0, 10) });
      if (x.vence) {
        const d = dif(x.vence);
        const pasos = Array.isArray(x.checklist) && x.checklist.length ? ' · ' + x.checklist.filter(i => i.ok).length + '/' + x.checklist.length + ' pasos' : '';
        if (d <= a.expediente_dias) out.push({ tipo: 'tramite_vence', prioridad: d <= 0 ? 'alta' : 'normal', titulo: que + ': ' + cuando(d), detalle: 'Estado: ' + x.estado + pasos + '.', entidad: 'expedientes', entidad_id: x.id, clave_unica: 'exp:' + x.id + ':' + x.vence + (d < 0 ? ':vencido' : '') });
      }
    }
    const desde = sumarDias(hoy, -120), limite = sumarDias(hoy, -a.transferencia_dias);
    for (const v of ventas) {
      if (v.estado === 'Cancelada' || !v.fecha || v.fecha < desde || v.fecha > limite) continue;
      if (expedientes.some(x => x.venta_id === v.id && x.tipo === 'Transferencia')) continue;
      out.push({ tipo: 'transferencia_pendiente', prioridad: 'normal', titulo: 'Venta sin transferencia iniciada: ' + nombre(v.vehiculo), detalle: 'Se vendió el ' + String(v.fecha).split('-').reverse().join('/') + '. Iniciá el expediente para no demorar la entrega de papeles.', entidad: 'ventas', entidad_id: v.id, clave_unica: 'transf:' + v.id });
    }
    for (const c of comisiones) {
      if (c.estado !== 'Pendiente' || !c.created_at) continue;
      const d = -dif(String(c.created_at).slice(0, 10));
      if (d >= a.comision_dias) out.push({ tipo: 'comision_impaga', prioridad: 'normal', titulo: 'Comisión pendiente de pago hace ' + d + ' días', detalle: 'Revisala en Comisiones y registrá el pago cuando lo hagas.', entidad: 'comisiones', entidad_id: c.id, clave_unica: 'com:' + c.id + ':' + a.comision_dias });
    }
    return out;
  }

  function alertasOperativas({ vehiculos = [], tareas = [], consultas = [], params = {}, ahora } = {}) {
    const hoy = hoyAR(ahora), out = [];
    const diasStock = (params.stock && params.stock.dias_alerta) || 60;
    for (const v of vehiculos) {
      if (v.estado === 'Disponible' && v.fecha_ingreso) {
        const dias = Math.round((new Date(hoy) - new Date(v.fecha_ingreso)) / 864e5);
        if (dias >= diasStock) out.push({ tipo: 'stock_demorado', prioridad: 'normal', titulo: describirVehiculo(v) + ' lleva ' + dias + ' días en stock', detalle: 'Supera los ' + diasStock + ' días definidos. Revisá precio y publicación.', entidad: 'vehiculos', entidad_id: v.id, clave_unica: 'stock:' + v.id + ':' + diasStock });
      }
      if (v.estado === 'Reservado' && v.reserva_vence) {
        const dias = Math.round((new Date(v.reserva_vence) - new Date(hoy)) / 864e5);
        if (dias <= ((params.reservas && params.reservas.avisar_dias_antes) || 2)) out.push({ tipo: 'reserva_vence', prioridad: 'alta', titulo: 'Reserva de ' + describirVehiculo(v) + (dias < 0 ? ' vencida' : ' vence en ' + dias + ' días'), entidad: 'vehiculos', entidad_id: v.id, clave_unica: 'reserva:' + v.id + ':' + v.reserva_vence });
      }
    }
    for (const t of tareas) {
      if (t.estado !== 'Pendiente') continue;
      if (t.tipo === 'entrega' && t.fecha >= hoy && t.fecha <= sumarDias(hoy, 2)) out.push({ tipo: 'entrega_proxima', prioridad: 'alta', titulo: 'Entrega ' + fechaLarga(t.fecha, t.hora) + ': ' + t.detalle, entidad: 'tareas', entidad_id: t.id, clave_unica: 'entrega:' + t.id });
    }
    const horas = (params.consultas && params.consultas.horas_sin_atender) || 2;
    const limite = (ahora || new Date()).getTime() - horas * 3600e3;
    for (const c of consultas) if (['Nueva', 'Asignada'].includes(c.estado) && c.tipo !== 'whatsapp_click' && new Date(c.created_at).getTime() < limite) out.push({ tipo: 'consulta_sin_atender', prioridad: 'alta', titulo: 'Consulta de ' + (c.nombre || 'cliente') + ' sin atender hace más de ' + horas + ' h', entidad: 'consultas', entidad_id: c.id, clave_unica: 'sinatender:' + c.id });
    return out;
  }

  function slugVehiculo(v) {
    return norm([v.marca, v.modelo, v.version, v.anio].filter(Boolean).join(' ')).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + String(v.id || '').slice(0, 6);
  }
  // En redes no se muestra el precio: se invita a consultar. La frase depende de la unidad, así la vista previa coincide con lo publicado.
  const LLAMADOS = [
    '💬 Consultá precio y formas de pago: te respondemos al toque.',
    '📲 Pedinos el precio y coordinemos una visita para que lo veas.',
    '🔑 ¿Te gusta para vos? Consultanos precio y financiación.',
    '🤝 Escribinos y te pasamos precio, opciones de pago y toma de tu usado.',
  ];
  const CON_PRECIO = /(\$|\bu\$?s|\busd|\bars)\s*\d|\d\s*(pesos|d[oó]lares|millones|millón|palos|usd|u\$s)|\bprecio\b[^\n]*\d/i;
  const llamadoAccion = v => LLAMADOS[[...String(v.id || describirVehiculo(v))].reduce((a, c) => a + c.charCodeAt(0), 0) % LLAMADOS.length];
  const VENDIDO = '🔴 VENDIDO';
  // El post en Facebook tiene que decir "vendido" si y solo si la unidad está vendida (si se anula la venta, vuelve al texto normal).
  const avisoVendidoPendiente = (v, p) => !!(v && p && p.canal === 'facebook' && p.remote_id && (v.estado === 'Vendido') !== String(p.texto || '').startsWith(VENDIDO));
  function textoPublicacion(v, canal, cfg = {}) {
    const vendido = v.estado === 'Vendido';
    if (vendido && canal === 'whatsapp_estado') return VENDIDO + ' · ' + describirVehiculo(v) + ' · ¡Gracias por confiar!';
    const precio = v.precio_publico ? fmtMonto(v.precio_publico, v.moneda_publica || v.moneda || 'ARS') : 'Consultar';
    const lineas = [describirVehiculo(v), v.kilometraje ? Number(v.kilometraje).toLocaleString('es-AR') + ' km' : null, v.combustible, v.color].filter(Boolean);
    const enRedes = vendido || ['instagram', 'facebook', 'tiktok'].includes(canal);
    const descripcion = enRedes ? String(v.descripcion_publica || '').split('\n').filter(x => !CON_PRECIO.test(x)).join('\n').trim() : v.descripcion_publica;
    const base = (vendido ? VENDIDO + '\n¡Gracias por confiar en Costich Automotores!\n\n' : '') + '🚗 ' + lineas.join(' · ') + (enRedes ? '' : '\n💲 ' + precio) + '\n📍 Costich Automotores · Puerto San Julián' + (descripcion ? '\n\n' + descripcion : '') + (vendido ? '\n\n🔎 ¿Buscás uno parecido? Escribinos y te ayudamos a encontrarlo.' : enRedes ? '\n\n' + llamadoAccion(v) : '');
    if (canal === 'instagram' || canal === 'tiktok') return base + '\n\nRecibimos permutas · Entregas en toda Santa Cruz\nEscribinos por WhatsApp 👉 link en bio\n\n#CostichAutomotores #' + (v.marca || '').replace(/\W/g, '') + ' #' + (v.modelo || '').replace(/\W/g, '') + ' #SanJulian #SantaCruz #Usados';
    if (canal === 'facebook') return base + '\n\nRecibimos permutas y organizamos entregas en la provincia.\nEscribinos por WhatsApp' + (cfg.whatsapp ? ': wa.me/' + cfg.whatsapp : '.') ;
    if (canal === 'whatsapp_estado') return describirVehiculo(v) + ' · Consultame precio 👇';
    return base;
  }

  // Palabra clave para activar el asistente por voz ("Erick", con o sin "hey"/"oye" adelante).
  // Solo cuenta al principio de la frase, para que "anotá a Eric González" no lo active.
  const PALABRA_CLAVE = /^\s*(?:(?:hey|ey|ei|oye|hola|che)[\s,]+)?h?[eé]r+[iy](?:ck|kh?|ch|c|q)(?![a-záéíóúñ])[\s,.:;!?-]*/i;
  function detectarPalabraClave(texto) {
    const m = String(texto || '').match(PALABRA_CLAVE);
    if (!m) return { activado: false, resto: String(texto || '').trim() };
    return { activado: true, resto: String(texto).slice(m[0].length).trim() };
  }

  return { TZ, norm, cap, partesAR, hoyAR, sumarDias, fechaLarga, parsearFecha, parsearHora, parsearMonto, detectarVehiculo, describirVehiculo, normalizarTelefono,
    detectarLocalidad, distanciaKm, LOCALIDADES, interpretar, resumirAcciones, fmtMonto, buscarClientes, normalizarUrl, origenDeUrl, parsearAviso, posibleDuplicado,
    bajaDePrecio, calcularCompra, coincidencias, alertasOperativas, alertasAdministracion, alertasPosventa, alertasBusquedas, estadisticasWeb, calcularPresupuesto, textoPresupuesto, alertasPresupuestos, planesValidos, simularCuotas, rankingVendedores, medioDesdeEnlace, numeroALetras, tasarPermuta, extraerPrecios, slugVehiculo, textoPublicacion, avisoVendidoPendiente, extraerNombre, detectarPalabraClave };
});
