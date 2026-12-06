// Item 4: tela de resgate do prêmio (código, Instagram, persistência entre ciclos).
// Executar: npx tsx scripts/verify-prize.mjs   (com o dev server em :5173)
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
const results = []
const check = (name, ok, extra = '') => {
  results.push(ok)
  console.log(`${ok ? 'OK  ' : 'FALHA'} ${name}${extra ? ` — ${extra}` : ''}`)
}
const readState = () => page.evaluate(() => JSON.parse(localStorage.getItem('zero-ao-topo-mvp-v1')))

await page.clock.setFixedTime(at(30, 10, 0))
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1500)
let text = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
check('celebração de sucesso aparece', /12\.000\+ moedas/i.test(text))
check('botão "Resgatar meu prêmio" visível', (await page.locator('[data-action="redeem-prize"]').count()) === 1)
let s = await readState()
check('um prêmio registrado com código ZT-XXXX-XXXX', s.prizes?.length === 1 && /^ZT-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(s.prizes[0].code), JSON.stringify(s.prizes))
const code = s.prizes[0].code

// Reabrir antes de resgatar não duplica o prêmio
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(1500)
s = await readState()
check('reabrir não duplica o prêmio', s.prizes.length === 1 && s.prizes[0].code === code, String(s.prizes.length))

await page.locator('[data-action="redeem-prize"]').click()
await page.waitForTimeout(1000)
check('navega para /premio', new URL(page.url()).pathname.endsWith('/premio'), page.url())
text = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
check('mostra o código do prêmio', text.includes(code))
const href = await page.locator('a', { hasText: 'Abrir Instagram' }).getAttribute('href')
check('link do Instagram do coach', href === 'https://instagram.com/drcristianosantos', href)
check('sem botão de contato enquanto não configurado', (await page.getByText('Falar com a equipe').count()) === 0)
s = await readState()
check('ciclo reiniciado (0 moedas) e prêmio preservado', s.coins === 0 && s.prizes.length === 1, `coins=${s.coins}`)

await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(800)
text = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
check('prêmio continua depois de recarregar', text.includes(code))

await page.getByRole('button', { name: 'Já resgatei' }).click()
await page.waitForTimeout(500)
text = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
s = await readState()
check('marcar como resgatado', /resgatado/i.test(text) && !!s.prizes[0].redeemedAt)

await browser.close()
const failed = results.filter((x) => !x).length
console.log(`\n${results.length - failed}/${results.length} verificações ok`)
process.exit(failed ? 1 : 0)
