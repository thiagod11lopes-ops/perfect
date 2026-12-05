// Testa as travas do Worker contra `wrangler dev --local --port 8799`.
// Uso: node verify-worker-guards.mjs [url]
const base = (process.argv[2] || 'http://127.0.0.1:8799') + '/api/verify-photo'
const GOOD = 'https://thiagod11lopes-ops.github.io'
const tiny = 'data:image/jpeg;base64,/9j/4AAQ'

const call = (headers, body, method = 'POST') =>
  fetch(base, { method, headers: { 'Content-Type': 'application/json', ...headers }, body })

const failures = []
const check = (name, cond, extra = '') => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name} ${extra}`)
  if (!cond) failures.push(name)
}

let r = await call({}, JSON.stringify({ mode: 'agua', photoDataUrl: tiny }))
check('sem Origin -> 403', r.status === 403, String(r.status))

r = await call({ Origin: 'https://evil.example' }, JSON.stringify({ mode: 'agua', photoDataUrl: tiny }))
check('origin estranha -> 403', r.status === 403, String(r.status))
check('origin estranha sem ACAO', !r.headers.get('access-control-allow-origin'))

r = await call({ Origin: GOOD }, undefined, 'OPTIONS')
check('preflight Pages -> 204', r.status === 204, String(r.status))
check('preflight ACAO = origin do Pages', r.headers.get('access-control-allow-origin') === GOOD)

r = await call({ Origin: GOOD }, JSON.stringify({ mode: 'x', photoDataUrl: tiny }))
check('origin do Pages -> 200', r.status === 200, String(r.status))
check('resposta ACAO = origin do Pages', r.headers.get('access-control-allow-origin') === GOOD)

r = await call({ Origin: GOOD }, JSON.stringify({ mode: 'agua', photoDataUrl: 'data:image/jpeg;base64,' + 'A'.repeat(2.5 * 1024 * 1024) }))
check('corpo > 2 MB -> 413', r.status === 413, String(r.status))

let got429 = false
for (let i = 0; i < 30; i++) {
  r = await call({ Origin: GOOD }, JSON.stringify({ mode: 'x', photoDataUrl: tiny }))
  if (r.status === 429) {
    got429 = true
    break
  }
}
check('rajada -> 429', got429)

if (failures.length) {
  console.error('FALHOU:', failures.join('; '))
  process.exit(1)
}
console.log('OK')
