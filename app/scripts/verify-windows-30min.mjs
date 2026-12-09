// Item 8: janelas padronizadas em 30 min; água agrupada (600 ml).
// Executar: npx tsx scripts/verify-windows-30min.mjs
import { pathToFileURL, fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const load = (rel) => import(pathToFileURL(join(root, rel)).href)
const { buildDayChallenges } = await load('src/data/dailyChallenges.ts')
const { exampleWeeklyRoutine, MEAL_WATER_TOLERANCE_MIN, POINT_TOLERANCE_MIN } = await load('src/data/routine.ts')
const { waterCardCountForWeight, dailyWaterGoalMl, trimWaterChallenges, WATER_CARD_ML } = await load(
  'src/data/waterMission.ts',
)
const { getWorkoutLetterForDate } = await load('src/data/workouts.ts')

let ok = 0
let bad = 0
const check = (cond, msg) => {
  if (cond) ok++
  else {
    bad++
    console.error('FALHOU:', msg)
  }
}
const span = (c) => (c.windowEndMinutes - c.windowStartMinutes + 1440) % 1440

check(MEAL_WATER_TOLERANCE_MIN === 30 && POINT_TOLERANCE_MIN === 30, 'constantes 30/30')

const routine = exampleWeeklyRoutine()
let tolerantMeals = 0
let tolerantWater = 0
let tolerantPoints = 0
for (const weight of ['55', '70', '95', '130']) {
  for (let i = 0; i < 28; i++) {
    const d = new Date(2026, 11, 7 + i)
    const week = Math.min(4, Math.floor(i / 7) + 1)
    const letter = getWorkoutLetterForDate(d)
    const deck = buildDayChallenges(week, d.getDay(), letter === null, letter, routine[d.getDay()], weight)

    for (const c of deck) {
      if (c.windowKind !== 'tolerance') continue
      if (c.kind === 'dieta') {
        tolerantMeals++
        check(span(c) === 30, `refeição ${c.id} deveria ter 30 min (tem ${span(c)})`)
      } else if (c.kind === 'agua') {
        tolerantWater++
        check(span(c) === 30, `água ${c.id} deveria ter 30 min (tem ${span(c)})`)
      }
    }
    for (const c of deck.filter((x) => /-(acorde|sono)$/.test(x.id))) {
      tolerantPoints++
      check(span(c) === 30, `${c.id} deve ter 30 min (tem ${span(c)})`)
    }

    const water = deck.filter((c) => c.kind === 'agua')
    const goal = dailyWaterGoalMl(Number(weight))
    const total = water.reduce((s, c) => s + (c.waterMl ?? 0), 0)
    check(total >= goal && total < goal + 300 + 1, `${weight} kg dia ${i + 1}: soma ${total} ml vs meta ${goal}`)
    check(water.length === waterCardCountForWeight(Number(weight)), `${weight} kg: nº de cartas de água`)
    check(
      water.every((c, idx) => c.waterMl === WATER_CARD_ML || (idx === water.length - 1 && c.waterMl === 300)),
      `${weight} kg: só a última carta pode ter 300 ml`,
    )
    // cartas de água agrupadas: bem menos do que os 9 copos de antes
    if (weight === '70') check(water.length === 5, `70 kg deve ter 5 cartas de água (tem ${water.length})`)
  }
}
check(
  tolerantMeals > 0 && tolerantWater > 0 && tolerantPoints > 0,
  'houve refeições, água e acordar/sono com janela de 30 min no teste',
)

// distribuição: as cartas escolhidas devem cobrir manhã e noite, não só o começo do dia
const deck70 = buildDayChallenges(1, 1, false, 'A', routine[1], '70')
const w70 = deck70.filter((c) => c.kind === 'agua')
const first = w70[0].windowStartMinutes
const last = w70[w70.length - 1].windowStartMinutes
check(last - first >= 8 * 60, `água espalhada ao longo do dia (${first}→${last})`)

// trimWaterChallenges: espalhado e estável
const fake = Array.from({ length: 9 }, (_, i) => ({ kind: 'agua', i }))
const kept = trimWaterChallenges(fake, 5).map((c) => c.i)
check(JSON.stringify(kept) === JSON.stringify([0, 2, 4, 6, 8]), `trim espalhado: ${kept}`)
check(trimWaterChallenges(fake, 20).length === 9, 'trim não passa do total')
check(trimWaterChallenges(fake, 1).length === 1, 'trim mínimo = 1')

console.log(`${ok} verificações ok, ${bad} falhas`)
process.exit(bad ? 1 : 0)
