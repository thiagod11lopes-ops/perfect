// Item 3: timeout da verificação, modal fechável e mensagens amigáveis.
import { chromium } from 'playwright'
import { enableAllDeckDays, openTodayDeck } from './_deck.mjs'
import { fillSignupAndAccept } from './_onboard.mjs'
import { installFakeCamera, takeLivePhoto } from './_fakeCamera.mjs'

const base = process.env.PERFECT_URL || 'http://localhost:5173'
const browser = await chromium.launch()
const results = []
const check = (name, ok, extra = '') => {
  results.push(ok)
  console.log(`${ok ? 'OK  ' : 'FALHA'} ${name}${extra ? ` — ${extra}` : ''}`)
}

async function session(label, body) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await enableAllDeckDays(page)
  await installFakeCamera(page)
  const t0 = new Date()
  const at = (d, h, m, s = 0) => new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + d, h, m, s)
  const api = { mode: 'hang', calls: 0 }
  await page.route('**/api/verify-photo', async (route) => {
    api.calls++
    if (api.mode === 'hang') return // nunca responde
    if (api.mode === '500') return route.fulfill({ status: 500, contentType: 'text/html', body: '<html>Proxy 500</html>' })
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ approved: true, confidence: 0.9, message: 'Água ok.' }) })
  })
  await page.clock.install({ time: at(0, 15, 0) })
  await page.goto(`${base}/onboarding`, { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })
  await fillSignupAndAccept(page, 'Maria Teste', '70')
  await page.getByRole('button', { name: 'Continuar para a rotina' }).click()
  await page.getByRole('button', { name: 'Concluir e entrar' }).click()
  await page.getByText('Dia de preparação').waitFor()
  await page.clock.setFixedTime(at(2, 6, 1))
  await page.reload({ waitUntil: 'networkidle' })
  await openTodayDeck(page)
  await page.waitForTimeout(700)
  const photo = await page.screenshot()
  const card = () =>
    page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('zero-ao-topo-mvp-v1'))
      const c = Object.values(s.dayQueues).flatMap((q) => q.cards).filter((x) => x.challengeId.endsWith('-agua-manha')).at(-1)
      return { status: c.status, pending: !!c.pendingVerification, coins: c.coinsAwarded }
    })
  const tile = () => page.locator('button.deck-card', { hasText: 'Água' }).first()
  const openAndPhoto = async () => {
    await tile().scrollIntoViewIfNeeded()
    await tile().click()
    await page.locator('.deck-modal-scroll').waitFor()
    await page.waitForTimeout(700)
    await takeLivePhoto(page, photo)
    // Piso da animação de conferência (~2,2s) + margem para a API responder.
    await page.clock.runFor(2_500)
    await page.waitForTimeout(200)
  }
  console.log(`\n== ${label}`)
  await body({ page, at, api, card, tile, openAndPhoto })
  await page.close()
}

await session('Servidor trava → timeout de 20 s → carta pendente', async ({ page, api, card, openAndPhoto }) => {
  await openAndPhoto()
  await page.locator('[data-photo-verify="scanning"]').waitFor({ timeout: 8_000 })
  check('mostra animação de conferência', (await page.locator('[data-photo-verify="scanning"]').count()) === 1)
  check('botão ✕ continua ativo durante a espera', await page.locator('.photo-camera-close').isEnabled())
  await page.clock.runFor(17_000)
  await page.waitForTimeout(300)
  check('antes de 20 s ainda está esperando', (await card()).status === 'analyzing' && (await card()).pending === false)
  // openAndPhoto já avançou ~400 ms; falta ultrapassar os 20 s do AbortController.
  await page.clock.runFor(3_500)
  await page.waitForTimeout(1000)
  const c = await card()
  check('após 20 s vira pendente (não trava)', c.status === 'analyzing' && c.pending, JSON.stringify(c))
  await page.locator('[data-photo-verify="held"]').waitFor({ timeout: 8_000 })
  const heldMsg = await page.locator('[data-photo-verify-message]').innerText()
  check('frase na câmera após timeout', /guardada|confer/i.test(heldMsg), heldMsg)
  await page.locator('[data-photo-verify-ok]').click()
  await page.waitForTimeout(700)
  check('modal fechou após OK', (await page.locator('.deck-modal-scroll').count()) === 0)
  check('sem aviso acima das cartas', (await page.locator('.deck-hold-notice').count()) === 0)
  const body = await page.locator('body').innerText()
  check('nenhuma mensagem técnica na tela', !/proxy|failed to fetch|aborted|http 5/i.test(body))
  check('chamou o servidor 1 vez', api.calls === 1, String(api.calls))
})

await session('Fechar o modal durante a espera e reabrir', async ({ page, api, card, tile, openAndPhoto }) => {
  await openAndPhoto()
  await page.locator('[data-photo-verify="scanning"]').waitFor({ timeout: 8_000 })
  await page.getByRole('button', { name: 'Fechar câmera' }).click()
  await page.waitForTimeout(1200)
  check('modal fecha mesmo durante a verificação', (await page.locator('.deck-modal-scroll').count()) === 0)
  await tile().click()
  await page.waitForTimeout(500)
  check(
    'reabrir durante verificação não abre de novo (sem nova chamada)',
    (await page.locator('.deck-modal-scroll').count()) === 0 &&
      (await page.locator('.deck-hold-notice').count()) === 0 &&
      api.calls === 1,
  )
  await page.clock.runFor(22_000)
  await page.waitForTimeout(1000)
  const c = await card()
  check('mesmo fechado, o timeout deixa a carta pendente', c.pending, JSON.stringify(c))
  api.mode = 'ok'
  await page.clock.runFor(35_000)
  await page.waitForTimeout(1500)
  check('servidor volta → carta concluída', (await card()).status === 'completed', JSON.stringify(await card()) + ' calls=' + api.calls)
})

await session('Servidor 500: mensagem amigável em português', async ({ page, api, openAndPhoto }) => {
  api.mode = '500'
  await openAndPhoto()
  await page.locator('[data-photo-verify-message]').waitFor({ timeout: 25_000 })
  const notice = await page.locator('[data-photo-verify-message]').innerText()
  check('mensagem amigável', /verificador|guardada|confer/i.test(notice) && !/500|proxy/i.test(notice), notice.replace(/\s+/g, ' '))
  await page.locator('[data-photo-verify-ok]').click()
  await page.waitForTimeout(350)
  check('sem aviso acima das cartas após OK', (await page.locator('.deck-hold-notice').count()) === 0)
})

await browser.close()
const fail = results.filter((x) => !x).length
console.log(`\n${results.length - fail}/${results.length} verificações ok`)
process.exit(fail ? 1 : 0)

