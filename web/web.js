/* Web pública de Costich Automotores.
   Lee el catálogo aprobado desde CostichCRM (web_catalogo) y envía consultas al CRM (web_recibir_consulta).
   Solo usa la clave pública: no puede leer costos, clientes ni datos internos. */
(function () {
  'use strict';
  const L = window.CostichLogic;
  const SUPABASE_URL = 'https://lvfcgfumjohlrqwcyuxp.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_IpaCrf4TsETUdlPeHDMGAg_1RJvSSpj';
  const main = document.getElementById('main');
  let catalogo = [], config = { whatsapp: '' };

  // Cliente de datos: en modo demo usa la base local como visitante anónimo.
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

  const e = (tag, attrs = {}, ...hijos) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (v === undefined || v === null || v === false) continue; if (k === 'class') n.className = v; else if (k.startsWith('on')) n[k] = v; else n.setAttribute(k, v === true ? '' : v); } for (const x of hijos.flat()) if (x !== null && x !== undefined && x !== false) n.append(x instanceof Node ? x : document.createTextNode(String(x))); return n; };
  const precio = v => v.precio ? L.fmtMonto(v.precio, v.moneda) : (v.estado === 'Vendido' ? 'Vendido' : 'Consultar');
  const titulo = v => [v.marca, v.modelo, v.version].filter(Boolean).join(' ');
  const foto = v => (Array.isArray(v.fotos) && v.fotos[0]) || '';
  const urlUnidad = v => './?unidad=' + encodeURIComponent(v.slug);
  const waNumero = () => (config.whatsapp || '').replace(/\D/g, '');
  const waTexto = v => v ? 'Hola Costich, me interesa la ' + titulo(v) + (v.anio ? ' ' + v.anio : '') + ' (' + new URL(urlUnidad(v), location.href).href + '). ¿Sigue disponible?' : 'Hola Costich, quería hacer una consulta.';

  function meta(nombre, valor, prop) { let m = document.querySelector(prop ? 'meta[property="' + nombre + '"]' : 'meta[name="' + nombre + '"]'); if (!m) { m = document.createElement('meta'); m.setAttribute(prop ? 'property' : 'name', nombre); document.head.append(m); } m.setAttribute('content', valor); }

  async function whatsapp(v) {
    // El clic se registra como intención (no como conversación recibida).
    llamar('web_recibir_consulta', { p: { idempotency_key: 'wa-' + (crypto.randomUUID ? crypto.randomUUID() : Date.now()), tipo: 'whatsapp_click', unidad: v ? v.slug : null, pagina: location.pathname + location.search, campania: camp } }).catch(() => {});
  }
  function botonWa(v, texto) {
    const a = e('a', { class: 'wa', href: waNumero() ? 'https://wa.me/' + waNumero() + '?text=' + encodeURIComponent(waTexto(v)) : '#contacto', target: waNumero() ? '_blank' : null, rel: 'noopener' }, texto || 'Consultar por WhatsApp');
    a.addEventListener('click', () => whatsapp(v));
    return a;
  }

  // ───── Formularios ─────
  function formulario(tipo, v) {
    let clave = crypto.randomUUID ? crypto.randomUUID() : 'k' + Date.now() + Math.random();
    const err = e('div', { class: 'error', role: 'alert' });
    const campo = (label, attrs) => e('label', {}, label, e(attrs.tag || 'input', Object.assign({}, attrs, { tag: undefined })));
    const extra = {
      consulta: [campo('Tu consulta', { tag: 'textarea', name: 'mensaje', rows: 3, placeholder: v ? '¿Sigue disponible? ¿Aceptan permuta?' : '' })],
      permuta: [e('div', { class: 'dos' }, campo('Marca de tu vehículo', { name: 'permuta_marca', required: true }), campo('Modelo', { name: 'permuta_modelo', required: true })), e('div', { class: 'dos' }, campo('Año', { name: 'permuta_anio', inputmode: 'numeric', pattern: '[0-9]{4}' }), campo('Kilómetros', { name: 'permuta_km', inputmode: 'numeric' })), campo('Comentarios', { tag: 'textarea', name: 'mensaje', rows: 2 })],
      visita: [e('div', { class: 'dos' }, campo('Día preferido', { name: 'dia', type: 'date', min: L.hoyAR(), required: true }), campo('Horario', { name: 'horario', tag: 'select' })), campo('Comentarios', { tag: 'textarea', name: 'mensaje', rows: 2 })],
      busqueda: [campo('¿Qué vehículo buscás?', { name: 'busca', required: true, placeholder: 'Ej.: Hilux automática 2019 en adelante' }), e('div', { class: 'dos' }, campo('Presupuesto', { name: 'presupuesto', inputmode: 'numeric' }), campo('Moneda', { name: 'moneda', tag: 'select' })), campo('Comentarios', { tag: 'textarea', name: 'mensaje', rows: 2 })],
    }[tipo];
    const f = e('form', { class: 'form', novalidate: true },
      e('div', { class: 'dos' }, campo('Nombre', { name: 'nombre', required: true, autocomplete: 'name' }), campo('Teléfono / WhatsApp', { name: 'telefono', type: 'tel', required: true, autocomplete: 'tel', inputmode: 'tel', placeholder: '2962 41-2345' })),
      campo('Email (opcional)', { name: 'email', type: 'email', autocomplete: 'email' }), extra,
      e('label', { class: 'hp', 'aria-hidden': 'true' }, 'No completar', e('input', { name: 'website', tabindex: '-1', autocomplete: 'off' })),
      err, e('button', { class: 'btn', type: 'submit' }, { consulta: 'Enviar consulta', permuta: 'Enviar permuta', visita: 'Pedir visita', busqueda: 'Quiero que me avisen' }[tipo]),
      e('p', { style: 'font-size:12px;color:var(--muted);margin:0' }, 'Usamos tus datos solo para responder esta consulta.'));
    const hs = f.querySelector('select[name=horario]'); if (hs) ['Mañana (9 a 12)', 'Mediodía (12 a 15)', 'Tarde (15 a 20)'].forEach(x => hs.append(e('option', {}, x)));
    const ms = f.querySelector('select[name=moneda]'); if (ms) ['Pesos', 'Dólares'].forEach(x => ms.append(e('option', {}, x)));
    f.onsubmit = async ev => {
      ev.preventDefault(); err.textContent = '';
      const d = Object.fromEntries(new FormData(f).entries());
      if (!d.nombre || d.nombre.trim().length < 2) { err.textContent = 'Ingresá tu nombre.'; return; }
      const tel = L.normalizarTelefono(d.telefono); if (!tel || tel.replace(/\D/g, '').length < 12) { err.textContent = 'Revisá el teléfono (con código de área).'; return; }
      if (!f.checkValidity()) { err.textContent = 'Completá los campos obligatorios.'; f.reportValidity(); return; }
      const datos = {}; for (const k of ['permuta_marca', 'permuta_modelo', 'permuta_anio', 'permuta_km', 'dia', 'horario', 'busca', 'presupuesto', 'moneda']) if (d[k]) datos[k] = d[k];
      const boton = f.querySelector('button[type=submit]'); boton.disabled = true; boton.textContent = 'Enviando…';
      const msg = d.mensaje || (tipo === 'visita' ? 'Quiere visitar la agencia el ' + d.dia + ' (' + d.horario + ')' : tipo === 'busqueda' ? 'Busca: ' + d.busca : '');
      try {
        const { data, error } = await llamar('web_recibir_consulta', { p: { idempotency_key: clave, tipo, nombre: d.nombre, telefono: d.telefono, email: d.email, mensaje: msg, datos, unidad: v ? v.slug : null, pagina: location.pathname + location.search, campania: camp, website: d.website } });
        if (error) throw error;
        f.replaceWith(e('div', { class: 'ok', role: 'status' }, '¡Gracias, ' + d.nombre.split(' ')[0] + '! Recibimos tu ' + { consulta: 'consulta', permuta: 'propuesta de permuta', visita: 'pedido de visita', busqueda: 'búsqueda' }[tipo] + '. Te contactamos a la brevedad.', e('br'), waNumero() ? botonWa(v, 'También podés escribirnos por WhatsApp') : null));
      } catch (x) {
        // La misma clave se reutiliza al reintentar: el CRM no duplica la consulta.
        err.textContent = (x && x.message && !/fetch|network/i.test(x.message) ? x.message : 'No pudimos enviar. Revisá tu conexión y volvé a intentar.');
        boton.disabled = false; boton.textContent = 'Reintentar';
      }
    };
    return f;
  }
  function pestanias(v) {
    const tipos = [['consulta', 'Consultar'], ['permuta', 'Ofrecer permuta'], ['visita', 'Pedir visita']];
    const cont = e('div', { id: 'contacto' });
    const tabs = e('div', { class: 'tabs', role: 'tablist' });
    const mostrar = t => { tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.t === t))); cont.replaceChildren(formulario(t, v)); };
    for (const [t, l] of tipos) tabs.append(e('button', { type: 'button', role: 'tab', 'data-t': t, onclick: () => mostrar(t) }, l));
    const wrap = e('div', {}, tabs, cont); mostrar('consulta');
    return wrap;
  }

  // ───── Vistas ─────
  function tarjeta(v) {
    const ph = e('div', { class: 'ph', role: 'img', 'aria-label': titulo(v) });
    if (foto(v)) ph.style.backgroundImage = 'url("' + foto(v).replace(/"/g, '%22') + '")';
    if (v.estado !== 'Disponible') ph.append(e('span', { class: 'badge ' + v.estado }, v.estado.toUpperCase()));
    return e('a', { class: 'card', href: urlUnidad(v) }, ph, e('div', { class: 'body' }, e('h2', {}, titulo(v)), e('div', { class: 'meta' }, [v.anio, v.kilometraje != null ? Number(v.kilometraje).toLocaleString('es-AR') + ' km' : null, v.transmision, v.combustible].filter(Boolean).join(' · ')), e('div', { class: 'precio' }, precio(v))));
  }

  function listado() {
    document.title = 'Costich Automotores · Usados, 0 km y pickups en Puerto San Julián';
    const opciones = (campo) => [...new Set(catalogo.map(v => v[campo]).filter(Boolean))].sort();
    const q = e('input', { class: 'q', type: 'search', placeholder: 'Buscar marca o modelo', 'aria-label': 'Buscar' });
    const sel = (label, vals) => e('select', { 'aria-label': label }, e('option', { value: '' }, label), vals.map(x => e('option', { value: x }, x)));
    const marca = sel('Marca', opciones('marca')), cat = sel('Categoría', opciones('carroceria')), anio = sel('Año desde', [...new Set(catalogo.map(v => v.anio).filter(Boolean))].sort().map(String));
    const tope = sel('Precio hasta', ['10000000', '20000000', '30000000', '45000000', '60000000']);
    [...tope.options].slice(1).forEach(o => { o.textContent = 'Hasta ' + L.fmtMonto(+o.value, 'ARS'); });
    const grid = e('div', { class: 'grid', 'aria-live': 'polite' });
    for (const [k, c] of [['q', q], ['marca', marca], ['cat', cat], ['anio', anio], ['tope', tope]]) if (qs.get(k)) c.value = qs.get(k);
    const dibujar = () => {
      const t = L.norm(q.value);
      const lista = catalogo.filter(v => v.estado !== 'Vendido' && (!t || L.norm(titulo(v)).includes(t)) && (!marca.value || v.marca === marca.value) && (!cat.value || v.carroceria === cat.value) && (!anio.value || v.anio >= +anio.value) && (!tope.value || (v.moneda === 'ARS' && v.precio && v.precio <= +tope.value)));
      grid.replaceChildren(...(lista.length ? lista.map(tarjeta) : [e('p', { class: 'vacio' }, 'No hay unidades con esos filtros. Dejanos tu búsqueda y te avisamos.')]));
    };
    [q, marca, cat, anio, tope].forEach(c => c.addEventListener('input', dibujar));
    main.replaceChildren(
      e('section', { class: 'hero' }, e('h1', {}, 'Tu próximo vehículo, en Puerto San Julián'), e('p', {}, 'Usados, seminuevos, 0 km y pickups. Recibimos tu usado en parte de pago y entregamos en toda Santa Cruz.'), botonWa(null, 'Escribinos por WhatsApp')),
      e('section', { id: 'stock', 'aria-labelledby': 'tStock' }, e('h2', { id: 'tStock', style: 'margin:24px 0 0' }, 'Stock disponible'), e('div', { class: 'filtros' }, q, marca, cat, anio, tope), grid),
      e('section', { class: 'seccion', id: 'permuta' }, e('h2', {}, '¿Tenés un vehículo para entregar?'), e('p', {}, 'Contanos qué tenés y te pasamos una tasación.'), e('div', { class: 'panel' }, formulario('permuta', null))),
      e('section', { class: 'seccion', id: 'buscamos' }, e('h2', {}, '¿No encontrás lo que buscás?'), e('p', {}, 'Lo buscamos por vos y te avisamos cuando aparezca.'), e('div', { class: 'panel' }, formulario('busqueda', null))));
    dibujar();
  }

  function ficha(slug) {
    const v = catalogo.find(x => x.slug === slug);
    if (!v) {
      document.title = 'Unidad no disponible · Costich Automotores';
      main.replaceChildren(e('a', { class: 'volver', href: './' }, '← Ver todo el stock'), e('div', { class: 'panel' }, e('h1', {}, 'Esta unidad ya no está publicada'), e('p', {}, 'Mirá las unidades disponibles o dejanos tu búsqueda.'), e('a', { class: 'btn', href: './#stock' }, 'Ver stock')));
      return;
    }
    const t = titulo(v) + (v.anio ? ' ' + v.anio : '');
    document.title = t + ' · ' + precio(v) + ' · Costich Automotores';
    const desc = [t, v.kilometraje != null ? Number(v.kilometraje).toLocaleString('es-AR') + ' km' : null, precio(v), 'Puerto San Julián'].filter(Boolean).join(' · ');
    meta('description', desc); meta('og:title', t, true); meta('og:description', desc, true); if (foto(v)) meta('og:image', foto(v), true);
    const ld = { '@context': 'https://schema.org', '@type': 'Car', name: t, brand: v.marca, model: v.modelo, vehicleModelDate: v.anio, mileageFromOdometer: v.kilometraje != null ? { '@type': 'QuantitativeValue', value: v.kilometraje, unitCode: 'KMT' } : undefined, fuelType: v.combustible, vehicleTransmission: v.transmision, image: v.fotos, offers: v.precio ? { '@type': 'Offer', price: v.precio, priceCurrency: v.moneda, availability: v.estado === 'Disponible' ? 'https://schema.org/InStock' : 'https://schema.org/LimitedAvailability' } : undefined };
    let s = document.getElementById('ld'); if (!s) { s = e('script', { type: 'application/ld+json', id: 'ld' }); document.head.append(s); } s.textContent = JSON.stringify(ld);
    const gal = e('div', { class: 'galeria', 'aria-label': 'Fotos' }, (v.fotos && v.fotos.length ? v.fotos : ['']).map((u, i) => u ? e('img', { src: u, alt: t + ' · foto ' + (i + 1), loading: i ? 'lazy' : 'eager' }) : e('div', { class: 'ph', role: 'img', 'aria-label': 'Sin fotos' })));
    const spec = (k, val) => val ? e('li', {}, e('span', {}, k), val) : null;
    const vendido = v.estado === 'Vendido';
    const alternativas = catalogo.filter(x => x.slug !== v.slug && x.estado === 'Disponible' && (x.carroceria === v.carroceria || x.marca === v.marca)).slice(0, 3);
    main.replaceChildren(e('a', { class: 'volver', href: './' }, '← Ver todo el stock'),
      e('div', { class: 'ficha' }, gal, e('div', { class: 'panel' }, e('h1', {}, t), v.estado !== 'Disponible' ? e('p', { style: 'margin:0;color:var(--warn);font-weight:700' }, vendido ? 'Unidad vendida' : 'Unidad reservada') : null,
        e('div', { style: 'font-size:28px;font-weight:800;margin:6px 0' }, precio(v)),
        e('ul', { class: 'specs' }, spec('Año', v.anio), spec('Kilómetros', v.kilometraje != null ? Number(v.kilometraje).toLocaleString('es-AR') : null), spec('Transmisión', v.transmision), spec('Combustible', v.combustible), spec('Color', v.color), spec('Carrocería', v.carroceria), spec('Ubicación', 'Puerto San Julián')),
        v.descripcion ? e('p', {}, v.descripcion) : null,
        vendido ? null : e('div', { class: 'ctas' }, botonWa(v)), vendido ? null : pestanias(v))),
      vendido || alternativas.length ? e('section', { class: 'seccion' }, e('h2', {}, vendido ? 'Unidades similares disponibles' : 'También te puede interesar'), e('div', { class: 'grid' }, alternativas.map(tarjeta))) : null);
  }

  async function iniciar() {
    main.replaceChildren(e('p', { class: 'vacio' }, 'Cargando stock…'));
    try {
      const [cat, cfg] = await Promise.all([llamar('web_catalogo'), llamar('web_config')]);
      if (cat.error) throw cat.error;
      catalogo = (cat.data || []).map(v => Object.assign({}, v, { fotos: Array.isArray(v.fotos) ? v.fotos : [] }));
      config = (cfg && cfg.data) || config;
    } catch (x) {
      main.replaceChildren(e('div', { class: 'panel' }, e('h1', {}, 'No pudimos cargar el stock'), e('p', {}, 'Probá de nuevo en unos minutos o escribinos por WhatsApp.')));
      console.error(x); return;
    }
    const top = document.getElementById('waTop');
    if (waNumero()) { top.href = 'https://wa.me/' + waNumero() + '?text=' + encodeURIComponent(waTexto(null)); top.addEventListener('click', () => whatsapp(null)); } else top.hidden = true;
    const u = qs.get('unidad');
    if (u) ficha(u); else listado();
  }
  iniciar();
})();
