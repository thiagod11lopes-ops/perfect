// Estrelas do dia: 60% = 1, 80% = 2, 90% = 3. A animação toca uma vez ao abrir o mapa no dia seguinte.
import { chromium } from 'playwright'
import { fillSignupAndAccept } from './_onboard.mjs'

const base = process.env.PERFECT_URL || 'http://localhost:5173'
const KEY = 'zero-ao-topo-mvp-v1'
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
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

await page.clock.setFixedTime(at(1, 6, 1))
await page.clock.runFor(3000)
await page.locator('[data-journey-map]').waitFor({ timeout: 8000 })
const total = await page.evaluate((k) => {
  const s = JSON.parse(localStorage.getItem(k))
  const first = Object.keys(s.dayQueues).sort()[0]
  return s.dayQueues[first].cards.length
}, KEY)
if (total < 10) fail(`poucas cartas no dia 1 (${total})`)

async function dayTwoWith(completed) {
  await page.clock.setFixedTime(at(1, 6, 1))
  // Descarrega o app para ele não regravar o dia por cima do cenário.
  await page.goto(`${base}/manifest.webmanifest`, { waitUntil: 'domcontentloaded' })
  await page.evaluate(
    ([k, done]) => {
      const s = JSON.parse(localStorage.getItem(k))
      const first = Object.keys(s.dayQueues).sort()[0]
      s.dayQueues[first].cards.forEach((c, i) => {
        c.status = i < done ? 'completed' : 'expired'
      })
      delete s.dayQueues[first].failedAt
      delete s.dayQueues[first].failAck
      for (const key of Object.keys(s.dayQueues)) if (key !== first) delete s.dayQueues[key]
      localStorage.setItem(k, JSON.stringify(s))
      Object.keys(localStorage)
        .filter((x) => x.startsWith('perfect-stars-seen-'))
        .forEach((x) => localStorage.removeItem(x))
    },
    [KEY, completed],
  )
  // Avança para o dia 2 (o dia 1 já está fechado).
  await page.clock.setFixedTime(at(2, 6, 1))
  await page.goto(`${base}/`, { waitUntil: 'networkidle' })
  await page.clock.runFor(3000)
}

// Mesma regra do app: starsForRatio (60/80/90%).
const expectStars = (n) => {
  const ratio = n / total
  return ratio >= 0.9 ? 3 : ratio >= 0.8 ? 2 : ratio >= 0.6 ? 1 : 0
}
for (const done of [Math.ceil(total * 0.5), Math.ceil(total * 0.6), Math.ceil(total * 0.8), Math.ceil(total * 0.9)]) {
  const want = expectStars(done)
  await dayTwoWith(done)
  await page.locator('[data-journey-map]').waitFor({ timeout: 8000 })
  const overlay = page.locator('[data-stars-gain]')
  if (want === 0) {
    await page.waitForTimeout(800)
    if (await overlay.count()) fail(`${done}/${total} cartas (<60%) não deveria animar estrelas`)
    continue
  }
  await page
    .waitForFunction(
      (w) => {
        const el = document.querySelector('[data-stars-gain]')
        return el != null && Number(el.getAttribute('data-stars-gain')) === w
      },
      want,
      { timeout: 8000 },
    )
    .catch(async () => {
      const got = await overlay.getAttribute('data-stars-gain').catch(() => null)
      fail(`${done}/${total} cartas: esperava ${want} estrela(s), veio ${got ?? 'nenhuma'}`)
    })
  if ((await page.locator('.stars-gain-slot.is-on').count()) !== want) fail('estrelas acesas diferem do esperado')
  if (process.env.SHOTS === '1' && want === 3) {
    await page.waitForTimeout(2400)
    await page.screenshot({ path: '.tmp-stars.png' })
  }
  await overlay.click()
  await overlay.waitFor({ state: 'detached', timeout: 4000 }).catch(() => fail('animação não fechou ao tocar'))
  const dayOne = page.locator('[data-journey-day="1"]').locator('xpath=..')
  const onCount = await dayOne.locator('.journey-stars .on').count()
  if (onCount !== want) fail(`estrelas sob o dia 1: ${onCount} ≠ ${want}`)
  // Não repete ao recarregar.
  await page.reload({ waitUntil: 'networkidle' })
  await page.clock.runFor(2000)
  await page.waitForTimeout(500)
  if (await page.locator('[data-stars-gain]').count()) fail('animação repetiu depois de vista')
}

await browser.close()
console.log('OK: verify-stars')
