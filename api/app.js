// Única función del servidor: /api/app?a=<acción>
const L = require('./_lib');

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
    return { user: L.publico(user) };
  },
  async logout(b, u, req, res) { await L.cerrarSesion(req, res); return { ok: true }; },
  async me(b, u) { return { user: L.publico(u) || null, planes: L.PLANES }; },

  // ---- planos del usuario ----
  async planos(b, u) {
    need(u);
    const r = await L.db().query('SELECT id,nombre,actualizado FROM app_planos WHERE user_id=$1 ORDER BY actualizado DESC LIMIT 500', [u.id]);
    return { planos: r.rows };
  },
  async plano(b, u) {
    need(u);
    const r = await L.db().query('SELECT id,nombre,data,actualizado FROM app_planos WHERE id=$1 AND user_id=$2', [+b.id || 0, u.id]);
    if (!r.rows[0]) throw fail(404, 'No se encontró ese plano.');
    return { plano: r.rows[0] };
  },
  async guardar(b, u) {
    need(u);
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
  async pagar(b, u) {
    need(u);
    const p = L.PLANES[b.plan];
    if (!p) throw fail(400, 'Elige un plan válido.');
    const cap = String(b.captura || '');
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(cap)) throw fail(400, 'Sube la captura del pago como imagen.');
    if (cap.length > MAX_CAPTURA) throw fail(413, 'La captura es demasiado pesada.');
    const pend = await L.db().query("SELECT COUNT(*)::int n FROM app_pagos WHERE user_id=$1 AND estado='pendiente'", [u.id]);
    if (pend.rows[0].n >= 3) throw fail(400, 'Ya tienes pagos pendientes de revisión. Espera a que se aprueben.');
    const r = await L.db().query('INSERT INTO app_pagos(user_id,plan,monto,meses,operacion,captura) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,plan,monto,estado,creado',
      [u.id, b.plan, p.monto, p.meses, str(b.operacion, 40).trim(), cap]);
    return { pago: r.rows[0] };
  },
  async mispagos(b, u) {
    need(u);
    const r = await L.db().query('SELECT id,plan,monto,meses,estado,nota,creado,revisado FROM app_pagos WHERE user_id=$1 ORDER BY creado DESC LIMIT 50', [u.id]);
    return { pagos: r.rows };
  },

  // ---- administración ----
  async adm_resumen(b, u) {
    needAdmin(u);
    const q = (t, p) => L.db().query(t, p).then(r => r.rows[0]);
    const [us, act, pend, ing, pl] = await Promise.all([
      q('SELECT COUNT(*)::int n FROM app_users'),
      q('SELECT COUNT(*)::int n FROM app_users WHERE licencia OR plan_hasta>NOW()'),
      q("SELECT COUNT(*)::int n FROM app_pagos WHERE estado='pendiente'"),
      q("SELECT COALESCE(SUM(monto),0)::int s FROM app_pagos WHERE estado='aprobado'"),
      q('SELECT COUNT(*)::int n FROM app_planos'),
    ]);
    return { usuarios: us.n, activos: act.n, pendientes: pend.n, ingresos: ing.s, planos: pl.n };
  },
  async adm_pagos(b, u) {
    needAdmin(u);
    const estado = ['pendiente', 'aprobado', 'rechazado'].includes(b.estado) ? b.estado : 'pendiente';
    const r = await L.db().query(
      `SELECT p.id,p.plan,p.monto,p.meses,p.operacion,p.estado,p.nota,p.creado,p.revisado,u.email,u.nombre
       FROM app_pagos p JOIN app_users u ON u.id=p.user_id WHERE p.estado=$1 ORDER BY p.creado DESC LIMIT 200`, [estado]);
    return { pagos: r.rows };
  },
  async adm_captura(b, u) {
    needAdmin(u);
    const r = await L.db().query('SELECT captura FROM app_pagos WHERE id=$1', [+b.id || 0]);
    if (!r.rows[0]) throw fail(404, 'No existe ese pago.');
    return { captura: r.rows[0].captura };
  },
  async adm_revisar(b, u) {
    needAdmin(u);
    const r = await L.db().query("SELECT * FROM app_pagos WHERE id=$1 AND estado='pendiente'", [+b.id || 0]);
    const p = r.rows[0];
    if (!p) throw fail(404, 'Ese pago ya fue revisado o no existe.');
    const nota = str(b.nota, 200);
    if (b.aprobar) {
      const plan = L.PLANES[p.plan];
      if (plan && plan.licencia) await L.db().query('UPDATE app_users SET licencia=TRUE WHERE id=$1', [p.user_id]);
      else await L.db().query("UPDATE app_users SET plan_hasta=GREATEST(COALESCE(plan_hasta,NOW()),NOW()) + make_interval(months => $1) WHERE id=$2", [p.meses, p.user_id]);
      await L.db().query("UPDATE app_pagos SET estado='aprobado',nota=$1,revisado=NOW() WHERE id=$2", [nota, p.id]);
    } else {
      await L.db().query("UPDATE app_pagos SET estado='rechazado',nota=$1,revisado=NOW() WHERE id=$2", [nota, p.id]);
    }
    return { ok: true };
  },
  async adm_usuarios(b, u) {
    needAdmin(u);
    const s = '%' + str(b.q, 80).trim().toLowerCase() + '%';
    const r = await L.db().query(
      `SELECT u.id,u.email,u.nombre,u.plan_hasta,u.licencia,u.bloqueado,u.creado,
        (SELECT COUNT(*)::int FROM app_planos p WHERE p.user_id=u.id) planos
       FROM app_users u WHERE LOWER(u.email) LIKE $1 OR LOWER(u.nombre) LIKE $1 ORDER BY u.creado DESC LIMIT 300`, [s]);
    return { usuarios: r.rows.map(x => ({ ...x, admin: L.esAdmin(x) })) };
  },
  async adm_usuario(b, u) {
    needAdmin(u);
    const id = +b.id || 0, acc = b.accion;
    if (acc === 'sumar') {
      const m = Math.max(1, Math.min(36, +b.meses || 1));
      await L.db().query('UPDATE app_users SET plan_hasta=GREATEST(COALESCE(plan_hasta,NOW()),NOW()) + make_interval(months => $1) WHERE id=$2', [m, id]);
    } else if (acc === 'quitar') await L.db().query('UPDATE app_users SET plan_hasta=NULL,licencia=FALSE WHERE id=$1', [id]);
    else if (acc === 'licencia') await L.db().query('UPDATE app_users SET licencia=TRUE WHERE id=$1', [id]);
    else if (acc === 'bloquear' || acc === 'desbloquear') {
      if (id === u.id) throw fail(400, 'No puedes bloquear tu propia cuenta.');
      await L.db().query('UPDATE app_users SET bloqueado=$1 WHERE id=$2', [acc === 'bloquear', id]);
      if (acc === 'bloquear') await L.db().query('DELETE FROM app_sessions WHERE user_id=$1', [id]);
    } else throw fail(400, 'Acción no válida.');
    return { ok: true };
  },
};

