// CostichCRM — Posts libres para Facebook e Instagram: texto y fotos propios, fecha opcional y aprobación del administrador.
// Acá se escriben y se preparan las fotos; publica el servidor (/api/redes) recién cuando el administrador aprueba.
(function () {
  'use strict';
  if (!window.Ops || !Ops.redes) return;
  const { h } = Ops, L = Ops.L, NOMBRE = { facebook: 'Facebook', instagram: 'Instagram' };
  const btn = (t, c, f) => { const b = h('button', { class: 'ops-btn ' + (c || ''), type: 'button' }, t); b.onclick = f; return b; };
  const cuando = f => new Date(f).toLocaleString('es-AR', { timeZone: L.TZ, weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  // Argentina no cambia la hora: siempre UTC-3, aunque el teléfono esté en otra zona.
  const aCampo = iso => iso ? new Date(Date.parse(iso) - 108e5).toISOString().slice(0, 16) : '';
  const deCampo = v => v ? new Date(v + ':00-03:00').toISOString() : null;
  const enlaceSeguro = u => /^https:\/\/www\.(facebook|instagram)\.com\//.test(String(u || '')) ? u : null;
  const miniatura = u => h('img', { src: u, alt: '', style: 'width:64px;height:80px;object-fit:cover;border-radius:8px' });
  function hoja(titulo, ...cuerpo) {
    const d = h('dialog', { class: 'ops-sheet' }), x = h('button', { class: 'ops-x', type: 'button', 'aria-label': 'Cerrar' }, '×'); x.onclick = () => d.close();
    d.append(h('div', { class: 'ops-sheet-head' }, h('h2', {}, titulo), x), h('div', { class: 'ops-sheet-body' }, cuerpo));
    document.body.append(d); d.onclose = () => d.remove(); d.showModal(); return d;
  }

  let refrescar = () => {}; // siempre la lista que está en pantalla: el CRM puede redibujarla con un post abierto
  function tarjeta() {
    const lista = h('div', { class: 'ops-muted' }, 'Cargando…');
    async function cargar() {
      try {
        const rows = await Ops.q(db.from('posts_libres').select('*').order('created_at', { ascending: false }).limit(30));
        lista.className = ''; lista.replaceChildren(...(rows.length ? rows.map(fila) : [h('p', { class: 'ops-muted' }, 'Todavía no hay posts. Tocá «Nuevo post» para escribir el primero.')]));
      } catch (e) { lista.className = 'ops-muted'; lista.textContent = ['42P01', 'PGRST205'].includes(e.code) ? 'Falta aplicar la actualización de la base (20261228120000_posts_libres.sql).' : 'No se pudieron cargar los posts: ' + e.message; }
    }
    const cambiar = async (p, cambios) => { const r = await Ops.q(db.from('posts_libres').update(cambios).eq('id', p.id).eq('updated_at', p.updated_at).select('id').maybeSingle()); if (!r) throw new Error('El post cambió o no tenés permiso. Actualizá y probá de nuevo.'); };
    async function enviar(b, p, accion) {
      b.disabled = true;
      try {
        const r = await Ops.redes.llamar('POST', { accion, post_id: p.id, version: p.updated_at, usuario_id: Ops.usuario().id });
        if (r.cancelado) Ops.toast('Programación cancelada: volvió a borrador');
        for (const c of r.canales || []) Ops.toast(NOMBRE[c.canal] + ': ' + (!c.ok ? c.error : c.pendiente ? 'te lo va a pedir el CRM a la hora elegida' : c.programado ? 'programado ✔' : 'publicado ✔'), c.ok ? undefined : 'error');
        if (r.aviso) Ops.toast(r.aviso, 'error');
        return true;
      } catch (e) { Ops.err(e); return false; } finally { b.disabled = false; refrescar(); }
    }

    function fila(p) {
      const e = L.estadoPostLibre(p), r = p.resultados || {}, adm = Ops.esAdmin(), sinSalir = !Object.values(r).some(x => x.id || x.dudoso);
      const intentar = async f => { try { await f(); } catch (x) { Ops.err(x); } refrescar(); };
      const acciones = [
        p.estado === 'Borrador' ? btn(adm ? 'Revisar y aprobar' : 'Ver', 'sm primary', () => revisar(p)) : null,
        p.estado === 'Borrador' ? btn('Editar', 'sm', () => editar(p)) : null,
        p.estado === 'Borrador' && (adm || p.created_by === Ops.usuario().id) ? btn('Eliminar', 'sm ghost', () => { if (confirm('¿Eliminar este borrador?')) intentar(() => Ops.q(db.from('posts_libres').delete().eq('id', p.id).select('id').maybeSingle())); }) : null,
        adm && e.faltaInstagram ? btn('Publicar en Instagram ahora', 'sm primary', ev => { if (confirm('Sale ahora en Instagram. ¿Confirmás?')) enviar(ev.currentTarget, p, 'libre'); }) : null,
        adm && e.cancelable ? btn('Cancelar programación', 'sm ghost', ev => { if (confirm('¿Cancelar la publicación programada? Vuelve a borrador.')) enviar(ev.currentTarget, p, 'libre_cancelar'); }) : null,
        adm && p.estado === 'Error' ? btn('Reintentar lo que falta', 'sm primary', ev => { if (confirm(p.programado_para && new Date(p.programado_para) > new Date() ? 'Se vuelve a programar lo que falló. ¿Confirmás?' : 'Se publica ahora lo que falló. ¿Confirmás?')) enviar(ev.currentTarget, p, 'libre'); }) : null,
        adm && p.estado === 'Error' && sinSalir ? btn('Volver a borrador', 'sm ghost', () => intentar(() => cambiar(p, { estado: 'Borrador', resultados: {}, aprobado_por: null, aprobado_at: null }))) : null,
        adm && e.trabado ? btn('Sí salió', 'sm', () => { if (confirm('¿Lo viste publicado en todas las redes elegidas?')) intentar(() => cambiar(p, { estado: 'Publicado' })); }) : null,
        adm && e.trabado ? btn('No salió', 'sm ghost', () => { if (confirm('¿Revisaste la página (y las publicaciones programadas) y no está? Si reintentás y ya había salido, queda repetido.')) intentar(() => cambiar(p, { estado: 'Error', resultados: Object.fromEntries(Object.entries(r).filter(([, x]) => !x.dudoso)) })); }) : null,
        ...Object.entries(r).filter(([, x]) => enlaceSeguro(x.url) && !e.cancelable).map(([c, x]) => h('a', { class: 'ops-btn sm', href: x.url, target: '_blank', rel: 'noopener' }, NOMBRE[c] + ' ↗')),
      ];
      return h('div', { class: 'ops-item' }, h('div', { class: 'ops-row', style: 'align-items:flex-start;flex-wrap:nowrap' }, p.medios[0] ? miniatura(p.medios[0]) : null,
        h('div', { style: 'flex:1;min-width:0' }, h('span', { class: 'ops-state ' + e.clase }, e.texto),
          h('div', { style: 'margin:6px 0;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;white-space:pre-line' }, p.texto),
          h('div', { class: 'm' }, p.canales.map(c => NOMBRE[c]).join(' + ') + ' · ' + (p.programado_para ? cuando(p.programado_para) : 'al aprobar') + ' · ' + p.medios.length + ' foto(s) · ' + Ops.nombreUsuario(p.created_by)),
          Object.entries(r).filter(([, x]) => x.error).map(([c, x]) => h('div', { class: 'ops-banner', style: 'margin:6px 0' }, NOMBRE[c] + ': ' + x.error)))),
        h('div', { class: 'ops-row', style: 'margin-top:6px' }, acciones));
    }

    function revisar(p) {
      const adm = Ops.esAdmin(), ig = p.canales.includes('instagram');
      const ok = btn(p.programado_para ? 'Aprobar y programar' : 'Aprobar y publicar ahora', 'primary', async () => { if (await enviar(ok, p, 'libre')) d.close(); });
      const d = hoja('Revisar post', L.mencionaPrecio(p.texto) ? h('div', { class: 'ops-banner' }, 'Ojo: el texto parece incluir un precio.') : null,
        h('p', {}, h('strong', {}, p.canales.map(c => NOMBRE[c]).join(' + ')), ' · ' + (p.programado_para ? cuando(p.programado_para) + ' (hora de Argentina)' : 'sale apenas lo apruebes')),
        h('div', { class: 'ops-card', style: 'white-space:pre-line' }, p.texto), h('div', { class: 'ops-row' }, p.medios.map(miniatura)),
        ig && p.programado_para ? h('p', { class: 'ops-muted' }, 'Facebook sale solo a esa hora. Instagram no permite programar desde acá: a esa hora entrá al CRM y tocá «Publicar en Instagram ahora».') : null,
        adm ? h('div', { class: 'ops-row', style: 'margin-top:10px' }, ok) : h('p', { class: 'ops-muted' }, 'Lo tiene que aprobar un administrador.'));
    }

    function editar(p) {
      let fotos = p ? p.medios.map(url => ({ url, lista: true })) : [];
      const texto = h('textarea', { rows: 9, maxlength: 2200, placeholder: 'Escribí el post…' }); texto.value = p ? p.texto : '';
      const cuenta = h('span', { class: 'ops-muted', style: 'font-size:12px' }), contar = () => { cuenta.textContent = texto.value.length + '/2200' + (L.mencionaPrecio(texto.value) ? ' · Ojo: parece incluir un precio' : ''); };
      texto.oninput = contar; contar();
      const redes = Object.fromEntries(Object.keys(NOMBRE).map(c => { const i = h('input', { type: 'checkbox' }); i.checked = p ? p.canales.includes(c) : true; return [c, i]; }));
      const fecha = h('input', { type: 'datetime-local', value: aCampo(p && p.programado_para) });
      const minis = h('div', { class: 'ops-row' });
      const pintar = () => minis.replaceChildren(...fotos.map((f, i) => h('div', { style: 'text-align:center' }, miniatura(f.url),
        h('div', {}, i ? btn('←', 'sm ghost', () => { [fotos[i - 1], fotos[i]] = [fotos[i], fotos[i - 1]]; pintar(); }) : null, btn('×', 'sm ghost', () => { fotos.splice(i, 1); pintar(); })))));
      const sumar = nuevas => { const lugar = 10 - fotos.length; if (nuevas.length > lugar) Ops.toast('Se pueden poner hasta 10 fotos.', 'error'); fotos = fotos.concat(nuevas.slice(0, lugar)); pintar(); };
      const archivos = h('input', { type: 'file', accept: 'image/*', multiple: true }); archivos.onchange = () => { sumar([...archivos.files].map(a => ({ url: URL.createObjectURL(a), origen: a }))); archivos.value = ''; };
      const unidad = h('select', {}, h('option', { value: '' }, 'Elegir unidad…'), state.vehiculos.filter(v => v.estado !== 'Vendido').map(v => h('option', { value: v.id }, L.describirVehiculo(v))));
      unidad.onchange = () => { const v = Ops.vehiculo(unidad.value); unidad.value = ''; if (!v) return; const u = (Array.isArray(v.fotos) && v.fotos.length ? v.fotos : [v.foto_url]).filter(Boolean); if (!u.length) return Ops.toast('Esa unidad no tiene fotos.', 'error'); sumar(u.map(url => ({ url, origen: url }))); };
      const campo = (t, c) => h('label', { class: 'ops-field full' }, t, c);
      const guardar = btn('Guardar borrador', 'primary', async () => {
        const canales = Object.keys(redes).filter(c => redes[c].checked), t = texto.value.trim(), programado_para = deCampo(fecha.value);
        if (!t) return Ops.toast('Escribí el texto del post.', 'error');
        if (!canales.length) return Ops.toast('Elegí al menos una red.', 'error');
        if (canales.includes('instagram') && !fotos.length) return Ops.toast('Instagram necesita al menos una foto.', 'error');
        if (programado_para && Date.parse(programado_para) < Date.now() + 9e5) return Ops.toast('Elegí una hora al menos 15 minutos más adelante, o dejala vacía.', 'error');
        guardar.disabled = true; guardar.textContent = 'Guardando…';
        try {
          for (const [i, f] of fotos.entries()) if (!f.lista) { f.url = await uploadVehiclePhoto(await Ops.adaptarFoto(f.origen, i + 1)); f.lista = true; }
          const datos = { texto: t, canales, programado_para, medios: fotos.map(f => f.url) };
          if (p) await cambiar(p, datos); else await Ops.q(db.from('posts_libres').insert(Object.assign(datos, { created_by: Ops.usuario().id })).select('id').maybeSingle());
          Ops.toast('Borrador guardado. Falta aprobarlo para que salga.'); d.close(); refrescar();
        } catch (e) { Ops.err(e); guardar.disabled = false; guardar.textContent = 'Guardar borrador'; pintar(); }
      });
      const d = hoja(p ? 'Editar post' : 'Nuevo post', h('div', { class: 'ops-form' }, campo('Texto', texto), cuenta, campo('Fotos (hasta 10)', archivos), campo('O usar las fotos de una unidad', unidad)), minis,
        h('div', { class: 'ops-row', style: 'margin:10px 0' }, Object.entries(redes).map(([c, i]) => h('label', { style: 'display:flex;gap:6px;align-items:center' }, i, NOMBRE[c]))),
        h('div', { class: 'ops-form' }, campo('Fecha y hora de Argentina (vacío = sale al aprobar)', fecha)),
        h('p', { class: 'ops-muted', style: 'font-size:12px' }, 'Nada sale hasta que un administrador lo apruebe. Publicá solo fotos de clientes que dieron su permiso.'), h('div', { class: 'ops-row' }, guardar));
      pintar();
    }
    refrescar = cargar; cargar();
    return h('div', { class: 'ops-card' }, h('div', { class: 'ops-row', style: 'justify-content:space-between' }, h('h3', { style: 'margin:0' }, '✍️ Posts para Facebook e Instagram'), h('div', { class: 'ops-row' }, btn('↻', 'sm ghost', cargar), btn('Nuevo post', 'sm primary', () => editar(null)))), lista);
  }
  Ops.posts = { tarjeta };
})();
