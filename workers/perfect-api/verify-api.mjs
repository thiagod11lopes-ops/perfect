// Testa a API contra `wrangler dev` local (ver docs/BACKEND_SETUP.md, seção "Testar localmente").
// Uso: node verify-api.mjs [url]
import http from 'node:http'

const base = process.argv[2] || 'http://127.0.0.1:8798'
const GOOD = 'http://localhost:5173'
const tiny = 'data:image/jpeg;base64,/9j/4AAQ'

// Servidor falso do Google (tokeninfo)
const tokens = {
  'google-ok': { aud: 'test-client', email: 'g.user@example.com', email_verified: 'true', iss: 'https://accounts.google.com', sub: 'sub-123', exp: String(Math.floor(Date.now() / 1000) + 3600) },
  'google-wrong-aud': { aud: 'outro', email: 'x@example.com', email_verified: 'true', iss: 'accounts.google.com', sub: 'sub-9', exp: String(Math.floor(Date.now() / 1000) + 3600) },
  'google-unverified': { aud: 'test-client', email: 'x@example.com', email_verified: 'false', iss: 'accounts.google.com', sub: 'sub-8', exp: String(Math.floor(Date.now() / 1000) + 3600) },
}
const mock = http.createServer((req, res) => {
  const t = new URL(req.url, 'http://x').searchParams.get('id_token')
  const info = tokens[t]
  res.writeHead(info ? 200 : 400, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(info ?? { error: 'invalid_token' }))
})
await new Promise((r) => mock.listen(8797, '127.0.0.1', r))

