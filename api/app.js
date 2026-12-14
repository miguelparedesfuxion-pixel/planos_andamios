// Única función del servidor: /api/app?a=<acción>
const L = require('./_lib');
const crypto = require('crypto');

const MAX_PLANO = 3.5e6;   // bytes de un plano guardado (incluye fotos)
const MAX_CAPTURA = 2.5e6; // bytes de la captura de pago (data URL)
const okEmail = e => typeof e === 'string' && e.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const str = (v, n) => String(v == null ? '' : v).slice(0, n);
const fail = (status, msg) => Object.assign(new Error(msg), { status });

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body) } catch { return {} } }
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > 4.4e6) throw fail(413, 'Los datos son demasiado grandes.'); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') } catch { return {} }
}

const ACCIONES = {
  async registro(b, u, req, res) {
    const email = str(b.email, 160).trim().toLowerCase(), nombre = str(b.nombre, 80).trim(), pw = String(b.password || '');
    if (!okEmail(email)) throw fail(400, 'Escribe un correo válido.');
    if (pw.length < 8) throw fail(400, 'La contraseña debe tener al menos 8 caracteres.');
    const ex = await L.db().query('SELECT 1 FROM app_users WHERE email=$1', [email]);
    if (ex.rows.length) throw fail(409, 'Ya existe una cuenta con ese correo. Inicia sesión.');
    const r = await L.db().query('INSERT INTO app_users(email,nombre,pass) VALUES($1,$2,$3) RETURNING *', [email, nombre, L.hashPass(pw)]);
    await L.crearSesion(res, r.rows[0].id);
    return { user: L.publico(r.rows[0]) };
  },
  async login(b, u, req, res) {
    const email = str(b.email, 160).trim().toLowerCase(), pw = String(b.password || '');
    const r = await L.db().query('SELECT * FROM app_users WHERE email=$1', [email]);
    const user = r.rows[0];
    if (!user || !L.checkPass(pw, user.pass)) { await new Promise(ok => setTimeout(ok, 400)); throw fail(401, 'Correo o contraseña incorrectos.'); }
    if (user.bloqueado) throw fail(403, 'Esta cuenta está bloqueada. Contacta al administrador.');
    await L.crearSesion(res, user.id);
    await L.db().query('UPDATE app_users SET ultimo_acceso=NOW() WHERE id=$1', [user.id]);
    return { user: L.publico(user) };
  },
  async logout(b, u, req, res) { await L.cerrarSesion(req, res); return { ok: true }; },
  async me(b, u) {
    const an = await L.db().query("SELECT id,titulo,texto,tipo FROM app_anuncios WHERE activo AND (hasta IS NULL OR hasta > NOW()) ORDER BY creado DESC LIMIT 3");
    return { user: L.publico(u) || null, planes: L.PLANES, anuncios: an.rows };
  },

  // ---- planos del usuario ----
  // (vigente: si el plan venció, no puede abrir ni guardar planos hasta renovar)
  async planos(b, u) {
    need(u);
    const r = await L.db().query('SELECT id,nombre,actualizado FROM app_planos WHERE user_id=$1 ORDER BY actualizado DESC LIMIT 500', [u.id]);
    return { planos: r.rows };
  },
  async plano(b, u) {
    need(u); vigente(u);
    const r = await L.db().query('SELECT id,nombre,data,actualizado FROM app_planos WHERE id=$1 AND user_id=$2', [+b.id || 0, u.id]);
    if (!r.rows[0]) throw fail(404, 'No se encontró ese plano.');
    return { plano: r.rows[0] };
  },
  async guardar(b, u) {
    need(u); vigente(u);
    const nombre = str(b.nombre, 120).trim() || 'Plano sin nombre';
    const data = JSON.stringify(b.data || {});
    if (data.length > MAX_PLANO) throw fail(413, 'El plano es demasiado pesado (revisa el tamaño de las fotos).');
    if (b.id) {
      const r = await L.db().query('UPDATE app_planos SET nombre=$1,data=$2::jsonb,actualizado=NOW() WHERE id=$3 AND user_id=$4 RETURNING id,nombre,actualizado', [nombre, data, +b.id, u.id]);
      if (r.rows[0]) return { plano: r.rows[0] };
    }
    const c = await L.db().query('SELECT COUNT(*)::int n FROM app_planos WHERE user_id=$1', [u.id]);
    if (c.rows[0].n >= 500) throw fail(400, 'Llegaste al máximo de 500 planos guardados. Borra alguno.');
    const r = await L.db().query('INSERT INTO app_planos(user_id,nombre,data) VALUES($1,$2,$3::jsonb) RETURNING id,nombre,actualizado', [u.id, nombre, data]);
    return { plano: r.rows[0] };
  },
  async borrar(b, u) {
    need(u);
    await L.db().query('DELETE FROM app_planos WHERE id=$1 AND user_id=$2', [+b.id || 0, u.id]);
    return { ok: true };
  },

  // ---- pagos con Yape ----
  async pagar(b, u, req) {
    need(u);
    const p = L.PLANES[b.plan];
    if (!p) throw fail(400, 'Elige un plan válido.');
    const cap = String(b.captura || '');
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(cap)) throw fail(400, 'Sube la captura del pago como imagen.');
    if (cap.length > MAX_CAPTURA) throw fail(413, 'La captura es demasiado pesada.');
    const pend = await L.db().query("SELECT COUNT(*)::int n FROM app_pagos WHERE user_id=$1 AND estado='pendiente'", [u.id]);
    if (pend.rows[0].n >= 3) throw fail(400, 'Ya tienes pagos pendientes de revisión. Espera a que se aprueben.');
    const pagador = str(b.pagador, 80).trim();
    if (!p.licencia && pagador.length < 3) throw fail(400, 'Escribe el nombre del titular del Yape con el que pagaste.');
    const r = await L.db().query('INSERT INTO app_pagos(user_id,plan,monto,meses,operacion,captura,pagador) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id',
      [u.id, b.plan, p.monto, p.meses, str(b.operacion, 40).trim(), cap, pagador]);
    await conciliar(req);  // si la notificación de Yape ya llegó, se activa al instante
    const f = await L.db().query('SELECT id,plan,monto,estado,verificado,creado FROM app_pagos WHERE id=$1', [r.rows[0].id]);
    return { pago: f.rows[0] };
  },
  async mispagos(b, u) {
    need(u);
    const r = await L.db().query('SELECT id,plan,monto,meses,estado,verificado,nota,creado,revisado FROM app_pagos WHERE user_id=$1 ORDER BY creado DESC LIMIT 50', [u.id]);
    return { pagos: r.rows };
  },


  // ---- soporte técnico (lado del usuario) ----
  async mis_tickets(b, u) {
    need(u);
    const r = await L.db().query('SELECT id,asunto,estado,creado,actualizado FROM app_tickets WHERE user_id=$1 ORDER BY actualizado DESC LIMIT 50', [u.id]);
    return { tickets: r.rows };
  },
  async ticket_nuevo(b, u) {
    need(u);
    const asunto = str(b.asunto, 120).trim(), texto = str(b.texto, 3000).trim();
    if (!asunto || !texto) throw fail(400, 'Escribe el asunto y tu consulta.');
    const n = await L.db().query("SELECT COUNT(*)::int n FROM app_tickets WHERE user_id=$1 AND estado<>'cerrado'", [u.id]);
    if (n.rows[0].n >= 5) throw fail(400, 'Ya tienes varias consultas abiertas. Espera la respuesta.');
    const t = await L.db().query('INSERT INTO app_tickets(user_id,asunto) VALUES($1,$2) RETURNING id', [u.id, asunto]);
    await L.db().query("INSERT INTO app_ticket_msgs(ticket_id,autor,texto) VALUES($1,'usuario',$2)", [t.rows[0].id, texto]);
    return { id: t.rows[0].id };
  },
  async ticket_ver(b, u) {
    need(u);
    const t = await L.db().query('SELECT id,asunto,estado,creado FROM app_tickets WHERE id=$1 AND user_id=$2', [+b.id || 0, u.id]);
    if (!t.rows[0]) throw fail(404, 'No se encontró esa consulta.');
    const m = await L.db().query('SELECT autor,texto,creado FROM app_ticket_msgs WHERE ticket_id=$1 ORDER BY creado', [t.rows[0].id]);
    return { ticket: t.rows[0], mensajes: m.rows };
  },
  async ticket_msg(b, u) {
    need(u);
    const texto = str(b.texto, 3000).trim();
    if (!texto) throw fail(400, 'Escribe tu mensaje.');
    const t = await L.db().query('SELECT id FROM app_tickets WHERE id=$1 AND user_id=$2', [+b.id || 0, u.id]);
    if (!t.rows[0]) throw fail(404, 'No se encontró esa consulta.');
    await L.db().query("INSERT INTO app_ticket_msgs(ticket_id,autor,texto) VALUES($1,'usuario',$2)", [t.rows[0].id, texto]);
    await L.db().query("UPDATE app_tickets SET estado='abierto',actualizado=NOW() WHERE id=$1", [t.rows[0].id]);
    return { ok: true };
  },

  // ======================= ADMINISTRACIÓN =======================
  async adm_login(b, u, req, res) {
    await L.loginAdmin(res, b.email, b.password);
    return { admin: true, email: L.ADMIN_LOGIN, nombre: await cfg('nombre_admin', '') };
  },
  async adm_logout(b, u, req, res) { await L.audit(req, 'salida', 'Cerró sesión del panel'); await L.cerrarAdmin(req, res); return { ok: true }; },
  async adm_me(b, u, req) {
    if (!req.esAdmin) return { admin: false };
    return { admin: true, panel: !!req.adminPanel, email: req.adminPanel ? L.ADMIN_LOGIN : u.email, nombre: await cfg('nombre_admin', '') };
  },
  async adm_clave(b, u, req) {
    if (!req.adminPanel) throw fail(403, 'Entra con el acceso de administrador para cambiar su contraseña.');
    await L.cambiarClaveAdmin(req, b.actual, b.nueva);
    await L.audit(req, 'clave', 'Cambió la contraseña del panel');
    return { ok: true };
  },

  // ---- dashboard ----
  async adm_dashboard(b, u, req) {
    needAdmin(req);
    const D = [7, 30, 90, 365].includes(+b.dias) ? +b.dias : 30;
    const db = L.db(), one = (t, p) => db.query(t, p).then(r => r.rows[0]);
    const [us, act, sub, ing, pend] = await Promise.all([
      one(`SELECT COUNT(*)::int total,
        COUNT(*) FILTER (WHERE creado > NOW() - make_interval(days => $1))::int a,
        COUNT(*) FILTER (WHERE creado <= NOW() - make_interval(days => $1) AND creado > NOW() - make_interval(days => $1 * 2))::int b FROM app_users`, [D]),
      one('SELECT COUNT(*) FILTER (WHERE ultimo_acceso > NOW() - make_interval(days => $1))::int n FROM app_users', [D]),
      one(`SELECT COUNT(*) FILTER (WHERE licencia OR plan_hasta > NOW())::int n,
        COUNT(*) FILTER (WHERE NOT licencia AND plan_hasta > NOW() AND plan_hasta < NOW() + INTERVAL '7 days')::int vence FROM app_users`),
      one(`SELECT COALESCE(SUM(monto) FILTER (WHERE COALESCE(revisado,creado) > NOW() - make_interval(days => $1)),0)::int a,
        COALESCE(SUM(monto) FILTER (WHERE COALESCE(revisado,creado) <= NOW() - make_interval(days => $1) AND COALESCE(revisado,creado) > NOW() - make_interval(days => $1 * 2)),0)::int b,
        COUNT(*) FILTER (WHERE COALESCE(revisado,creado) > NOW() - make_interval(days => $1))::int n
        FROM app_pagos WHERE estado='aprobado'`, [D]),
      one("SELECT COUNT(*)::int n, MIN(creado) antiguo FROM app_pagos WHERE estado='pendiente'"),
    ]);
    const unidad = D > 90 ? 'month' : 'day', pasos = D > 90 ? 12 : D;
    const serie = await serieTiempo(unidad, pasos);
    const crec = await serieTiempo('month', 12);
    const base = await one("SELECT COUNT(*)::int n FROM app_users WHERE creado < date_trunc('month', NOW()) - INTERVAL '11 months'");
    const [dist, ult, trx] = await Promise.all([distribucion(), db.query(
      'SELECT id,email,nombre,creado,plan_hasta,licencia,bloqueado FROM app_users ORDER BY creado DESC LIMIT 6').then(r => r.rows),
      db.query(`SELECT p.id,p.plan,p.monto,p.estado,p.creado,u.email,u.nombre FROM app_pagos p JOIN app_users u ON u.id=p.user_id
        ORDER BY p.creado DESC LIMIT 6`).then(r => r.rows)]);
    return { dias: D, unidad, usuarios: us, activos: act.n, suscripciones: sub, ingresos: ing, pendientes: pend, serie, crecimiento: crec, base: base.n,
      distribucion: dist, ultimos: ult, transacciones: trx };
  },
  async adm_notifs(b, u, req) {
    needAdmin(req);
    const db = L.db();
    const [p, t, v] = await Promise.all([
      db.query(`SELECT p.id,p.monto,p.creado,u.email,u.nombre FROM app_pagos p JOIN app_users u ON u.id=p.user_id WHERE p.estado='pendiente' ORDER BY p.creado DESC LIMIT 20`),
      db.query(`SELECT t.id,t.asunto,t.actualizado,u.email FROM app_tickets t JOIN app_users u ON u.id=t.user_id WHERE t.estado='abierto' ORDER BY t.actualizado DESC LIMIT 20`),
      db.query(`SELECT id,email,nombre,plan_hasta FROM app_users WHERE NOT licencia AND plan_hasta > NOW() AND plan_hasta < NOW() + INTERVAL '3 days' ORDER BY plan_hasta LIMIT 20`),
    ]);
    return { pagos: p.rows, tickets: t.rows, vencen: v.rows };
  },
  async adm_buscar(b, u, req) {
    needAdmin(req);
    const s = '%' + str(b.q, 80).trim().toLowerCase() + '%';
    const db = L.db();
    const [us, pa, pl] = await Promise.all([
      db.query('SELECT id,email,nombre FROM app_users WHERE LOWER(email) LIKE $1 OR LOWER(nombre) LIKE $1 ORDER BY creado DESC LIMIT 6', [s]),
      db.query(`SELECT p.id,p.plan,p.monto,p.estado,p.operacion,u.email FROM app_pagos p JOIN app_users u ON u.id=p.user_id
        WHERE LOWER(u.email) LIKE $1 OR LOWER(u.nombre) LIKE $1 OR LOWER(p.operacion) LIKE $1 ORDER BY p.creado DESC LIMIT 6`, [s]),
      db.query(`SELECT p.id,p.nombre,u.email FROM app_planos p JOIN app_users u ON u.id=p.user_id WHERE LOWER(p.nombre) LIKE $1 ORDER BY p.actualizado DESC LIMIT 6`, [s]),
    ]);
    return { usuarios: us.rows, pagos: pa.rows, planos: pl.rows };
  },

  // ---- pagos ----
  async adm_pagos(b, u, req) {
    needAdmin(req);
    const estado = ['pendiente', 'aprobado', 'rechazado', 'todos'].includes(b.estado) ? b.estado : 'pendiente';
    const s = '%' + str(b.q, 80).trim().toLowerCase() + '%';
    const r = await L.db().query(
      `SELECT p.id,p.plan,p.monto,p.meses,p.operacion,p.estado,p.nota,p.creado,p.revisado,p.user_id,p.pagador,p.verificado,p.notif_id,u.email,u.nombre,(p.captura<>'') con_captura
       FROM app_pagos p JOIN app_users u ON u.id=p.user_id
       WHERE ($1='todos' OR p.estado=$1) AND (LOWER(u.email) LIKE $2 OR LOWER(u.nombre) LIKE $2 OR LOWER(p.operacion) LIKE $2)
       ORDER BY p.creado DESC LIMIT 500`, [estado, s]);
    return { pagos: r.rows };
  },
  async adm_captura(b, u, req) {
    needAdmin(req);
    const r = await L.db().query('SELECT captura FROM app_pagos WHERE id=$1', [+b.id || 0]);
    if (!r.rows[0]) throw fail(404, 'No existe ese pago.');
    if (!r.rows[0].captura) throw fail(410, 'La captura de este pago se eliminó para liberar espacio.');
    return { captura: r.rows[0].captura };
  },
  async adm_revisar(b, u, req) {
    needAdmin(req);
    const r = await L.db().query("SELECT p.*,u.email FROM app_pagos p JOIN app_users u ON u.id=p.user_id WHERE p.id=$1 AND p.estado='pendiente'", [+b.id || 0]);
    const p = r.rows[0];
    if (!p) throw fail(404, 'Ese pago ya fue revisado o no existe.');
    const nota = str(b.nota, 200);
    if (b.aprobar) {
      const ok = await L.db().query("UPDATE app_pagos SET estado='aprobado',verificado='manual',nota=$1,revisado=NOW() WHERE id=$2 AND estado='pendiente' RETURNING id", [nota, p.id]);
      if (!ok.rowCount) throw fail(409, 'Ese pago ya fue revisado.');
      await activarPlan(p);
    } else {
      await L.db().query("UPDATE app_pagos SET estado='rechazado',nota=$1,revisado=NOW() WHERE id=$2", [nota, p.id]);
    }
    await L.audit(req, b.aprobar ? 'pago_aprobado' : 'pago_rechazado', `Pago #${p.id} de ${p.email} · S/ ${p.monto}${nota ? ' · ' + nota : ''}`);
    return { ok: true };
  },

  // ---- usuarios ----
  async adm_usuarios(b, u, req) {
    needAdmin(req);
    const s = '%' + str(b.q, 80).trim().toLowerCase() + '%';
    const F = {
      todos: 'TRUE', activos: '(u.licencia OR u.plan_hasta > NOW())', vencidos: '(NOT u.licencia AND u.plan_hasta <= NOW())',
      sin: '(NOT u.licencia AND u.plan_hasta IS NULL)', licencia: 'u.licencia', bloqueados: 'u.bloqueado',
    };
    const filtro = F[b.filtro] || F.todos;
    const r = await L.db().query(
      `SELECT u.id,u.email,u.nombre,u.plan_hasta,u.licencia,u.bloqueado,u.creado,u.ultimo_acceso,
        (SELECT COUNT(*)::int FROM app_planos p WHERE p.user_id=u.id) planos,
        (SELECT COALESCE(SUM(monto),0)::int FROM app_pagos p WHERE p.user_id=u.id AND p.estado='aprobado') pagado
       FROM app_users u WHERE (LOWER(u.email) LIKE $1 OR LOWER(u.nombre) LIKE $1) AND ${filtro} ORDER BY u.creado DESC LIMIT 500`, [s]);
    return { usuarios: r.rows.map(x => ({ ...x, admin: L.esAdmin(x) })) };
  },
  async adm_usuario_ver(b, u, req) {
    needAdmin(req);
    const id = +b.id || 0, db = L.db();
    const us = await db.query('SELECT id,email,nombre,plan_hasta,licencia,bloqueado,creado,ultimo_acceso FROM app_users WHERE id=$1', [id]);
    if (!us.rows[0]) throw fail(404, 'No existe ese usuario.');
    const [pa, pl, tk] = await Promise.all([
      db.query('SELECT id,plan,monto,estado,nota,operacion,creado,revisado FROM app_pagos WHERE user_id=$1 ORDER BY creado DESC LIMIT 100', [id]),
      db.query('SELECT id,nombre,actualizado,octet_length(data::text)::int peso FROM app_planos WHERE user_id=$1 ORDER BY actualizado DESC LIMIT 200', [id]),
      db.query('SELECT id,asunto,estado,actualizado FROM app_tickets WHERE user_id=$1 ORDER BY actualizado DESC LIMIT 50', [id]),
    ]);
    return { usuario: us.rows[0], pagos: pa.rows, planos: pl.rows, tickets: tk.rows };
  },
  async adm_usuario_crear(b, u, req) {
    needAdmin(req);
    const email = str(b.email, 160).trim().toLowerCase(), nombre = str(b.nombre, 80).trim(), pw = String(b.password || '');
    const meses = Math.max(0, Math.min(36, +b.meses || 0));
    if (!okEmail(email)) throw fail(400, 'Escribe un correo válido.');
    if (pw.length < 8) throw fail(400, 'La contraseña debe tener al menos 8 caracteres.');
    const ex = await L.db().query('SELECT 1 FROM app_users WHERE email=$1', [email]);
    if (ex.rows.length) throw fail(409, 'Ya existe una cuenta con ese correo.');
    const r = await L.db().query(
      `INSERT INTO app_users(email,nombre,pass,plan_hasta) VALUES($1,$2,$3,CASE WHEN $4::int > 0 THEN NOW() + make_interval(months => $4::int) END) RETURNING id`,
      [email, nombre, L.hashPass(pw), meses]);
    await L.audit(req, 'usuario_creado', `${email}${meses ? ' · ' + meses + ' mes(es) de regalo' : ''}`);
    return { id: r.rows[0].id };
  },
  async adm_usuario(b, u, req) {
    needAdmin(req);
    const id = +b.id || 0, acc = b.accion, db = L.db();
    const t = await db.query('SELECT email FROM app_users WHERE id=$1', [id]);
    if (!t.rows[0]) throw fail(404, 'No existe ese usuario.');
    const email = t.rows[0].email;
    let det = email;
    if (acc === 'sumar') {
      const m = Math.max(1, Math.min(36, +b.meses || 1));
      await db.query('UPDATE app_users SET plan_hasta=GREATEST(COALESCE(plan_hasta,NOW()),NOW()) + make_interval(months => $1) WHERE id=$2', [m, id]);
      det += ` · +${m} mes(es)`;
    } else if (acc === 'quitar') await db.query('UPDATE app_users SET plan_hasta=NULL,licencia=FALSE WHERE id=$1', [id]);
    else if (acc === 'licencia') await db.query('UPDATE app_users SET licencia=TRUE WHERE id=$1', [id]);
    else if (acc === 'bloquear' || acc === 'desbloquear') {
      if (u && id === u.id) throw fail(400, 'No puedes bloquear tu propia cuenta.');
      await db.query('UPDATE app_users SET bloqueado=$1 WHERE id=$2', [acc === 'bloquear', id]);
      if (acc === 'bloquear') await db.query('DELETE FROM app_sessions WHERE user_id=$1', [id]);
    } else if (acc === 'nombre') {
      const n = str(b.nombre, 80).trim();
      await db.query('UPDATE app_users SET nombre=$1 WHERE id=$2', [n, id]); det += ' · nombre: ' + n;
    } else if (acc === 'clave') {
      const pw = String(b.password || '');
      if (pw.length < 8) throw fail(400, 'La contraseña debe tener al menos 8 caracteres.');
      await db.query('UPDATE app_users SET pass=$1 WHERE id=$2', [L.hashPass(pw), id]);
      await db.query('DELETE FROM app_sessions WHERE user_id=$1', [id]);
    } else if (acc === 'eliminar') {
      if (u && id === u.id) throw fail(400, 'No puedes eliminar tu propia cuenta.');
      await db.query('DELETE FROM app_users WHERE id=$1', [id]);
    } else throw fail(400, 'Acción no válida.');
    await L.audit(req, 'usuario_' + acc, det);
    return { ok: true };
  },

  // ---- planes y suscripciones ----
  async adm_planes(b, u, req) {
    needAdmin(req);
    const db = L.db();
    const [ventas, dist, vencen, vencidos] = await Promise.all([
      db.query(`SELECT plan, COUNT(*)::int ventas, COALESCE(SUM(monto),0)::int ingresos FROM app_pagos WHERE estado='aprobado' GROUP BY plan`),
      distribucion(),
      db.query(`SELECT id,email,nombre,plan_hasta FROM app_users WHERE NOT licencia AND plan_hasta > NOW() AND plan_hasta < NOW() + INTERVAL '30 days' ORDER BY plan_hasta LIMIT 200`),
      db.query(`SELECT id,email,nombre,plan_hasta FROM app_users WHERE NOT licencia AND plan_hasta <= NOW() AND plan_hasta > NOW() - INTERVAL '60 days' ORDER BY plan_hasta DESC LIMIT 200`),
    ]);
    return { planes: L.PLANES, ventas: ventas.rows, distribucion: dist, vencen: vencen.rows, vencidos: vencidos.rows };
  },

  // ---- proyectos y planos ----
  async adm_proyectos(b, u, req) {
    needAdmin(req);
    const s = '%' + str(b.q, 80).trim().toLowerCase() + '%';
    const r = await L.db().query(
      `SELECT p.id,p.nombre,p.actualizado,octet_length(p.data::text)::int peso,p.user_id,u.email,u.nombre autor
       FROM app_planos p JOIN app_users u ON u.id=p.user_id
       WHERE LOWER(p.nombre) LIKE $1 OR LOWER(u.email) LIKE $1 OR LOWER(u.nombre) LIKE $1 ORDER BY p.actualizado DESC LIMIT 500`, [s]);
    return { planos: r.rows };
  },
  async adm_proyecto_borrar(b, u, req) {
    needAdmin(req);
    const r = await L.db().query('DELETE FROM app_planos p USING app_users u WHERE p.id=$1 AND u.id=p.user_id RETURNING p.nombre,u.email', [+b.id || 0]);
    if (!r.rows[0]) throw fail(404, 'No existe ese plano.');
    await L.audit(req, 'plano_borrado', `"${r.rows[0].nombre}" de ${r.rows[0].email}`);
    return { ok: true };
  },

  // ---- estadísticas ----
  async adm_estadisticas(b, u, req) {
    needAdmin(req);
    const db = L.db();
    const meses = await db.query(`
      WITH s AS (SELECT generate_series(date_trunc('month', NOW()) - INTERVAL '11 months', date_trunc('month', NOW()), INTERVAL '1 month') k)
      SELECT to_char(s.k,'YYYY-MM') k,
        (SELECT COUNT(*) FROM app_users WHERE date_trunc('month',creado)=s.k)::int nuevos,
        (SELECT COALESCE(SUM(monto),0) FROM app_pagos WHERE estado='aprobado' AND date_trunc('month',COALESCE(revisado,creado))=s.k)::int ingresos,
        (SELECT COUNT(*) FROM app_pagos WHERE estado='aprobado' AND date_trunc('month',COALESCE(revisado,creado))=s.k)::int aprobados,
        (SELECT COUNT(*) FROM app_pagos WHERE estado='rechazado' AND date_trunc('month',COALESCE(revisado,creado))=s.k)::int rechazados,
        (SELECT COUNT(*) FROM app_planos WHERE date_trunc('month',actualizado)=s.k)::int planos
      FROM s ORDER BY s.k`);
    const t = (await db.query(`SELECT
        (SELECT COUNT(*) FROM app_users)::int usuarios,
        (SELECT COUNT(DISTINCT user_id) FROM app_pagos WHERE estado='aprobado')::int pagaron,
        (SELECT COALESCE(ROUND(AVG(monto)),0) FROM app_pagos WHERE estado='aprobado')::int ticket,
        (SELECT COUNT(*) FROM app_pagos WHERE estado='aprobado')::int aprobados,
        (SELECT COUNT(*) FROM app_pagos WHERE estado='rechazado')::int rechazados,
        (SELECT COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM (revisado-creado))/3600)::numeric,1),0) FROM app_pagos WHERE revisado IS NOT NULL)::float horas,
        (SELECT COALESCE(SUM(monto),0) FROM app_pagos WHERE estado='aprobado')::int total,
        (SELECT COUNT(*) FROM app_planos)::int planos`)).rows[0];
    return { meses: meses.rows, totales: t };
  },

  // ---- almacenamiento ----
  async adm_almacen(b, u, req) {
    needAdmin(req);
    const db = L.db();
    const T = ['app_users', 'app_sessions', 'app_planos', 'app_pagos', 'app_tickets', 'app_ticket_msgs', 'app_anuncios', 'app_audit'];
    const tam = (await db.query(`SELECT t, pg_total_relation_size(t::regclass)::bigint b FROM unnest($1::text[]) t`, [T])).rows;
    const x = (await db.query(`SELECT pg_database_size(current_database())::bigint base,
      (SELECT COALESCE(SUM(octet_length(captura)),0) FROM app_pagos)::bigint capturas,
      (SELECT COUNT(*) FROM app_pagos WHERE captura<>'')::int n_capturas,
      (SELECT COALESCE(SUM(octet_length(data::text)),0) FROM app_planos)::bigint planos,
      (SELECT COUNT(*) FROM app_planos)::int n_planos`)).rows[0];
    const top = (await db.query(`SELECT u.id,u.email,u.nombre,COUNT(p.id)::int n,COALESCE(SUM(octet_length(p.data::text)),0)::bigint b
      FROM app_users u JOIN app_planos p ON p.user_id=u.id GROUP BY u.id ORDER BY b DESC LIMIT 10`)).rows;
    const purga = (await db.query(`SELECT d, (SELECT COUNT(*) FROM app_pagos WHERE estado<>'pendiente' AND captura<>'' AND revisado < NOW() - make_interval(days => d))::int n,
      (SELECT COALESCE(SUM(octet_length(captura)),0) FROM app_pagos WHERE estado<>'pendiente' AND captura<>'' AND revisado < NOW() - make_interval(days => d))::bigint b
      FROM unnest(ARRAY[30,90,180]) d`)).rows;
    return { tablas: tam.map(r => ({ tabla: r.t, bytes: +r.b })), total: { base: +x.base, capturas: +x.capturas, n_capturas: x.n_capturas, planos: +x.planos, n_planos: x.n_planos },
      top: top.map(r => ({ ...r, b: +r.b })), purga: purga.map(r => ({ dias: r.d, n: r.n, bytes: +r.b })) };
  },
  async adm_purgar(b, u, req) {
    needAdmin(req);
    const d = [30, 90, 180].includes(+b.dias) ? +b.dias : 180;
    const r = await L.db().query(`UPDATE app_pagos SET captura='' WHERE estado<>'pendiente' AND captura<>'' AND revisado < NOW() - make_interval(days => $1)`, [d]);
    await L.audit(req, 'capturas_purgadas', `${r.rowCount} capturas de pagos revisados hace más de ${d} días`);
    return { n: r.rowCount };
  },

  // ---- soporte técnico ----
  async adm_tickets(b, u, req) {
    needAdmin(req);
    const estado = ['abierto', 'respondido', 'cerrado', 'todos'].includes(b.estado) ? b.estado : 'abierto';
    const r = await L.db().query(`SELECT t.id,t.asunto,t.estado,t.creado,t.actualizado,t.user_id,u.email,u.nombre,
        (SELECT COUNT(*)::int FROM app_ticket_msgs m WHERE m.ticket_id=t.id) mensajes
      FROM app_tickets t JOIN app_users u ON u.id=t.user_id WHERE ($1='todos' OR t.estado=$1) ORDER BY t.actualizado DESC LIMIT 300`, [estado]);
    return { tickets: r.rows };
  },
  async adm_ticket(b, u, req) {
    needAdmin(req);
    const t = await L.db().query('SELECT t.*,u.email,u.nombre FROM app_tickets t JOIN app_users u ON u.id=t.user_id WHERE t.id=$1', [+b.id || 0]);
    if (!t.rows[0]) throw fail(404, 'No existe esa consulta.');
    const m = await L.db().query('SELECT autor,texto,creado FROM app_ticket_msgs WHERE ticket_id=$1 ORDER BY creado', [t.rows[0].id]);
    return { ticket: t.rows[0], mensajes: m.rows };
  },
  async adm_ticket_responder(b, u, req) {
    needAdmin(req);
    const id = +b.id || 0, texto = str(b.texto, 3000).trim();
    const t = await L.db().query('SELECT t.id,u.email FROM app_tickets t JOIN app_users u ON u.id=t.user_id WHERE t.id=$1', [id]);
    if (!t.rows[0]) throw fail(404, 'No existe esa consulta.');
    if (texto) await L.db().query("INSERT INTO app_ticket_msgs(ticket_id,autor,texto) VALUES($1,'admin',$2)", [id, texto]);
    const estado = b.cerrar ? 'cerrado' : texto ? 'respondido' : (['abierto', 'respondido', 'cerrado'].includes(b.estado) ? b.estado : null);
    if (!estado && !texto) throw fail(400, 'Escribe una respuesta.');
    if (estado) await L.db().query('UPDATE app_tickets SET estado=$1,actualizado=NOW() WHERE id=$2', [estado, id]);
    await L.audit(req, 'ticket_' + (texto ? 'respondido' : estado), `Consulta #${id} de ${t.rows[0].email}`);
    return { ok: true };
  },

  // ---- anuncios ----
  async adm_anuncios(b, u, req) {
    needAdmin(req);
    const r = await L.db().query('SELECT * FROM app_anuncios ORDER BY creado DESC LIMIT 200');
    return { anuncios: r.rows };
  },
  async adm_anuncio_guardar(b, u, req) {
    needAdmin(req);
    const titulo = str(b.titulo, 120).trim(), texto = str(b.texto, 600).trim();
    const tipo = ['info', 'aviso', 'promo'].includes(b.tipo) ? b.tipo : 'info';
    const hasta = /^\d{4}-\d{2}-\d{2}$/.test(String(b.hasta || '')) ? b.hasta + ' 23:59:59' : null;
    if (!titulo) throw fail(400, 'Escribe el título del anuncio.');
    if (b.id) await L.db().query('UPDATE app_anuncios SET titulo=$1,texto=$2,tipo=$3,activo=$4,hasta=$5 WHERE id=$6', [titulo, texto, tipo, !!b.activo, hasta, +b.id]);
    else await L.db().query('INSERT INTO app_anuncios(titulo,texto,tipo,activo,hasta) VALUES($1,$2,$3,$4,$5)', [titulo, texto, tipo, !!b.activo, hasta]);
    await L.audit(req, b.id ? 'anuncio_editado' : 'anuncio_creado', titulo);
    return { ok: true };
  },
  async adm_anuncio_borrar(b, u, req) {
    needAdmin(req);
    const r = await L.db().query('DELETE FROM app_anuncios WHERE id=$1 RETURNING titulo', [+b.id || 0]);
    if (r.rows[0]) await L.audit(req, 'anuncio_borrado', r.rows[0].titulo);
    return { ok: true };
  },

  // ---- seguridad y auditoría ----
  async adm_auditoria(b, u, req) {
    needAdmin(req);
    const s = '%' + str(b.q, 80).trim().toLowerCase() + '%';
    const db = L.db();
    const [log, ses, fal] = await Promise.all([
      db.query('SELECT id,accion,detalle,ip,creado FROM app_audit WHERE LOWER(accion) LIKE $1 OR LOWER(detalle) LIKE $1 ORDER BY creado DESC LIMIT 300', [s]),
      db.query('SELECT token_hash,creado,expira,ip FROM app_admin_sessions WHERE expira > NOW() ORDER BY creado DESC'),
      db.query("SELECT COUNT(*)::int n FROM app_audit WHERE accion='acceso_fallido' AND creado > NOW() - INTERVAL '7 days'"),
    ]);
    const yo = L.tokenAdmin(req);
    return { registros: log.rows, sesiones: ses.rows.map(x => ({ creado: x.creado, expira: x.expira, ip: x.ip, actual: x.token_hash === yo })), fallidos7d: fal.rows[0].n };
  },
  async adm_cerrar_sesiones(b, u, req) {
    needAdmin(req);
    const r = await L.db().query('DELETE FROM app_admin_sessions WHERE token_hash<>$1', [L.tokenAdmin(req)]);
    await L.audit(req, 'sesiones_cerradas', `${r.rowCount} sesión(es) cerradas`);
    return { n: r.rowCount };
  },

  // ---- app de notificaciones de Yape (celular del administrador) ----
  async adm_yape(b, u, req) {
    needAdmin(req);
    const [n, st] = await Promise.all([
      L.db().query(`SELECT y.id,y.metodo,y.mensaje,y.notificado,y.monto,y.remitente,y.pago_id,p.estado pago_estado,us.email pago_email
        FROM app_yape y LEFT JOIN app_pagos p ON p.id=y.pago_id LEFT JOIN app_users us ON us.id=p.user_id ORDER BY y.notificado DESC LIMIT 100`),
      L.db().query("SELECT COUNT(*)::int n,MAX(creado) ultimo FROM app_yape"),
    ]);
    return { notificaciones: n.rows, total: st.rows[0].n, ultimo: st.rows[0].ultimo, configurado: !!(await cfg('device_key', '')) || !!process.env.DEVICE_API_KEY };
  },
  async adm_yape_codigo(b, u, req) {
    needAdmin(req);
    // Código corto y fácil de escribir: 8 caracteres sin letras confusas (0/O, 1/I/L), p. ej. K7PQ-9XMA
    const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    let c = ''; for (const n of crypto.randomBytes(8)) c += ABC[n % ABC.length];
    const codigo = c.slice(0, 4) + '-' + c.slice(4);
    await L.db().query('INSERT INTO app_config(clave,valor) VALUES($1,$2) ON CONFLICT (clave) DO UPDATE SET valor=EXCLUDED.valor', ['device_key', sha(normCodigo(codigo))]);
    await L.audit(req, 'dispositivo', 'Se generó un nuevo código para la app de notificaciones de Yape');
    return { codigo };
  },

  // ---- configuración ----
  async adm_config(b, u, req) {
    needAdmin(req);
    return { nombre_admin: await cfg('nombre_admin', ''), usuario: L.ADMIN_LOGIN, planes: L.PLANES };
  },
  async adm_config_guardar(b, u, req) {
    needAdmin(req);
    const nombre = str(b.nombre_admin, 60).trim();
    await L.db().query('INSERT INTO app_config(clave,valor) VALUES($1,$2) ON CONFLICT (clave) DO UPDATE SET valor=EXCLUDED.valor', ['nombre_admin', nombre]);
    await L.audit(req, 'configuracion', 'Nombre del administrador: ' + nombre);
    return { ok: true };
  },
};

