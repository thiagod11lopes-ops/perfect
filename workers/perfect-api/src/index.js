/**
 * API do app "Desafio do Zero ao Topo" (Cloudflare Worker + D1).
 *
 *  GET    /api/time                 horário do servidor (anti relógio adulterado)
 *  POST   /api/auth/email/request   envia código de 6 dígitos por e-mail
 *  POST   /api/auth/email/verify    troca e-mail + código por um token de sessão
 *  POST   /api/auth/google          troca um ID token do Google por um token de sessão
 *  GET    /api/me                   dados da conta
 *  GET    /api/backup               baixa o backup do progresso
 *  PUT    /api/backup               envia o backup (controle de versão otimista)
 *  DELETE /api/account              apaga conta, sessões e backup
 *  POST   /api/verify-photo         verificação de foto com limite diário POR USUÁRIO
 *                                   (repassa ao Worker perfect-gemini-verify via service binding)
 */

const SESSION_DAYS = 90
const CODE_TTL_MS = 10 * 60 * 1000
const CODE_MAX_ATTEMPTS = 5
const CODE_REQUESTS_PER_WINDOW = 3
const CODE_WINDOW_MS = 10 * 60 * 1000
const MAX_BACKUP_BYTES = 1_500_000
const MAX_BODY_BYTES = 2 * 1024 * 1024
const DEFAULT_DAILY_VERIFY_LIMIT = 80

const encoder = new TextEncoder()

// ───────────────────────── CORS / respostas ─────────────────────────

function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

function resolveAllowedOrigin(req, env) {
  const origin = req.headers.get('Origin')
  if (!origin) return null
  return allowedOrigins(env).includes(origin) ? origin : null
}

function corsHeaders(origin) {
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
  if (origin) headers['Access-Control-Allow-Origin'] = origin
  return headers
}

function json(origin, status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders(origin) },
  })
}

const fail = (origin, status, error, extra = {}) => json(origin, status, { ok: false, error, ...extra })

// ───────────────────────── utilidades ─────────────────────────

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', encoder.encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function randomHex(bytes) {
  const arr = new Uint8Array(bytes)
  crypto.getRandomValues(arr)
  return [...arr].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function sixDigitCode() {
  const arr = new Uint32Array(1)
  crypto.getRandomValues(arr)
  return String(arr[0] % 1_000_000).padStart(6, '0')
}

function normalizeEmail(raw) {
  const email = String(raw || '').trim().toLowerCase()
  if (email.length > 254) return null
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : null
}

function todayKey(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 10)
}

async function readJson(request, maxBytes) {
  const raw = await request.text()
  if (raw.length > maxBytes) return { tooBig: true }
  try {
    return { body: raw ? JSON.parse(raw) : {} }
  } catch {
    return { invalid: true }
  }
}

// ───────────────────────── sessões ─────────────────────────

async function createSession(env, userId) {
  const token = randomHex(32)
  const now = Date.now()
  await env.DB.prepare(
    'INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
  )
    .bind(await sha256Hex(token), userId, now, now + SESSION_DAYS * 86_400_000)
    .run()
  return { token, expiresAt: now + SESSION_DAYS * 86_400_000 }
}

async function authenticate(request, env) {
  const header = request.headers.get('Authorization') || ''
  const m = /^Bearer ([a-f0-9]{64})$/.exec(header)
  if (!m) return null
  const row = await env.DB.prepare(
    `SELECT u.id AS id, u.email AS email FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ?`,
  )
    .bind(await sha256Hex(m[1]), Date.now())
    .first()
  return row ? { id: row.id, email: row.email } : null
}

async function findOrCreateUser(env, { email, googleSub }) {
  let user = null
  if (googleSub) {
    user = await env.DB.prepare('SELECT id, email FROM users WHERE google_sub = ?').bind(googleSub).first()
  }
  if (!user) {
    user = await env.DB.prepare('SELECT id, email FROM users WHERE email = ?').bind(email).first()
    if (user && googleSub) {
      await env.DB.prepare('UPDATE users SET google_sub = ? WHERE id = ?').bind(googleSub, user.id).run()
    }
  }
  if (!user) {
    const id = crypto.randomUUID()
    await env.DB.prepare('INSERT INTO users (id, email, google_sub, created_at) VALUES (?, ?, ?, ?)')
      .bind(id, email, googleSub ?? null, Date.now())
      .run()
    user = { id, email }
  }
  return user
}

// ───────────────────────── e-mail ─────────────────────────

async function sendLoginEmail(env, email, code) {
  if (!env.RESEND_API_KEY) return false
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.MAIL_FROM || 'Desafio do Zero ao Topo <onboarding@resend.dev>',
      to: [email],
      subject: `Seu código de acesso: ${code}`,
      text: `Seu código para entrar no Desafio do Zero ao Topo é ${code}.\nEle vale por 10 minutos. Se não foi você, ignore esta mensagem.`,
    }),
  })
  return res.ok
}

