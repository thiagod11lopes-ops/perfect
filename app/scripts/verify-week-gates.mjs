/**
 * Portão da semana 1: perfis de usuário × regra (moedas + piso de treino/dieta/sono).
 * Executar: npx tsx scripts/verify-week-gates.mjs
 */
import { pathToFileURL, fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const load = (rel) => import(pathToFileURL(join(root, rel)).href)

const { getTodayChallenges } = await load('src/data/dailyChallenges.ts')
const { buildDailyStarChallenges } = await load('src/data/dayGames.ts')
const { getWorkoutLetterForDate } = await load('src/data/workouts.ts')
const { addDays, parseISODate, toISODate } = await load('src/utils/dates.ts')
const { weekEssentials, essentialKeyOf } = await load('src/data/weekEssentials.ts')
const { activeWeekGateFail } = await load('src/data/week1Fail.ts')

const startDate = '2026-12-07' // segunda
const week = 1
const WAKE_MIN = 6 * 60
const TREINO_START = 18 * 60

/** policy(card, dayIndex, key) → true se o perfil conclui a carta. */
function simulate(policy) {
  const dayQueues = {}
  let coins = 0
  for (let i = 0; i < 7; i++) {
    const date = addDays(parseISODate(startDate), i)
    const weekday = date.getDay()
    const isRest = getWorkoutLetterForDate(date) === null
    const routine = getTodayChallenges(week, weekday, isRest)
    const stars = buildDailyStarChallenges(week, weekday, {
      isRest,
      wakeMin: WAKE_MIN,
      treinoStartMin: isRest ? null : TREINO_START,
    })
    const cards = [...routine, ...stars].map((c) => {
      const key = essentialKeyOf(c)
      const done = policy(c, i, key)
      if (done) coins += c.coins
      return { challengeId: c.id, kind: c.kind, status: done ? 'completed' : 'expired', coins: c.coins }
    })
    dayQueues[toISODate(date)] = { dateKey: toISODate(date), cards }
  }
  const essentials = weekEssentials(dayQueues, startDate, week)
  const gate = activeWeekGateFail(8, coins, essentials)
  return { coins, gate: gate ? gate.reason : 'passa', essentials }
}

const isHabit = (c) => c.kind === 'habito' || c.kind === 'missao'
const profiles = [
  ['Perfeito', () => true, 'passa'],
  ['Só confirma acordar e dormir', (c) => /-(acorde|sono)$/.test(c.id), 'coins'],
  ['Só água, hábitos e missões (sem treino/dieta)', (c) => c.kind === 'agua' || isHabit(c), 'coins'],
  ['Come e dorme certo, nunca treina', (c) => c.kind !== 'treino', 'treino'],
  ['Treina e dorme, ignora dieta', (c) => c.kind !== 'dieta', 'dieta'],
  ['Treina e come, ignora o sono', (c) => !/-sono$/.test(c.id), 'sono'],
  ['Essencial perfeito, sem água', (c) => c.kind !== 'agua', 'passa'],
  [
    'Treino 5/6, sem água e sem missões',
    (c, i) => c.kind !== 'agua' && c.kind !== 'missao' && !(c.kind === 'treino' && i === 5),
    'passa',
  ],
  [
    'Metade de tudo',
    (c, i) => i % 2 === 0,
    'coins',
  ],
]

let failed = 0
for (const [name, policy, expected] of profiles) {
  const r = simulate(policy)
  const ok = r.gate === expected
  if (!ok) failed++
  const e = r.essentials
  console.log(
    `${ok ? 'OK  ' : 'FAIL'} ${name.padEnd(46)} moedas ${String(r.coins).padStart(5)} · treino ${e.treino.done}/${e.treino.required} dieta ${e.dieta.done}/${e.dieta.required} sono ${e.sono.done}/${e.sono.required} → ${r.gate}${ok ? '' : ` (esperado ${expected})`}`,
  )
}
if (failed) {
  console.error(`${failed} perfil(is) fora do esperado`)
  process.exit(1)
}
console.log('OK')
