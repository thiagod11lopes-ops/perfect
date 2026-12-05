// Verifica no navegador que concluir a carta de refeição marca a refeição no dia (Dieta/Progresso).
// Usa o dev server em PERFECT_URL ou http://localhost:5173.
import { chromium } from 'playwright'

const base = process.env.PERFECT_URL || 'http://localhost:5173'
const browser = await chromium.launch()
const page = await browser.newPage()
await page.goto(base, { waitUntil: 'domcontentloaded' })

const result = await page.evaluate(async () => {
  const { __initialStateForTests: init, __reducerForTests: reduce } = await import(
    '/src/store/AppContext.tsx'
  )
  const dateKey = '2026-12-01'
  const card = (challengeId, extra = {}) => ({
    challengeId,
    title: challengeId,
    description: '',
    proofHint: '',
    kind: 'dieta',
    band: 'dia',
    unlockHour: 8,
    unlockMinutes: 480,
    windowStartMinutes: 480,
    windowEndMinutes: 540,
    windowKind: 'interval',
    flexible: true,
    proofMode: 'photo',
    coins: 40,
    durationMin: 60,
    status: 'active',
    deadlineAt: null,
    coinsAwarded: 0,
    ...extra,
  })
  const state = {
    ...init,
    dayQueues: {
      [dateKey]: {
        dateKey,
        cards: [card('w1-cafe'), card('w1-almoco'), card('w1-treino', { kind: 'treino' })],
      },
    },
  }
  const finish = (s, challengeId) =>
    reduce(s, { type: 'FINISH_CARD_SUCCESS', dateKey, challengeId, aiMessage: 'ok', photoDataUrl: '' })

  const afterCafe = finish(state, 'w1-cafe')
  const afterAlmoco = finish(afterCafe, 'w1-almoco')
  const afterTreino = finish(afterAlmoco, 'w1-treino')
  return {
    initial: state.daily[dateKey] ?? null,
    afterCafe: afterCafe.daily[dateKey]?.meals ?? null,
    afterAlmoco: afterAlmoco.daily[dateKey]?.meals ?? null,
    treinoMealsKept: afterTreino.daily[dateKey]?.meals ?? null,
    treinoDone: afterTreino.daily[dateKey]?.workoutDone ?? null,
  }
})

await browser.close()
console.log(JSON.stringify(result, null, 2))

const ok =
  result.initial === null &&
  result.afterCafe?.cafe === true &&
  !result.afterCafe?.almoco &&
  result.afterAlmoco?.cafe === true &&
  result.afterAlmoco?.almoco === true &&
  result.treinoMealsKept?.almoco === true &&
  result.treinoDone === true
if (!ok) {
  console.error('FALHOU')
  process.exit(1)
}
console.log('OK')
