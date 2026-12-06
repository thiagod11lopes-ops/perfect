// Sonda de auditoria: comportamento do app quando a API de IA falha, demora ou limita.
import { chromium } from 'playwright'

const base = process.env.PERFECT_URL || 'http://localhost:5173'
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
const t0 = new Date()
const at = (d, h, m, s = 0) => new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + d, h, m, s)

let mode = 'ok'
const calls = []
await page.route('**/api/verify-photo', async (route) => {
  calls.push(mode)
  if (mode === 'ok')
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ approved: true, confidence: 0.9, message: 'Água ok.' }) })
  if (mode === '500')
    return route.fulfill({ status: 500, contentType: 'text/html', body: '<html>Internal Server Error</html>' })
  if (mode === '429')
    return route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ approved: false, confidence: 0, message: 'Muitas verificações seguidas. Aguarde um minuto e tente de novo.' }) })
  if (mode === 'abort') return route.abort('connectionfailed')
  if (mode === 'hang') return // nunca responde
})

await page.clock.install({ time: at(0, 15, 0) })
await page.goto(`${base}/onboarding`, { waitUntil: 'domcontentloaded' })
await page.evaluate(() => localStorage.clear())
await page.reload({ waitUntil: 'networkidle' })
await page.getByRole('button', { name: 'Começar inscrição' }).click()
await page.fill('#profile-name', 'Maria Teste')
await page.fill('#profile-weight', '70')
await page.getByRole('button', { name: 'Continuar para as regras' }).click()
await page.locator('input[type="checkbox"]').check()
await page.getByRole('button', { name: 'Continuar para a rotina' }).click()
await page.getByRole('button', { name: 'Concluir e entrar' }).click()
await page.getByText('Dia de preparação').waitFor()

const cardState = () =>
  page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('zero-ao-topo-mvp-v1'))
    return Object.values(s.dayQueues)
      .flatMap((q) => q.cards)
      .filter((c) => c.challengeId.endsWith('-agua-manha'))
      .map((c) => ({ status: c.status, ai: c.aiMessage, coins: c.coinsAwarded }))
      .at(-1)
  })

await page.clock.setFixedTime(at(2, 6, 1))
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(700)
const photo = await page.screenshot()

let opened = false
async function tryWater(m) {
  mode = m
  if (!opened) {
    const tile = page.locator('button.deck-card', { hasText: 'Água' }).first()
    await tile.scrollIntoViewIfNeeded()
    await tile.click()
    await page.locator('.deck-modal-scroll').waitFor()
    await page.waitForTimeout(700)
    await page.locator('input[type="file"]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: photo })
    await page.waitForTimeout(700)
    opened = true
  }
  await page.locator('.deck-modal-actions .btn-primary').first().click()
  await page.waitForTimeout(m === 'hang' ? 8000 : 2500)
  const err = await page.locator('.deck-modal-scroll').innerText()
  const btn = page.locator('.deck-modal-actions .btn-primary').first()
  const btnText = (await btn.innerText().catch(() => '?')).trim()
  const disabled = await btn.isDisabled().catch(() => null)
  console.log(`[${m}] estado=${JSON.stringify(await cardState())} | botão="${btnText}" desabilitado=${disabled} | texto: ${err.split('\n').filter((l) => /falha|muitas|tente|indispon|erro|proxy|fetch/i.test(l)).slice(0, 2).join(' / ') || '(nenhuma mensagem de erro visível)'}`)
}

await tryWater('500')
await tryWater('abort')
await tryWater('429')
await tryWater('hang')
// Janela fecha enquanto a API estava fora
await page.clock.setFixedTime(at(2, 6, 11))
await page.clock.runFor(3000)
await page.waitForTimeout(500)
console.log('[após fechar a janela de 10 min com a API fora]', JSON.stringify(await cardState()))

await browser.close()
