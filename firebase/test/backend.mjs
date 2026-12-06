// Testa o backend Firebase no Emulator Suite: Cloud Function `api` (/time, /verify-photo com cota
// por usuário, CORS) e as regras do Firestore (backup por usuário, versões, anônimo barrado).
// Executar (na pasta firebase/):
//   $env:DAILY_VERIFY_LIMIT=3; npx firebase-tools emulators:exec --only auth,firestore,functions "node test/backend.mjs"
const PROJECT = process.env.GCLOUD_PROJECT || 'zero-ao-topo-app'
const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1'
const FS = `http://127.0.0.1:8085/v1/projects/${PROJECT}/databases/(default)/documents`
const API = `http://127.0.0.1:5001/${PROJECT}/us-central1/api`
const ORIGIN = 'http://localhost:5174'
const LIMIT = Number(process.env.DAILY_VERIFY_LIMIT) || 3

const results = []
const check = (name, ok, extra = '') => {
  results.push(ok)
  console.log(`${ok ? 'OK  ' : 'FALHA'} ${name}${extra ? ` — ${extra}` : ''}`)
}

async function signUp(email, password) {
  const body = email ? { email, password, returnSecureToken: true } : { returnSecureToken: true }
  const r = await fetch(`${AUTH}/accounts:signUp?key=fake-key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const d = await r.json()
  return { uid: d.localId, token: d.idToken, status: r.status }
}

/** Confirma o e-mail no emulador (como se o usuário tivesse clicado no link) e renova o token. */
async function verifyEmail(user, email, password) {
  await fetch(`${AUTH}/projects/${PROJECT}/accounts:update`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ localId: user.uid, emailVerified: true }),
  })
  const r = await fetch(`${AUTH}/accounts:signInWithPassword?key=fake-key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  })
  return { ...user, token: (await r.json()).idToken }
}

const docUrl = (uid) => `${FS}/users/${uid}/backup/current`
const authz = (token) => (token ? { Authorization: `Bearer ${token}` } : {})

async function writeBackup(user, version, stateJson = '{"coins":1}', asUid = user.uid) {
  const name = `projects/${PROJECT}/databases/(default)/documents/users/${asUid}/backup/current`
  const r = await fetch(`${FS}:commit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authz(user.token) },
    body: JSON.stringify({
      writes: [
        {
          update: { name, fields: { version: { integerValue: String(version) }, stateJson: { stringValue: stateJson } } },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
        },
      ],
    }),
  })
  return r.status
}

const readBackup = async (user, asUid = user.uid) =>
  (await fetch(docUrl(asUid), { headers: authz(user?.token) })).status

// ───────────── Cloud Function ─────────────
const t = await (await fetch(`${API}/time`, { headers: { Origin: ORIGIN } })).json()
check('/time devolve o horário do servidor', t.ok === true && Math.abs(t.now - Date.now()) < 5000)

const foreign = await fetch(`${API}/time`, { headers: { Origin: 'https://evil.example' } })
check('origem não autorizada recebe 403', foreign.status === 403)

const pre = await fetch(`${API}/verify-photo`, {
  method: 'OPTIONS',
  headers: { Origin: ORIGIN, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' },
})
check('preflight CORS autoriza o app', pre.status === 204 && pre.headers.get('access-control-allow-origin') === ORIGIN)

const photo = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q=='
const verify = (token, body = { mode: 'agua', photoDataUrl: photo, challengeTitle: 'Água' }) =>
  fetch(`${API}/verify-photo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, ...authz(token) },
    body: JSON.stringify(body),
  })

check('verify-photo sem login recebe 401', (await verify(null)).status === 401)
check('verify-photo com token inválido recebe 401', (await verify('lixo')).status === 401)

const anon = await signUp()
check('sessão anônima é criada no emulador', Boolean(anon.token))
let last
for (let i = 1; i <= LIMIT; i++) {
  last = await verify(anon.token)
}
const first = await last.json()
check(`${LIMIT} verificações dentro do limite respondem 200`, last.status === 200)
check('com chave inválida do Gemini a resposta é "indisponível" (foto fica pendente)', first.unavailable === true, first.message)
const over = await verify(anon.token)
const overBody = await over.json()
check('acima do limite diário responde 429 "indisponível"', over.status === 429 && overBody.unavailable === true, overBody.message)
const other = await signUp()
check('outro usuário tem a própria cota', (await verify(other.token)).status === 200)

const huge = await verify(other.token, { mode: 'agua', photoDataUrl: `data:image/jpeg;base64,${'A'.repeat(2.2 * 1024 * 1024)}` })
check('corpo acima de 2 MB responde 413', huge.status === 413)

// ───────────── Regras do Firestore ─────────────
let alice = await signUp('alice@example.com', 'senha-segura-1')
let bob = await signUp('bob@example.com', 'senha-segura-2')
check('contas e-mail/senha criadas no emulador', Boolean(alice.token && bob.token))

// E-mail ainda não confirmado: nada de backup (mas apagar a conta continua permitido).
check('e-mail NÃO confirmado não grava backup', (await writeBackup(alice, 1)) === 403)
check('e-mail NÃO confirmado não lê backup', (await readBackup(alice)) === 403)
alice = await verifyEmail(alice, 'alice@example.com', 'senha-segura-1')
bob = await verifyEmail(bob, 'bob@example.com', 'senha-segura-2')

check('dono cria o backup (versão 1)', (await writeBackup(alice, 1)) === 200)
check('dono lê o próprio backup', (await readBackup(alice)) === 200)
check('outro usuário NÃO lê o backup', (await readBackup(bob, alice.uid)) === 403)
check('outro usuário NÃO grava no backup alheio', (await writeBackup(bob, 1, '{}', alice.uid)) === 403)
check('sem login NÃO lê', (await readBackup({ token: null }, alice.uid)) === 403)
check('conta anônima NÃO grava backup', (await writeBackup(anon, 1)) === 403)
check('pular versões é barrado (1 → 5)', (await writeBackup(alice, 5)) === 403)
check('repetir a versão é barrado (1 → 1)', (await writeBackup(alice, 1)) === 403)
check('versão seguinte é aceita (1 → 2)', (await writeBackup(alice, 2, '{"coins":2}')) === 200)
check('backup acima do limite de tamanho é barrado', (await writeBackup(alice, 3, 'x'.repeat(960_000))) === 403)
const quotaRead = await fetch(`${FS}/quota/global_x`, { headers: authz(alice.token) })
check('coleção de cotas é inacessível ao cliente', quotaRead.status === 403)
const delOther = await fetch(docUrl(alice.uid), { method: 'DELETE', headers: authz(bob.token) })
check('outro usuário NÃO apaga o backup alheio', delOther.status === 403)
const del = await fetch(docUrl(alice.uid), { method: 'DELETE', headers: authz(alice.token) })
check('dono apaga o próprio backup', del.status === 200)
check('depois de apagar, o documento não existe', (await readBackup(alice)) === 404)

const failed = results.filter((x) => !x).length
console.log(`\n${results.length - failed}/${results.length} verificações ok`)
process.exit(failed ? 1 : 0)

