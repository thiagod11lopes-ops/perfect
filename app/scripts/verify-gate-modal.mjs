// Dia 8: modal de portão mostra o motivo (moedas ou essencial: treino/dieta/sono).
import { chromium } from 'playwright'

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
await page.getByRole('button', { name: 'Começar inscrição' }).click()
await page.fill('#profile-name', 'Maria Teste')
await page.fill('#profile-weight', '70')
await page.getByRole('button', { name: 'Continuar para as regras' }).click()
await page.locator('input[type="checkbox"]').check()
await page.getByRole('button', { name: 'Continuar para a rotina' }).click()
await page.getByRole('button', { name: 'Concluir e entrar' }).click()
await page.getByText('Dia de preparação').waitFor()

async function dayEight(coins) {
  await page.evaluate((c) => {
    const key = 'zero-ao-topo-mvp-v1'
    const s = JSON.parse(localStorage.getItem(key))
    s.coins = c
    localStorage.setItem(key, JSON.stringify(s))
  }, coins)
  // Dia 1 = amanhã (d+1); Dia 8 = d+8
  await page.clock.setFixedTime(at(8, 10, 0))
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  return (await page.locator('body').innerText()).toLowerCase()
}

const low = await dayEight(1000)
if (!low.includes('mínimo de moedas')) fail('com 1000 moedas deveria reprovar por moedas')

const rich = await dayEight(5000)
if (!/essencial da semana/.test(rich) || !/treinos/.test(rich))
  fail('com moedas altas e sem treinos deveria reprovar por treinos: ' + rich.slice(0, 300))

await browser.close()
console.log('OK')
