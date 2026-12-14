/* Cuenta de usuario: sesión, ventana de ingreso/registro y llamadas al servidor.
   Se usa en app.html, planes.html y admin.html. */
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
  .cu-vence{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:46;display:flex;align-items:center;gap:12px;width:max-content;max-width:calc(100vw - 24px);background:#fff8e1;color:#5c4400;border:1px solid #f2b705;border-radius:12px;padding:10px 10px 10px 14px;box-shadow:0 10px 30px rgba(0,0,0,.18);font:13.5px/1.4 Inter,system-ui,"Segoe UI",sans-serif}
  .cu-vence b{color:#3d2d00}.cu-vence a{flex:none;background:#e0201a;color:#fff;border-radius:8px;padding:7px 12px;font-weight:700;text-decoration:none}
  .cu-vence button{flex:none;width:28px;height:28px;border:0;border-radius:6px;background:transparent;color:#5c4400;font-size:18px;line-height:1;cursor:pointer}
  .cu-lock{position:fixed;inset:0;z-index:49;display:grid;place-items:center;padding:16px;background:rgba(15,18,22,.82);backdrop-filter:blur(4px)}
  .cu-lock .cu-box{text-align:center;width:min(440px,100%)}
  .cu-lock .ic{width:56px;height:56px;margin:0 auto 12px;border-radius:50%;display:grid;place-items:center;background:#fdecea;color:#e0201a;font-size:26px}
  .cu-lock .cu-acts{justify-content:center;flex-wrap:wrap}
  .cu-an{position:fixed;left:16px;bottom:16px;z-index:45;display:flex;flex-direction:column;gap:8px;max-width:min(420px,calc(100vw - 32px))}
  .cu-an div{display:flex;gap:10px;align-items:flex-start;background:#16191d;color:#fff;border-radius:12px;padding:12px 12px 12px 14px;box-shadow:0 10px 30px rgba(0,0,0,.3);border-left:4px solid #9aa3ab;font:13.5px/1.4 Inter,system-ui,"Segoe UI",sans-serif}
  .cu-an div.aviso{border-left-color:#f2b705}.cu-an div.promo{border-left-color:#e0201a}
  .cu-an b{display:block;font-size:14px}.cu-an p{margin:2px 0 0;color:#c9ced3}
  .cu-an button{margin-left:auto;flex:none;width:28px;height:28px;border:0;border-radius:6px;background:transparent;color:#c9ced3;font-size:18px;line-height:1;cursor:pointer}
  .cu-an button:hover{background:#2a2e33;color:#fff}
  .cu-tk{width:100%;border-collapse:collapse;font-size:13.5px}.cu-tk td{padding:9px 6px;border-bottom:1px solid #eef0f2;cursor:pointer}.cu-tk tr:hover td{background:#f6f7f8}
  .cu-st2{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:700;background:#eef0f2;color:#5f6971}.cu-st2.respondido{background:#e6f5ec;color:#1d8a47}
  .cu-th{display:flex;flex-direction:column;gap:8px;max-height:40vh;overflow:auto;margin:6px 0 10px}
  .cu-mg{max-width:85%;padding:9px 11px;border-radius:11px;background:#f1f2f4;white-space:pre-wrap;word-wrap:break-word}.cu-mg.adm{align-self:flex-end;background:#fdecea}
  .cu-mg small{display:block;color:#5f6971;font-size:11px;margin-top:3px}
  .cu-ta{width:100%;min-height:90px;padding:10px 12px;border:1px solid #c9cfd5;border-radius:8px;font:inherit;resize:vertical;box-sizing:border-box}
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
    _set(u) { C.user = u || null; C.listo = true; listeners.forEach(f => { try { f(C.user) } catch (e) { console.error(e) } }); vencimiento(); },
    async refrescar() {
      try { const j = await api('me'); C.planes = j.planes; C._set(j.user); anuncios(j.anuncios || []); }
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
          ${misPlanos ? '<button type="button" role="menuitem" data-mp>Mis planos guardados</button>' : '<a role="menuitem" href="app.html">Ir al programa</a>'}
          <a role="menuitem" href="planes.html">${u.activo ? 'Planes y pagos' : 'Activar un plan'}</a>
          <button type="button" role="menuitem" data-sop>Soporte técnico</button>
          ${u.admin ? '<a role="menuitem" href="admin.html">Panel de administración</a>' : ''}
          <button type="button" role="menuitem" data-out>Cerrar sesión</button>
        </div>`;
      const btn = el.querySelector('.cu-who'), menu = el.querySelector('.cu-menu');
      btn.onclick = e => { e.stopPropagation(); menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', !menu.hidden) };
      document.addEventListener('click', e => { if (!el.contains(e.target)) { menu.hidden = true; btn.setAttribute('aria-expanded', 'false') } });
      el.querySelector('[data-out]').onclick = () => C.salir();
      el.querySelector('[data-sop]').onclick = () => { menu.hidden = true; C.soporte(); };
      const mp = el.querySelector('[data-mp]'); if (mp) mp.onclick = () => { menu.hidden = true; misPlanos() };
    };
    C.onChange(pinta);
  };

  // ---------- vencimiento del plan ----------
  // Un día antes de vencer: aviso arriba. Ya vencido: el programa (app.html) queda bloqueado hasta renovar.
  const enPrograma = /app\.html$/.test(location.pathname);
  let relojVence = null;
  function vencimiento() {
    clearTimeout(relojVence);
    document.querySelector('.cu-vence')?.remove();
    const u = C.user;
    const libre = !u || u.licencia || u.admin || !u.plan_hasta || /admin\.html$/.test(location.pathname);
    if (libre) { document.querySelector('.cu-lock')?.remove(); return; }
    const resta = new Date(u.plan_hasta) - Date.now();
    if (resta <= 0) { u.activo = false; u.vencido = true; if (enPrograma) bloquear(u); return; }
    document.querySelector('.cu-lock')?.remove();
    const DIA = 864e5;
    if (resta <= DIA) avisoVence(u, resta);
    // vuelve a revisar justo cuando entra al último día o cuando vence
    const prox = resta > DIA ? resta - DIA : resta;
    relojVence = setTimeout(vencimiento, Math.min(prox + 1000, 2147e6));
  }
  function avisoVence(u, resta) {
    const clave = 'vence_cerrado_' + u.plan_hasta;
    if (sessionStorage.getItem(clave)) return;
    const d = new Date(u.plan_hasta);
    const hoy = d.toDateString() === new Date().toDateString();
    const hora = d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const box = document.createElement('div'); box.className = 'cu-vence'; box.setAttribute('role', 'alert');
    box.innerHTML = `<span><b>Tu plan vence ${hoy ? 'hoy' : 'mañana'} a las ${hora}.</b> Renuévalo para no perder el acceso al programa.</span>
      ${/planes\.html$/.test(location.pathname) ? '' : '<a href="planes.html">Renovar</a>'}<button type="button" aria-label="Cerrar aviso">×</button>`;
    box.querySelector('button').onclick = () => { sessionStorage.setItem(clave, '1'); box.remove(); };
    // debajo de la barra superior para no tapar las pestañas ni los botones
    const hd = document.querySelector('header'); if (hd) box.style.top = Math.max(12, hd.getBoundingClientRect().bottom + 10) + 'px';
    document.body.append(box);
  }
  function bloquear(u) {
    if (document.querySelector('.cu-lock')) return;
    const ov = document.createElement('div'); ov.className = 'cu-lock'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    ov.innerHTML = `<div class="cu-box"><div class="ic" aria-hidden="true">⏱</div><h2>Tu plan venció</h2>
      <p class="cu-sub">Venció el ${esc(fecha(u.plan_hasta))}. Para seguir usando el programa, renueva tu plan con Yape. Tus planos siguen guardados en tu cuenta y vuelven a estar disponibles al renovar.</p>
      <div class="cu-acts"><button class="cu-btn" type="button" data-sop>Soporte</button><button class="cu-btn" type="button" data-out>Cerrar sesión</button><a class="cu-btn p" href="planes.html">Renovar mi plan</a></div></div>`;
    ov.querySelector('[data-out]').onclick = () => C.salir();
    ov.querySelector('[data-sop]').onclick = () => C.soporte();
    document.body.append(ov);
    ov.querySelector('a').focus();
  }

  // ---------- anuncios del administrador ----------
  function anuncios(l) {
    if (/admin\.html$/.test(location.pathname)) return;
    const vistos = JSON.parse(localStorage.getItem('anuncios_cerrados') || '[]');
    const ver = l.filter(a => !vistos.includes(a.id));
    document.querySelector('.cu-an')?.remove();
    if (!ver.length) return;
    const box = document.createElement('div'); box.className = 'cu-an'; box.setAttribute('role', 'status');
    box.innerHTML = ver.map(a => `<div class="${esc(a.tipo)}"><span><b>${esc(a.titulo)}</b>${a.texto ? `<p>${esc(a.texto)}</p>` : ''}</span><button type="button" aria-label="Cerrar aviso" data-id="${a.id}">×</button></div>`).join('');
    box.onclick = e => {
      const b = e.target.closest('[data-id]'); if (!b) return;
      vistos.push(+b.dataset.id); localStorage.setItem('anuncios_cerrados', JSON.stringify(vistos.slice(-50)));
      b.parentElement.remove(); if (!box.children.length) box.remove();
    };
    document.body.append(box);
  }

  // ---------- soporte técnico ----------
  C.soporte = async () => {
    if (!C.user) { const u = await C.ingresar({ motivo: 'Ingresa para enviar una consulta a soporte.' }); if (!u) return; }
    const m = modal('<h2>Soporte técnico</h2><p class="cu-sub">Cargando…</p>', true);
    const lista = async () => {
      let l = [];
      try { l = (await api('mis_tickets')).tickets; } catch (e) { m.box.innerHTML = `<h2>Soporte técnico</h2><p class="cu-err">${esc(e.message)}</p>`; return; }
      const ET = { abierto: 'En espera', respondido: 'Respondida', cerrado: 'Cerrada' };
      m.box.innerHTML = `<h2>Soporte técnico</h2><p class="cu-sub">Escríbenos tu problema o consulta. Te respondemos aquí mismo.</p>
        <form novalidate><div class="cu-f"><label for="tk-a">Asunto</label><input id="tk-a" maxlength="120" placeholder="Ej.: No puedo descargar el PDF"></div>
        <div class="cu-f"><label for="tk-t">Tu consulta</label><textarea class="cu-ta" id="tk-t" maxlength="3000"></textarea></div>
        <p class="cu-err" role="alert"></p><div class="cu-acts"><button type="button" class="cu-btn" data-c>Cerrar</button><button class="cu-btn p" type="submit">Enviar consulta</button></div></form>
        ${l.length ? `<h3 style="font-size:15px;margin:18px 0 6px">Mis consultas</h3><table class="cu-tk"><tbody>${l.map(t => `<tr data-t="${t.id}"><td><b>${esc(t.asunto)}</b></td><td><span class="cu-st2 ${esc(t.estado)}">${ET[t.estado] || esc(t.estado)}</span></td><td style="color:#5f6971;white-space:nowrap">${fecha(t.actualizado)}</td></tr>`).join('')}</tbody></table>` : ''}`;
      const q = s => m.box.querySelector(s);
      q('[data-c]').onclick = m.close;
      q('form').onsubmit = async e => {
        e.preventDefault(); q('.cu-err').textContent = ''; q('[type=submit]').disabled = true;
        try { const r = await api('ticket_nuevo', { asunto: q('#tk-a').value, texto: q('#tk-t').value }); hilo(r.id); }
        catch (x) { q('.cu-err').textContent = x.message; q('[type=submit]').disabled = false; }
      };
      const tb = q('.cu-tk'); if (tb) tb.onclick = e => { const r = e.target.closest('[data-t]'); if (r) hilo(+r.dataset.t); };
    };
    const hilo = async id => {
      let d; try { d = await api('ticket_ver', { id }); } catch (e) { m.box.innerHTML = `<p class="cu-err">${esc(e.message)}</p>`; return; }
      m.box.innerHTML = `<h2>${esc(d.ticket.asunto)}</h2><p class="cu-sub">Consulta #${d.ticket.id}</p>
        <div class="cu-th">${d.mensajes.map(x => `<div class="cu-mg ${x.autor === 'admin' ? 'adm' : ''}">${esc(x.texto)}<small>${x.autor === 'admin' ? 'Soporte' : 'Tú'} · ${new Date(x.creado).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })}</small></div>`).join('')}</div>
        ${d.mensajes.length === 1 ? '<p class="cu-sub">Recibimos tu consulta. Te responderemos pronto; vuelve a este menú para ver la respuesta.</p>' : ''}
        <form novalidate><textarea class="cu-ta" id="tk-r" maxlength="3000" placeholder="Escribe un mensaje…"></textarea><p class="cu-err" role="alert"></p>
        <div class="cu-acts"><button type="button" class="cu-btn" data-v>Volver</button><button class="cu-btn p" type="submit">Enviar</button></div></form>`;
      const q = s => m.box.querySelector(s); const th = q('.cu-th'); th.scrollTop = th.scrollHeight;
      q('[data-v]').onclick = lista;
      q('form').onsubmit = async e => {
        e.preventDefault(); q('[type=submit]').disabled = true;
        try { await api('ticket_msg', { id, texto: q('#tk-r').value }); hilo(id); } catch (x) { q('.cu-err').textContent = x.message; q('[type=submit]').disabled = false; }
      };
    };
    lista();
  };

  window.Cuenta = C;
  C.refrescar();
})();
