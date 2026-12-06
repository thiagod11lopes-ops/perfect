// Conta (e-mail e senha no Firebase Auth), backup no Firestore, restauração em outro aparelho e conflito.
// Requer os emuladores Firebase (Auth :9099, Firestore :8085) e o app em :5174 com VITE_FIREBASE_*
// e VITE_FIREBASE_EMULATOR=1. Use: node scripts/run-firebase-e2e.mjs  (sobe tudo sozinho)
import { chromium } from 'playwright'
import { fillSignupAndAccept } from './_onboard.mjs'
import { confirmEmail } from './_firebase-emu.mjs'

const base = process.env.PERFECT_URL || 'http://localhost:5174'
const FS = 'http://127.0.0.1:8085/v1/projects/zero-ao-topo-app/databases/(default)/documents'
const browser = await chromium.launch()
const results = []
const check = (name, ok, extra = '') => {
  results.push(ok)
  console.log(`${ok ? 'OK  ' : 'FALHA'} ${name}${extra ? ` — ${extra}` : ''}`)
}
const email = `conta${Date.now()}@example.com`
const password = 'senha-segura-123'

async function newDevice() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  await page.goto(`${base}/onboarding`, { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })
  return { ctx, page }
}
async function onboard(page, name) {
  await fillSignupAndAccept(page, name, '70')
  await page.getByRole('button', { name: 'Continuar para a rotina' }).click()
  await page.getByRole('button', { name: 'Concluir e entrar' }).click()
  await page.getByText('Dia de preparação').waitFor()
}
async function createAccount(page, mail = email, pass = password) {
  await page.locator('[data-account-toggle]').click() // entrar → criar
  await page.fill('#account-email', mail)
  await page.fill('#account-password', pass)
  await page.locator('[data-account-submit]').click()
}
async function signIn(page, mail = email, pass = password) {
  await page.fill('#account-email', mail)
  await page.fill('#account-password', pass)
  await page.locator('[data-account-submit]').click()
}
/**
 * O app exige login. Para simular um aparelho que já tinha progresso antes de entrar na conta,
 * cria uma conta descartável, faz a inscrição e sai (o progresso fica no aparelho).
 */
async function onboardLocal(page, name) {
  await page.goto(`${base}/onboarding`, { waitUntil: 'networkidle' })
  await createAccount(page, `tmp${Date.now()}${Math.random().toString(36).slice(2, 7)}@example.com`)
  await page.locator('[data-login-gate-continue]').click()
  await onboard(page, name)
  await page.goto(`${base}/conta`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Sair da conta' }).click()
  await page.locator('[data-login-gate]').waitFor()
}
const local = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('zero-ao-topo-mvp-v1')))
const uidOf = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('zero-ao-topo-auth-v1'))?.uid)
// "Bearer owner" ignora as regras no emulador: serve só para conferir o que foi gravado.
async function remote(uid) {
  const r = await fetch(`${FS}/users/${uid}/backup/current`, { headers: { Authorization: 'Bearer owner' } })
  if (r.status === 404) return { exists: false }
  const d = await r.json()
  return {
    exists: true,
    version: Number(d.fields.version.integerValue),
    state: JSON.parse(d.fields.stateJson.stringValue),
  }
}

// ── Aparelho A: cria conta e salva ─────────────────────────────
const A = await newDevice()
await onboardLocal(A.page, 'Maria Aparelho A')
await A.page.goto(`${base}/conta`, { waitUntil: 'networkidle' })
check('sem login só aparece a porta de entrada', (await A.page.locator('[data-login-gate]').count()) === 1)
check('tela de conta pede login', (await A.page.locator('[data-account="login"]').count()) === 1)
check('mostra o botão "Continuar com o Google"', (await A.page.locator('[data-account-google]').count()) === 1)

// Validações antes de criar
await A.page.locator('[data-account-toggle]').click()
await A.page.fill('#account-email', email)
await A.page.fill('#account-password', '123')
check('senha curta mantém "Criar conta" desativado', await A.page.locator('[data-account-submit]').isDisabled())
await A.page.locator('[data-account-toggle]').click() // volta para entrar

await createAccount(A.page)
await A.page.locator('[data-account="logged"]').waitFor()
// E-mail ainda não confirmado: o backup fica travado até clicar no link.
await A.page.locator('[data-account="verify"]').waitFor()
check('conta nova pede a confirmação do e-mail', true)
check('"Salvar agora" fica desativado sem confirmar', await A.page.getByRole('button', { name: 'Salvar agora' }).isDisabled())
await A.page.locator('[data-account-verified]').click()
await A.page.locator('.account-message', { hasText: 'Ainda não encontramos' }).waitFor()
check('"Já confirmei" antes de confirmar avisa que não achou', true)
await A.page.locator('[data-account-resend]').click()
await A.page.locator('.account-message', { hasText: 'reenviado' }).waitFor()
check('reenviar e-mail de confirmação funciona', true)
check('o e-mail de confirmação foi enviado', await confirmEmail(email))
await A.page.locator('[data-account-verified]').click()
// Tudo certo: a porta de entrada se abre sozinha e o app aparece.
await A.page.locator('[data-login-gate]').waitFor({ state: 'detached', timeout: 20000 })
await A.page.waitForTimeout(500)
check('depois de confirmar o e-mail o backup é liberado', (await A.page.locator('[data-account="verify"]').count()) === 0)
check('conta criada mostra o e-mail', (await A.page.locator('body').innerText()).includes(email))
const uidA = await uidOf(A.page)
let rb = await remote(uidA)
check('primeiro login já cria o backup na nuvem', rb.exists && rb.state?.profile?.name === 'Maria Aparelho A', `v${rb.version}`)
check('backup não contém fotos', !JSON.stringify(rb.state).includes('photoDataUrl'))
check('backup não é do modo DEV', rb.state?.devMode === false)