const failures = []
const check = (name, cond, extra = '') => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name} ${extra}`)
  if (!cond) failures.push(name)
}
const call = async (method, path, { body, token, origin = GOOD } = {}) => {
  const headers = { 'Content-Type': 'application/json' }
  if (origin) headers.Origin = origin
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  const data = await res.json().catch(() => null)
  return { status: res.status, data, headers: res.headers }
}

try {
  // CORS / origem
  let r = await call('GET', '/api/time', { origin: null })
  check('sem Origin -> 403', r.status === 403, String(r.status))
  r = await call('GET', '/api/time', { origin: 'https://evil.example' })
  check('origin estranha -> 403', r.status === 403, String(r.status))
  r = await call('GET', '/api/time')
  check('horário do servidor', r.status === 200 && Math.abs(r.data.now - Date.now()) < 5000, JSON.stringify(r.data))

  // Sem sessão
  r = await call('GET', '/api/backup')
  check('backup sem login -> 401', r.status === 401, String(r.status))
  r = await call('GET', '/api/backup', { token: 'a'.repeat(64) })
  check('token inválido -> 401', r.status === 401, String(r.status))

  // E-mail
  r = await call('POST', '/api/auth/email/request', { body: { email: 'nao-e-email' } })
  check('e-mail inválido -> 400', r.status === 400, String(r.status))
  const email = `teste${Date.now()}@example.com`
  r = await call('POST', '/api/auth/email/request', { body: { email } })
  check('pede código (eco de teste)', r.status === 200 && /^\d{6}$/.test(r.data.devCode), JSON.stringify(r.data))
  const code = r.data.devCode
  r = await call('POST', '/api/auth/email/verify', { body: { email, code: code === '000000' ? '111111' : '000000' } })
  check('código errado -> 400', r.status === 400, JSON.stringify(r.data))
  r = await call('POST', '/api/auth/email/verify', { body: { email, code } })
  check('código certo -> token', r.status === 200 && /^[a-f0-9]{64}$/.test(r.data.token), String(r.status))
  const token = r.data.token
  r = await call('POST', '/api/auth/email/verify', { body: { email, code } })
  check('código não pode ser reutilizado', r.status === 400, String(r.status))

  // limite de pedidos de código
  let last
  for (let i = 0; i < 4; i++) last = await call('POST', '/api/auth/email/request', { body: { email: `limite${Date.now()}@example.com` } })
  const limitedEmail = `rate${Date.now()}@example.com`
  let got429 = false
  for (let i = 0; i < 5; i++) {
    const x = await call('POST', '/api/auth/email/request', { body: { email: limitedEmail } })
    if (x.status === 429) got429 = true
  }
  check('limite de pedidos de código por e-mail -> 429', got429)

  // 5 tentativas erradas bloqueiam o código
  const brute = `brute${Date.now()}@example.com`
  const bruteReq = await call('POST', '/api/auth/email/request', { body: { email: brute } })
  const wrong = bruteReq.data.devCode === '123456' ? '654321' : '123456'
  for (let i = 0; i < 5; i++) await call('POST', '/api/auth/email/verify', { body: { email: brute, code: wrong } })
  r = await call('POST', '/api/auth/email/verify', { body: { email: brute, code: bruteReq.data.devCode } })
  check('após 5 erros o código correto também é recusado', r.status === 400, String(r.status))

  // /me e backup
  r = await call('GET', '/api/me', { token })
  check('/api/me retorna o e-mail', r.status === 200 && r.data.email === email, JSON.stringify(r.data))
  r = await call('GET', '/api/backup', { token })
  check('sem backup ainda', r.status === 200 && r.data.exists === false && r.data.version === 0, JSON.stringify(r.data))
  r = await call('PUT', '/api/backup', { token, body: { baseVersion: 0, state: { coins: 1230, startDate: '2026-12-07' } } })
  check('salva backup v1', r.status === 200 && r.data.version === 1, JSON.stringify(r.data))
  r = await call('GET', '/api/backup', { token })
  check('lê backup', r.data.exists && r.data.state.coins === 1230 && r.data.version === 1, JSON.stringify(r.data))
  r = await call('PUT', '/api/backup', { token, body: { baseVersion: 0, state: { coins: 5 } } })
  check('versão desatualizada -> 409', r.status === 409 && r.data.version === 1, JSON.stringify(r.data))
  r = await call('PUT', '/api/backup', { token, body: { baseVersion: 1, state: { coins: 2000 } } })
  check('salva backup v2', r.status === 200 && r.data.version === 2, JSON.stringify(r.data))
  r = await call('PUT', '/api/backup', { token, body: { baseVersion: 0, force: true, state: { coins: 3000 } } })
  check('force sobrescreve (v3)', r.status === 200 && r.data.version === 3, JSON.stringify(r.data))
  r = await call('PUT', '/api/backup', { token, body: { baseVersion: 3, state: { blob: 'x'.repeat(1_600_000) } } })
  check('backup > 1,5 MB -> 413', r.status === 413, String(r.status))

  // Isolamento entre usuários
  const other = `outro${Date.now()}@example.com`
  const oc = (await call('POST', '/api/auth/email/request', { body: { email: other } })).data.devCode
  const otherToken = (await call('POST', '/api/auth/email/verify', { body: { email: other, code: oc } })).data.token
  r = await call('GET', '/api/backup', { token: otherToken })
  check('outro usuário não vê o backup', r.data.exists === false)

  // Google
  r = await call('POST', '/api/auth/google', { body: { idToken: 'google-ok' } })
  check('Google válido -> token', r.status === 200 && r.data.email === 'g.user@example.com', JSON.stringify(r.data))
  r = await call('POST', '/api/auth/google', { body: { idToken: 'google-wrong-aud' } })
  check('Google com client errado -> 401', r.status === 401, String(r.status))
  r = await call('POST', '/api/auth/google', { body: { idToken: 'google-unverified' } })
  check('Google com e-mail não verificado -> 401', r.status === 401, String(r.status))
  r = await call('POST', '/api/auth/google', { body: { idToken: 'google-invalido' } })
  check('Google token desconhecido -> 401', r.status === 401, String(r.status))

  // Verificação com limite por usuário (DAILY_VERIFY_LIMIT=3 no teste)
  r = await call('POST', '/api/verify-photo', { body: { mode: 'agua', photoDataUrl: tiny } })
  check('verify-photo sem login -> 401', r.status === 401, String(r.status))
  const statuses = []
  for (let i = 0; i < 5; i++) {
    const x = await call('POST', '/api/verify-photo', { token, body: { mode: 'x', photoDataUrl: tiny } })
    statuses.push(x.status)
  }
  check('3 primeiras passam pelo verificador, depois 429 por usuário', statuses.slice(0, 3).every((s) => s === 200) && statuses.slice(3).every((s) => s === 429), statuses.join(','))
  r = await call('POST', '/api/verify-photo', { token: otherToken, body: { mode: 'x', photoDataUrl: tiny } })
  check('limite é por usuário (outro usuário ainda passa)', r.status === 200, String(r.status))
  r = await call('POST', '/api/verify-photo', { token, body: { mode: 'x', photoDataUrl: tiny } })
  check('429 vem marcado como indisponível (app tenta depois)', r.status === 429 && r.data.unavailable === true)

  // Apagar conta
  r = await call('DELETE', '/api/account', { token })
  check('apagar conta', r.status === 200, String(r.status))
  r = await call('GET', '/api/backup', { token })
  check('sessão some depois de apagar a conta', r.status === 401, String(r.status))
} finally {
  mock.close()
}

console.log(failures.length ? `\n${failures.length} falha(s): ${failures.join('; ')}` : '\nTodos os testes da API passaram.')
process.exit(failures.length ? 1 : 0)
