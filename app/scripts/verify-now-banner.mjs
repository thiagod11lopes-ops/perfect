// Verifica a "carta do momento" no topo de Hoje (relógio simulado, dev server).
import { chromium } from 'playwright'

const base = process.env.PERFECT_URL || 'http://localhost:5173'
const SHOTS = process.env.SHOTS === '1'
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
const page = await ctx.newPage()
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
await page.getByRole('button', { name: 'Começar inscrição' }).click()
await page.fill('#profile-name', 'Maria Teste')
await page.fill('#profile-weight', '70')
await page.getByRole('button', { name: 'Continuar para as regras' }).click()
await page.locator('input[type="checkbox"]').check()
await page.getByRole('button', { name: 'Continuar para a rotina' }).click()
await page.getByRole('button', { name: 'Concluir e entrar' }).click()
await page.getByText('Dia de preparação').waitFor()

async function goto(date) {
  await page.clock.setFixedTime(date)
  await page.clock.runFor(3000)
  await page.waitForTimeout(400)
}
const banner = () => page.locator('.now-cards')

// Dia 1, 05:30: nenhuma aberta → próxima carta
await goto(at(1, 5, 30))
await banner().waitFor({ timeout: 8000 }).catch(() => fail('banner não apareceu às 05:30'))
const early = await banner().innerText()
if (!/nenhuma carta aberta/i.test(early) || !/próxima/i.test(early)) fail(`05:30 deveria mostrar próxima carta: ${early}`)

// 06:02: check-in e água abertos
await goto(at(1, 6, 2))
await page.waitForFunction(() => /abertas agora|faça agora/i.test(document.querySelector('.now-cards')?.innerText || ''), null, { timeout: 8000 }).catch(() => fail('sem cartas abertas às 06:02'))
const live = await banner().innerText()
if (!/Check-in da manhã/i.test(live)) fail(`check-in ausente às 06:02: ${live}`)
if (!/restam\s*\d\d:\d\d/.test(live)) fail('sem contagem regressiva')
if (SHOTS) await page.screenshot({ path: '.tmp-now-0602.png' })

// A carta aparece no topo, acima da grade
const bannerTop = await banner().evaluate((el) => el.getBoundingClientRect().top)
const gridTop = await page.locator('.deck-grid').first().evaluate((el) => el.getBoundingClientRect().top)
if (!(bannerTop < gridTop)) fail('banner não está acima da grade de cartas')

// "Fazer agora" abre a carta (modal com confirmação "Acordado")
await banner().getByRole('button', { name: 'Fazer agora' }).first().click()
await page.getByText('Acordado').first().waitFor({ timeout: 5000 }).catch(() => fail('modal da carta não abriu'))
await page.getByRole('button', { name: /Acordado/ }).first().click()
await page.waitForTimeout(1500)
const afterConfirm = await page.evaluate(() => {
  const st = JSON.parse(localStorage.getItem('zero-ao-topo-mvp-v1'))
  const q = Object.values(st.dayQueues)[0]
  return q.cards.find((c) => c.challengeId.endsWith('-acorde'))?.status
})
if (afterConfirm !== 'completed') fail(`check-in deveria concluir, status=${afterConfirm}`)

// 06:40: a concluída não aparece mais no banner; 12:31: almoço aberto, perdidas ficam abaixo
await goto(at(1, 12, 31))
await page.waitForFunction(() => /almoço/i.test(document.querySelector('.now-cards')?.innerText || ''), null, { timeout: 8000 }).catch(() => fail('almoço ausente às 12:31'))
const noon = await banner().innerText()
if (/Check-in da manhã/i.test(noon)) fail('check-in concluído ainda aparece no banner')
if (SHOTS) await page.screenshot({ path: '.tmp-now-1231.png' })

await browser.close()
console.log('OK')