// ── Aparelho B: aparelho novo entra pela tela inicial e restaura ──
const B = await newDevice()
await signIn(B.page)
await B.page.waitForTimeout(2500)
const sB = await local(B.page)
check('aparelho novo restaura o progresso automaticamente', sB.onboardingComplete === true && sB.profile.name === 'Maria Aparelho A', sB.profile?.name)
check('e entra direto no app', /dia de prepara/i.test(await B.page.locator('body').innerText()))

// ── Aparelho C: já tem progresso próprio → conflito, escolhe manter ─
const C = await newDevice()
await onboardLocal(C.page, 'Joao Aparelho C')
await C.page.goto(`${base}/conta`, { waitUntil: 'networkidle' })
await signIn(C.page)
await C.page.locator('[data-account="choice"]').waitFor()
check('com progresso nos dois lados pergunta qual manter', true)
await C.page.getByRole('button', { name: /Manter este aparelho/ }).click()
await C.page.waitForTimeout(1500)
rb = await remote(uidA)
check('"manter este aparelho" sobrescreve a nuvem', rb.state?.profile?.name === 'Joao Aparelho C', `v${rb.version}`)

// ── Aparelho A: nuvem mudou em outro aparelho → conflito no envio ──
await A.page.getByRole('button', { name: 'Salvar agora' }).click()
await A.page.waitForTimeout(1500)
check('envio de aparelho desatualizado é barrado (conflito)', (await A.page.locator('[data-account="conflict"]').count()) === 1)
await A.page.getByRole('button', { name: 'Ver opções' }).click()
await A.page.locator('[data-account="choice"]').waitFor()
await A.page.getByRole('button', { name: 'Usar o backup da nuvem' }).click()
await A.page.waitForTimeout(1500)
const sA = await local(A.page)
check('restaurar da nuvem troca o progresso do aparelho A', sA.profile.name === 'Joao Aparelho C', sA.profile?.name)

// ── Sair e voltar a entrar ──
await A.page.goto(`${base}/conta`, { waitUntil: 'networkidle' })
await A.page.getByRole('button', { name: 'Sair da conta' }).click()
await A.page.waitForTimeout(500)
check('sair da conta volta ao login', (await A.page.locator('[data-account="login"]').count()) === 1)
check('dica de sessão removida do aparelho', (await uidOf(A.page)) == null)
await A.page.reload({ waitUntil: 'networkidle' })
await A.page.waitForTimeout(1200)
check('depois de recarregar continua deslogado', (await A.page.locator('[data-account="login"]').count()) === 1)
await signIn(A.page)
await A.page.locator('[data-account="logged"]').waitFor()
check('entrar de novo com e-mail e senha funciona', (await A.page.locator('body').innerText()).includes(email))
await A.page.reload({ waitUntil: 'networkidle' })
await A.page.waitForTimeout(1500)
check('a sessão persiste ao recarregar a página', (await A.page.locator('[data-account="logged"]').count()) === 1)

// ── Erros em português ──
const D = await newDevice()
await signIn(D.page, email, 'senha-errada-999')
await D.page.locator('.account-message').waitFor()
check('senha errada mostra mensagem em português', /incorretos/i.test(await D.page.locator('.account-message').innerText()))
await createAccount(D.page, email, password)
await D.page.locator('.account-message').waitFor()
check('e-mail já cadastrado é avisado', /já existe uma conta/i.test(await D.page.locator('.account-message').innerText()))
await D.page.locator('[data-account-toggle]').click()
await D.page.locator('[data-account-forgot]').click()
await D.page.locator('.account-message').waitFor()
check('"Esqueci a senha" confirma sem revelar contas', /enviamos um link/i.test(await D.page.locator('.account-message').innerText()))

// ── Apagar a conta sem nunca ter confirmado o e-mail ──
const AUTH_LIST = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/zero-ao-topo-app/accounts:batchGet?maxResults=500'
const accountEmails = async () =>
  ((await (await fetch(AUTH_LIST, { headers: { Authorization: 'Bearer owner' } })).json()).users ?? []).map((u) => u.email)
const E = await newDevice()
await onboardLocal(E.page, 'Pedro Sem Confirmar')
await E.page.goto(`${base}/conta`, { waitUntil: 'networkidle' })
const emailE = `semconf${Date.now()}@example.com`
await createAccount(E.page, emailE, password)
await E.page.locator('[data-account="verify"]').waitFor()
check('conta sem confirmar existe no servidor', (await accountEmails()).includes(emailE))
await E.page.goto(`${base}/dados`, { waitUntil: 'networkidle' })
await E.page.fill('#erase-confirm', 'APAGAR')
await Promise.all([E.page.waitForURL((u) => !u.pathname.endsWith('/dados')), E.page.locator('[data-action="erase-data"]').click()])
await E.page.waitForTimeout(800)
check('conta sem confirmar também pode ser apagada', !(await accountEmails()).includes(emailE))

await browser.close()
const failed = results.filter((x) => !x).length
console.log(`\n${results.length - failed}/${results.length} verificações ok`)
process.exit(failed ? 1 : 0)
