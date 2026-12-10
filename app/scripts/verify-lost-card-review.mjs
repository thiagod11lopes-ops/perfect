// Carta perdida: tarja vermelha, abre só para consulta (sem captura) e mostra o conteúdo (cardápio).
import { chromium } from 'playwright'
import { fillSignupAndAccept } from './_onboard.mjs'

const base = process.env.PERFECT_URL || 'http://localhost:5173'
const SHOTS = process.env.SHOTS === '1'
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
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

await page.clock.setFixedTime(at(1, 12, 31))
await page.clock.runFor(3000)
await page.waitForTimeout(500)

// Carta perdida: café da manhã
const lost = page.locator('button.deck-card.is-lost', { hasText: 'Café da manhã' }).first()
await lost.waitFor({ timeout: 8000 }).catch(() => fail('carta de café perdida não encontrada'))
if ((await lost.getByText('Carta Perdida').count()) === 0) fail('carta perdida sem tarja vermelha')
await lost.scrollIntoViewIfNeeded()
await lost.click()
const modal = page.locator('.deck-modal-scroll')
await modal.waitFor({ timeout: 5000 }).catch(() => fail('modal de consulta não abriu'))
await page.waitForTimeout(700)
const text = await modal.innerText()
if (!/Carta Perdida/i.test(text)) fail('modal sem status "Carta Perdida"')
if (!/Cardápio/i.test(text)) fail('modal da carta perdida sem cardápio')
if ((await modal.locator('.food-line').count()) < 2) fail('cardápio sem itens')
if (await page.getByText(/Tire a foto/i).count()) fail('carta perdida permite captura de foto')
if (await page.locator('input[type="file"]').count()) fail('carta perdida tem campo de foto')
if (SHOTS) await page.screenshot({ path: '.tmp-lost-modal.png' })
await page.locator('.deck-modal-actions').getByRole('button', { name: 'Fechar' }).click()
await page.waitForTimeout(700)

// Banner compacto → carta ativa (almoço) no baralho
await page.locator('.now-cards').getByRole('button', { name: /Cartas abertas agora/i }).click()
await page.waitForTimeout(500)
const almoco = page.locator('button.deck-card', { hasText: 'Almoço' }).first()
await almoco.waitFor({ timeout: 8000 }).catch(() => fail('carta de almoço não encontrada'))
await almoco.scrollIntoViewIfNeeded()
await almoco.click()
await page.locator('.deck-modal-scroll').waitFor({ timeout: 5000 })
await page.waitForTimeout(700)
const active = await page.locator('.deck-modal-scroll').innerText()
if (!/Cardápio/i.test(active)) fail('carta ativa de refeição sem cardápio')

await browser.close()
console.log('OK')