// ───────────────────────── rotas ─────────────────────────

async function requestEmailCode(env, origin, body) {
  const email = normalizeEmail(body.email)
  if (!email) return fail(origin, 400, 'E-mail inválido.')
  const now = Date.now()
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM login_codes WHERE email = ? AND created_at > ?')
    .bind(email, now - CODE_WINDOW_MS)
    .first()
  if ((recent?.n ?? 0) >= CODE_REQUESTS_PER_WINDOW) {
    return fail(origin, 429, 'Muitos pedidos de código. Aguarde alguns minutos e tente de novo.')
  }
  const code = sixDigitCode()
  await env.DB.prepare('INSERT INTO login_codes (email, code_hash, created_at, expires_at, attempts) VALUES (?, ?, ?, ?, 0)')
    .bind(email, await sha256Hex(`${email}:${code}`), now, now + CODE_TTL_MS)
    .run()

  const sent = await sendLoginEmail(env, email, code)
  // DEV_ECHO_CODE só existe em testes locais (nunca no wrangler.toml publicado).
  if (!sent && env.DEV_ECHO_CODE === '1') return json(origin, 200, { ok: true, sent: false, devCode: code })
  if (!sent) return fail(origin, 503, 'Não foi possível enviar o e-mail agora. Tente de novo em instantes.')
  return json(origin, 200, { ok: true, sent: true })
}

async function verifyEmailCode(env, origin, body) {
  const email = normalizeEmail(body.email)
  const code = String(body.code || '').trim()
  if (!email || !/^\d{6}$/.test(code)) return fail(origin, 400, 'Informe o e-mail e o código de 6 dígitos.')
  const now = Date.now()
  const row = await env.DB.prepare(
    'SELECT rowid AS rid, code_hash, attempts FROM login_codes WHERE email = ? AND expires_at > ? ORDER BY created_at DESC LIMIT 1',
  )
    .bind(email, now)
    .first()
  if (!row || row.attempts >= CODE_MAX_ATTEMPTS) {
    return fail(origin, 400, 'Código expirado. Peça um novo código.')
  }
  if (row.code_hash !== (await sha256Hex(`${email}:${code}`))) {
    await env.DB.prepare('UPDATE login_codes SET attempts = attempts + 1 WHERE rowid = ?').bind(row.rid).run()
    return fail(origin, 400, 'Código incorreto.')
  }
  await env.DB.prepare('DELETE FROM login_codes WHERE email = ?').bind(email).run()
  const user = await findOrCreateUser(env, { email })
  const session = await createSession(env, user.id)
  return json(origin, 200, { ok: true, token: session.token, expiresAt: session.expiresAt, email: user.email })
}

async function googleLogin(env, origin, body) {
  const idToken = String(body.idToken || '')
  if (!env.GOOGLE_CLIENT_ID) return fail(origin, 503, 'Login com Google não configurado no servidor.')
  if (!idToken || idToken.length > 4096) return fail(origin, 400, 'Token do Google inválido.')
  const base = env.GOOGLE_TOKENINFO_URL || 'https://oauth2.googleapis.com/tokeninfo'
  const res = await fetch(`${base}?id_token=${encodeURIComponent(idToken)}`)
  if (!res.ok) return fail(origin, 401, 'Não foi possível validar o login do Google.')
  const info = await res.json().catch(() => null)
  const emailVerified = info?.email_verified === true || info?.email_verified === 'true'
  const issOk = info?.iss === 'accounts.google.com' || info?.iss === 'https://accounts.google.com'
  const expOk = !info?.exp || Number(info.exp) * 1000 > Date.now()
  const email = normalizeEmail(info?.email)
  if (!info || info.aud !== env.GOOGLE_CLIENT_ID || !emailVerified || !issOk || !expOk || !email || !info.sub) {
    return fail(origin, 401, 'Login do Google recusado.')
  }
  const user = await findOrCreateUser(env, { email, googleSub: String(info.sub) })
  const session = await createSession(env, user.id)
  return json(origin, 200, { ok: true, token: session.token, expiresAt: session.expiresAt, email: user.email })
}

async function getBackup(env, origin, user) {
  const row = await env.DB.prepare('SELECT version, state_json, updated_at FROM backups WHERE user_id = ?')
    .bind(user.id)
    .first()
  if (!row) return json(origin, 200, { ok: true, exists: false, version: 0 })
  return json(origin, 200, {
    ok: true,
    exists: true,
    version: row.version,
    updatedAt: row.updated_at,
    state: JSON.parse(row.state_json),
  })
}

