// Item 2: perdão quando a IA falha (carta pendente + janela pelo horário da captura).
import { chromium } from 'playwright'
import { enableAllDeckDays, openTodayDeck } from './_deck.mjs'
import { fillSignupAndAccept } from './_onboard.mjs'
import { concludeApprovedPhoto, installFakeCamera, takeLivePhoto } from './_fakeCamera.mjs'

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
  const api = { mode: 'ok', calls: 0 }
  await page.route('**/api/verify-photo', async (route) => {
    api.calls++
    if (api.mode === 'ok')
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ approved: true, confidence: 0.9, message: 'Água ok.' }) })
    if (api.mode === 'reject')
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ approved: false, confidence: 0.9, message: 'Não vejo água na foto.' }) })
    if (api.mode === '500') return route.fulfill({ status: 500, contentType: 'text/html', body: '<html>erro</html>' })
    if (api.mode === '429')
      return route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ approved: false, confidence: 0, message: 'Muitas verificações' }) })
    if (api.mode === 'abort') return route.abort('connectionfailed')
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
      const c = Object.values(s.dayQueues)
        .flatMap((q) => q.cards)
        .filter((x) => x.challengeId.endsWith('-agua-manha'))
        .at(-1)
      return { status: c.status, pending: !!c.pendingVerification, ai: c.aiMessage, coins: c.coinsAwarded }
    })
  const openAndPhoto = async () => {
    const tile = page.locator('button.deck-card', { hasText: 'Água' }).first()
    await tile.scrollIntoViewIfNeeded()
    await tile.click()
    await page.locator('.deck-modal-scroll').waitFor()
    await page.waitForTimeout(700)
    await takeLivePhoto(page, photo)
    // Animação mínima de conferência (2,2s) usa setTimeout — avança o relógio fake.
    await page.clock.runFor(2_500)
    await page.waitForTimeout(200)
  }
  const waitPending = async () => {
    await page.waitForFunction(
      () => {
        const s = JSON.parse(localStorage.getItem('zero-ao-topo-mvp-v1') || '{}')
        const c = Object.values(s.dayQueues || {})
          .flatMap((q) => q.cards)
          .filter((x) => x.challengeId.endsWith('-agua-manha'))
          .at(-1)
        return c && c.status === 'analyzing' && c.pendingVerification
      },
      { timeout: 25_000 },
    )
    const okBtn = page.locator('[data-photo-verify-ok]')
    if ((await okBtn.count()) > 0) {
      await okBtn.click()
      await page.waitForTimeout(500)
    }
  }
  console.log(`\n== ${label}`)
  await body({ page, at, api, card, openAndPhoto, waitPending })
  await page.close()
}

for (const failMode of ['500', 'abort', '429']) {
  await session(`API ${failMode} → carta pendente → janela passa → verificação tardia`, async ({ page, at, api, card, openAndPhoto, waitPending }) => {
    api.mode = failMode
    await openAndPhoto()
    await waitPending()
    const c1 = await card()
    check('carta fica pendente (não rejeitada)', c1.status === 'analyzing' && c1.pending, JSON.stringify(c1))
    check('modal fechou após guardar a foto', (await page.locator('.deck-modal-scroll').count()) === 0)
    check('sem aviso acima das cartas', (await page.locator('.deck-hold-notice').count()) === 0)
    check('etiqueta "Verificação pendente" na carta', (await page.getByText('Verificação pendente').count()) > 0)
    // passa a janela de 30 min com a API ainda fora
    await page.clock.setFixedTime(at(2, 6, 40))
    await page.clock.runFor(35_000)
    await page.waitForTimeout(500)
    const c2 = await card()
    check('janela passou e a carta NÃO expirou', c2.status === 'analyzing' && c2.pending, JSON.stringify(c2))
    // API volta
    api.mode = 'ok'
    await page.clock.runFor(35_000)
    await page.waitForTimeout(1500)
    const c3 = await card()
    check('API voltou → carta concluída com moedas', c3.status === 'completed' && c3.coins > 0, JSON.stringify(c3))
    check('mensagem indica verificação tardia', /Verificado depois/.test(c3.ai || ''))
  })
}

await session('Recusa real depois da janela → carta perdida (sem perdão indevido)', async ({ page, at, api, card, openAndPhoto, waitPending }) => {
  api.mode = '500'
  await openAndPhoto()
  await waitPending()
  await page.clock.setFixedTime(at(2, 6, 40))
  api.mode = 'reject'
  await page.clock.runFor(35_000)
  await page.waitForTimeout(1500)
  const c = await card()
  check('recusa real após janela → expira', c.status === 'expired', JSON.stringify(c))
})

await session('Foto tirada dentro da janela, envio logo depois do prazo (tolerância de 3 min)', async ({ page, at, api, card, openAndPhoto }) => {
  await page.clock.setFixedTime(at(2, 6, 29, 50))
  await page.reload({ waitUntil: 'networkidle' })
  await openTodayDeck(page)
  await page.waitForTimeout(700)
  await openAndPhoto()
  // Foto já foi conferida na captura; o prazo pode passar antes do toque em Concluir (graça de 3 min).
  await page.clock.setFixedTime(at(2, 6, 31, 0))
  await page.clock.runFor(2000)
  await page.waitForTimeout(500)
  const mid = await card()
  check(
    'carta em análise/aprovação após o prazo (foto já tirada)',
    mid.status === 'analyzing' || mid.status === 'completed',
    JSON.stringify(mid),
  )
  if (mid.status !== 'completed') {
    await concludeApprovedPhoto(page)
  }
  const c = await card()
  check('envio aceito → concluída', c.status === 'completed' && c.coins > 0, JSON.stringify(c))
})

await session('Sem foto tirada, janela passa → expira normalmente', async ({ page, at, card }) => {
  await page.clock.setFixedTime(at(2, 6, 35))
  await page.clock.runFor(3000)
  await page.waitForTimeout(500)
  const c = await card()
  check('sem foto → expira', c.status === 'expired', JSON.stringify(c))
})

await browser.close()
const fail = results.filter((x) => !x).length
console.log(`\n${results.length - fail}/${results.length} verificações ok`)
process.exit(fail ? 1 : 0)

