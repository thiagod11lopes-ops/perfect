// Mapa da jornada (fase 1): 4 zonas × 7 dias, 7º dia = virada, tocar no dia de hoje abre o baralho.
// Executar: npx tsx scripts/verify-journey-map.mjs   (dev server em :5173)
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

await page.clock.setFixedTime(at(1, 9, 0))
await page.clock.runFor(3000)
await page.waitForTimeout(600)

const map = page.locator('[data-journey-map]')
await map.waitFor({ timeout: 8000 }).catch(() => fail('mapa da jornada não apareceu na aba Mapa'))
if ((await page.locator('[data-journey-node]').count()) !== 28) fail('mapa sem 28 nós')
if ((await page.locator('[data-journey-zone]').count()) !== 4) fail('mapa sem 4 zonas')
// Cerca laser entre semanas (ainda não passou o troféu da semana 1).
if ((await page.locator('[data-journey-fence="1"]').count()) !== 1)
  fail('cerca da semana 1 deveria aparecer antes do troféu')
if ((await page.locator('[data-journey-fence]').count()) !== 3)
  fail('deveria haver 3 cercas (após semanas 1–3)')
// O rótulo fica no andar de cima da barra de abas e acompanha a semana visível.
const label = page.locator('.journey-hud-zone')
const labelText = async () => (await label.innerText()).toLowerCase()
// Espera o scroll inicial até o dia 1 (mapa começa no topo = semana 4).
await page.locator('[data-journey-day="1"]').scrollIntoViewIfNeeded()
await page
  .waitForFunction(
    () => {
      const t = (document.querySelector('.journey-hud-zone')?.innerText || '').toLowerCase()
      return t.includes('transformação') && t.includes('aquecimento')
    },
    { timeout: 5000 },
  )
  .catch(async () => fail(`rótulo da semana 1 incorreto: ${await labelText()}`))
const lb = await label.boundingBox()
const navBox = await page.locator('.bottom-nav').boundingBox()
const viewport = page.viewportSize()
if (Math.abs(lb.x + lb.width / 2 - viewport.width / 2) > 4) fail('rótulo da semana não está centralizado')
if (!navBox || lb.y < navBox.y - 1) fail('rótulo da semana não está dentro da barra de abas')
if (!(await page.locator('.bottom-nav [data-journey-zone-dock]').count()))
  fail('rótulo da semana não está colado na barra de abas')
const themes = [
  ['arena', 'Arena de Finalização'],
  ['strength', 'Força'],
  ['nutrition', 'Nutrição'],
  ['warmup', 'Aquecimento'],
]
for (const [zoneId, theme] of themes) {
  await page.evaluate((id) => {
    const zone = document.querySelector(`[data-journey-zone="${id}"]`)
    const scroller = document.querySelector('.journey-hud')?.closest('.mobile-main, .main')
    if (!zone || !scroller) return
    const hud =
      parseFloat(
        getComputedStyle(document.querySelector('.journey') || document.documentElement).getPropertyValue(
          '--hud-h',
        ),
      ) || 138
    const top =
      zone.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
    // Topo da zona logo abaixo do HUD — a arte da semana preenche a tela útil.
    scroller.scrollTo(0, Math.max(0, top - hud))
    scroller.dispatchEvent(new Event('scroll'))
  }, zoneId)
  await page.waitForTimeout(200)
  await page
    .waitForFunction(
      (theme) => {
        const t = (document.querySelector('.journey-hud-zone')?.innerText || '').toLowerCase()
        return t.includes(String(theme).toLowerCase())
      },
      theme,
      { timeout: 5000 },
    )
    .catch(async () => fail(`rótulo sem o tema "${theme}": ${await labelText()}`))
}
if ((await page.locator('.journey-node.is-virada').count()) !== 4) fail('deveria haver 4 nós de virada (dias 7, 14, 21, 28)')
for (const d of [7, 14, 21, 28]) {
  if (!(await page.locator(`[data-journey-day="${d}"].is-virada`).count())) fail(`dia ${d} não é virada`)
}
if ((await page.locator('[data-journey-node="current"]').count()) !== 1) fail('deveria haver 1 nó atual')
if ((await page.locator('[data-journey-node="current"]').getAttribute('data-journey-day')) !== '1') fail('nó atual não é o dia 1')
if ((await page.locator('[data-journey-node="locked"]').count()) < 7) fail('semanas 2–4 deveriam estar com cadeado')

// Baralho escondido no mapa
if (await page.locator('button.deck-card').first().isVisible().catch(() => false)) fail('baralho visível sobre o mapa')

if (SHOTS) await page.screenshot({ path: '.tmp-journey-0.png' })

// Dia bloqueado mostra aviso
await page.locator('[data-journey-day="9"]').scrollIntoViewIfNeeded()
await page.locator('[data-journey-day="9"]').click()
const sheet = page.locator('[data-journey-sheet]')
await sheet.waitFor({ timeout: 3000 }).catch(() => fail('dia bloqueado não mostrou aviso'))
if (!/moedas/i.test(await sheet.innerText())) fail('aviso do dia bloqueado sem moedas')
if (SHOTS) {
  await page.locator('[data-journey-day="1"]').scrollIntoViewIfNeeded()
  await page.screenshot({ path: '.tmp-journey-1.png' })
  await page.locator('[data-journey-day="21"]').scrollIntoViewIfNeeded()
  await page.screenshot({ path: '.tmp-journey-2.png' })
}
await sheet.getByRole('button', { name: 'Fechar' }).click()
if (SHOTS) await page.locator('[data-journey-zone="warmup"]').screenshot({ path: '.tmp-journey-w1.png' })

// Tocar no dia de hoje abre o baralho; a aba Mapa volta
await page.locator('[data-journey-node="current"]').scrollIntoViewIfNeeded()
await page.locator('[data-journey-node="current"]').click()
await page.locator('button.deck-card').first().waitFor({ state: 'visible', timeout: 8000 }).catch(() => fail('baralho não abriu ao tocar no dia'))
if (await map.count()) fail('mapa deveria sair de cena com o baralho aberto')
if (await page.locator('.home-back-map, [data-journey-back]').count()) fail('botão voltar ao mapa ainda aparece')
await page.locator('nav.mobile-tabbar a', { hasText: 'Mapa' }).click()
await map.waitFor({ timeout: 4000 }).catch(() => fail('aba Mapa não voltou ao mapa'))

// Tocar na aba Mapa (com o baralho aberto, e vindo de outra aba) sempre mostra o mapa
await page.locator('[data-journey-node="current"]').scrollIntoViewIfNeeded()
await page.locator('[data-journey-node="current"]').click()
await page.locator('button.deck-card').first().waitFor({ state: 'visible', timeout: 5000 })
await page.locator('nav.mobile-tabbar a', { hasText: 'Mapa' }).click()
await map.waitFor({ timeout: 4000 }).catch(() => fail('aba Mapa com o baralho aberto não voltou ao mapa'))
await page.locator('[data-journey-node="current"]').scrollIntoViewIfNeeded()
await page.locator('[data-journey-node="current"]').click()
await page.locator('button.deck-card').first().waitFor({ state: 'visible', timeout: 5000 })
await page.locator('nav.mobile-tabbar a', { hasText: 'Treino' }).click()
await page.waitForURL(/\/treino\/?$/)
await page.locator('nav.mobile-tabbar a', { hasText: 'Mapa' }).click()
await map.waitFor({ timeout: 4000 }).catch(() => fail('voltar de outra aba não mostrou o mapa'))

await browser.close()
console.log('OK')

