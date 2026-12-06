// Sonda de auditoria: o que acontece se o usuário pula o dia do portão ou volta depois do dia 28.
import { chromium } from 'playwright'

const base = process.env.PERFECT_URL || 'http://localhost:5173'
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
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

async function visit(label, dayOffset) {
  await page.clock.setFixedTime(at(dayOffset, 10, 0))
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
  const modal = /mínimo de moedas|essencial da semana|Meta não alcançada|Fim da semana|Fim do desafio/i.test(text)
  const dia = /Dia (\d+)\/28/i.exec(text)?.[0] ?? '(sem "Dia N/28")'
  console.log(`${label}: ${dia} | modal de portão: ${modal ? 'SIM' : 'não'} | semana travada: ${/Faltam [\d.]+ moedas para liberar/i.test(text) ? 'sim' : 'não'}`)
  return text
}

// Dia 1 = amanhã (offset 1). Dia 8 = offset 8.
await visit('Dia 7 (offset 7)', 7)
await visit('Dia 9 — pulou o dia 8 com 0 moedas', 9)
await visit('Dia 15 — pulou 8..14', 15)
await visit('Dia 28', 28)
const t29 = await visit('Dia 29 com 0 moedas', 29)
const t40 = await visit('Dia 40 (bem depois do fim)', 40)
console.log('Trecho dia 40:', t40.slice(0, 200))
await browser.close()
