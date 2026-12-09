/* Modo demo de CostichCRM.
   Se activa en localhost o con ?demo=1 (se desactiva con ?demo=0). En el dominio de producción
   solo se activa si alguien lo pide explícitamente con ?demo=1.
   En modo demo, el cliente de Supabase se reemplaza por un Postgres local en el navegador
   (mismo esquema, mismas funciones y mismas reglas RLS). Nada sale del navegador. */
(function () {
  'use strict';
  const qs = new URLSearchParams(location.search);
  if (qs.get('demo') === '1') localStorage.setItem('costich_demo', '1');
  if (qs.get('demo') === '0') { localStorage.removeItem('costich_demo'); localStorage.setItem('costich_demo_off', '1'); }
  if (qs.get('demo') === '1') localStorage.removeItem('costich_demo_off');
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const demo = localStorage.getItem('costich_demo') === '1' || (local && localStorage.getItem('costich_demo_off') !== '1');
  window.COSTICH_DEMO = demo;
  if (!demo) return;

  const base = (document.currentScript && document.currentScript.src) ? new URL('.', document.currentScript.src).href : location.origin + '/demo/';
  let modulo;
  const cargar = () => (modulo = modulo || import(base + 'demo-backend.js').then(m => m.iniciar(base)));

  function builder(tabla) {
    const spec = { tabla, op: 'select', columnas: '*', filtros: [], orden: [], rango: null, limite: null, valores: null, retorno: null, unico: null, onConflict: null };
    const b = {
      select(cols = '*') { if (spec.op === 'select') spec.columnas = cols; else spec.retorno = cols; return b; },
      insert(v) { spec.op = 'insert'; spec.valores = v; return b; },
      upsert(v, o = {}) { spec.op = 'upsert'; spec.valores = v; spec.onConflict = o.onConflict || 'id'; return b; },
      update(v) { spec.op = 'update'; spec.valores = v; return b; },
      delete() { spec.op = 'delete'; return b; },
      order(col, o = {}) { spec.orden.push([col, o.ascending !== false, o.nullsFirst]); return b; },
      range(a, z) { spec.rango = [a, z]; return b; },
      limit(n) { spec.limite = n; return b; },
      single() { spec.unico = 'single'; return b; },
      maybeSingle() { spec.unico = 'maybe'; return b; },
      then(ok, err) { return cargar().then(api => api.ejecutar(spec)).then(ok, err); },
    };
    for (const op of ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'is', 'in']) b[op] = (col, val) => { spec.filtros.push([op, col, val]); return b; };
    b.not = (col, op, val) => { spec.filtros.push(['not_' + op, col, val]); return b; };
    return b;
  }

  const memoriaFotos = {};
  const cliente = {
    __demo: true,
    from: tabla => builder(tabla),
    rpc: (fn, args) => ({ then(ok, err) { return cargar().then(api => api.rpc(fn, args || {})).then(ok, err); } }),
    auth: {
      getSession: () => cargar().then(api => api.getSession()),
      getUser: () => cargar().then(api => api.getSession()).then(r => ({ data: { user: r.data.session && r.data.session.user }, error: null })),
      signInWithPassword: cred => cargar().then(api => api.signIn(cred)),
      signOut: () => cargar().then(api => api.signOut()),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
    storage: {
      from: bucket => ({
        upload: (path, file) => new Promise(res => { const r = new FileReader(); r.onload = () => { memoriaFotos[bucket + '/' + path] = r.result; res({ data: { path }, error: null }); }; r.onerror = () => res({ data: null, error: { message: 'No se pudo leer la foto' } }); r.readAsDataURL(file); }),
        getPublicUrl: path => ({ data: { publicUrl: memoriaFotos[bucket + '/' + path] || '' } }),
      }),
    },
    channel: () => ({ on() { return this; }, subscribe() { return this; } }),
    removeChannel() {},
  };
  window.CostichDemo = { cargar, cliente, reiniciar: () => cargar().then(api => api.reiniciar()) };
  const real = window.supabase || {};
  window.supabase = Object.assign({}, real, { createClient: () => cliente });

  // Aviso visible y permanente
  const aviso = () => {
    if (document.getElementById('demoBanner')) return;
    const d = document.createElement('div');
    d.id = 'demoBanner';
    d.setAttribute('role', 'status');
    d.innerHTML = '<strong>MODO DEMO</strong> · Datos de prueba guardados solo en este navegador. No afecta el CRM real. <button type="button" id="demoReset">Reiniciar datos demo</button> <button type="button" id="demoMin" aria-label="Minimizar aviso de demo">–</button>';
    d.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:max(8px,env(safe-area-inset-bottom));z-index:2000;background:#5c3b00;color:#ffe2a8;border:1px solid #c98a12;border-radius:999px;padding:6px 14px;font:12px system-ui;box-shadow:0 6px 20px #0008;max-width:94vw;text-align:center';
    document.body.append(d);
    // En el teléfono el aviso se puede achicar a una etiqueta; sigue visible.
    const chico = () => { d.innerHTML = '<strong>DEMO</strong>'; d.style.cursor = 'pointer'; d.style.left = '12px'; d.style.transform = 'none'; d.title = 'Modo demo: tocá para ver opciones'; d.onclick = () => { sessionStorage.removeItem('costich_demo_min'); d.remove(); aviso(); }; };
    if (sessionStorage.getItem('costich_demo_min')) return chico();
    d.querySelector('#demoMin').onclick = () => { sessionStorage.setItem('costich_demo_min', '1'); chico(); };
    d.querySelector('#demoReset').onclick = async () => { if (confirm('¿Borrar todos los datos de prueba y volver a los datos demo iniciales?')) { await window.CostichDemo.reiniciar(); location.reload(); } };
  };
  if (document.body) aviso(); else document.addEventListener('DOMContentLoaded', aviso);
})();
