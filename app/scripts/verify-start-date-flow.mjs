// Verifica no dev server (relógio simulado): escolha do dia de início e tela "Desafio agendado".
import { chromium } from 'playwright'

const base = process.env.PERFECT_URL || 'http://localhost:5173'
const KEY = 'zero-ao-topo-mvp-v1'
const browser = await chromium.launch()
const fail = (m) => {
  console.error('FALHOU:', m)
  process.exit(1)
}
const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const t0 = new Date()
const at = (dayOffset, h, m) => new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + dayOffset, h, m, 0)

async function signup(page, start) {
  await page.clock.install({ time: start })
  await page.goto(`${base}/onboarding`, { waitUntil: 'domcontentloaded' })
  await page.evaluate((k) => localStorage.clear(), KEY)
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Começar inscrição' }).click()
  await page.fill('#profile-name', 'Maria Teste')
  await page.fill('#profile-weight', '70')
  await page.getByRole('button', { name: 'Continuar para as regras' }).click()
  await page.locator('input[type="checkbox"]').check()
  await page.getByRole('button', { name: 'Continuar para a rotina' }).click()
  await page.getByText('7/7 dias prontos').waitFor()
}
const saved = (page) =>
  page.evaluate((k) => {
    const s = JSON.parse(localStorage.getItem(k))
    return { startDate: s.startDate, queues: Object.keys(s.dayQueues).length }
  }, KEY)

// --- Cenário A: cadastro às 15:00 → sugestão = amanhã
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  await signup(page, at(0, 15, 0))
  const selected = await page.locator('#start-date').inputValue()
  if (selected !== iso(at(1, 0, 0))) fail(`sugestão às 15h deveria ser amanhã, veio ${selected}`)
  await page.selectOption('#start-date', iso(at(0, 0, 0)))
  if ((await page.getByText(/contam como perdidas/).count()) === 0) fail('sem aviso ao escolher hoje às 15h')
  await page.selectOption('#start-date', iso(at(2, 0, 0)))
  if ((await page.getByText(/Dia 1 em/).count()) === 0) fail('sem texto de início futuro')
  await page.selectOption('#start-date', iso(at(1, 0, 0)))
  await page.getByRole('button', { name: 'Concluir e entrar' }).click()
  await page.getByText('Desafio agendado').waitFor({ timeout: 5000 }).catch(() => fail('tela agendado não apareceu'))
  const body = await page.locator('body').innerText()
  if (/cartas? perdidas?/i.test(body)) fail('mostrou cartas perdidas antes do início')
  const s = await saved(page)
  if (s.startDate !== iso(at(1, 0, 0)) || s.queues !== 0) fail(`estado inesperado ${JSON.stringify(s)}`)

  // Dia seguinte, 06:01: desafio começou, nada perdido ainda
  await page.clock.setFixedTime(at(1, 6, 1))
  await page.clock.runFor(3000)
  await page.waitForFunction(() => /dia 1\/28/i.test(document.body.innerText), null, { timeout: 8000 }).catch(() => fail('Dia 1/28 não apareceu no dia de início'))
  const day1 = await page.locator('body').innerText()
  if (!/0%\s*·\s*0 cartas perdidas/i.test(day1)) fail('dia 1 às 06:01 deveria ter 0 cartas perdidas')

  // Mudar início depois que começou não é permitido pelo reducer (há baralho)
  await ctx.close()
}

// --- Cenário B: cadastro às 05:00 → sugestão = hoje
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  await signup(page, at(0, 5, 0))
  const selected = await page.locator('#start-date').inputValue()
  if (selected !== iso(at(0, 0, 0))) fail(`sugestão às 05h deveria ser hoje, veio ${selected}`)
  await ctx.close()
}

// --- Cenário C: agendado → trocar para hoje pela tela de Hoje
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  await signup(page, at(0, 15, 0))
  await page.getByRole('button', { name: 'Concluir e entrar' }).click()
  await page.getByText('Desafio agendado').waitFor()
  await page.selectOption('#start-date-home', iso(at(0, 0, 0)))
  await page.waitForFunction(() => /dia 1\/28/i.test(document.body.innerText), null, { timeout: 8000 }).catch(() => fail('trocar para hoje não iniciou o desafio'))
  const s = await saved(page)
  if (s.startDate !== iso(at(0, 0, 0))) fail(`startDate após trocar: ${s.startDate}`)
  await ctx.close()
}

await browser.close()
console.log('OK')