// ---- ayudas ----
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
async function activarPlan(p) {
  const plan = L.PLANES[p.plan];
  if (plan && plan.licencia) await L.db().query('UPDATE app_users SET licencia=TRUE WHERE id=$1', [p.user_id]);
  else await L.db().query("UPDATE app_users SET plan_hasta=GREATEST(COALESCE(plan_hasta,NOW()),NOW()) + make_interval(months => $1) WHERE id=$2", [p.meses, p.user_id]);
}

/* ---------- verificación automática con la notificación de Yape ----------
   La app del celular del administrador envía cada "Yape! Juan P. Perez te envió un pago por S/ 100".
   Un pago pendiente se aprueba solo si hay UNA notificación (no usada) con el mismo monto, cercana en el
   tiempo y del mismo titular. Si hay dudas (dos posibles, nombre distinto, sin nombre) queda para revisión. */
const normNom = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-zñ.\s]/g, ' ')
  .split(/\s+/).map(t => t.replace(/\.+$/, '')).filter(Boolean);
function nombreCoincide(remitente, nombres) {
  const r = normNom(remitente);
  if (!r.length) return false;
  return nombres.some(n => {
    const t = normNom(n); if (!t.length) return false;
    let completas = 0;
    for (const x of r) {
      if (x.length === 1) { if (!t.some(y => y[0] === x)) return false; }
      else if (t.includes(x)) completas++;
      else return false;
    }
    return completas >= 1 && t[0] === r[0];
  });
}
const ANTES = 90 * 60e3, DESPUES = 45 * 60e3; // la notificación puede llegar hasta 90 min antes de subir la captura o 45 min después
async function conciliar(req) {
  const db = L.db();
  const P = (await db.query(`SELECT p.id,p.user_id,p.plan,p.monto,p.meses,p.pagador,p.creado,u.nombre,u.email FROM app_pagos p JOIN app_users u ON u.id=p.user_id
    WHERE p.estado='pendiente' AND p.plan<>'lic' AND p.creado > NOW() - INTERVAL '2 days' ORDER BY p.creado`)).rows;
  if (!P.length) return [];
  const N = (await db.query(`SELECT id,monto,remitente,notificado FROM app_yape WHERE pago_id IS NULL AND metodo='yape' AND monto IS NOT NULL
    AND notificado > NOW() - INTERVAL '3 days'`)).rows;
  const vale = (p, n) => {
    const tn = +new Date(n.notificado), tp = +new Date(p.creado);
    return Math.abs(+n.monto - p.monto) < 0.005 && tn >= tp - ANTES && tn <= tp + DESPUES && nombreCoincide(n.remitente, [p.pagador, p.nombre]);
  };
  const cand = P.map(p => ({ p, ns: N.filter(n => vale(p, n)) })), hechos = [];
  for (const { p, ns } of cand) {
    if (ns.length !== 1) continue;
    const n = ns[0];
    if (cand.some(c => c.p.id !== p.id && c.ns.some(x => x.id === n.id))) continue; // la misma notificación serviría a dos pagos: revisión manual
    const t = await db.query('UPDATE app_yape SET pago_id=$1 WHERE id=$2 AND pago_id IS NULL RETURNING id', [p.id, n.id]);
    if (!t.rowCount) continue;
    const a = await db.query(`UPDATE app_pagos SET estado='aprobado',verificado='yape',notif_id=$1,nota='Verificado automáticamente con Yape',revisado=NOW()
      WHERE id=$2 AND estado='pendiente' RETURNING id`, [n.id, p.id]);
    if (!a.rowCount) { await db.query('UPDATE app_yape SET pago_id=NULL WHERE id=$1', [n.id]); continue; }
    await activarPlan(p);
    await L.audit(req, 'pago_verificado', `Pago #${p.id} de ${p.email} · S/ ${p.monto} · Yape de ${n.remitente} (aviso #${n.id})`);
    hechos.push({ pago: p.id, notif: n.id });
  }
  return hechos;
}

