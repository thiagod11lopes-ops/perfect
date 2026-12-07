// Controle do administrador: card na aba Mais só para thiagod11lopes@gmail.com, modo teste (dia, hora,
// moedas), volta aos dados reais e desligamento ao sair da conta.
// Requer os emuladores Firebase e o app em :5174 (use: node scripts/run-firebase-e2e.mjs).
import { chromium } from 'playwright'
import { fillSignupAndAccept } from './_onboard.mjs'
import { confirmEmail } from './_firebase-emu.mjs'

const base = process.env.PERFECT_URL || 'http://localhost:5174'
const ADMIN = 'thiagod11lopes@gmail.com'
const PASS = 'senha-segura-123'
const browser = await chromium.launch()
let ok = 0
let bad = 0
const check = (name, cond, extra = '') => {
  if (cond) ok++
  else bad++
  console.log(`${cond ? 'OK  ' : 'FALHA'} ${name}${extra ? ` — ${extra}` : ''}`)
}
const local = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('zero-ao-topo-mvp-v1')))

async function newDevice() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  await page.goto(`${base}/onboarding`, { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })
  return { ctx, page }
}

/** Cria a conta na porta de entrada, confirma o e-mail e faz a inscrição. */
async function signUpAndOnboard(page, mail, name) {
  await page.locator('[data-account-toggle]').click()
  await page.fill('#account-email', mail)
  await page.fill('#account-password', PASS)
  await page.locator('[data-account-submit]').click()
  await page.locator('[data-account="verify"]').waitFor()
  await confirmEmail(mail)
  await page.locator('[data-account-verified]').click()
  await page.locator('[data-login-gate]').waitFor({ state: 'detached', timeout: 20000 })
  await fillSignupAndAccept(page, name, '70')
  await page.getByRole('button', { name: 'Continuar para a rotina' }).click()
  await page.getByRole('button', { name: 'Concluir e entrar' }).click()
  await page.getByText('Dia de preparação').waitFor()
}

// ── Usuário comum: não vê o Controle ──
const U = await newDevice()
await signUpAndOnboard(U.page, `comum${Date.now()}@example.com`, 'Maria Comum')
await U.page.goto(`${base}/mais`, { waitUntil: 'networkidle' })
check('usuário comum não vê o card Controle', (await U.page.locator('[data-admin="card"]').count()) === 0)

// ── Administrador ──
const A = await newDevice()
await signUpAndOnboard(A.page, ADMIN, 'Thiago Admin')
await A.page.goto(`${base}/mais`, { waitUntil: 'networkidle' })
check('administrador vê o card Controle na aba Mais', (await A.page.locator('[data-admin="card"]').count()) === 1)
const real = await local(A.page)
check('estado real começa fora do modo teste', real.devMode === false && real.profile.name === 'Thiago Admin')

await A.page.locator('[data-admin-open]').click()
await A.page.locator('[data-admin="panel"]').waitFor()
check('botão abre o card flutuante', (await A.page.locator('[data-admin="off"]').count()) === 1)

await A.page.fill('#admin-day', '5')
await A.page.fill('#admin-time', '12:00:00')
await A.page.fill('#admin-start-coins', '500')
await A.page.locator('[data-admin-on]').click()
await A.page.locator('[data-admin="on"]').waitFor()
let s = await local(A.page)
check('modo teste liga com dia 5, 12:00 e 500 moedas', s.devMode === true && s.devDay === 5 && s.coins === 500, `dia ${s.devDay} moedas ${s.coins}`)
check('hora simulada começa em 12:00', s.devTime.startsWith('12:00'), s.devTime)

await A.page.fill('#admin-amount', '100')
await A.page.locator('[data-admin-coins-add]').click()
s = await local(A.page)
check('adicionar 100 moedas → 600', s.coins === 600, String(s.coins))
await A.page.fill('#admin-amount', '250')
await A.page.locator('[data-admin-coins-remove]').click()
s = await local(A.page)
check('retirar 250 moedas → 350', s.coins === 350, String(s.coins))
await A.page.fill('#admin-amount', '1000')
await A.page.locator('[data-admin-coins-remove]').click()
s = await local(A.page)
check('retirar mais do que tem não deixa saldo negativo', s.coins === 0, String(s.coins))

await A.page.fill('#admin-live-day', '9')
await A.page.waitForTimeout(400)
s = await local(A.page)
check('mudar o dia no painel muda o dia do app', s.devDay === 9, String(s.devDay))
await A.page.fill('#admin-live-time', '18:30:00')
await A.page.waitForTimeout(400)
s = await local(A.page)
check('mudar a hora no painel muda a hora do app', s.devTime.startsWith('18:30'), s.devTime)

// Fechar e reabrir: o modo teste continua
await A.page.locator('[data-admin-close]').click()
await A.page.locator('[data-admin="panel"]').waitFor({ state: 'detached' })
check('card do Controle mostra o modo teste ligado', /Modo teste ligado/.test(await A.page.locator('[data-admin="card"]').innerText()))
await A.page.reload({ waitUntil: 'networkidle' })
await A.page.waitForTimeout(800)
s = await local(A.page)
check('recarregar mantém o modo teste do administrador', s.devMode === true && s.devDay === 9)
const cloudPush = await A.page.evaluate(() => JSON.parse(localStorage.getItem('zero-ao-topo-sync-v1') || '{}'))
check('modo teste não é enviado como backup (sem erro de envio)', !cloudPush.error)

// Desligar devolve os dados reais
await A.page.locator('[data-admin-open]').click()
await A.page.locator('[data-admin-off]').click()
await A.page.waitForTimeout(500)
s = await local(A.page)
check('desligar volta aos dados reais', s.devMode === false && s.profile.name === 'Thiago Admin', `${s.profile.name}`)

// Ligar de novo e sair da conta: a simulação é desligada
await A.page.locator('[data-admin-on]').click()
await A.page.locator('[data-admin="on"]').waitFor()
await A.page.locator('[data-admin-close]').click()
await A.page.goto(`${base}/conta`, { waitUntil: 'networkidle' })
await A.page.getByRole('button', { name: 'Sair da conta' }).click()
await A.page.locator('[data-login-gate]').waitFor()
await A.page.waitForTimeout(600)
s = await local(A.page)
check('ao sair da conta o modo teste é desligado e os dados reais voltam', s.devMode === false && s.profile.name === 'Thiago Admin', `${s.profile.name}`)

await browser.close()
console.log(`\n${ok}/${ok + bad} verificações ok`)
process.exit(bad ? 1 : 0)

