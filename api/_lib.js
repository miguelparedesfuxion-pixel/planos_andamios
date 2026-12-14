// Utilidades del servidor: base de datos, sesiones, contraseñas y planes.
// La conexión se lee SOLO de la variable de entorno DATABASE_URL (configurada en Vercel).
const crypto = require('crypto');

// Planes en venta. El precio y la duración se deciden aquí, nunca en el navegador.
const PLANES = {
  m1:  { nombre: 'Acceso 1 mes',   monto: 100,  meses: 1, licencia: false },
  m2:  { nombre: 'Acceso 2 meses', monto: 160,  meses: 2, licencia: false },
  m3:  { nombre: 'Acceso 3 meses', monto: 200,  meses: 3, licencia: false },
  lic: { nombre: 'Licencia propia (programa con tu marca)', monto: 3000, meses: 0, licencia: true },
};

let pool = null;
function db() {
  if (globalThis.__TEST_DB__) return globalThis.__TEST_DB__;
  if (!process.env.DATABASE_URL) throw Object.assign(new Error('Falta configurar DATABASE_URL en Vercel.'), { status: 503 });
  if (!pool) {
    const { Pool } = require('pg');
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3, ssl: { rejectUnauthorized: false } });
    // fechas y agrupaciones por día/mes en hora de Perú
    pool.on('connect', c => c.query("SET TIME ZONE 'America/Lima'").catch(() => {}));
  }
  return { query: (t, p) => pool.query(t, p), exec: (t) => pool.query(t) };
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS app_users (
  id SERIAL PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  nombre TEXT NOT NULL DEFAULT '',
  pass TEXT NOT NULL,
  plan_hasta TIMESTAMPTZ,
  licencia BOOLEAN NOT NULL DEFAULT FALSE,
  bloqueado BOOLEAN NOT NULL DEFAULT FALSE,
  creado TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS app_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  expira TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS app_planos (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  data JSONB NOT NULL,
  actualizado TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS app_planos_user ON app_planos(user_id);
CREATE TABLE IF NOT EXISTS app_pagos (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL,
  monto INTEGER NOT NULL,
  meses INTEGER NOT NULL,
  operacion TEXT NOT NULL DEFAULT '',
  captura TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente',
  nota TEXT NOT NULL DEFAULT '',
  creado TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revisado TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS app_pagos_estado ON app_pagos(estado);
CREATE TABLE IF NOT EXISTS app_admin_cfg (
  id INTEGER PRIMARY KEY,
  pass TEXT,
  fallos INTEGER NOT NULL DEFAULT 0,
  bloqueo_hasta TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS app_admin_sessions (
  token_hash TEXT PRIMARY KEY,
  expira TIMESTAMPTZ NOT NULL
);
ALTER TABLE app_admin_sessions ADD COLUMN IF NOT EXISTS creado TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE app_admin_sessions ADD COLUMN IF NOT EXISTS ip TEXT NOT NULL DEFAULT '';
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS ultimo_acceso TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS app_audit (
  id SERIAL PRIMARY KEY,
  accion TEXT NOT NULL,
  detalle TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  creado TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS app_tickets (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  asunto TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'abierto',
  creado TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizado TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS app_ticket_msgs (
  id SERIAL PRIMARY KEY,
  ticket_id INTEGER NOT NULL REFERENCES app_tickets(id) ON DELETE CASCADE,
  autor TEXT NOT NULL,
  texto TEXT NOT NULL,
  creado TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS app_anuncios (
  id SERIAL PRIMARY KEY,
  titulo TEXT NOT NULL,
  texto TEXT NOT NULL DEFAULT '',
  tipo TEXT NOT NULL DEFAULT 'info',
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  hasta TIMESTAMPTZ,
  creado TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS app_config (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL DEFAULT ''
);
ALTER TABLE app_pagos ADD COLUMN IF NOT EXISTS pagador TEXT NOT NULL DEFAULT '';
ALTER TABLE app_pagos ADD COLUMN IF NOT EXISTS verificado TEXT NOT NULL DEFAULT '';
ALTER TABLE app_pagos ADD COLUMN IF NOT EXISTS notif_id BIGINT;
CREATE TABLE IF NOT EXISTS app_yape (
  id BIGSERIAL PRIMARY KEY,
  dedupe CHAR(64) NOT NULL UNIQUE,
  metodo TEXT NOT NULL,
  mensaje TEXT NOT NULL,
  notificado TIMESTAMPTZ NOT NULL,
  monto NUMERIC(12,2),
  remitente TEXT,
  paquete TEXT,
  pago_id INTEGER,
  creado TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS app_yape_notificado ON app_yape(notificado DESC);
`;
let ready = null;
function ensureSchema() {
  if (!ready) ready = db().exec(SCHEMA).catch(e => { ready = null; throw e; });
  return ready;
}

// ---- contraseñas (scrypt, incluido en Node) ----
function hashPass(pw) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return 's1$' + salt.toString('hex') + '$' + h.toString('hex');
}
function checkPass(pw, stored) {
  const [v, s, h] = String(stored).split('$');
  if (v !== 's1' || !s || !h) return false;
  const got = crypto.scryptSync(pw, Buffer.from(s, 'hex'), 64, { N: 16384, r: 8, p: 1 });
  const exp = Buffer.from(h, 'hex');
  return exp.length === got.length && crypto.timingSafeEqual(exp, got);
}

// ---- sesiones: token aleatorio en cookie HttpOnly; en la base solo se guarda su hash ----
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
const DIAS = 30;
async function crearSesion(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await db().query('INSERT INTO app_sessions(token_hash,user_id,expira) VALUES($1,$2,NOW() + INTERVAL \'30 days\')', [sha(token), userId]);
  setCookie(res, 'sid', token, DIAS * 86400);
}
function setCookie(res, name, val, maxAge) {
  const secure = process.env.VERCEL ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${name}=${val}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`);
}
function getCookie(req, name) {
  const m = String(req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? m[1] : null;
}
async function usuarioActual(req) {
  const t = getCookie(req, 'sid');
  if (!t || !/^[0-9a-f]{64}$/.test(t)) return null;
  const r = await db().query(
    'SELECT u.* FROM app_sessions s JOIN app_users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expira>NOW()', [sha(t)]);
  const u = r.rows[0];
  if (u && !u.bloqueado && (!u.ultimo_acceso || Date.now() - new Date(u.ultimo_acceso) > 3600e3))
    await db().query('UPDATE app_users SET ultimo_acceso=NOW() WHERE id=$1', [u.id]).catch(() => {});
  return u && !u.bloqueado ? u : null;
}
async function cerrarSesion(req, res) {
  const t = getCookie(req, 'sid');
  if (t) await db().query('DELETE FROM app_sessions WHERE token_hash=$1', [sha(t)]);
  setCookie(res, 'sid', '', 0);
}

const admins = () => String(process.env.ADMIN_EMAILS || '').toLowerCase().split(/[,;\s]+/).filter(Boolean);
const esAdmin = u => !!u && admins().includes(String(u.email).toLowerCase());
const activo = u => !!u && (u.licencia || esAdmin(u) || (u.plan_hasta && new Date(u.plan_hasta) > new Date()));
// Tuvo un plan y ya venció (los que nunca pagaron siguen en la prueba gratis).
const vencido = u => !!u && !activo(u) && !!u.plan_hasta;
const publico = u => u && ({
  id: u.id, email: u.email, nombre: u.nombre, plan_hasta: u.plan_hasta, licencia: u.licencia,
  admin: esAdmin(u), activo: activo(u), vencido: vencido(u),
});

// ---- acceso propio del panel de administración (admin.html) ----
// Usuario fijo del panel. La contraseña inicial está guardada solo como hash; al cambiarla
// desde el panel, la nueva se guarda (también como hash) en la tabla app_admin_cfg.
const ADMIN_LOGIN = String(process.env.ADMIN_LOGIN || 'katherinleyvacalero@gmail.com').trim().toLowerCase();
const ADMIN_HASH_INICIAL = 's1$0433ad6f2687d69262f7ada6d171e2c2$a02bc6fe2e67e46d083ff46b56fbab825b403140eb648666975381833dd1d4af61d6f72c488cd549fe999de1bc74e22c2945922d48547bd690738590975c53ff';
const MAX_FALLOS = 8;

async function adminCfg() {
  await db().query('INSERT INTO app_admin_cfg(id) VALUES(1) ON CONFLICT (id) DO NOTHING');
  return (await db().query('SELECT * FROM app_admin_cfg WHERE id=1')).rows[0];
}
async function loginAdmin(res, email, pw) {
  const cfg = await adminCfg();
  if (cfg.bloqueo_hasta && new Date(cfg.bloqueo_hasta) > new Date())
    throw Object.assign(new Error('Demasiados intentos fallidos. Espera 15 minutos e inténtalo de nuevo.'), { status: 429 });
  const ok = String(email || '').trim().toLowerCase() === ADMIN_LOGIN && checkPass(String(pw || ''), cfg.pass || ADMIN_HASH_INICIAL);
  if (!ok) {
    await audit(res.__req, 'acceso_fallido', 'Intento con: ' + String(email || '').slice(0, 80));
    await db().query(`UPDATE app_admin_cfg SET fallos=CASE WHEN fallos+1>=$1 THEN 0 ELSE fallos+1 END,
      bloqueo_hasta=CASE WHEN fallos+1>=$1 THEN NOW() + INTERVAL '15 minutes' ELSE bloqueo_hasta END WHERE id=1`, [MAX_FALLOS]);
    await new Promise(r => setTimeout(r, 600));
    throw Object.assign(new Error('Usuario o contraseña de administrador incorrectos.'), { status: 401 });
  }
  await db().query('UPDATE app_admin_cfg SET fallos=0, bloqueo_hasta=NULL WHERE id=1');
  await db().query('DELETE FROM app_admin_sessions WHERE expira<NOW()');
  const token = crypto.randomBytes(32).toString('hex');
  await db().query("INSERT INTO app_admin_sessions(token_hash,expira,ip) VALUES($1,NOW() + INTERVAL '12 hours',$2)", [sha(token), ipDe(res.__req)]);
  setCookie(res, 'adm', token, 12 * 3600);
  await audit(res.__req, 'acceso', 'Ingreso al panel');
}
const ipDe = req => req ? String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim().slice(0, 60) : '';
// Registro de auditoría de acciones del administrador
async function audit(req, accion, detalle) {
  try { await db().query('INSERT INTO app_audit(accion,detalle,ip) VALUES($1,$2,$3)', [accion, String(detalle || '').slice(0, 300), ipDe(req)]); } catch (e) { console.error(e); }
}
const tokenAdmin = req => { const t = getCookie(req, 'adm'); return t ? sha(t) : ''; };
async function adminActual(req) {
  const t = getCookie(req, 'adm');
  if (!t || !/^[0-9a-f]{64}$/.test(t)) return false;
  const r = await db().query('SELECT 1 FROM app_admin_sessions WHERE token_hash=$1 AND expira>NOW()', [sha(t)]);
  return r.rows.length > 0;
}
async function cerrarAdmin(req, res) {
  const t = getCookie(req, 'adm');
  if (t) await db().query('DELETE FROM app_admin_sessions WHERE token_hash=$1', [sha(t)]);
  setCookie(res, 'adm', '', 0);
}
async function cambiarClaveAdmin(req, actual, nueva) {
  const cfg = await adminCfg();
  if (!checkPass(String(actual || ''), cfg.pass || ADMIN_HASH_INICIAL))
    throw Object.assign(new Error('La contraseña actual no es correcta.'), { status: 400 });
  if (String(nueva || '').length < 10) throw Object.assign(new Error('La nueva contraseña debe tener al menos 10 caracteres.'), { status: 400 });
  await db().query('UPDATE app_admin_cfg SET pass=$1 WHERE id=1', [hashPass(String(nueva))]);
  // cierra las demás sesiones de administrador, deja abierta la actual
  await db().query('DELETE FROM app_admin_sessions WHERE token_hash<>$1', [sha(getCookie(req, 'adm') || '')]);
}

module.exports = { PLANES, db, ensureSchema, hashPass, checkPass, crearSesion, usuarioActual, cerrarSesion, esAdmin, activo, vencido, publico,
  ADMIN_LOGIN, loginAdmin, adminActual, cerrarAdmin, cambiarClaveAdmin, audit, tokenAdmin };
