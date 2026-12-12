/* Cuenta de usuario: sesión, ventana de ingreso/registro y llamadas al servidor.
   Se usa en index.html, planes.html y admin.html. */
(function () {
  const css = `
  .cu-ov{position:fixed;inset:0;background:rgba(15,18,22,.55);display:grid;place-items:center;padding:16px;z-index:50}
  .cu-ov[hidden]{display:none}
  .cu-box{width:min(420px,100%);max-height:92vh;overflow:auto;background:#fff;color:#16191d;border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.3);padding:24px;font:14px/1.45 Inter,system-ui,"Segoe UI",sans-serif}
  .cu-box.wide{width:min(640px,100%)}
  .cu-box h2{margin:0 0 4px;font-size:20px;line-height:1.2}
  .cu-box .cu-sub{margin:0 0 16px;color:#5f6971;font-size:13px}
  .cu-tabs{display:flex;gap:4px;padding:3px;background:#f3f4f6;border-radius:9px;margin-bottom:14px}
  .cu-tabs button{flex:1;min-height:34px;border:0;border-radius:6px;background:transparent;color:#5f6971;font-weight:600;cursor:pointer;font:inherit;font-weight:600}
  .cu-tabs button[aria-selected=true]{background:#fff;color:#16191d;box-shadow:0 1px 3px rgba(0,0,0,.12)}
  .cu-f{margin-top:10px}
  .cu-f label{display:block;font-size:12px;font-weight:500;color:#5f6971;margin:0 0 4px}
  .cu-f input{width:100%;height:40px;padding:0 12px;border:1px solid #c9cfd5;border-radius:8px;font:inherit;font-size:15px;box-sizing:border-box}
  .cu-f input:focus{outline:none;border-color:#d7261e;box-shadow:0 0 0 3px #fdeceb}
  .cu-err{margin:10px 0 0;color:#c42a20;font-size:13px}
  .cu-err:empty{display:none}
  .cu-acts{display:flex;gap:8px;justify-content:flex-end;margin-top:18px;flex-wrap:wrap}
  .cu-btn{min-height:40px;padding:0 16px;border-radius:8px;border:1px solid #c9cfd5;background:#fff;color:#16191d;font:inherit;font-weight:600;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
  .cu-btn:hover{background:#f6f7f8}
  .cu-btn.p{background:#d7261e;border-color:#d7261e;color:#fff}
  .cu-btn.p:hover{background:#b81f18}
  .cu-btn:disabled{opacity:.5;cursor:wait}
  .cu-badge{position:relative}
  .cu-who{display:flex;align-items:center;gap:8px;min-height:36px;padding:0 10px 0 4px;border:1px solid #c9cfd5;border-radius:999px;background:#fff;cursor:pointer;font:inherit;font-weight:600;color:#16191d;white-space:nowrap}
  .cu-av{width:28px;height:28px;border-radius:50%;background:#16191d;color:#fff;display:grid;place-items:center;font-size:12px}
  .cu-dot{width:8px;height:8px;border-radius:50%;background:#c9cfd5}
  .cu-dot.on{background:#1d8a47}
  .cu-menu{position:absolute;right:0;top:calc(100% + 6px);min-width:250px;background:#fff;border:1px solid #dde1e5;border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.15);padding:6px;z-index:40}
  .cu-menu[hidden]{display:none}
  .cu-menu .cu-st{padding:8px 10px 10px;border-bottom:1px solid #eef0f2;margin-bottom:4px;font-size:12px;color:#5f6971}
  .cu-menu .cu-st b{display:block;color:#16191d;font-size:13px}
  .cu-menu a,.cu-menu button{display:block;width:100%;text-align:left;padding:9px 10px;border:0;background:none;border-radius:6px;color:#16191d;font:inherit;font-size:14px;text-decoration:none;cursor:pointer}
  .cu-menu a:hover,.cu-menu button:hover{background:#f3f4f6}
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.append(st);

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fecha = d => d ? new Date(d).toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
  const listeners = [];

  async function api(a, body) {
    let r;
    try {
      r = await fetch('/api/app?a=' + encodeURIComponent(a), { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body || {}) });
    } catch (e) { throw new Error('Sin conexión con el servidor. Revisa tu internet.'); }
    let j = {}; try { j = await r.json() } catch (e) { }
    if (!r.ok) { const err = new Error(j.error || ('Error ' + r.status)); err.status = r.status; throw err; }
    return j;
  }

  const C = {
    user: null, planes: null, listo: false, api, esc, fecha,
    onChange(fn) { listeners.push(fn); if (C.listo) fn(C.user); },
    _set(u) { C.user = u || null; C.listo = true; listeners.forEach(f => { try { f(C.user) } catch (e) { console.error(e) } }); },
    async refrescar() {
      try { const j = await api('me'); C.planes = j.planes; C._set(j.user); }
      catch (e) { C.error = e.message; C._set(null); }
      return C.user;
    },
    async salir() { try { await api('logout') } catch (e) { } C._set(null); },
    estadoTexto(u) {
      if (!u) return '';
      if (u.admin) return 'Administrador';
      if (u.licencia) return 'Licencia propia';
      if (u.activo) return 'Plan activo hasta el ' + fecha(u.plan_hasta);
      return u.plan_hasta ? 'Plan vencido el ' + fecha(u.plan_hasta) : 'Sin plan activo';
    },
  };

  // ---------- ventanas ----------
  function modal(html, wide) {
    const ov = document.createElement('div'); ov.className = 'cu-ov';
    ov.innerHTML = `<div class="cu-box${wide ? ' wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
    document.body.append(ov);
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey) };
    const onKey = e => { if (e.key === 'Escape') { close(); ov.dispatchEvent(new Event('cerrar')) } };
    document.addEventListener('keydown', onKey);
    ov.addEventListener('mousedown', e => { if (e.target === ov) { close(); ov.dispatchEvent(new Event('cerrar')) } });
    return { ov, box: ov.firstChild, close };
  }
  C.modal = modal;

  C.dialogo = ({ titulo, texto, boton = 'Aceptar', cancelar = 'Cancelar', href }) => new Promise(ok => {
    const m = modal(`<h2>${esc(titulo)}</h2><p class="cu-sub" style="margin-bottom:0">${esc(texto)}</p>
      <div class="cu-acts">${cancelar ? `<button class="cu-btn" data-x="0">${esc(cancelar)}</button>` : ''}${href ? `<a class="cu-btn p" href="${esc(href)}">${esc(boton)}</a>` : `<button class="cu-btn p" data-x="1">${esc(boton)}</button>`}</div>`);
    m.ov.addEventListener('cerrar', () => ok(false));
    m.box.addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (b) { m.close(); ok(b.dataset.x === '1') } });
    (m.box.querySelector('.p') || m.box.querySelector('button'))?.focus();
  });

  C.ingresar = (opts = {}) => new Promise(ok => {
    const m = modal(`
      <h2>${esc(opts.titulo || 'Tu cuenta')}</h2>
      <p class="cu-sub">${esc(opts.motivo || 'Ingresa para guardar tus planos en la nube y descargar las láminas.')}</p>
      <div class="cu-tabs" role="tablist"><button role="tab" data-t="login" aria-selected="true">Iniciar sesión</button><button role="tab" data-t="reg" aria-selected="false">Crear cuenta</button></div>
      <form novalidate>
        <div class="cu-f" data-only="reg" hidden><label for="cu-n">Nombre o empresa</label><input id="cu-n" autocomplete="name" maxlength="80"></div>
        <div class="cu-f"><label for="cu-e">Correo</label><input id="cu-e" type="email" autocomplete="email" required maxlength="160"></div>
        <div class="cu-f"><label for="cu-p">Contraseña</label><input id="cu-p" type="password" autocomplete="current-password" required minlength="8"></div>
        <p class="cu-err" role="alert"></p>
        <div class="cu-acts"><button type="button" class="cu-btn" data-c>Cancelar</button><button class="cu-btn p" type="submit">Entrar</button></div>
      </form>`);
    let tab = opts.registro ? 'reg' : 'login';
    const $ = s => m.box.querySelector(s), err = $('.cu-err'), sub = $('[type=submit]');
    const setTab = t => {
      tab = t;
      m.box.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-selected', b.dataset.t === t));
      m.box.querySelectorAll('[data-only=reg]').forEach(x => x.hidden = t !== 'reg');
      sub.textContent = t === 'reg' ? 'Crear cuenta' : 'Entrar';
      $('#cu-p').autocomplete = t === 'reg' ? 'new-password' : 'current-password';
      $('#cu-p').placeholder = t === 'reg' ? 'Mínimo 8 caracteres' : '';
      err.textContent = '';
    };
    setTab(tab);
    m.box.querySelector('.cu-tabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) setTab(b.dataset.t) };
    m.ov.addEventListener('cerrar', () => ok(null));
    $('[data-c]').onclick = () => { m.close(); ok(null) };
    $('form').onsubmit = async e => {
      e.preventDefault(); err.textContent = ''; sub.disabled = true;
      try {
        const body = { email: $('#cu-e').value.trim(), password: $('#cu-p').value, nombre: $('#cu-n').value.trim() };
        const j = await api(tab === 'reg' ? 'registro' : 'login', body);
        m.close(); C._set(j.user); ok(j.user);
      } catch (x) { err.textContent = x.message; sub.disabled = false; }
    };
    setTimeout(() => $('#cu-e').focus(), 30);
  });

  // ---------- insignia de cuenta en la barra superior ----------
  C.insignia = (el, { misPlanos } = {}) => {
    el.classList.add('cu-badge');
    const pinta = u => {
      if (!u) { el.innerHTML = `<button class="cu-btn" type="button" data-in>Iniciar sesión</button>`; el.querySelector('[data-in]').onclick = () => C.ingresar(); return; }
      const ini = (u.nombre || u.email).trim().slice(0, 1).toUpperCase();
      el.innerHTML = `<button class="cu-who" type="button" aria-haspopup="menu" aria-expanded="false"><span class="cu-av">${esc(ini)}</span><span class="cu-dot ${u.activo ? 'on' : ''}"></span>${esc((u.nombre || u.email).split(' ')[0].slice(0, 18))}</button>
        <div class="cu-menu" role="menu" hidden>
          <div class="cu-st"><b>${esc(u.email)}</b>${esc(C.estadoTexto(u))}</div>
          ${misPlanos ? '<button type="button" role="menuitem" data-mp>Mis planos guardados</button>' : '<a role="menuitem" href="index.html">Ir al programa</a>'}
          <a role="menuitem" href="planes.html">${u.activo ? 'Planes y pagos' : 'Activar un plan'}</a>
          ${u.admin ? '<a role="menuitem" href="admin.html">Panel de administración</a>' : ''}
          <button type="button" role="menuitem" data-out>Cerrar sesión</button>
        </div>`;
      const btn = el.querySelector('.cu-who'), menu = el.querySelector('.cu-menu');
      btn.onclick = e => { e.stopPropagation(); menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', !menu.hidden) };
      document.addEventListener('click', e => { if (!el.contains(e.target)) { menu.hidden = true; btn.setAttribute('aria-expanded', 'false') } });
      el.querySelector('[data-out]').onclick = () => C.salir();
      const mp = el.querySelector('[data-mp]'); if (mp) mp.onclick = () => { menu.hidden = true; misPlanos() };
    };
    C.onChange(pinta);
  };

  window.Cuenta = C;
  C.refrescar();
})();
