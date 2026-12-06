// Item 5: conta (e-mail), backup na nuvem, restauração em outro aparelho e conflito.
// Requer: wrangler dev (workers/perfect-api + gemini-verify) em :8798 e o app em :5174 com
//   VITE_API_URL=http://127.0.0.1:8798   (ver docs/BACKEND_SETUP.md)
import { chromium } from 'playwright'

const base = process.env.PERFECT_URL || 'http://localhost:5174'
const api = process.env.API_URL || 'http://127.0.0.1:8798'
const browser = await chromium.launch()
const results = []
const check = (name, ok, extra = '') => {
  results.push(ok)
  console.log(`${ok ? 'OK  ' : 'FALHA'} ${name}${extra ? ` — ${extra}` : ''}`)
}
const email = `conta${Date.now()}@example.com`

async function newDevice() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  await page.goto(`${base}/onboarding`, { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })
  return { ctx, page }
}
async function onboard(page, name) {
  await page.getByRole('button', { name: 'Começar inscrição' }).click()
  await page.fill('#profile-name', name)
  await page.fill('#profile-weight', '70')
  await page.getByRole('button', { name: 'Continuar para as regras' }).click()
  await page.locator('input[type="checkbox"]').check()
  await page.getByRole('button', { name: 'Continuar para a rotina' }).click()
  await page.getByRole('button', { name: 'Concluir e entrar' }).click()
  await page.getByText('Dia de preparação').waitFor()
}
async function emailLogin(page) {
  await page.fill('#account-email', email)
  await page.getByRole('button', { name: 'Enviar código por e-mail' }).click()
  await page.locator('[data-dev-code]').waitFor()
  const code = await page.locator('[data-dev-code]').innerText()
  await page.fill('#account-code', code)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
}
const local = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('zero-ao-topo-mvp-v1')))
const token = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('zero-ao-topo-auth-v1'))?.token)
const remote = async (tok) =>
  (await fetch(`${api}/api/backup`, { headers: { Authorization: `Bearer ${tok}`, Origin: 'http://localhost:5174' } })).json()

// ── Aparelho A: cria conta e salva ─────────────────────────────
const A = await newDevice()
await onboard(A.page, 'Maria Aparelho A')
await A.page.goto(`${base}/conta`, { waitUntil: 'networkidle' })
check('tela de conta pede login', (await A.page.locator('[data-account="login"]').count()) === 1)
await emailLogin(A.page)
await A.page.locator('[data-account="logged"]').waitFor()
await A.page.waitForTimeout(800)
check('login mostra o e-mail da conta', (await A.page.locator('body').innerText()).includes(email))
const tokA = await token(A.page)
let rb = await remote(tokA)
check('primeiro login já cria o backup na nuvem', rb.exists === true && rb.state?.profile?.name === 'Maria Aparelho A', `v${rb.version}`)
check('backup não contém fotos', !JSON.stringify(rb.state).includes('photoDataUrl'))
check('backup não é do modo DEV', rb.state?.devMode === false)

// ── Aparelho B: aparelho novo restaura pela tela inicial ─────────
const B = await newDevice()
await B.page.getByRole('button', { name: /Já tenho conta/ }).click()
await emailLogin(B.page)
await B.page.waitForTimeout(2500)
const sB = await local(B.page)
check('aparelho novo restaura o progresso automaticamente', sB.onboardingComplete === true && sB.profile.name === 'Maria Aparelho A', sB.profile?.name)
check('e entra direto no app', /dia de prepara/i.test(await B.page.locator('body').innerText()))

// ── Aparelho C: já tem progresso próprio → conflito, escolhe manter ─
const C = await newDevice()
await onboard(C.page, 'Joao Aparelho C')
await C.page.goto(`${base}/conta`, { waitUntil: 'networkidle' })
await emailLogin(C.page)
await C.page.locator('[data-account="choice"]').waitFor()
check('com progresso nos dois lados pergunta qual manter', true)
await C.page.getByRole('button', { name: /Manter este aparelho/ }).click()
await C.page.waitForTimeout(1500)
rb = await remote(await token(C.page))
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

// ── Sair ──
await A.page.goto(`${base}/conta`, { waitUntil: 'networkidle' })
await A.page.getByRole('button', { name: 'Sair da conta' }).click()
check('sair da conta volta ao login', (await A.page.locator('[data-account="login"]').count()) === 1)
check('token removido do aparelho', (await token(A.page)) == null)

// ── Código errado ──
const D = await newDevice()
await D.page.getByRole('button', { name: /Já tenho conta/ }).click()
await D.page.fill('#account-email', `erro${Date.now()}@example.com`)
await D.page.getByRole('button', { name: 'Enviar código por e-mail' }).click()
await D.page.locator('[data-dev-code]').waitFor()
await D.page.fill('#account-code', '000000')
await D.page.getByRole('button', { name: 'Entrar', exact: true }).click()
await D.page.waitForTimeout(800)
check('código errado mostra mensagem em português', /incorreto|expirado/i.test(await D.page.locator('.account-message').innerText()))

await browser.close()
const failed = results.filter((x) => !x).length
console.log(`\n${results.length - failed}/${results.length} verificações ok`)
process.exit(failed ? 1 : 0)
