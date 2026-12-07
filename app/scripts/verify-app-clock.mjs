// Relógio digital abaixo das moedas = mesmo horário das cartas (aparelho/servidor ou admin).
import { chromium } from 'playwright'
import { fillSignupAndAccept } from './_onboard.mjs'

const base = process.env.PERFECT_URL || 'http://localhost:5173'
const results = []
const check = (name, ok, extra = '') => {
  results.push(ok)
  console.log(`${ok ? 'OK  ' : 'FALHA'} ${name}${extra ? ` — ${extra}` : ''}`)
}

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })

await page.clock.install({ time: new Date(2026, 5, 15, 9, 41, 0) })
await page.goto(`${base}/onboarding`, { waitUntil: 'domcontentloaded' })
await page.evaluate(() => localStorage.clear())
await page.reload({ waitUntil: 'networkidle' })
await fillSignupAndAccept(page, 'Maria Relogio', '70')
await page.getByRole('button', { name: 'Continuar para a rotina' }).click()
await page.getByRole('button', { name: 'Concluir e entrar' }).click()
await page.getByText('Dia de preparação').waitFor()

const clock = page.locator('[data-app-clock]').first()
await clock.waitFor()
check('relógio digital aparece abaixo das moedas', (await page.locator('[data-coins-clock] [data-app-clock]').count()) >= 1)
check('formato HH:MM', /^\d{2}:\d{2}$/.test(await clock.innerText()), await clock.innerText())
check('mostra 09:41 (relógio do aparelho/app)', (await clock.innerText()) === '09:41', await clock.innerText())

await page.clock.setFixedTime(new Date(2026, 5, 15, 9, 42, 0))
await page.clock.runFor(1200)
await page.waitForTimeout(300)
check('avança com o minuto do aparelho', (await clock.innerText()) === '09:42', await clock.innerText())

await page.locator('nav.mobile-tabbar a', { hasText: 'Dieta' }).click()
await page.waitForURL(/\/dieta/)
check('relógio também na tela Dieta', (await page.locator('[data-app-clock]').count()) >= 1)
check('Dieta mantém o mesmo horário', (await page.locator('[data-app-clock]').first().innerText()) === '09:42')

await browser.close()
const fail = results.filter((x) => !x).length
console.log(`\n${results.length - fail}/${results.length} verificações ok`)
process.exit(fail ? 1 : 0)