async function putBackup(env, origin, user, body) {
  if (!body || typeof body.state !== 'object' || body.state === null) return fail(origin, 400, 'Backup inválido.')
  const stateJson = JSON.stringify(body.state)
  if (stateJson.length > MAX_BACKUP_BYTES) return fail(origin, 413, 'Backup grande demais.')
  const baseVersion = Number.isInteger(body.baseVersion) ? body.baseVersion : 0
  const now = Date.now()
  const current = await env.DB.prepare('SELECT version FROM backups WHERE user_id = ?').bind(user.id).first()
  const currentVersion = current?.version ?? 0
  if (currentVersion !== baseVersion && !body.force) {
    return fail(origin, 409, 'O backup na nuvem mudou em outro aparelho.', { version: currentVersion })
  }
  const next = currentVersion + 1
  await env.DB.prepare(
    `INSERT INTO backups (user_id, version, state_json, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET version = excluded.version, state_json = excluded.state_json, updated_at = excluded.updated_at`,
  )
    .bind(user.id, next, stateJson, now)
    .run()
  return json(origin, 200, { ok: true, version: next, updatedAt: now })
}

async function deleteAccount(env, origin, user) {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM backups WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM usage WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM login_codes WHERE email = ?').bind(user.email),
    env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id),
  ])
  return json(origin, 200, { ok: true })
}

async function verifyPhoto(env, request, origin, user) {
  if (!env.VERIFY || typeof env.VERIFY.fetch !== 'function') {
    return json(origin, 503, { approved: false, confidence: 0, unavailable: true, message: 'Verificador não configurado.' })
  }
  const limit = Number(env.DAILY_VERIFY_LIMIT) || DEFAULT_DAILY_VERIFY_LIMIT
  const day = todayKey()
  const used = await env.DB.prepare('SELECT verify_count AS n FROM usage WHERE user_id = ? AND day = ?')
    .bind(user.id, day)
    .first()
  if ((used?.n ?? 0) >= limit) {
    return json(origin, 429, {
      approved: false,
      confidence: 0,
      unavailable: true,
      message: 'Limite diário de verificações atingido. Suas fotos serão conferidas amanhã.',
    })
  }
  const raw = await request.text()
  if (raw.length > MAX_BODY_BYTES) {
    return json(origin, 413, { approved: false, confidence: 0, message: 'Imagem muito grande. Tire outra foto.' })
  }
  await env.DB.prepare(
    `INSERT INTO usage (user_id, day, verify_count) VALUES (?, ?, 1)
     ON CONFLICT(user_id, day) DO UPDATE SET verify_count = verify_count + 1`,
  )
    .bind(user.id, day)
    .run()
  const upstream = await env.VERIFY.fetch(
    new Request('https://verify.internal/api/verify-photo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: raw,
    }),
  )
  const text = await upstream.text()
  return new Response(text, {
    status: upstream.status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders(origin) },
  })
}

// ───────────────────────── entrada ─────────────────────────

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const origin = resolveAllowedOrigin(request, env)
    const path = url.pathname

    if (!path.startsWith('/api/')) return fail(origin, 404, 'Não encontrado.')
    if (!origin) return fail(null, 403, 'Origem não autorizada.')
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) })

    try {
      if (path === '/api/time' && request.method === 'GET') {
        return json(origin, 200, { ok: true, now: Date.now() })
      }

      if (request.method === 'POST' && path.startsWith('/api/auth/')) {
        const parsed = await readJson(request, 8 * 1024)
        if (parsed.tooBig || parsed.invalid) return fail(origin, 400, 'Requisição inválida.')
        if (path === '/api/auth/email/request') return await requestEmailCode(env, origin, parsed.body)
        if (path === '/api/auth/email/verify') return await verifyEmailCode(env, origin, parsed.body)
        if (path === '/api/auth/google') return await googleLogin(env, origin, parsed.body)
        return fail(origin, 404, 'Não encontrado.')
      }

      const user = await authenticate(request, env)
      if (!user) return fail(origin, 401, 'Sessão expirada. Entre novamente.')

      if (path === '/api/me' && request.method === 'GET') return json(origin, 200, { ok: true, email: user.email })
      if (path === '/api/backup' && request.method === 'GET') return await getBackup(env, origin, user)
      if (path === '/api/backup' && request.method === 'PUT') {
        const parsed = await readJson(request, MAX_BACKUP_BYTES + 4096)
        if (parsed.tooBig) return fail(origin, 413, 'Backup grande demais.')
        if (parsed.invalid) return fail(origin, 400, 'Requisição inválida.')
        return await putBackup(env, origin, user, parsed.body)
      }
      if (path === '/api/account' && request.method === 'DELETE') return await deleteAccount(env, origin, user)
      if (path === '/api/verify-photo' && request.method === 'POST') return await verifyPhoto(env, request, origin, user)

      return fail(origin, 404, 'Não encontrado.')
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'erro desconhecido'
      return fail(origin, 500, 'Erro interno.', { detail })
    }
  },
}
