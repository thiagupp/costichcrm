// CostichCRM — Editor de galería por unidad: varias fotos (subidas desde el teléfono o enlaces de Drive) y un video.
// La primera foto es la portada (también queda en foto_url para el resto del CRM).
(function () {
  'use strict';
  if (!window.Ops) return;
  const { h } = Ops, L = Ops.L;
  const MAX_FOTOS = 30, LADO = 1600;
  const btn = (t, c, f, extra) => { const b = h('button', Object.assign({ class: 'ops-btn ' + (c || ''), type: 'button' }, extra || {}), t); b.onclick = f; return b; };

  // Achica la foto en el teléfono antes de subirla (más rápida en la web y dentro del límite de 5 MB).
  async function achicar(archivo) {
    if (!/^image\//.test(archivo.type)) throw Error(archivo.name + ' no es una imagen.');
    try {
      const bmp = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
      const k = Math.min(1, LADO / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.84));
      if (blob && blob.size < archivo.size) return new File([blob], archivo.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
    } catch (e) { /* formato que el navegador no puede leer: se sube tal cual si es válido */ }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type)) throw Error(archivo.name + ': formato no admitido. Usá JPG, PNG o WebP.');
    if (archivo.size > 5242880) throw Error(archivo.name + ' pesa más de 5 MB.');
    return archivo;
  }

  Ops.editorGaleria = function (v) {
    let fotos = (Array.isArray(v.fotos) ? v.fotos : []).filter(Boolean);
    if (!fotos.length && v.foto_url) fotos = [v.foto_url];
    const grilla = h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px' });
    const estado = h('span', { class: 'ops-muted', style: 'font-size:12.5px' });
    const mover = (i, d) => { const j = i + d; if (j < 0 || j >= fotos.length) return; [fotos[i], fotos[j]] = [fotos[j], fotos[i]]; dibujar(); };
    function dibujar() {
      grilla.replaceChildren(...fotos.map((u, i) => h('div', { style: 'position:relative;border-radius:10px;overflow:hidden;border:1px solid ' + (i ? 'var(--ops-line,#333)' : 'var(--ops-accent,#c8102e)') + ';background:#111' },
        h('img', { src: u, alt: 'Foto ' + (i + 1), loading: 'lazy', style: 'width:100%;aspect-ratio:4/3;object-fit:cover;display:block', referrerpolicy: 'no-referrer' }),
        i === 0 ? h('span', { style: 'position:absolute;top:4px;left:4px;background:var(--ops-accent,#c8102e);color:#fff;font-size:11px;padding:2px 6px;border-radius:6px' }, 'Portada') : null,
        h('div', { style: 'display:flex;justify-content:space-between;padding:4px' },
          btn('◀', 'sm ghost', () => mover(i, -1), { 'aria-label': 'Mover antes', disabled: i === 0 ? '' : null }),
          i ? btn('★', 'sm ghost', () => { fotos.unshift(fotos.splice(i, 1)[0]); dibujar(); }, { 'aria-label': 'Usar de portada', title: 'Usar de portada' }) : h('span'),
          btn('✕', 'sm ghost', () => { if (confirm('¿Quitar esta foto de la galería?')) { fotos.splice(i, 1); dibujar(); } }, { 'aria-label': 'Quitar foto' }),
          btn('▶', 'sm ghost', () => mover(i, 1), { 'aria-label': 'Mover después', disabled: i === fotos.length - 1 ? '' : null })))));
      if (!fotos.length) grilla.append(h('div', { class: 'ops-empty', style: 'grid-column:1/-1' }, 'Sin fotos todavía.'));
      estado.textContent = fotos.length + ' de ' + MAX_FOTOS + ' fotos';
    }

    const elegir = h('input', { type: 'file', accept: 'image/*', multiple: '', hidden: '' });
    const subir = btn('📷 Subir fotos', 'sm primary', () => elegir.click());
    elegir.onchange = async () => {
      const archivos = [...elegir.files].slice(0, MAX_FOTOS - fotos.length); elegir.value = '';
      if (!archivos.length) return Ops.toast('Llegaste al máximo de ' + MAX_FOTOS + ' fotos', 'error');
      subir.disabled = true; let ok = 0;
      for (const [i, a] of archivos.entries()) {
        estado.textContent = 'Subiendo ' + (i + 1) + ' de ' + archivos.length + '…';
        try { fotos.push(await uploadVehiclePhoto(await achicar(a))); ok++; dibujar(); } catch (e) { Ops.toast(e.message, 'error'); }
      }
      subir.disabled = false; dibujar();
      if (ok) Ops.toast(ok + (ok === 1 ? ' foto subida' : ' fotos subidas') + '. Tocá "Guardar ficha" para publicarlas.');
    };

    const enlaces = h('textarea', { rows: 2, placeholder: 'Pegá enlaces de Drive (uno por línea). En Drive: Compartir → "Cualquier persona con el enlace".' });
    const agregar = btn('+ Agregar enlaces', 'sm', () => {
      const lineas = enlaces.value.split(/\s+/).filter(Boolean); let ok = 0, carpeta = false, malos = 0;
      for (const l of lineas) { const m = L.medioDesdeEnlace(l, 'foto'); if (m && m.error === 'carpeta') carpeta = true; else if (m && m.tipo === 'foto' && !fotos.includes(m.url) && fotos.length < MAX_FOTOS) { fotos.push(m.url); ok++; } else if (!m) malos++; }
      if (carpeta) Ops.toast('Ese enlace es de una carpeta: abrí la carpeta y copiá el enlace de cada foto, o subilas con "Subir fotos".', 'error');
      if (malos) Ops.toast(malos + ' enlace' + (malos > 1 ? 's' : '') + ' no reconocido' + (malos > 1 ? 's' : ''), 'error');
      if (ok) { enlaces.value = ''; dibujar(); Ops.toast(ok + ' foto' + (ok > 1 ? 's' : '') + ' agregada' + (ok > 1 ? 's' : '')); }
    });

    const video = h('input', { class: 'ops-input', type: 'url', value: v.video_url || '', placeholder: 'Enlace de YouTube o de Drive (opcional)' });
    const avisoVideo = h('small', { class: 'ops-muted', style: 'font-size:12px' });
    const leerVideo = () => {
      const t = video.value.trim(); if (!t) { avisoVideo.textContent = ''; return null; }
      const m = L.medioDesdeEnlace(t, 'video');
      if (!m || m.tipo !== 'video') { avisoVideo.textContent = '⚠ No reconozco ese enlace de video. Usá YouTube o un archivo de Drive compartido.'; return undefined; }
      avisoVideo.textContent = '✓ Video de ' + ({ youtube: 'YouTube', drive: 'Drive', directo: 'archivo' }[m.fuente] || 'enlace'); return m.url;
    };
    video.oninput = leerVideo; leerVideo();
    dibujar();

    return {
      nodo: h('div', { style: 'display:grid;gap:8px' },
        h('div', { class: 'ops-row', style: 'align-items:center' }, subir, estado), elegir, grilla,
        enlaces, h('div', { class: 'ops-row' }, agregar),
        h('label', { class: 'ops-field' }, 'Video', video, avisoVideo),
        h('p', { class: 'ops-muted', style: 'font-size:12px;margin:0' }, 'La primera foto es la portada (★ para cambiarla, ◀ ▶ para ordenar). Cuidá que no se vean datos de clientes ni documentación en las fotos.')),
      valor() {
        const vid = leerVideo();
        if (vid === undefined) throw Error('Revisá el enlace del video o borralo.');
        return { fotos: fotos.slice(), foto_url: fotos[0] || null, video_url: vid };
      },
    };
  };
})();