/* API de la app del celular: /api/v1/payments/device/ping y /notifications (mismo contrato que la app Flutter) */
async function claveDispositivoOk(k) {
  if (typeof k !== 'string') return false;
  k = normCodigo(k.replace(/^\s*bearer\s+/i, ''));
  if (k.length < 8) return false;
  const h = sha(k), guardada = await cfg('device_key', ''), env = process.env.DEVICE_API_KEY;
  const igual = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
  return (!!guardada && igual(h, guardada)) || (!!env && igual(h, sha(normCodigo(env))));
}
// Ignora espacios, guiones y mayúsculas/minúsculas al comparar el código
function normCodigo(k) {
  return String(k).replace(/[\s-]+/g, '').toUpperCase();
}
function leerYape(msg) {
  const m = msg.match(/S\/\.?\s*([0-9]+(?:[.,][0-9]{1,2})?)/i), e = msg.trim().match(/(?:yape!?\s*)?(.+?)\s+te\s+(?:envi[oó]|transfiri[oó]|deposit[oó])/i);
  return { monto: m ? +m[1].replace(',', '.') : null, remitente: e ? e[1].replace(/^.*?:\s*/, '').trim() || null : null };
}
async function dispositivo(a, req, res) {
  const send = (st, o) => { res.statusCode = st; res.end(JSON.stringify(o)); };
  try {
    await L.ensureSchema();
    if (!await claveDispositivoOk(req.headers['x-device-key'] || req.headers['authorization'])) return send(401, { success: false, message: 'Código del dispositivo inválido.' });
    if (a === 'dev_ping') { await L.db().query('SELECT 1'); return send(200, { success: true, data: { status: 'ok' } }); }
    if (req.method !== 'POST') return send(405, { success: false, message: 'Usa POST.' });
    const b = await readBody(req), det = [];
    const metodo = typeof b.paymentMethod === 'string' ? b.paymentMethod.trim().toLowerCase() : '';
    if (!['yape', 'plin', 'otro'].includes(metodo)) det.push({ message: 'paymentMethod debe ser yape, plin u otro.' });
    const mensaje = typeof b.message === 'string' ? b.message.trim() : '';
    if (!mensaje || mensaje.length > 2000) det.push({ message: 'message es obligatorio y no debe superar 2000 caracteres.' });
    const fecha = typeof b.notifiedAt === 'string' ? new Date(b.notifiedAt) : null;
    if (!fecha || isNaN(fecha)) det.push({ message: 'notifiedAt debe ser una fecha válida en formato ISO 8601.' });
    if (b.amount != null && !(typeof b.amount === 'number' && isFinite(b.amount) && b.amount >= 0 && b.amount < 1e10)) det.push({ message: 'amount debe ser un número positivo válido o null.' });
    if (det.length) return send(422, { success: false, message: 'Datos inválidos.', details: det });
    const lei = leerYape(mensaje);
    const monto = typeof b.amount === 'number' ? b.amount : lei.monto;
    const remitente = (typeof b.senderName === 'string' && b.senderName.trim() ? b.senderName.trim() : lei.remitente || '').slice(0, 200) || null;
    const paquete = typeof b.packageName === 'string' ? b.packageName.slice(0, 255) : null;
    const dedupe = sha(JSON.stringify([metodo, mensaje, fecha.toISOString(), monto, remitente, paquete]));
    const ins = await L.db().query(`INSERT INTO app_yape(dedupe,metodo,mensaje,notificado,monto,remitente,paquete) VALUES($1,$2,$3,$4,$5,$6,$7)
      ON CONFLICT (dedupe) DO NOTHING RETURNING id`, [dedupe, metodo, mensaje, fecha.toISOString(), monto, remitente, paquete]);
    const dup = !ins.rowCount;
    let id = dup ? (await L.db().query('SELECT id FROM app_yape WHERE dedupe=$1', [dedupe])).rows[0].id : ins.rows[0].id;
    const hechos = await conciliar(req), nuevo = hechos.find(h => String(h.notif) === String(id));
    const pagoId = (await L.db().query('SELECT pago_id FROM app_yape WHERE id=$1', [id])).rows[0].pago_id;
    send(dup ? 200 : 201, { success: true, message: nuevo ? 'Pago verificado: plan activado.' : dup ? 'La notificación ya estaba registrada.' : 'Notificación recibida.',
      data: { matchedPaymentId: nuevo ? nuevo.pago : null, notification: { id: Number(id), planPayment: pagoId ? { id: pagoId } : null } } });
  } catch (e) { console.error(e); send(500, { success: false, message: 'Error interno del servidor.' }); }
}

