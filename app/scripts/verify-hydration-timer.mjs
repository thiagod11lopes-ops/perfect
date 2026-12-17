// Aba Hidratação: mostra a hora da próxima água com cronômetro regressivo.
import { chromium } from 'playwright'
import { fillSignupAndAccept } from './_onboard.mjs'

const base = process.env.PERFECT_URL || 'http://localhost:5173'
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
await page.locator('nav.mobile-tabbar a', { hasText: 'Hidratação' }).click()
const box = page.locator('[data-hydration-next]')
await box.waitFor({ timeout: 8000 })
const mode = await box.getAttribute('data-hydration-next')
if (mode === 'none') fail('sem próxima hidratação no dia 1 às 06:01')
const timer = page.locator('[data-hydration-countdown]')
await timer.waitFor({ timeout: 4000 })
const a = await timer.innerText()
if (!/^(\d+:)?\d{2}:\d{2}$/.test(a)) fail(`formato do cronômetro inválido: ${a}`)
await page.clock.setFixedTime(new Date(at(1, 6, 1).getTime() + 5000))
await page.clock.runFor(1500)
const b = await timer.innerText()
if (a === b) fail(`cronômetro não andou (${a})`)
if (!/(às|até) \d{2}:\d{2}/.test(await box.innerText())) fail('sem horário da próxima água')

await browser.close()
console.log('OK: verify-hydration-timer')
