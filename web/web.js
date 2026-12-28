/* Web pública de Costich Automotores (mismo diseño que costichautomotores.lovable.app).
   Todo sale de CostichCRM: stock aprobado (web_catalogo), datos de contacto (web_config) y testimonios (web_testimonios).
   Las consultas entran al CRM (web_recibir_consulta) como cliente + tarea + alerta.
   Solo usa la clave pública: no puede leer costos, clientes ni datos internos. */
(function () {
  'use strict';
  const L = window.CostichLogic;
  const SUPABASE_URL = 'https://lvfcgfumjohlrqwcyuxp.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_IpaCrf4TsETUdlPeHDMGAg_1RJvSSpj';
  const BASE = '/web/';
  const main = document.getElementById('main');
  let catalogo = [], testimonios = [], config = { whatsapp: '' };

  async function llamar(fn, args) {
    if (window.COSTICH_DEMO) { const api = await window.CostichDemo.cargar(); return api.rpcPublica(fn, args || {}); }
    if (!llamar.c) llamar.c = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    return llamar.c.rpc(fn, args || {});
  }

  // Campaña de origen (utm_*, fbclid, gclid) durante la visita
  const qs = new URLSearchParams(location.search);
  const camp = JSON.parse(sessionStorage.getItem('costich_campania') || '{}');
  for (const [k, v] of qs) if (/^utm_|^(fbclid|gclid)$/.test(k)) camp[k] = v.slice(0, 120);
  sessionStorage.setItem('costich_campania', JSON.stringify(camp));
  const clave = () => (crypto.randomUUID ? crypto.randomUUID() : 'k' + Date.now() + Math.random().toString(36).slice(2));

  // ───── Utilidades ─────
  const e = (tag, attrs = {}, ...hijos) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (v === undefined || v === null || v === false) continue; if (k === 'class') n.className = v; else if (k === 'html') n.innerHTML = v; else if (k.startsWith('on')) n[k] = v; else n.setAttribute(k, v === true ? '' : v); } for (const x of hijos.flat()) if (x !== null && x !== undefined && x !== false) n.append(x instanceof Node ? x : document.createTextNode(String(x))); return n; };
  const P = {
    auto: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
    flecha: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>', atras: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>', km: '<path d="m12 14 4-4"/><path d="M3.3 19a10 10 0 1 1 17.4 0"/>',
    billete: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
    intercambio: '<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>',
    llave: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
    doc: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M10 13H8M16 17H8M16 13h-2"/>',
    brillo: '<path d="M9.9 15.5A2 2 0 0 0 8.5 14l-6.1-1.6a.5.5 0 0 1 0-1L8.5 9.9A2 2 0 0 0 9.9 8.5l1.6-6.1a.5.5 0 0 1 1 0l1.6 6.1a2 2 0 0 0 1.4 1.4l6.1 1.6a.5.5 0 0 1 0 1l-6.1 1.6a2 2 0 0 0-1.4 1.4l-1.6 6.1a.5.5 0 0 1-1 0Z"/>',
    escudo: '<path d="M20 13c0 5-3.5 7.5-7.7 9a1 1 0 0 1-.7 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.2-2.7a1.2 1.2 0 0 1 1.6 0C14.5 3.8 17 5 19 5a1 1 0 0 1 1 1Z"/><path d="m9 12 2 2 4-4"/>',
    gente: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
    billetera: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    check: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>', estrella: '<path d="M11.5 2.3a.5.5 0 0 1 1 0l2.3 4.7a2 2 0 0 0 1.5 1.1l5.2.8a.5.5 0 0 1 .3.9l-3.8 3.6a2 2 0 0 0-.6 1.8l.9 5.2a.5.5 0 0 1-.8.6l-4.6-2.5a2 2 0 0 0-1.9 0l-4.6 2.5a.5.5 0 0 1-.8-.6l.9-5.2a2 2 0 0 0-.6-1.8L1.7 9.8a.5.5 0 0 1 .3-.9l5.2-.8a2 2 0 0 0 1.5-1.1Z"/>',
    pin: '<path d="M20 10c0 5-5.5 10.2-7.4 11.8a1 1 0 0 1-1.2 0C9.5 20.2 4 15 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>', reloj: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>', ig: '<rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.4A4 4 0 1 1 12.6 8 4 4 0 0 1 16 11.4zM17.5 6.5h.01"/>',
    fb: '<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>', tt: '<path d="M9 12a4 4 0 1 0 4 4V2a5 5 0 0 0 5 5"/>',
    filtros: '<path d="M4 6h16M7 12h10M10 18h4"/>', tel: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z"/>',
    lupa: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>', compartir: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  };
  // replaceChildren escribe "null" si recibe un valor vacío: siempre se filtran antes.
  const pintar = (...hijos) => main.replaceChildren(...hijos.filter(Boolean));
  const ico = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = P[n] || ''; return s; };
  const cap = s => String(s || '').toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
  const TELEFONO = '297 508-8614', TEL_URL = 'tel:+5492975088614';
  const marcaModelo = v => [v.marca, v.modelo].filter(Boolean).map(L.nombreVehiculo).join(' ');
  const titulo = v => [marcaModelo(v), L.versionVehiculo(v.version)].filter(Boolean).join(' ');
  const pesos = n => '$ ' + Math.round(n).toLocaleString('es-AR');
  const precio = v => v.precio ? (v.moneda === 'USD' ? 'US$ ' + Math.round(v.precio).toLocaleString('es-AR') : pesos(v.precio)) : (v.estado === 'Vendido' ? 'Vendido' : 'Consultar');
  const km = v => v.kilometraje != null ? Number(v.kilometraje).toLocaleString('es-AR') + ' km' : '';
  const condicion = v => (Number(v.kilometraje) <= 100 && v.anio >= new Date().getFullYear() - 1) ? '0km' : 'Usado';
  const urlUnidad = v => BASE + '?unidad=' + encodeURIComponent(v.slug);
  const waNumero = () => String(config.whatsapp || '').replace(/\D/g, '');
  const waUrl = texto => waNumero() ? 'https://wa.me/' + waNumero() + '?text=' + encodeURIComponent(texto) : null;
  const waTexto = v => v ? 'Hola Costich Automotores, me interesa el ' + titulo(v) + (v.anio ? ' ' + v.anio : '') + ' (' + new URL(urlUnidad(v), location.href).href + '). ¿Sigue disponible?' : 'Hola Costich Automotores, quiero hacer una consulta.';
  const ir = (href) => { history.pushState(null, '', href); render(); };
  function meta(nombre, valor, prop) { let m = document.querySelector(prop ? 'meta[property="' + nombre + '"]' : 'meta[name="' + nombre + '"]'); if (!m) { m = document.createElement('meta'); m.setAttribute(prop ? 'property' : 'name', nombre); document.head.append(m); } m.setAttribute('content', valor); }

  function registrarWa(v, datos) {
    // El clic se registra como intención en el CRM (no como conversación recibida).
    llamar('web_recibir_consulta', { p: { idempotency_key: 'wa-' + clave(), tipo: 'whatsapp_click', unidad: v ? v.slug : null, pagina: location.pathname + location.search, campania: camp, datos: datos || {} } }).catch(() => {});
  }
  function botonWa(v, texto, clase) {
    const url = waUrl(waTexto(v));
    const a = e('a', { class: clase || 'btn', href: url || BASE + '#contacto', target: url ? '_blank' : null, rel: 'noopener' }, texto || 'Consultar por WhatsApp');
    if (url) a.addEventListener('click', () => registrarWa(v));
    return a;
  }
  const btnFlecha = (texto, href, clase) => e('a', { class: clase || 'btn', href }, texto, ico('flecha'));
  const cabecera = (eyebrow, titulo1, rojo, texto) => e('div', { class: 'cabecera rev' }, eyebrow ? e('span', { class: 'eyebrow' }, eyebrow) : null, e('h2', {}, titulo1 + (rojo ? ' ' : ''), rojo ? e('span', { class: 'rojo' }, rojo) : null), texto ? e('p', {}, texto) : null);

  // ───── Formularios que entran al CRM ─────
  function formulario(tipo, v, opciones = {}) {
    const k = clave();
    const err = e('div', { class: 'error', role: 'alert' });
    const campo = (label, attrs) => e('label', {}, label, e(attrs.tag || 'input', Object.assign({}, attrs, { tag: undefined })));
    const extra = {
      consulta: [campo('Mensaje', { tag: 'textarea', name: 'mensaje', rows: 3, placeholder: v ? '¿Sigue disponible? ¿Aceptan permuta?' : 'Contanos qué estás buscando' })],
      permuta: [e('div', { class: 'dos' }, campo('Marca de tu vehículo', { name: 'permuta_marca', required: true }), campo('Modelo', { name: 'permuta_modelo', required: true })), e('div', { class: 'dos' }, campo('Año', { name: 'permuta_anio', inputmode: 'numeric', pattern: '[0-9]{4}' }), campo('Kilómetros', { name: 'permuta_km', inputmode: 'numeric' })), campo('Comentarios', { tag: 'textarea', name: 'mensaje', rows: 2 })],
      visita: [e('div', { class: 'dos' }, campo('Día preferido', { name: 'dia', type: 'date', min: L.hoyAR(), required: true }), campo('Horario', { name: 'horario', tag: 'select' })), campo('Comentarios', { tag: 'textarea', name: 'mensaje', rows: 2 })],
      busqueda: [campo('¿Qué vehículo buscás?', { name: 'busca', required: true, maxlength: 120, placeholder: 'Ej.: Toyota Hilux, Amarok, un SUV…' }), e('div', { class: 'dos' }, campo('Año desde', { name: 'anio_min', inputmode: 'numeric', pattern: '(19|20)[0-9]{2}', maxlength: 4, placeholder: 'Ej.: 2018' }), campo('Transmisión', { name: 'transmision', tag: 'select' })), e('div', { class: 'dos' }, campo('Presupuesto máximo', { name: 'presupuesto', inputmode: 'numeric', maxlength: 15 }), campo('Moneda', { name: 'moneda', tag: 'select' })), campo('Comentarios', { tag: 'textarea', name: 'mensaje', rows: 2 })],
    }[tipo];
    const f = e('form', { class: 'form', novalidate: true },
      e('div', { class: 'dos' }, campo('Nombre', { name: 'nombre', required: true, autocomplete: 'name' }), campo('Teléfono', { name: 'telefono', type: 'tel', required: true, autocomplete: 'tel', inputmode: 'tel', placeholder: '2962 41-2345' })),
      tipo === 'consulta' && !opciones.conEmail ? null : campo('Email (opcional)', { name: 'email', type: 'email', autocomplete: 'email' }), extra,
      e('label', { class: 'hp', 'aria-hidden': 'true' }, 'No completar', e('input', { name: 'website', tabindex: '-1', autocomplete: 'off' })),
      err, e('button', { class: 'btn', type: 'submit' }, opciones.boton || { consulta: 'Enviar consulta', permuta: 'Pedir tasación', visita: 'Pedir visita', busqueda: 'Quiero que me avisen' }[tipo]),
      e('p', { class: 'aviso' }, opciones.aviso || 'Usamos tus datos para responder tu consulta y hacer su seguimiento.', ' ', e('a', { href: BASE + 'privacidad.html', target: '_blank', rel: 'noopener' }, 'Política de privacidad')));
    const hs = f.querySelector('select[name=horario]'); if (hs) ['Mañana (9:30 a 12)', 'Mediodía (12 a 15)', 'Tarde (15 a 19:30)'].forEach(x => hs.append(e('option', {}, x)));
    const ms = f.querySelector('select[name=moneda]'); if (ms) ['Pesos', 'Dólares'].forEach(x => ms.append(e('option', {}, x)));
    const ts = f.querySelector('select[name=transmision]'); if (ts) [['', 'Indistinta'], ['Manual', 'Manual'], ['Automática', 'Automática']].forEach(([val, txt]) => ts.append(e('option', { value: val }, txt)));
    for (const [k, val] of Object.entries(opciones.valores || {})) { const c = f.querySelector('[name=' + k + ']'); if (c && val) c.value = val; }
    if (opciones.mensaje) f.querySelector('[name=mensaje]').value = opciones.mensaje;
    f.onsubmit = async ev => {
      ev.preventDefault(); err.textContent = '';
      const d = Object.fromEntries(new FormData(f).entries());
      if (!d.nombre || d.nombre.trim().length < 2) { err.textContent = 'Ingresá tu nombre.'; return; }
      const tel = L.normalizarTelefono(d.telefono); if (!tel || tel.replace(/\D/g, '').length < 12) { err.textContent = 'Revisá el teléfono (con código de área).'; return; }
      if (!f.checkValidity()) { err.textContent = 'Completá los campos obligatorios.'; f.reportValidity(); return; }
      const datos = Object.assign({}, opciones.datos || {}); for (const x of ['permuta_marca', 'permuta_modelo', 'permuta_anio', 'permuta_km', 'dia', 'horario', 'busca', 'presupuesto', 'moneda', 'anio_min', 'transmision']) if (d[x]) datos[x] = d[x];
      if (tipo === 'busqueda' && d.busca && L.detectarVehiculo) { const dv = L.detectarVehiculo(d.busca); for (const x of ['marca', 'modelo', 'carroceria']) if (dv[x]) datos[x] = dv[x]; if (!datos.transmision && dv.transmision) datos.transmision = dv.transmision; }
      const msg = d.mensaje || (tipo === 'visita' ? 'Quiere visitar la agencia el ' + d.dia + ' (' + d.horario + ')' : tipo === 'busqueda' ? 'Busca: ' + [d.busca, d.anio_min && 'desde ' + d.anio_min, d.transmision && d.transmision.toLowerCase(), d.presupuesto && 'hasta ' + d.presupuesto + ' ' + (d.moneda || '')].filter(Boolean).join(', ') : '');
      // "Enviar por WhatsApp": se abre WhatsApp en el mismo toque (si no, el navegador lo bloquea) y la consulta igual queda en el CRM.
      let ventana = null;
      if (opciones.abrirWhatsApp && waNumero()) ventana = window.open(waUrl('Hola Costich Automotores, soy ' + d.nombre.trim() + '. ' + (msg || 'Quiero hacer una consulta.')), '_blank', 'noopener');
      const boton = f.querySelector('button[type=submit]'); boton.disabled = true; boton.textContent = 'Enviando…';
      try {
        const { error } = await llamar('web_recibir_consulta', { p: { idempotency_key: k, tipo, nombre: d.nombre, telefono: d.telefono, email: d.email, mensaje: msg, datos, unidad: v ? v.slug : null, pagina: location.pathname + location.search, campania: camp, website: d.website } });
        if (error) throw error;
        f.replaceWith(e('div', { class: 'ok', role: 'status' }, e('strong', {}, '¡Gracias, ' + d.nombre.trim().split(' ')[0] + '!'),
          e('span', {}, 'Recibimos tu ' + { consulta: 'consulta', permuta: 'pedido de tasación', visita: 'pedido de visita', busqueda: 'búsqueda' }[tipo] + (tipo === 'busqueda' ? '. Te avisamos por WhatsApp apenas entre uno así.' : '. Te contactamos a la brevedad.')),
          !ventana && waNumero() ? botonWa(v, 'También podés escribirnos por WhatsApp', 'btn oscuro sm') : null));
      } catch (x) {
        // Al reintentar se usa la misma clave: el CRM no duplica la consulta.
        err.textContent = (x && x.message && !/fetch|network/i.test(x.message) ? x.message : 'No pudimos enviar. Revisá tu conexión y volvé a intentar.');
        boton.disabled = false; boton.textContent = 'Reintentar';
      }
    };
    return f;
  }
  function pestanias(v, tipos) {
    const cont = e('div');
    const tabs = e('div', { class: 'tabs', role: 'tablist' });
    const mostrar = t => { tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.t === t))); cont.replaceChildren(formulario(t, v)); };
    for (const [t, l] of tipos) tabs.append(e('button', { type: 'button', role: 'tab', 'data-t': t, onclick: () => mostrar(t) }, l));
    mostrar(tipos[0][0]);
    return e('div', {}, tabs, cont);
  }

  // ───── Piezas ─────
  function tarjeta(v) {
    const ft = e('div', { class: 'foto', role: 'img', 'aria-label': titulo(v) });
    if (v.fotos[0]) ft.style.backgroundImage = 'url("' + v.fotos[0].replace(/"/g, '%22') + '")';
    if (v.estado !== 'Disponible') ft.append(e('span', { class: 'estado' }, v.estado.toUpperCase()));
    return e('a', { class: 'auto rev', href: urlUnidad(v) }, ft,
      e('div', { class: 'cuerpo' }, e('h4', {}, marcaModelo(v)), e('div', { class: 'version' }, L.versionVehiculo(v.version)), e('div', { class: 'precio' }, precio(v)),
        e('div', { class: 'pie' }, v.anio ? e('span', {}, ico('cal'), v.anio) : null, km(v) ? e('span', {}, ico('km'), km(v)) : null, e('b', {}, 'Ver ficha', ico('flecha')))));
  }
  function bannerFinanciacion(clase) {
    return e('div', { class: 'banner rev ' + clase }, e('div', {}, e('span', { class: 'eyebrow', style: 'display:flex;gap:8px;align-items:center' }, ico('billete'), 'Financiación a tu medida'), e('h3', {}, 'Tu anticipo puede ser el comienzo.'),
      e('p', {}, config.financiacion || 'Amplias facilidades de pago y planes a medida.'), e('p', { class: 'nota' }, 'Condiciones y aprobación a confirmar con la agencia.')),
      btnFlecha('Consultar financiación', BASE + '?p=financiacion'));
  }
  function testimonioCard(t) {
    const fig = e('figure', { class: 'testi rev' }, e('figcaption', {}, e('q', {}, t.texto.replace(/^[“"]|[”"]$/g, '')), t.detalle ? e('small', {}, t.detalle) : null));
    if (t.foto_url) fig.style.backgroundImage = 'url("' + t.foto_url.replace(/"/g, '%22') + '")';
    fig.setAttribute('role', 'img'); fig.setAttribute('aria-label', 'Entrega a un cliente de Costich Automotores' + (t.detalle ? ': ' + t.detalle : ''));
    return fig;
  }
  const redesLista = () => [['instagram', 'Instagram', 'ig'], ['facebook', 'Facebook', 'fb'], ['tiktok', 'TikTok', 'tt']].filter(([k]) => config[k]).map(([k, n, i]) => e('a', { class: 'red', href: config[k], target: '_blank', rel: 'noopener' }, ico(i), n));
  function mapa() {
    const lat = Number(config.lat || -49.310222), lng = Number(config.lng || -67.735889);
    const bbox = [lng - .015, lat - .011, lng + .015, lat + .01].map(n => n.toFixed(4)).join('%2C');
    return e('div', { class: 'mapa rev' }, e('iframe', { title: 'Mapa: ubicación de Costich Automotores', loading: 'lazy', src: 'https://www.openstreetmap.org/export/embed.html?bbox=' + bbox + '&layer=mapnik&marker=' + lat + '%2C' + lng }));
  }
  const linkMaps = () => 'https://www.google.com/maps/search/?api=1&query=' + (config.lat || -49.310222) + ',' + (config.lng || -67.735889);
  const linkLlegar = () => 'https://www.google.com/maps/dir/?api=1&destination=' + (config.lat || -49.310222) + ',' + (config.lng || -67.735889);

  // ───── Anticipo, saldo y consulta de financiación ─────
  // Las tasas bancarias cambian seguido: la web no calcula cuotas. Muestra el saldo y lleva al WhatsApp con todo armado.
  function calculadora(fijo) {
    const opciones = catalogo.filter(v => v.estado === 'Disponible' && v.precio && v.moneda !== 'USD');
    const sel = e('select', { 'aria-label': 'Vehículo' }, e('option', { value: '' }, 'Elegir vehículo del stock'), opciones.map(v => e('option', { value: v.slug }, titulo(v) + ' ' + (v.anio || ''))));
    const precioIn = e('input', { inputmode: 'numeric', placeholder: 'Seleccioná un vehículo', 'aria-label': 'Precio publicado en pesos' });
    const anticipo = e('input', { inputmode: 'numeric', placeholder: 'Ej.: 50.000.000', 'aria-label': 'Tu anticipo en pesos' });
    const usado = e('select', { 'aria-label': '¿Entregás un usado?' }, e('option', { value: '' }, 'No'), e('option', { value: 'si' }, 'Sí, quiero entregar mi usado'));
    const saldo = e('div', { class: 'saldo', 'aria-live': 'polite' }, '—');
    const num = s => Number(String(s).replace(/\D/g, '')) || 0;
    const fmtIn = inp => { const n = num(inp.value); inp.value = n ? n.toLocaleString('es-AR') : ''; };
    const calcular = () => { const p = num(precioIn.value), a = num(anticipo.value); saldo.textContent = p ? (a >= p ? 'Sin saldo: tu anticipo cubre el precio' : pesos(p - a)) : '—'; };
    sel.onchange = () => { const v = opciones.find(x => x.slug === sel.value); precioIn.value = v ? Math.round(v.precio).toLocaleString('es-AR') : ''; calcular(); };
    precioIn.oninput = () => { fmtIn(precioIn); calcular(); }; anticipo.oninput = () => { fmtIn(anticipo); calcular(); };
    if (fijo) { sel.value = fijo.slug; sel.onchange(); }
    const consultar = e('a', { class: 'btn', href: '#', target: '_blank', rel: 'noopener' }, 'Consultar cuotas por WhatsApp', ico('flecha'));
    consultar.addEventListener('click', ev => {
      const v = opciones.find(x => x.slug === sel.value) || fijo || null, p = num(precioIn.value), a = num(anticipo.value);
      const texto = 'Hola Costich Automotores, quiero consultar las cuotas de financiación' + (v ? ' para el ' + titulo(v) + ' ' + (v.anio || '') : '') + (p ? '. Precio: ' + pesos(p) : '') + (a ? '. Anticipo: ' + pesos(a) : '') + (p && a < p ? '. Saldo a financiar: ' + pesos(p - a) : '') + (usado.value ? '. Además quiero entregar mi usado' : '') + '.';
      const url = waUrl(texto);
      if (!url) { ev.preventDefault(); location.hash = 'contacto'; return; }
      consultar.href = url;
      registrarWa(v, { financiacion: true, precio: p || null, anticipo: a || null, permuta: !!usado.value });
    });
    return e('div', { class: 'calc rev' },
      e('div', { class: 'izq' }, e('h3', {}, ico('billete'), 'Anticipo y saldo a financiar'),
        fijo ? e('label', {}, 'Vehículo', e('div', { class: 'panel', style: 'padding:12px 14px' }, e('strong', {}, titulo(fijo) + ' ' + (fijo.anio || '')), e('div', { class: 'aviso' }, precio(fijo) + ' · ' + km(fijo)))) : e('label', {}, 'Vehículo', sel),
        e('label', {}, 'Precio publicado (ARS)', precioIn), e('label', {}, 'Tu anticipo (ARS)', anticipo), e('label', {}, '¿Entregás un usado?', usado)),
      e('div', { class: 'der' }, e('span', { class: 'eyebrow', style: 'margin:0;color:#cdbfc1' }, 'Saldo a financiar'), e('div', { class: 'linea' }), saldo,
        e('p', { class: 'aviso' }, 'Las tasas cambian seguido: te pasamos por WhatsApp las cuotas vigentes del día para tu saldo. Requisitos y aprobación se confirman con la agencia.'), consultar));
  }

  // ───── Páginas ─────
  function inicio() {
    document.title = 'Costich Automotores — Autos usados y 0km en Puerto San Julián';
    const servicios = [['intercambio', 'Compra y venta', 'Operaciones ágiles, transparentes y seguras.'], ['billete', 'Financiación', 'Planes accesibles, a tu medida.'], ['llave', 'Consignación', 'Vendemos tu auto por vos, al mejor precio.'], ['doc', 'Gestoría', 'Trámites y transferencias sin vueltas.']];
    const razones = [['brillo', 'Atención personalizada', 'Te asesoramos en cada paso.'], ['escudo', 'Transparencia y confianza', 'Operaciones claras y seguras.'], ['auto', 'Amplia variedad', 'Stock seleccionado de usados y 0km.'], ['billetera', 'Financiación accesible', 'Planes que se adaptan a vos.'], ['check', 'Seguridad garantizada', 'Documentación verificada.'], ['gente', 'Experiencia comprobada', 'Años de trayectoria en el rubro.']];

    // Filtros del stock
    const disp = catalogo.filter(v => v.estado !== 'Vendido');
    const sel = (label, vals) => e('select', { 'aria-label': label }, e('option', { value: '' }, label), vals.map(([val, txt]) => e('option', { value: val }, txt)));
    const unicos = f => [...new Set(disp.map(f).filter(Boolean))];
    const fMarca = sel('Todas las marcas', unicos(v => marcaModelo({ marca: v.marca })).sort().map(m => [m, m]));
    const fPrecio = sel('Cualquier precio', [['0-30000000', 'Hasta $30M'], ['30000000-50000000', '$30M a $50M'], ['50000000-', 'Más de $50M']]);
    const fAnio = sel('Todos los años', unicos(v => v.anio).sort((a, b) => b - a).map(a => [a, a]));
    const fComb = sel('Combustible', unicos(v => v.combustible).map(c => [L.norm(c), cap(c)]).filter((x, i, s) => s.findIndex(y => y[0] === x[0]) === i));
    const fTrans = sel('Transmisión', unicos(v => v.transmision).map(c => [L.norm(c), cap(c)]).filter((x, i, s) => s.findIndex(y => y[0] === x[0]) === i));
    const fCond = sel('Usados y 0km', [['Usado', 'Usado'], ['0km', '0km']]);
    const fOrden = e('select', { 'aria-label': 'Ordenar' }, [['recientes', 'Más recientes'], ['menor', 'Menor precio'], ['mayor', 'Mayor precio'], ['anio', 'Más nuevos (año)']].map(([v, t]) => e('option', { value: v }, t)));
    const grid = e('div', { class: 'grid', 'aria-live': 'polite' });
    const panelBusqueda = e('div', { class: 'panel', hidden: true, style: 'margin-bottom:24px' }, e('h3', { style: 'font-size:20px;margin-bottom:6px' }, '¿No encontrás lo que buscás?'), e('p', { class: 'aviso', style: 'margin-bottom:14px;font-size:14.5px' }, 'Contanos qué vehículo querés y te avisamos apenas entre uno.'), formulario('busqueda', null));
    const btnBuscar = e('button', { class: 'btn oscuro', type: 'button', 'aria-expanded': 'false', onclick: () => { panelBusqueda.hidden = !panelBusqueda.hidden; btnBuscar.setAttribute('aria-expanded', String(!panelBusqueda.hidden)); if (!panelBusqueda.hidden) { const b = panelBusqueda.querySelector('[name=busca]'), a = panelBusqueda.querySelector('[name=anio_min]'), tr = panelBusqueda.querySelector('[name=transmision]'); if (b && !b.value && fMarca.value) b.value = fMarca.value; if (a && !a.value && fAnio.value) a.value = fAnio.value; if (tr && !tr.value && fTrans.value) tr.value = fTrans.value === 'manual' ? 'Manual' : /autom/.test(fTrans.value) ? 'Automática' : ''; (b || panelBusqueda.querySelector('input')).focus(); } } }, ico('lupa'), 'Avisame si entra uno así');
    // En computadora los filtros van a la vista; en el celular, en un panel que sube desde abajo.
    const selectores = [fMarca, fPrecio, fAnio, fComb, fTrans, fCond, fOrden];
    const cantidad = e('span', { class: 'cantidad', role: 'status' });
    const abrirFiltros = e('button', { class: 'btn oscuro', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'filtros' }, ico('filtros'), 'Filtrar y ordenar');
    const barra = e('div', { class: 'barra-filtros solo-celular' }, abrirFiltros, cantidad);
    const verLista = e('button', { class: 'btn', type: 'button' }, 'Ver unidades');
    const limpiar = e('button', { class: 'btn oscuro', type: 'button', onclick: () => { selectores.forEach(c => { c.selectedIndex = 0; }); dibujar(); } }, 'Limpiar');
    const cerrarX = e('button', { class: 'cerrar-hoja', type: 'button', 'aria-label': 'Cerrar filtros' }, '×');
    const hoja = e('div', { class: 'hoja', 'aria-label': 'Filtrar y ordenar' }, e('div', { class: 'hoja-cab solo-celular' }, e('h3', {}, 'Filtrar y ordenar'), cerrarX),
      e('div', { class: 'filtros' }, selectores.slice(0, -1), e('span', { class: 'rotulo solo-celular' }, 'Ordenar por'), fOrden), e('div', { class: 'hoja-pie solo-celular' }, limpiar, verLista));
    const panelFiltros = e('div', { class: 'panel-filtros', id: 'filtros' }, hoja);
    const alternarFiltros = abierto => {
      panelFiltros.classList.toggle('abierto', abierto); document.body.classList.toggle('hoja-abierta', abierto); abrirFiltros.setAttribute('aria-expanded', String(abierto));
      if (abierto) { hoja.setAttribute('role', 'dialog'); hoja.setAttribute('aria-modal', 'true'); cerrarX.focus(); } else { hoja.removeAttribute('role'); hoja.removeAttribute('aria-modal'); abrirFiltros.focus({ preventScroll: true }); }
    };
    abrirFiltros.onclick = () => alternarFiltros(true); cerrarX.onclick = () => alternarFiltros(false);
    verLista.onclick = () => { alternarFiltros(false); barra.scrollIntoView({ block: 'start' }); };
    panelFiltros.onclick = ev => { if (ev.target === panelFiltros) alternarFiltros(false); };
    panelFiltros.onkeydown = ev => {
      if (!panelFiltros.classList.contains('abierto')) return;
      if (ev.key === 'Escape') alternarFiltros(false);
      else if (ev.key === 'Tab' && ev.shiftKey && document.activeElement === cerrarX) { ev.preventDefault(); verLista.focus(); }
      else if (ev.key === 'Tab' && !ev.shiftKey && document.activeElement === verLista) { ev.preventDefault(); cerrarX.focus(); }
    };
    const dibujar = () => {
      const [pmin, pmax] = fPrecio.value ? fPrecio.value.split('-').map(Number) : [0, 0];
      let lista = disp.filter(v => (!fMarca.value || marcaModelo({ marca: v.marca }) === fMarca.value) && (!fAnio.value || v.anio === +fAnio.value)
        && (!fComb.value || L.norm(v.combustible) === fComb.value) && (!fTrans.value || L.norm(v.transmision) === fTrans.value) && (!fCond.value || condicion(v) === fCond.value)
        && (!fPrecio.value || (v.precio && v.precio >= pmin && (!pmax || v.precio <= pmax))));
      const o = fOrden.value;
      if (o === 'menor') lista.sort((a, b) => (a.precio || 9e15) - (b.precio || 9e15)); else if (o === 'mayor') lista.sort((a, b) => (b.precio || 0) - (a.precio || 0)); else if (o === 'anio') lista.sort((a, b) => (b.anio || 0) - (a.anio || 0));
      const cartas = (lista.length ? lista.map(tarjeta) : [e('p', { class: 'vacio' }, disp.length ? 'No hay unidades con esos filtros. Tocá «Avisame si entra uno así» y te escribimos cuando entre.' : 'Estamos actualizando el stock. Escribinos y te contamos qué hay disponible.')]);
      cartas.splice(3, 0, bannerFinanciacion('solo-celular')); // en el celular va después de la tercera unidad
      grid.replaceChildren(...cartas);
      const activos = selectores.filter(c => c !== fOrden && c.value).length, n = lista.length + (lista.length === 1 ? ' unidad' : ' unidades');
      cantidad.textContent = n; verLista.textContent = lista.length ? 'Ver ' + n : 'Sin resultados';
      abrirFiltros.lastChild.textContent = 'Filtrar y ordenar' + (activos ? ' (' + activos + ')' : '');
      revelar();
    };
    selectores.forEach(c => c.addEventListener('change', dibujar));

    const t4 = testimonios.slice(0, 4);
    pintar(
      e('section', { class: 'hero', id: 'inicio' },
        e('div', { class: 'logo-circ' }, e('img', { src: '/assets/costich-logo-original.webp', alt: 'Costich Automotores', width: 300, height: 150 })),
        e('span', { class: 'chip' }, 'Agencia automotor'),
        e('h1', {}, 'Costich ', e('span', { class: 'rojo' }, 'Automotores')),
        e('p', {}, 'Compra y venta de vehículos usados y 0km. Una experiencia profesional, transparente y a la altura de lo que merecés.'),
        e('div', { class: 'ctas' }, btnFlecha('Ver vehículos', '#vehiculos'), e('a', { class: 'btn oscuro', href: '#contacto' }, 'Contactanos'), e('a', { class: 'btn link', href: BASE + '?p=financiacion' }, 'Financiación ', ico('billete')))),
      e('section', { class: 'grid4 servicios' }, servicios.map(([i, t, d]) => e('div', { class: 'servicio rev' }, e('div', { class: 'icono' }, ico(i)), e('h3', {}, t), e('p', {}, d)))),
      e('section', { class: 'seccion', id: 'vehiculos' }, cabecera('Stock actual', 'Vehículos', 'disponibles', 'Algunas de nuestras unidades seleccionadas, listas para entregar.'),
        bannerFinanciacion('solo-escritorio'),
        e('div', { class: 'buscador' }, e('h3', {}, ico('brillo'), 'Tu próximo vehículo'), btnBuscar), panelBusqueda,
        barra, panelFiltros, grid),
      t4.length ? e('section', { class: 'seccion', id: 'entregas' }, e('div', { class: 'ver-todos' }, cabecera('Testimonios', 'Clientes que', 'confiaron en nosotros'), btnFlecha('Ver todos', BASE + '?p=testimonios', 'btn oscuro sm')), e('div', { class: 'testis' }, t4.map(testimonioCard))) : null,
      e('section', { class: 'seccion', id: 'por-que' }, cabecera('Confianza', '¿Por qué elegir', 'Costich Automotores?'), e('div', { class: 'grid3' }, razones.map(([i, t, d]) => e('div', { class: 'razon rev' }, e('div', { class: 'icono' }, ico(i)), e('h3', {}, t), e('p', {}, d))))),
      e('section', { class: 'seccion', id: 'ubicacion' }, cabecera('Dónde estamos', 'Nuestra', 'ubicación', 'Visitanos en Puerto San Julián. Te esperamos para asesorarte personalmente.'), mapa(),
        e('div', { class: 'grid2', style: 'margin-top:16px' },
          e('div', { class: 'panel dato rev' }, e('div', { class: 'icono' }, ico('pin')), e('div', {}, e('span', { class: 'eyebrow' }, 'Dirección'), e('p', {}, config.direccion || ''), e('p', { class: 'sub' }, config.localidad || ''))),
          e('div', { class: 'panel dato rev' }, e('div', { class: 'icono' }, ico('reloj')), e('div', {}, e('span', { class: 'eyebrow' }, 'Horarios'), e('p', {}, String(config.horario || '').split(' · ')[0]), e('p', { class: 'sub' }, String(config.horario || '').split(' · ')[1] || '')))),
        e('div', { class: 'ctas', style: 'margin-top:16px' }, e('a', { class: 'btn', href: linkMaps(), target: '_blank', rel: 'noopener' }, ico('pin'), 'Abrir en Google Maps'), e('a', { class: 'btn oscuro', href: linkLlegar(), target: '_blank', rel: 'noopener' }, 'Cómo llegar'))),
      e('section', { class: 'seccion', id: 'contacto' }, cabecera('Estamos para vos', '', 'Contactanos', 'Atención personalizada, respuestas rápidas y asesoramiento profesional en cada operación.'),
        e('div', { class: 'grid2' },
          e('div', { class: 'panel rev', style: 'display:grid;gap:18px;align-content:start' },
            e('div', { class: 'redes' }),
            e('div', { class: 'dato' }, e('div', { class: 'icono' }, ico('tel')), e('div', {}, e('p', {}, e('a', { href: TEL_URL, class: 'tel' }, TELEFONO)), e('p', { class: 'sub' }, 'Teléfono y WhatsApp'))),
            e('a', { class: 'btn solo-celular', href: TEL_URL }, ico('tel'), 'Llamar'),
            e('div', { class: 'dato' }, e('div', { class: 'icono' }, ico('pin')), e('div', {}, e('p', {}, config.direccion || ''), e('p', { class: 'sub' }, config.localidad || ''))),
            e('div', { class: 'dato' }, e('div', { class: 'icono' }, ico('reloj')), e('div', {}, e('p', {}, config.horario || '')))),
          e('div', { class: 'panel rev' }, formulario('consulta', null, { boton: 'Enviar por WhatsApp', abrirWhatsApp: true, aviso: 'Se abrirá WhatsApp con tu mensaje listo para enviar. Tu consulta también queda registrada para responderte.' })))));
    // Redes de la sección contacto (WhatsApp primero)
    const redes = main.querySelector('#contacto .redes');
    redes.replaceChildren(...[waNumero() ? (() => { const a = botonWa(null, '', 'red'); a.replaceChildren(ico('chat'), 'WhatsApp'); return a; })() : null, ...redesLista()].filter(Boolean));
    dibujar();
  }


  // ───────── galería de la ficha: deslizar, flechas, contador, pantalla completa y video ─────────
  function galeria(v, t) {
    const fotos = v.fotos.length ? v.fotos : ['/assets/costich-logo-original.webp'];
    let i = 0;
    const img = e('img', { src: fotos[0], alt: t + ' — foto 1 de ' + fotos.length, style: v.fotos.length ? null : 'object-fit:contain;padding:40px' });
    const contador = e('span', { class: 'contador' }, '1 / ' + fotos.length);
    const minis = fotos.length > 1 ? e('div', { class: 'miniaturas' }, fotos.map((u, k) => { const b = e('button', { type: 'button', 'aria-label': 'Ver foto ' + (k + 1), 'aria-current': String(k === 0) }); b.style.backgroundImage = 'url("' + u.replace(/"/g, '%22') + '")'; b.onclick = () => ir(k); return b; })) : null;
    const precargar = k => { const x = new Image(); x.src = fotos[(k + fotos.length) % fotos.length]; };
    function ir(k) {
      i = (k + fotos.length) % fotos.length;
      img.src = fotos[i]; img.alt = t + ' — foto ' + (i + 1) + ' de ' + fotos.length; contador.textContent = (i + 1) + ' / ' + fotos.length;
      if (minis) minis.querySelectorAll('button').forEach((b, n) => { b.setAttribute('aria-current', String(n === i)); if (n === i) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
      precargar(i + 1);
    }
    const flecha = (d, txt) => { const b = e('button', { type: 'button', class: 'flecha ' + (d < 0 ? 'izq' : 'der'), 'aria-label': d < 0 ? 'Foto anterior' : 'Foto siguiente' }, txt); b.onclick = ev => { ev.stopPropagation(); ir(i + d); }; return b; };
    const deslizar = (nodo, alMover) => { let x0 = null; nodo.addEventListener('touchstart', ev => { x0 = ev.touches[0].clientX; }, { passive: true }); nodo.addEventListener('touchend', ev => { if (x0 == null) return; const dx = ev.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 40) alMover(dx < 0 ? 1 : -1); }, { passive: true }); };
    const caja = e('div', { class: 'principal' + (fotos.length > 1 ? ' con-varias' : '') }, img, fotos.length > 1 ? flecha(-1, '‹') : null, fotos.length > 1 ? flecha(1, '›') : null, fotos.length > 1 ? contador : null);
    if (fotos.length > 1) deslizar(caja, d => ir(i + d));
    if (v.fotos.length) { caja.style.cursor = 'zoom-in'; caja.onclick = () => pantallaCompleta(fotos, i, t, k => ir(k)); }
    if (fotos.length > 1) precargar(1);
    return { principal: caja, minis };
  }
  function pantallaCompleta(fotos, inicio, t, alCerrar) {
    let i = inicio;
    const img = e('img', { src: fotos[i], alt: t });
    const cont = e('span', { class: 'contador' }, (i + 1) + ' / ' + fotos.length);
    const ir = k => { i = (k + fotos.length) % fotos.length; img.src = fotos[i]; cont.textContent = (i + 1) + ' / ' + fotos.length; };
    const d = e('dialog', { class: 'visor', 'aria-label': 'Fotos de ' + t });
    const cerrar = e('button', { type: 'button', class: 'cerrar', 'aria-label': 'Cerrar' }, '×'); cerrar.onclick = () => d.close();
    const fl = (dd, txt) => { const b = e('button', { type: 'button', class: 'flecha ' + (dd < 0 ? 'izq' : 'der'), 'aria-label': dd < 0 ? 'Anterior' : 'Siguiente' }, txt); b.onclick = () => ir(i + dd); return b; };
    d.append(...[img, cerrar, fotos.length > 1 ? fl(-1, '‹') : null, fotos.length > 1 ? fl(1, '›') : null, fotos.length > 1 ? cont : null].filter(Boolean));
    d.addEventListener('keydown', ev => { if (ev.key === 'ArrowLeft') ir(i - 1); if (ev.key === 'ArrowRight') ir(i + 1); });
    let x0 = null; d.addEventListener('touchstart', ev => { x0 = ev.touches[0].clientX; }, { passive: true }); d.addEventListener('touchend', ev => { if (x0 == null) return; const dx = ev.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 40) ir(i + (dx < 0 ? 1 : -1)); }, { passive: true });
    d.onclick = ev => { if (ev.target === d) d.close(); };
    d.onclose = () => { d.remove(); alCerrar(i); };
    document.body.append(d); d.showModal();
  }
  function videoDe(v, t) {
    const u = v.video; if (!u || !/^https:\/\//.test(u)) return null;
    const embebido = /^https:\/\/(www\.youtube-nocookie\.com\/embed\/|drive\.google\.com\/file\/d\/[\w-]+\/preview)/.test(u);
    return e('div', { class: 'video' }, embebido
      ? e('iframe', { src: u, title: 'Video de ' + t, loading: 'lazy', allow: 'accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen', allowfullscreen: '', referrerpolicy: 'strict-origin-when-cross-origin' })
      : e('video', { src: u, controls: '', preload: 'metadata', playsinline: '' }));
  }

  function ficha(slug) {
    const v = catalogo.find(x => x.slug === slug);
    const volver = e('a', { class: 'volver', href: BASE + '#vehiculos' }, ico('atras'), 'Volver al catálogo');
    if (!v) {
      document.title = 'Unidad no disponible — Costich Automotores';
      pintar(volver, e('div', { class: 'panel' }, e('h1', { style: 'font-size:28px' }, 'Esta unidad ya no está publicada'), e('p', { class: 'aviso', style: 'font-size:16px;margin:10px 0 18px' }, 'Mirá las unidades disponibles o dejanos tu búsqueda.'), btnFlecha('Ver vehículos', BASE + '#vehiculos')));
      return;
    }
    const t = titulo(v) + (v.anio ? ' ' + v.anio : '');
    document.title = t + ' — ' + precio(v) + ' | Costich Automotores';
    const desc = [t, km(v), precio(v), 'Puerto San Julián'].filter(Boolean).join(' · ');
    meta('description', desc); meta('og:title', t, true); meta('og:description', desc, true); if (v.fotos[0]) meta('og:image', v.fotos[0], true);
    const ld = { '@context': 'https://schema.org', '@type': 'Car', name: t, brand: L.nombreVehiculo(v.marca), model: L.nombreVehiculo(v.modelo), vehicleModelDate: v.anio, color: v.color, itemCondition: condicion(v) === '0km' ? 'https://schema.org/NewCondition' : 'https://schema.org/UsedCondition', mileageFromOdometer: v.kilometraje != null ? { '@type': 'QuantitativeValue', value: v.kilometraje, unitCode: 'KMT' } : undefined, fuelType: v.combustible, vehicleTransmission: v.transmision, image: v.fotos, offers: v.precio ? { '@type': 'Offer', price: v.precio, priceCurrency: v.moneda, availability: v.estado === 'Disponible' ? 'https://schema.org/InStock' : 'https://schema.org/LimitedAvailability' } : undefined };
    let s = document.getElementById('ld'); if (!s) { s = e('script', { type: 'application/ld+json', id: 'ld' }); document.head.append(s); } s.textContent = JSON.stringify(ld);

    const { principal, minis } = galeria(v, t);
    const spec = (k, val) => val ? e('li', {}, e('span', {}, k), val) : null;
    const vendido = v.estado === 'Vendido';
    const compartir = e('button', { class: 'btn oscuro', type: 'button' }, ico('compartir'), 'Compartir');
    compartir.onclick = async () => { const url = new URL(urlUnidad(v), location.href).href; try { if (navigator.share) await navigator.share({ title: t, text: t + ' · ' + precio(v), url }); else { await navigator.clipboard.writeText(url); compartir.lastChild.textContent = 'Link copiado'; } } catch (_) { /* cancelado */ } };
    const alternativas = catalogo.filter(x => x.slug !== v.slug && x.estado === 'Disponible' && (x.carroceria === v.carroceria || x.marca === v.marca)).slice(0, 3);
    pintar(volver,
      e('div', { class: 'ficha' }, e('div', { class: 'galeria' }, principal, minis, videoDe(v, t)),
        e('div', {}, e('h1', {}, t), v.estado !== 'Disponible' ? e('span', { class: 'alerta-estado' }, vendido ? 'Unidad vendida' : 'Unidad reservada') : null,
          e('div', { class: 'precio' }, precio(v)),
          e('ul', { class: 'specs' }, spec('Año', v.anio), spec('Kilómetros', km(v)), spec('Condición', condicion(v)), spec('Combustible', cap(v.combustible)), spec('Transmisión', cap(v.transmision)), spec('Tipo', L.tipoVehiculo(v.carroceria)), spec('Color', cap(v.color))),
          v.descripcion ? e('p', { style: 'color:#d9cfd1' }, L.textoWeb(v.descripcion)) : null,
          vendido ? null : e('div', { class: 'ctas', style: 'justify-content:flex-start' }, botonWa(v, 'Consultar por este auto'), compartir))),
      vendido ? null : e('section', { class: 'bloque' }, calculadora(v)),
      vendido ? null : e('section', { class: 'bloque panel' }, e('h3', { style: 'font-size:20px;margin-bottom:14px' }, 'Dejanos tus datos y te respondemos'), pestanias(v, [['consulta', 'Consultar'], ['permuta', 'Ofrecer mi usado'], ['visita', 'Coordinar visita']])),
      vendido ? e('section', { class: 'bloque panel' }, e('h3', { style: 'font-size:20px;margin-bottom:6px' }, '¿Querías uno así? Te avisamos'), e('p', { class: 'aviso', style: 'margin-bottom:14px;font-size:14.5px' }, 'Dejanos tu WhatsApp y te escribimos apenas entre un ' + titulo(v) + ' o similar.'), formulario('busqueda', null, { valores: { busca: titulo(v), anio_min: v.anio ? String(v.anio - 2) : '', transmision: /autom/i.test(v.transmision || '') ? 'Automática' : /manual/i.test(v.transmision || '') ? 'Manual' : '' }, datos: { desde_unidad: v.slug } })) : null,
      alternativas.length ? e('section', { class: 'seccion' }, cabecera(null, vendido ? 'Unidades similares' : 'También te puede', vendido ? 'disponibles' : 'interesar'), e('div', { class: 'grid' }, alternativas.map(tarjeta))) : null);
  }

  function financiacion() {
    document.title = 'Financiación, permuta y consignación — Costich Automotores';
    const bloques = [['Financiación', ['Elegís la unidad y nos contás cuánto podés entregar de anticipo.', 'Evaluamos un plan con cuotas a medida y te informamos tasas y gastos.', 'Revisamos la documentación y las condiciones de aprobación.', 'Con el plan aprobado, coordinamos la firma y la entrega.']],
      ['Permuta', ['Tasamos tu vehículo actual sin cargo.', 'Te damos un valor de toma claro y por escrito.', 'Lo tomamos como parte de pago de la unidad que elijas.', 'Nos ocupamos de toda la transferencia.']],
      ['Consignación', ['Dejás tu vehículo en nuestra agencia.', 'Lo publicamos, mostramos y atendemos las consultas por vos.', 'Coordinamos las visitas y negociamos el mejor precio.', 'Cobrás cuando se concreta la venta, con todo en regla.']],
      ['Gestoría', ['Verificación policial y formularios.', 'Transferencia e inscripción en el registro.', 'Informes de dominio y libre deuda.', 'Te entregamos todo listo y a tu nombre.']]];
    pintar(
      e('section', { class: 'seccion' }, e('div', { class: 'cabecera' }, e('span', { class: 'eyebrow' }, 'Cómo trabajamos'), e('h1', { style: 'font-size:clamp(34px,6vw,56px)' }, 'Financiación, permuta y ', e('span', { class: 'rojo' }, 'consignación')),
        e('p', {}, config.financiacion || 'Amplias facilidades de pago y planes a medida.'), e('p', { class: 'aviso' }, 'Condiciones y aprobación a confirmar con la agencia.')), calculadora(null)),
      e('section', { class: 'seccion pasos' }, bloques.map(([t, pasos]) => e('div', { class: 'panel rev' }, e('h3', {}, t), e('ol', {}, pasos.map(p => e('li', {}, p)))))),
      e('section', { class: 'seccion', id: 'tasacion' }, cabecera('Tasación sin cargo', '¿Querés saber cuánto vale', 'tu vehículo?', 'Contanos qué tenés y te pasamos un valor de toma por escrito.'),
        e('div', { class: 'panel', style: 'max-width:760px;margin:0 auto' }, pestanias(null, [['permuta', 'Tasar mi vehículo'], ['consulta', 'Consultar cuota']])),
        e('div', { class: 'ctas', style: 'margin-top:20px' }, botonWa(null, 'Consultar por WhatsApp'), btnFlecha('Ver vehículos', BASE + '#vehiculos', 'btn oscuro'))));
  }

  function nosotros() {
    document.title = 'Nosotros — Costich Automotores, Puerto San Julián';
    pintar(
      e('section', { class: 'seccion' }, e('div', { class: 'cabecera' }, e('span', { class: 'eyebrow' }, 'Quiénes somos'), e('h1', { style: 'font-size:clamp(34px,6vw,56px)' }, 'Costich ', e('span', { class: 'rojo' }, 'Automotores'))),
        e('div', { class: 'texto' }, e('p', {}, 'Somos una agencia automotor de Puerto San Julián dedicada a la compra y venta de vehículos usados y 0km. Trabajamos con un stock seleccionado, verificado y listo para entregar.'),
          e('p', {}, 'Nuestro objetivo es simple: que cambiar de auto sea una experiencia clara y sin sorpresas. Por eso acompañamos cada operación de principio a fin, desde la tasación de tu vehículo hasta la transferencia final.'),
          e('p', {}, 'Atendemos personalmente en nuestro local sobre ' + (config.direccion || 'Carolina Marchessi y Costanera Sur') + ', y también por WhatsApp y redes para que puedas consultar desde donde estés.'))),
      e('section', { class: 'grid3' }, [['brillo', 'Atención personalizada', 'Te acompañamos en cada paso de la operación.'], ['escudo', 'Transparencia', 'Documentación verificada y condiciones claras.'], ['pin', 'Trayectoria local', 'Conocemos el mercado de la zona y a nuestros clientes.']].map(([i, t, d]) => e('div', { class: 'razon rev' }, e('div', { class: 'icono' }, ico(i)), e('h3', {}, t), e('p', {}, d)))),
      e('section', { class: 'seccion' }, e('div', { class: 'grid2' },
        e('div', { class: 'panel dato' }, e('div', { class: 'icono' }, ico('pin')), e('div', {}, e('span', { class: 'eyebrow' }, 'Dónde estamos'), e('p', {}, config.direccion || ''), e('p', { class: 'sub' }, config.localidad || ''))),
        e('div', { class: 'panel dato' }, e('div', { class: 'icono' }, ico('reloj')), e('div', {}, e('span', { class: 'eyebrow' }, 'Horarios'), e('p', {}, config.horario || '')))),
        e('div', { class: 'ctas', style: 'margin-top:24px' }, btnFlecha('Ver vehículos', BASE + '#vehiculos'), e('a', { class: 'btn oscuro', href: BASE + '#contacto' }, 'Contactanos'))));
  }

  function paginaTestimonios() {
    document.title = 'Testimonios y entregas — Costich Automotores';
    pintar(e('section', { class: 'seccion' }, e('div', { class: 'cabecera' }, e('span', { class: 'eyebrow' }, 'Testimonios'), e('h1', { style: 'font-size:clamp(34px,6vw,56px)' }, 'Clientes que ', e('span', { class: 'rojo' }, 'confiaron en nosotros')), e('p', {}, 'Todas las entregas que compartimos, con la foto y el vehículo de cada cliente.')),
      e('div', { class: 'testis' }, testimonios.map(testimonioCard)),
      e('div', { class: 'ctas', style: 'margin-top:28px' }, btnFlecha('Ver vehículos', BASE + '#vehiculos'), e('a', { class: 'btn oscuro', href: BASE }, 'Volver al inicio'))));
  }

  // ───── Navegación ─────
  let observador = null;
  function revelar() {
    if (!('IntersectionObserver' in window)) { document.querySelectorAll('.rev').forEach(n => n.classList.add('on')); return; }
    observador = observador || new IntersectionObserver(ents => ents.forEach(x => { if (x.isIntersecting) { x.target.classList.add('on'); observador.unobserve(x.target); } }), { rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('.rev:not(.on)').forEach(n => observador.observe(n));
  }
  const ldAgencia = document.getElementById('ld-agencia');
  function render() {
    const q = new URLSearchParams(location.search);
    const u = q.get('unidad'), p = q.get('p');
    // Datos para Google: los de la agencia solo en el inicio y los del auto solo en su ficha.
    const enInicio = !u && !['financiacion', 'nosotros', 'testimonios'].includes(p);
    if (ldAgencia) { if (enInicio) document.head.append(ldAgencia); else ldAgencia.remove(); }
    const ldAuto = document.getElementById('ld'); if (ldAuto) ldAuto.remove();
    main.classList.toggle('es-inicio', enInicio); document.body.classList.remove('hoja-abierta');
    if (u) ficha(u); else if (p === 'financiacion') financiacion(); else if (p === 'nosotros') nosotros(); else if (p === 'testimonios') paginaTestimonios(); else inicio();
    document.querySelectorAll('#nav a').forEach(a => { const h = new URL(a.href); if (!h.hash && h.search === location.search) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.getElementById('top').classList.remove('abierto');
    if (location.hash) { const d = document.getElementById(location.hash.slice(1)); if (d) setTimeout(() => d.scrollIntoView(), 0); } else window.scrollTo(0, 0);
    revelar();
  }
  // Los links internos cambian de página sin recargar (los datos ya están cargados).
  document.addEventListener('click', ev => {
    const a = ev.target.closest('a[href]');
    if (!a || a.target === '_blank' || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
    const url = new URL(a.href, location.href);
    if (url.origin !== location.origin || !url.pathname.startsWith(BASE) || url.pathname !== location.pathname) return;
    if (url.search === location.search && url.hash) { const d = document.getElementById(url.hash.slice(1)); if (d) { ev.preventDefault(); history.replaceState(null, '', url.hash); d.scrollIntoView({ behavior: 'smooth' }); document.getElementById('top').classList.remove('abierto'); } return; }
    ev.preventDefault(); ir(url.pathname + url.search + url.hash);
  });
  window.addEventListener('popstate', render);
  const menu = document.querySelector('.menu');
  menu.onclick = () => { const top = document.getElementById('top'); const ab = top.classList.toggle('abierto'); menu.setAttribute('aria-expanded', String(ab)); };

  function pie() {
    document.getElementById('anio').textContent = new Date().getFullYear();
    document.getElementById('pieDir').textContent = [config.direccion, config.localidad, config.horario].filter(Boolean).join(' · ');
    document.getElementById('pieRedes').replaceChildren(...[['instagram', 'Instagram'], ['facebook', 'Facebook'], ['tiktok', 'TikTok']].filter(([k]) => config[k]).map(([k, n]) => e('a', { href: config[k], target: '_blank', rel: 'noopener' }, n)), waNumero() ? e('a', { href: waUrl(waTexto(null)), target: '_blank', rel: 'noopener', onclick: () => registrarWa(null) }, 'WhatsApp') : '');
    const flot = document.getElementById('waFlotante');
    if (waNumero()) { flot.href = waUrl(waTexto(null)); flot.hidden = false; flot.addEventListener('click', () => registrarWa(null)); }
  }

  async function iniciar() {
    pintar(e('p', { class: 'vacio', style: 'padding:120px 0' }, 'Cargando…'));
    try {
      const [cat, cfg, tes] = await Promise.all([llamar('web_catalogo'), llamar('web_config'), llamar('web_testimonios').catch(() => ({ data: [] }))]);
      if (cat.error) throw cat.error;
      catalogo = (cat.data || []).map(v => Object.assign({}, v, { fotos: Array.isArray(v.fotos) ? v.fotos.filter(Boolean) : [] }));
      config = Object.assign(config, (cfg && cfg.data) || {});
      testimonios = (tes && !tes.error && tes.data) || [];
    } catch (x) {
      pintar(e('div', { class: 'panel', style: 'margin-top:60px' }, e('h1', { style: 'font-size:28px' }, 'No pudimos cargar la página'), e('p', { class: 'aviso', style: 'font-size:16px;margin-top:10px' }, 'Probá de nuevo en unos minutos o escribinos por WhatsApp.')));
      console.error(x); return;
    }
    pie();
    render();
  }
  iniciar();
})();

/* Halo rojo del fondo que sigue al cursor (o al dedo en el celular), con movimiento suave */
(function () {
  const f = document.getElementById('fondo'); if (!f || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let x = innerWidth / 2, y = innerHeight * 0.3, tx = x, ty = y, activo = false;
  addEventListener('pointermove', ev => { tx = ev.clientX; ty = ev.clientY; if (!activo) { activo = true; requestAnimationFrame(paso); } }, { passive: true });
  function paso() {
    x += (tx - x) * 0.12; y += (ty - y) * 0.12;
    f.style.setProperty('--mx', x + 'px'); f.style.setProperty('--my', y + 'px');
    if (Math.abs(tx - x) + Math.abs(ty - y) > 0.5) requestAnimationFrame(paso); else activo = false;
  }
  f.style.setProperty('--mx', x + 'px'); f.style.setProperty('--my', y + 'px');
})();