async function cfg(clave, def) {
  const r = await L.db().query('SELECT valor FROM app_config WHERE clave=$1', [clave]);
  return r.rows[0] ? r.rows[0].valor : def;
}
// Serie por día o por mes (hora de Perú): usuarios nuevos, ingresos aprobados y pagos recibidos
async function serieTiempo(unidad, pasos) {
  const r = await L.db().query(`
    WITH s AS (SELECT generate_series(date_trunc($1, NOW()) - ($2::int - 1) * ('1 ' || $1)::interval, date_trunc($1, NOW()), ('1 ' || $1)::interval) k)
    SELECT to_char(s.k, 'YYYY-MM-DD') k,
      (SELECT COUNT(*) FROM app_users WHERE date_trunc($1, creado)=s.k)::int usuarios,
      (SELECT COALESCE(SUM(monto),0) FROM app_pagos WHERE estado='aprobado' AND date_trunc($1, COALESCE(revisado,creado))=s.k)::int ingresos,
      (SELECT COUNT(*) FROM app_pagos WHERE date_trunc($1, creado)=s.k)::int pagos
    FROM s ORDER BY s.k`, [unidad, pasos]);
  return r.rows;
}
// Suscripciones vigentes según el último plan pagado; las activadas a mano cuentan aparte
async function distribucion() {
  const r = await L.db().query(`
    WITH act AS (SELECT id FROM app_users WHERE licencia OR plan_hasta > NOW()),
    ult AS (SELECT DISTINCT ON (p.user_id) p.user_id, p.plan FROM app_pagos p JOIN act ON act.id=p.user_id
            WHERE p.estado='aprobado' ORDER BY p.user_id, COALESCE(p.revisado,p.creado) DESC)
    SELECT COALESCE(ult.plan,'manual') plan, COUNT(*)::int n FROM act LEFT JOIN ult ON ult.user_id=act.id GROUP BY 1 ORDER BY n DESC`);
  return r.rows;
}