function need(u) { if (!u) throw fail(401, 'Inicia sesión para continuar.'); }
function needAdmin(u) { need(u); if (!L.esAdmin(u)) throw fail(403, 'Solo el administrador puede hacer esto.'); }

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  try {
    const a = new URL(req.url, 'http://x').searchParams.get('a') || '';
    const fn = Object.prototype.hasOwnProperty.call(ACCIONES, a) ? ACCIONES[a] : null;
    if (!fn) throw fail(404, 'Acción desconocida.');
    if (req.method !== 'POST') throw fail(405, 'Usa POST.');
    // Protección básica contra envíos desde otros sitios
    const origin = req.headers.origin;
    if (origin && req.headers.host && new URL(origin).host !== req.headers.host) throw fail(403, 'Origen no permitido.');
    await L.ensureSchema();
    const body = await readBody(req);
    const user = await L.usuarioActual(req);
    const out = await fn(body, user, req, res);
    res.statusCode = 200; res.end(JSON.stringify(out));
  } catch (e) {
    const st = e.status || 500;
    if (st === 500) console.error(e);
    res.statusCode = st;
    res.end(JSON.stringify({ error: st === 500 ? 'Error del servidor. Inténtalo de nuevo.' + (process.env.VERCEL ? '' : ' (' + e.message + ')') : e.message }));
  }
};
