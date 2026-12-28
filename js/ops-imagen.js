// CostichCRM — Imagen para redes de una unidad (post 4:5 o historia 9:16), armada en el teléfono con la foto elegida,
// los datos públicos (marca, modelo, año, km, precio público) y la marca Costich. Nunca usa costo, dominio ni datos internos.
(function () {
  'use strict';
  if (!window.Ops) return;
  const { h } = Ops, L = Ops.L;
  const FORMATOS = { post: { w: 1080, h: 1350, nombre: 'Post (4:5)' }, historia: { w: 1080, h: 1920, nombre: 'Historia (9:16)' } };
  const ROJO = '#f52027';

  const cargarImg = src => new Promise((ok, mal) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => mal(new Error('No se pudo cargar la imagen')); i.src = src; });
  // Las fotos de Drive no permiten dibujarse directo en el lienzo: se piden a través del servidor del CRM (solo con sesión iniciada).
  async function cargarFoto(url) {
    try { return await cargarImg(url); } catch (e) { /* sigue con el servidor */ }
    const { data } = await db.auth.getSession();
    const token = data && data.session && data.session.access_token;
    if (!token) throw new Error('Iniciá sesión para usar esta foto.');
    const r = await fetch('/api/foto?url=' + encodeURIComponent(url), { headers: { Authorization: 'Bearer ' + token } });
    if (!r.ok) throw new Error('No se pudo traer la foto (' + r.status + '). Si es de Drive, revisá que esté compartida con "cualquier persona con el enlace".');
    const u = URL.createObjectURL(await r.blob());
    try { return await cargarImg(u); } finally { setTimeout(() => URL.revokeObjectURL(u), 5000); }
  }

  function cubrir(ctx, img, x, y, w, h) {
    const k = Math.max(w / img.width, h / img.height), sw = w / k, sh = h / k;
    ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
  }
  function redondeado(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function ajustar(ctx, texto, max, tam, peso) { let t = tam; do { ctx.font = peso + ' ' + t + 'px Inter, system-ui, Arial, sans-serif'; t -= 4; } while (ctx.measureText(texto).width > max && t > 28); return texto; }

  async function dibujar(canvas, v, op) {
    const F = FORMATOS[op.formato], W = F.w, H = F.h, ctx = canvas.getContext('2d');
    canvas.width = W; canvas.height = H;
    if (document.fonts && document.fonts.load) { try { await Promise.all(['800 80px Inter', '600 40px Inter'].map(f => document.fonts.load(f))); } catch (e) { /* usa la del sistema */ } }
    ctx.fillStyle = '#0b0505'; ctx.fillRect(0, 0, W, H);
    const altoFoto = op.formato === 'post' ? Math.round(H * 0.66) : Math.round(H * 0.62), yFoto = op.formato === 'post' ? 0 : 150;
    if (op.foto) cubrir(ctx, op.foto, 0, yFoto, W, altoFoto);
    else { ctx.fillStyle = '#1a0c0c'; ctx.fillRect(0, yFoto, W, altoFoto); }
    // Degradé para que el texto se lea sobre cualquier foto.
    const g = ctx.createLinearGradient(0, yFoto + altoFoto - 360, 0, yFoto + altoFoto);
    g.addColorStop(0, 'rgba(11,5,5,0)'); g.addColorStop(1, 'rgba(11,5,5,1)');
    ctx.fillStyle = g; ctx.fillRect(0, yFoto + altoFoto - 360, W, 362);
    if (op.formato === 'historia') { const g2 = ctx.createLinearGradient(0, yFoto, 0, yFoto + 160); g2.addColorStop(0, 'rgba(11,5,5,1)'); g2.addColorStop(1, 'rgba(11,5,5,0)'); ctx.fillStyle = g2; ctx.fillRect(0, yFoto, W, 160); }

    // Logo arriba a la izquierda.
    if (op.logo) { const lw = 260, lh = lw * op.logo.height / op.logo.width, lx = 48, ly = op.formato === 'post' ? 44 : 40; ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 24; ctx.drawImage(op.logo, lx, ly, lw, lh); ctx.restore(); }
    // Cinta de estado.
    const cinta = v.estado === 'Vendido' ? 'VENDIDO' : v.estado === 'Reservado' ? 'RESERVADO' : op.etiqueta;
    if (cinta) {
      ctx.font = '800 38px Inter, system-ui, Arial, sans-serif'; const tw = ctx.measureText(cinta).width + 56;
      ctx.fillStyle = v.estado === 'Vendido' ? '#ffffff' : ROJO; redondeado(ctx, W - tw - 48, op.formato === 'post' ? 52 : 48, tw, 68, 34); ctx.fill();
      ctx.fillStyle = v.estado === 'Vendido' ? '#0b0505' : '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(cinta, W - tw - 48 + 28, (op.formato === 'post' ? 52 : 48) + 35);
    }

    // Datos.
    let y = yFoto + altoFoto - 40; const x = 64, ancho = W - 128;
    ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#fff';
    const titulo = [v.marca, v.modelo].filter(Boolean).join(' ').toUpperCase();
    ajustar(ctx, titulo, ancho, 96, '800'); ctx.fillText(titulo, x, y);
    y += 62; ctx.fillStyle = '#cdbfc1';
    const sub = [v.version, v.anio].filter(Boolean).join(' · '); ajustar(ctx, sub, ancho, 44, '600'); if (sub) ctx.fillText(sub, x, y);
    // Chips de datos.
    y += 50; ctx.font = '600 34px Inter, system-ui, Arial, sans-serif'; let cx = x;
    const mayus = t => t ? String(t).charAt(0).toUpperCase() + String(t).slice(1) : null;
    const chips = [v.kilometraje != null && v.kilometraje !== '' ? Number(v.kilometraje).toLocaleString('es-AR') + ' km' : null, mayus(v.combustible), mayus(v.transmision)].filter(Boolean);
    for (const c of chips) { const cw = ctx.measureText(c).width + 44; if (cx + cw > x + ancho) break; ctx.fillStyle = 'rgba(255,255,255,.1)'; redondeado(ctx, cx, y, cw, 64, 32); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(c, cx + 22, y + 33); cx += cw + 14; }
    ctx.textBaseline = 'alphabetic';
    // Precio.
    y += 64 + (op.formato === 'post' ? 96 : 130);
    const precio = v.estado === 'Vendido' ? '¡Gracias por confiar!' : op.precio && v.precio_publico ? L.fmtMonto(v.precio_publico, v.moneda_publica || v.moneda || 'ARS') : 'Consultá precio';
    ctx.fillStyle = v.estado === 'Vendido' ? '#fff' : ROJO; ajustar(ctx, precio, ancho, 92, '800'); ctx.fillText(precio, x, y);
    if (op.leyenda && v.estado !== 'Vendido') { y += 56; ctx.fillStyle = '#cdbfc1'; ajustar(ctx, op.leyenda, ancho, 36, '600'); ctx.fillText(op.leyenda, x, y); }

    // Pie.
    const pie = H - (op.formato === 'post' ? 70 : 150);
    ctx.fillStyle = ROJO; ctx.fillRect(x, pie - 64, 80, 6);
    ctx.fillStyle = '#fff'; ctx.font = '700 36px Inter, system-ui, Arial, sans-serif'; ctx.fillText('Costich Automotores', x, pie - 10);
    ctx.fillStyle = '#cdbfc1'; ctx.font = '500 30px Inter, system-ui, Arial, sans-serif';
    const contacto = ['Puerto San Julián', op.whatsapp ? 'WhatsApp ' + op.whatsapp : null].filter(Boolean).join(' · ');
    ctx.fillText(contacto, x, pie + 32);
  }

  const telVisible = n => { const d = String(n || '').replace(/\D/g, '').replace(/^54?9?/, ''); return d.length === 10 ? d.slice(0, 4) + ' ' + d.slice(4, 6) + '-' + d.slice(6) : d; };

  Ops.imagenRedes = function (v) {
    const fotos = (Array.isArray(v.fotos) && v.fotos.length ? v.fotos : [v.foto_url]).filter(Boolean);
    const web = (Ops.datos.parametros || {}).web || {};
    const op = { formato: 'post', idx: 0, precio: false, etiqueta: '', leyenda: 'Recibimos tu usado · Financiación', whatsapp: telVisible(web.whatsapp), foto: null, logo: null };
    const canvas = h('canvas', { style: 'width:100%;max-width:420px;border-radius:14px;border:1px solid #333;display:block;margin:0 auto', 'aria-label': 'Vista previa de la imagen' });
    const estado = h('div', { class: 'ops-muted', style: 'font-size:12.5px;text-align:center;min-height:18px' });
    const d = h('dialog', { class: 'ops-sheet' }), x = h('button', { class: 'ops-x', type: 'button' }, '×'); x.onclick = () => d.close();
    const btn = (t, c, f) => { const b = h('button', { class: 'ops-btn ' + (c || ''), type: 'button' }, t); b.onclick = f; return b; };
    let cargas = {};
    async function redibujar() {
      estado.textContent = 'Armando la imagen…';
      try {
        if (!op.logo) op.logo = await cargarImg('/assets/costich-logo-original.webp').catch(() => null);
        const u = fotos[op.idx];
        op.foto = u ? (cargas[u] = cargas[u] || cargarFoto(u)) : null;
        op.foto = op.foto ? await op.foto.catch(e => { delete cargas[u]; estado.textContent = e.message; return null; }) : null;
        await dibujar(canvas, v, op);
        if (!u) estado.textContent = 'Esta unidad no tiene fotos: cargalas en "Fotos y video".';
        else if (op.foto) estado.textContent = '';
      } catch (e) { estado.textContent = e.message; }
    }
    const archivo = () => new Promise(ok => canvas.toBlob(b => ok(new File([b], ['costich', v.marca, v.modelo, v.anio, op.formato].filter(Boolean).join('-').toLowerCase().replace(/[^\w-]+/g, '') + '.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.9));
    const compartir = btn('📤 Compartir', 'primary', async () => {
      try {
        const f = await archivo();
        if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], text: L.textoPublicacion(v, 'instagram', web) });
        else { descargar.click(); Ops.toast('Tu navegador no permite compartir directo: se descargó la imagen.'); }
      } catch (e) { if (e && e.name !== 'AbortError') Ops.err(e); }
    });
    const descargar = btn('⬇ Descargar', '', async () => { const f = await archivo(), u = URL.createObjectURL(f), a = h('a', { href: u, download: f.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); });
    const copiarTexto = btn('Copiar texto del post', 'ghost', async () => { try { await navigator.clipboard.writeText(L.textoPublicacion(v, 'instagram', web)); Ops.toast('Texto copiado'); } catch (e) { Ops.err(e); } });

    const selFormato = h('div', { class: 'ops-row' }, Object.entries(FORMATOS).map(([k, f]) => { const b = btn(f.nombre, 'sm ' + (k === op.formato ? 'primary' : 'ghost'), () => { op.formato = k; selFormato.querySelectorAll('button').forEach(z => z.className = 'ops-btn sm ' + (z === b ? 'primary' : 'ghost')); redibujar(); }); return b; }));
    const minis = fotos.length > 1 ? h('div', { style: 'display:flex;gap:6px;overflow-x:auto;padding-bottom:4px' }, fotos.map((u, i) => { const b = h('button', { type: 'button', 'aria-label': 'Usar foto ' + (i + 1), style: 'flex:0 0 72px;height:54px;border-radius:8px;border:2px solid ' + (i ? 'transparent' : ROJO) + ';background:#111 center/cover;padding:0;cursor:pointer' }); b.style.backgroundImage = 'url("' + u.replace(/"/g, '%22') + '")'; b.onclick = () => { op.idx = i; minis.querySelectorAll('button').forEach(z => z.style.borderColor = z === b ? ROJO : 'transparent'); redibujar(); }; return b; })) : null;
    const chkPrecio = h('input', { type: 'checkbox' }); chkPrecio.onchange = () => { op.precio = chkPrecio.checked; redibujar(); };
    const etiqueta = h('select', { class: 'ops-input' }, [['', 'Sin etiqueta'], ['NUEVO INGRESO', 'Nuevo ingreso'], ['OPORTUNIDAD', 'Oportunidad'], ['ÚNICO DUEÑO', 'Único dueño'], ['IMPECABLE', 'Impecable']].map(([val, t]) => h('option', { value: val }, t)));
    etiqueta.onchange = () => { op.etiqueta = etiqueta.value; redibujar(); };
    const leyenda = h('input', { class: 'ops-input', value: op.leyenda, maxlength: 60 }); let tLey; leyenda.oninput = () => { clearTimeout(tLey); tLey = setTimeout(() => { op.leyenda = leyenda.value.trim(); redibujar(); }, 300); };

    d.append(h('div', { class: 'ops-sheet-head' }, h('h2', {}, 'Imagen para redes · ' + L.describirVehiculo(v)), x),
      h('div', { class: 'ops-sheet-body' }, h('div', { class: 'ops-form' },
        selFormato, minis, canvas, estado,
        h('label', { class: 'ops-field', style: 'display:flex;gap:8px;align-items:center' }, chkPrecio, 'Mostrar precio público'),
        h('label', { class: 'ops-field' }, 'Etiqueta', etiqueta),
        h('label', { class: 'ops-field' }, 'Leyenda debajo del precio', leyenda),
        h('div', { class: 'ops-row' }, compartir, descargar, copiarTexto),
        h('p', { class: 'ops-muted', style: 'font-size:12px;margin:0' }, 'Solo usa datos públicos: nunca costo, dominio ni datos de clientes. En el iPhone, "Compartir" abre Instagram, WhatsApp y el resto de tus apps.'))));
    document.body.append(d); d.onclose = () => d.remove(); d.showModal();
    redibujar();
  };

  // Fotos para posts libres: completas en 4:5, en JPG (lo que aceptan Facebook e Instagram). Recibe archivos o direcciones.
  Ops.adaptarFoto = async function (origen, n) {
    const propia = origen instanceof Blob ? URL.createObjectURL(origen) : null;
    try {
      const foto = propia ? await cargarImg(propia) : await cargarFoto(origen), canvas = document.createElement('canvas');
      const W = canvas.width = 1080, H = canvas.height = 1350, ctx = canvas.getContext('2d'), k = Math.min(W / foto.width, H / foto.height), w = foto.width * k, a = foto.height * k;
      ctx.filter = 'blur(40px)'; cubrir(ctx, foto, -60, -60, W + 120, H + 120); ctx.filter = 'none'; ctx.fillStyle = 'rgba(11,5,5,.65)'; ctx.fillRect(0, 0, W, H);
      ctx.drawImage(foto, (W - w) / 2, (H - a) / 2, w, a);
      return await new Promise((ok, mal) => canvas.toBlob(b => b ? ok(new File([b], 'post-' + n + '.jpg', { type: 'image/jpeg' })) : mal(new Error('No se pudo preparar la foto')), 'image/jpeg', 0.88));
    } finally { if (propia) URL.revokeObjectURL(propia); }
  };

  // Piezas para la publicación automática: placa con datos + el resto de las fotos completas en 4:5 (Instagram recorta todo como la primera).
  Ops.piezasRedes = async function (v, max = 10) {
    const fotos = (Array.isArray(v.fotos) && v.fotos.length ? v.fotos : [v.foto_url]).filter(Boolean).slice(0, max);
    const web = (Ops.datos.parametros || {}).web || {}, canvas = document.createElement('canvas'), salida = [];
    const guardar = n => new Promise((ok, mal) => canvas.toBlob(b => b ? ok(new File([b], 'redes-' + n + '.jpg', { type: 'image/jpeg' })) : mal(new Error('No se pudo armar la imagen')), 'image/jpeg', 0.88));
    const logo = await cargarImg('/assets/costich-logo-original.webp').catch(() => null);
    for (let i = 0; i < fotos.length; i++) {
      let foto; try { foto = await cargarFoto(fotos[i]); } catch (e) { if (!i) throw e; continue; } // sin la portada no se publica
      if (!i) { await dibujar(canvas, v, { formato: 'post', precio: false, etiqueta: 'NUEVO INGRESO', leyenda: 'Recibimos tu usado · Financiación', whatsapp: telVisible(web.whatsapp), foto, logo }); salida.push(await guardar(1)); }
      const W = canvas.width = 1080, H = canvas.height = 1350, ctx = canvas.getContext('2d'), k = Math.min(W / foto.width, H / foto.height), w = foto.width * k, a = foto.height * k;
      if (fotos.length > 1 && salida.length < max) {
        ctx.filter = 'blur(40px)'; cubrir(ctx, foto, -60, -60, W + 120, H + 120); ctx.filter = 'none'; ctx.fillStyle = 'rgba(11,5,5,.65)'; ctx.fillRect(0, 0, W, H); // el velo alcanza si el iPhone no soporta desenfoque
        ctx.drawImage(foto, (W - w) / 2, (H - a) / 2, w, a); salida.push(await guardar(i + 2));
      }
    }
    if (!salida.length) throw new Error('La unidad no tiene fotos.');
    return salida;
  };
})();
