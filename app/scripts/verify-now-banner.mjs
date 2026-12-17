// Verifica a "carta do momento" no topo de Hoje (relógio simulado, dev server).
import { chromium } from 'playwright'
import { enableAllDeckDays, openTodayDeck } from './_deck.mjs'
import { fillSignupAndAccept } from './_onboard.mjs'

const base = process.env.PERFECT_URL || 'http://localhost:5173'
const SHOTS = process.env.SHOTS === '1'
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
const page = await ctx.newPage()
await enableAllDeckDays(page)
const fail = (m) => {
  console.error('FALHOU:', m)
  process.exit(1)
}
const t0 = new Date()
const at = (d, h, m, s = 0) => new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + d, h, m, s)

await page.clock.install({ time: at(0, 15, 0) })
await page.goto(`${base}/onboarding`, { waitUntil: 'domcontentloaded' })
await page.evaluate(() => localStorage.clear())
await page.reload({ waitUntil: 'networkidle' })
await fillSignupAndAccept(page, 'Maria Teste', '70')
await page.getByRole('button', { name: 'Continuar para a rotina' }).click()
await page.getByRole('button', { name: 'Concluir e entrar' }).click()
await page.getByText('Dia de preparação').waitFor()

async function goto(date) {
  await page.clock.setFixedTime(date)
  await page.clock.runFor(3000)
  await page.waitForTimeout(400)
  await openTodayDeck(page)
}
const banner = () => page.locator('.now-cards')

// Dia 1, 05:30: nenhuma aberta → próxima carta
await goto(at(1, 5, 30))
await banner().waitFor({ timeout: 8000 }).catch(() => fail('banner não apareceu às 05:30'))
const early = await banner().innerText()
if (!/nenhuma carta aberta/i.test(early) || !/próxima/i.test(early)) fail(`05:30 deveria mostrar próxima carta: ${early}`)

// 06:02: check-in e água abertos → botão compacto "Cartas abertas agora"
await goto(at(1, 6, 2))
await page
  .waitForFunction(
    () => /cartas abertas agora/i.test(document.querySelector('.now-cards')?.innerText || ''),
    null,
    { timeout: 8000 },
  )
  .catch(() => fail('sem cartas abertas às 06:02'))
const live = await banner().innerText()
if (!/Cartas abertas agora/i.test(live)) fail(`botão de abertas ausente às 06:02: ${live}`)
if (SHOTS) await page.screenshot({ path: '.tmp-now-0602.png' })

// A carta aparece no topo, acima da grade
const bannerTop = await banner().evaluate((el) => el.getBoundingClientRect().top)
const gridTop = await page.locator('.deck-grid').first().evaluate((el) => el.getBoundingClientRect().top)
if (!(bannerTop < gridTop)) fail('banner não está acima da grade de cartas')

// Jump → carta de check-in no baralho → confirma "Acordado"
await banner().getByRole('button', { name: /Cartas abertas agora/i }).click()
await page.waitForTimeout(500)
const checkIn = page.locator('button.deck-card', { hasText: 'Check-in da manhã' }).first()
await checkIn.waitFor({ timeout: 8000 }).catch(() => fail('check-in não encontrado no baralho'))
await checkIn.scrollIntoViewIfNeeded()
await checkIn.click()
await page.getByText('Acordado').first().waitFor({ timeout: 5000 }).catch(() => fail('modal da carta não abriu'))
await page.getByRole('button', { name: /Acordado/ }).first().click()
await page.waitForTimeout(1500)
const afterConfirm = await page.evaluate(() => {
  const st = JSON.parse(localStorage.getItem('zero-ao-topo-mvp-v1'))
  const q = Object.values(st.dayQueues)[0]
  return q.cards.find((c) => c.challengeId.endsWith('-acorde'))?.status
})
if (afterConfirm !== 'completed') fail(`check-in deveria concluir, status=${afterConfirm}`)

// 12:31: almoço aberto no baralho; check-in concluído não deve estar ativo
await goto(at(1, 12, 31))
await page
  .waitForFunction(
    () => /cartas abertas agora/i.test(document.querySelector('.now-cards')?.innerText || ''),
    null,
    { timeout: 8000 },
  )
  .catch(() => fail('banner de abertas ausente às 12:31'))
await banner().getByRole('button', { name: /Cartas abertas agora/i }).click()
await page.waitForTimeout(500)
const almoco = page.locator('button.deck-card.is-current, button.deck-card', { hasText: 'Almoço' }).first()
await almoco.waitFor({ timeout: 8000 }).catch(() => fail('almoço ausente às 12:31'))
const checkInActive = page.locator('button.deck-card.is-current', { hasText: 'Check-in da manhã' })
if ((await checkInActive.count()) > 0) fail('check-in concluído ainda aparece como carta aberta')
if (SHOTS) await page.screenshot({ path: '.tmp-now-1231.png' })

await browser.close()
console.log('OK')

