// Corações = metade das cartas do dia. Perdeu todos: animação, aviso, dia bloqueado e repetido no dia seguinte.
import { chromium } from 'playwright'
import { enableAllDeckDays } from './_deck.mjs'
import { fillSignupAndAccept } from './_onboard.mjs'

const base = process.env.PERFECT_URL || 'http://localhost:5173'
const KEY = 'zero-ao-topo-mvp-v1'
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
await enableAllDeckDays(page)
const fail = (m) => {
  console.error('FALHOU:', m)
  process.exit(1)
}
const t0 = new Date()
const at = (d, h, m) => new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + d, h, m, 0)

await page.clock.install({ time: at(0, 15, 0) })
await page.goto(`${base}/onboarding`, { waitUntil: 'domcontentloaded' })
await page.evaluate(() => localStorage.clear())
await page.reload({ waitUntil: 'networkidle' })
await fillSignupAndAccept(page, 'Maria Teste', '70')
await page.getByRole('button', { name: 'Continuar para a rotina' }).click()
await page.getByRole('button', { name: 'Concluir e entrar' }).click()
await page.getByText('Dia de preparação').waitFor()

// Dia 1 às 06:01: nenhum coração perdido; total = metade das cartas.
await page.clock.setFixedTime(at(1, 6, 1))
await page.clock.runFor(3000)
const hearts = page.locator('.journey-hud-slot.is-lives')
await hearts.waitFor({ timeout: 8000 })
const total = Number(await hearts.getAttribute('data-lives-total'))
const cards = await page.evaluate((k) => {
  const s = JSON.parse(localStorage.getItem(k))
  return Object.values(s.dayQueues)[0]?.cards.length ?? 0
}, KEY)
if (!cards || total !== Math.floor(cards / 2)) fail(`corações ${total} ≠ metade de ${cards} cartas`)
if ((await hearts.getAttribute('data-lives-lost')) !== '0') fail('começou com corações perdidos')

// Fim do dia: as cartas vencem, todos os corações se perdem.
await page.clock.setFixedTime(at(1, 23, 50))
// O relógio é simulado: avança aos poucos para ver a animação antes do aviso.
let sawBreak = false
for (let i = 0; i < 12 && !sawBreak; i += 1) {
  await page.clock.runFor(300)
  sawBreak = (await page.locator('[data-day-fail-break]').count()) > 0
}
if (!sawBreak) fail('animação do coração partindo não apareceu')
await page.clock.runFor(2500)
await page.locator('.week1-fail-overlay').waitFor({ timeout: 6000 }).catch(() => fail('modal de dia reprovado não apareceu'))
if (!/repete o dia 1 inteiro/i.test(await page.locator('.week1-fail-message').innerText())) fail('modal sem explicar a repetição')
await page.getByRole('button', { name: 'Entendi' }).click()
await page.locator('.week1-fail-overlay').waitFor({ state: 'detached', timeout: 4000 })

const failed = await page.evaluate((k) => {
  const s = JSON.parse(localStorage.getItem(k))
  return Object.entries(s.dayQueues).filter(([, q]) => q.failedAt).map(([d]) => d)
}, KEY)
if (failed.length !== 1) fail(`esperava 1 dia reprovado, veio ${failed.length}`)
await page.locator('[data-journey-node="current"]').click()
if ((await page.locator('[data-journey-sheet]').innerText()).search(/Volte amanhã/i) < 0) fail('dia reprovado não está bloqueado')
if (await page.locator('.home-deck-view:not([hidden]) button.deck-card').count()) fail('baralho abriu em dia reprovado')

// Dia seguinte: continua no dia 1/28 e o baralho volta.
await page.clock.setFixedTime(at(2, 6, 1))
await page.clock.runFor(4000)
await page.waitForFunction(() => /dia 1\/28/i.test(document.body.innerText), null, { timeout: 8000 }).catch(() => fail('dia seguinte deveria repetir o dia 1/28'))
if ((await page.locator('.journey-hud-slot.is-lives').getAttribute('data-lives-lost')) !== '0') fail('dia repetido deveria começar com todos os corações')

await browser.close()
console.log('OK: verify-day-fail')
