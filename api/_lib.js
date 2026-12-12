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
const publico = u => u && ({
  id: u.id, email: u.email, nombre: u.nombre, plan_hasta: u.plan_hasta, licencia: u.licencia,
  admin: esAdmin(u), activo: activo(u),
});

module.exports = { PLANES, db, ensureSchema, hashPass, checkPass, crearSesion, usuarioActual, cerrarSesion, esAdmin, activo, publico };