function need(u) { if (!u) throw fail(401, 'Inicia sesión para continuar.'); }
function vigente(u) { if (L.vencido(u)) throw fail(402, 'Tu plan venció. Renueva tu plan para seguir usando el programa.'); }
function needAdmin(req) { if (!req.esAdmin) throw fail(401, 'Entra al panel con el usuario y la contraseña de administrador.'); }

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.__req = req;
  try {
    const a = new URL(req.url, 'http://x').searchParams.get('a') || '';
    if (a === 'dev_ping' || a === 'dev_notif') return dispositivo(a, req, res); // app de notificaciones de Yape
    const fn = Object.prototype.hasOwnProperty.call(ACCIONES, a) ? ACCIONES[a] : null;
    if (!fn) throw fail(404, 'Acción desconocida.');
    if (req.method !== 'POST') throw fail(405, 'Usa POST.');
    // Protección básica contra envíos desde otros sitios
    const origin = req.headers.origin;
    if (origin && req.headers.host && new URL(origin).host !== req.headers.host) throw fail(403, 'Origen no permitido.');
    await L.ensureSchema();
    const body = await readBody(req);
    const user = await L.usuarioActual(req);
    req.adminPanel = await L.adminActual(req);
    req.esAdmin = req.adminPanel || L.esAdmin(user);
    const out = await fn(body, user, req, res);
    res.statusCode = 200; res.end(JSON.stringify(out));
  } catch (e) {
    const st = e.status || 500;
    if (st === 500) console.error(e);
    res.statusCode = st;
    res.end(JSON.stringify({ error: st === 500 ? 'Error del servidor. Inténtalo de nuevo.' + (process.env.VERCEL ? '' : ' (' + e.message + ')') : e.message }));
  }
};
