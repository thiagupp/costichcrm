// CostichCRM — Publicación automática en redes: al publicar una unidad en la web sale también en Facebook e Instagram.
// Acá se preparan las fotos (placa de marca + fotos en 4:5); publica el servidor (/api/redes). La activa solo el administrador.
(function () {
  'use strict';
  if (!window.Ops) return;
  const { h } = Ops, L = Ops.L, CANALES = ['facebook', 'instagram'], NOMBRE = { facebook: 'Facebook', instagram: 'Instagram' };
  const btn = (t, c, f) => { const b = h('button', { class: 'ops-btn ' + (c || ''), type: 'button' }, t); b.onclick = f; return b; };
  const activo = () => ((Ops.datos.parametros || {}).redes || {}).activo === true;
  const fila = (vid, canal) => (Ops.datos.publicaciones || []).find(p => p.vehiculo_id === vid && p.canal === canal);
  const enCurso = new Set();

  async function llamar(metodo, cuerpo) {
    const { data } = await db.auth.getSession(), token = data && data.session && data.session.access_token;
    if (!token) throw new Error('Iniciá sesión de nuevo.');
    const r = await fetch('/api/redes', { method: metodo, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    const j = await r.json().catch(() => null);
    if (!j) throw new Error('El servidor de publicación no respondió (' + r.status + ').');
    if (!r.ok) throw new Error(j.error || 'Error ' + r.status);
    return j;
  }
  async function guardarFila(vid, canal, cambios) {
    const ex = fila(vid, canal);
    if (ex) await Ops.q(db.from('publicaciones').update(cambios).eq('id', ex.id).select('id').maybeSingle());
    else await Ops.q(db.from('publicaciones').insert(Object.assign({ vehiculo_id: vid, canal }, cambios)).select('id').maybeSingle());
  }

  async function publicar(v) {
    if (enCurso.has(v.id)) return;
    // Lo que ya salió (o quizás salió) no se vuelve a publicar.
    const canales = CANALES.filter(c => { const p = fila(v.id, c); return !p || (!p.remote_id && ['Borrador', 'Pendiente', 'Error', 'Retirado'].includes(p.estado)); });
    if (!canales.length) return;
    enCurso.add(v.id);
    try {
      for (const c of canales) await guardarFila(v.id, c, { modo: 'automatico', estado: 'Pendiente', error: null, accion_pendiente: 'Publicación automática sin terminar' });
      if (!fila(v.id, 'tiktok')) await guardarFila(v.id, 'tiktok', { modo: 'manual', estado: 'Pendiente', accion_pendiente: 'Subir a TikTok a mano' });
      Ops.toast('Preparando la publicación en Facebook e Instagram. No cierres el CRM.');
      const medios = [];
      for (const f of await Ops.piezasRedes(v)) medios.push(await uploadVehiclePhoto(f));
      await Ops.recargar();
      for (const c of canales) await guardarFila(v.id, c, { medios });
      const r = await llamar('POST', { vehiculo_id: v.id });
      const ok = r.canales.filter(c => c.ok).map(c => NOMBRE[c.canal]), mal = r.canales.filter(c => c.ok === false);
      if (ok.length) Ops.toast('Publicado en ' + ok.join(' y ') + ' ✔');
      r.canales.filter(c => c.aviso).forEach(c => Ops.toast(NOMBRE[c.canal] + ': ' + c.aviso, 'error'));
      mal.forEach(c => Ops.toast(NOMBRE[c.canal] + ': ' + c.error, 'error'));
    } catch (e) { Ops.toast('La unidad quedó en la web, pero no salió en redes: ' + e.message, 'error'); }
    finally { enCurso.delete(v.id); await Ops.recargar().catch(() => {}); }
  }

  // Al vender (o anular la venta) se edita solo el texto del post de Facebook. Instagram no deja editar textos por API: queda para pegar a mano.
  const intentadas = new Set();
  async function avisarVenta(v, aMano) {
    const clave = v.id + v.estado;
    if (!activo() || (!aMano && intentadas.has(clave)) || !L.avisoVendidoPendiente(v, fila(v.id, 'facebook'))) return;
    intentadas.add(clave);
    try {
      const [r] = (await llamar('POST', { vehiculo_id: v.id, accion: 'estado' })).canales;
      if (r.ok) intentadas.delete(clave); // si más adelante se vuelve a vender, se avisa de nuevo
      if (r.ok) Ops.toast(r.vendido ? 'Facebook ya avisa que se vendió ✔ En Instagram falta pegar el texto a mano.' : 'Facebook volvió al texto normal ✔ Revisá también Instagram.');
      else if (r.error) Ops.toast('No se pudo editar el post de Facebook: ' + r.error, 'error');
    } catch (e) { Ops.toast('No se pudo editar el post de Facebook: ' + e.message, 'error'); }
    await Ops.recargar().catch(() => {});
  }
  const cargar = loadRemote;
  loadRemote = async function () {
    await cargar();
    (async () => { for (const v of state.vehiculos.filter(x => !intentadas.has(x.id + x.estado) && L.avisoVendidoPendiente(x, fila(x.id, 'facebook')))) await avisarVenta(v); })();
  };

  function tarjeta() {
    const estado = h('p', { class: 'ops-muted', style: 'margin:6px 0' }, 'Verificando la conexión…'), acciones = h('div', { class: 'ops-row' });
    const card = h('div', { class: 'ops-card' }, h('div', { class: 'ops-row', style: 'justify-content:space-between' }, h('h3', { style: 'margin:0' }, '📣 Publicación automática en redes'), h('span', { class: 'ops-state ' + (activo() ? 'ok' : 'off') }, activo() ? 'Activada' : 'Apagada')), estado, acciones);
    llamar('GET').then(r => {
      estado.textContent = r.conectado ? 'Conectado a ' + r.pagina + (r.instagram ? ' y @' + r.instagram : ' (sin Instagram vinculado)') + '. ' + (activo() ? 'Cada unidad que publiques en la web sale también en Facebook e Instagram. Cuando se vende, el texto de Facebook se edita solo; en Instagram hay que pegarlo a mano. TikTok queda como pendiente para subir a mano.' : 'Activala para que cada unidad nueva salga también en Facebook e Instagram.') : 'Sin conexión con Meta: ' + (r.error || 'falta configurarla') + '.';
      if (!Ops.esAdmin() || (!r.conectado && !activo())) return;
      acciones.append(btn(activo() ? 'Apagar' : 'Activar', activo() ? 'ghost' : 'primary', async () => {
        const nuevo = !activo();
        if (nuevo && !confirm('Desde ahora, cada unidad que alguien del equipo publique en la web sale automáticamente en Facebook' + (r.instagram ? ' e Instagram' : '') + ' sin mostrar el precio, con una invitación a consultar. Las que ya están en la web no se publican solas. ¿Activar?')) return;
        try { await Ops.q(db.from('parametros').upsert({ clave: 'redes', valor: { activo: nuevo }, descripcion: 'Publicación automática en Facebook e Instagram' }, { onConflict: 'clave' }).select('clave').maybeSingle()); await Ops.recargar(); render(); } catch (e) { Ops.err(e); }
      }));
    }).catch(e => { estado.textContent = 'No se pudo verificar la conexión: ' + e.message; });
    return card;
  }
  Ops.redes = { llamar, activo, publicar, avisarVenta, tarjeta, CANALES };
})();
