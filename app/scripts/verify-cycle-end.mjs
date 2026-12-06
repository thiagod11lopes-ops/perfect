// Item 1: portões vencidos e fim do ciclo na primeira abertura depois do dia 28.
// Executar: npx tsx scripts/verify-cycle-end.mjs   (com o dev server em :5173)
import { chromium } from 'playwright'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const load = (rel) => import(pathToFileURL(join(root, rel)).href)
const { getTodayChallenges } = await load('src/data/dailyChallenges.ts')
const { getWorkoutLetterForDate } = await load('src/data/workouts.ts')

const base = process.env.PERFECT_URL || 'http://localhost:5173'
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
const fail = (m) => {
  console.error('FALHOU:', m)
  process.exit(1)
}
const t0 = new Date()
const at = (d, h, m) => new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + d, h, m, 0)
const iso = (d) => {
  const x = at(d, 0, 0)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}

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

async function openAt(day, patch) {
  if (patch) {
    await page.evaluate(patch.fn, patch.arg)
  }
  await page.clock.setFixedTime(at(day, 10, 0))
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  return (await page.locator('body').innerText()).replace(/\s+/g, ' ')
}
const setCoins = {
  fn: (c) => {
    const k = 'zero-ao-topo-mvp-v1'
    const s = JSON.parse(localStorage.getItem(k))
    s.coins = c
    localStorage.setItem(k, JSON.stringify(s))
  },
}

// 1) Pulou o dia 8 (abre só no dia 9, 0 moedas) → portão aparece.
let text = await openAt(9, { ...setCoins, arg: 0 })
if (!/mínimo de moedas/i.test(text)) fail('dia 9 sem moedas deveria mostrar o portão da semana 1')

// 2) Nunca abriu no dia 28: dia 40, 0 moedas → "Meta não alcançada" e recomeço amanhã.
text = await openAt(40, { ...setCoins, arg: 0 })
if (!/Meta não alcançada/i.test(text)) fail('dia 40 deveria mostrar o resultado final (falha)')
await page.getByRole('button', { name: /Recomeçar do dia 1/i }).click()
await page.waitForTimeout(900)
text = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
if (!/Dia de preparação/i.test(text)) fail('após recomeçar deveria voltar ao dia de preparação')
const newStart = await page.evaluate(() => JSON.parse(localStorage.getItem('zero-ao-topo-mvp-v1')).startDate)
// "hoje" no relógio fixo do dia 40 → recomeço amanhã (dia 41)
if (newStart !== iso(41)) fail(`novo ciclo deveria começar amanhã (${iso(41)}), veio ${newStart}`)

// 3) Sucesso: todas as cartas essenciais concluídas + 15.000 moedas, abrindo só no dia 30.
const startKey = iso(1)
const synthetic = {}
for (let i = 0; i < 28; i++) {
  const date = new Date(at(1, 0, 0).getFullYear(), at(1, 0, 0).getMonth(), at(1, 0, 0).getDate() + i)
  const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const week = Math.min(4, Math.floor(i / 7) + 1)
  const isRest = getWorkoutLetterForDate(date) === null
  synthetic[key] = {
    dateKey: key,
    cards: getTodayChallenges(week, date.getDay(), isRest).map((c) => ({
      challengeId: c.id,
      title: c.title,
      description: c.description,
      proofHint: c.proofHint,
      band: c.band,
      kind: c.kind,
      coins: c.coins,
      coinsAwarded: c.coins,
      status: 'completed',
      unlockMinutes: c.unlockMinutes,
      windowStartMinutes: c.windowStartMinutes,
      windowEndMinutes: c.windowEndMinutes,
      windowKind: c.windowKind,
      durationMin: c.durationMin,
      proofMode: c.proofMode ?? 'photo',
    })),
  }
}
await page.evaluate(
  ({ start, queues }) => {
    const k = 'zero-ao-topo-mvp-v1'
    const s = JSON.parse(localStorage.getItem(k))
    s.startDate = start
    s.coins = 15000
    s.dayQueues = queues
    s.challengeFinalePending = null
    localStorage.setItem(k, JSON.stringify(s))
  },
  { start: startKey, queues: synthetic },
)
await page.clock.setFixedTime(at(30, 10, 0))
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1500)
text = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
if (!/12\.000\+ moedas/i.test(text)) fail('dia 30 com essencial e 15.000 moedas deveria mostrar o sucesso: ' + text.slice(0, 250))

await browser.close()
console.log('OK')
