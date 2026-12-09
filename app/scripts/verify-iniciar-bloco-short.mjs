/** Force awaiting block 2 UI via React fiber (no real timers). */
import { chromium } from 'playwright'

const BASE = 'http://127.0.0.1:5174/celular'
const STORAGE_KEY = 'zero-ao-topo-mvp-v1'

function seedState() {
  const startDate = new Date().toISOString().slice(0, 10)
  return {
    onboardingComplete: true,
    acceptedRules: true,
    startDate,
    profile: {
      name: 'Test',
      birthDate: '1990-01-01',
      age: '35',
      sex: 'F',
      weight: '70',
      height: '170',
      goalKg: '5',
      health: '',
      meds: '',
      allergies: '',
    },
    routine: { 0: {}, 1: {}, 2: {}, 3: {}, 4: {}, 5: {}, 6: {} },
    weightFinal: '',
    coins: 500,
    coinEconomyVersion: 3,
    devMode: true,
    devDay: 1,
    devTime: '09:00:00',
    devClockAnchoredAt: Date.now(),
    devClockPaused: false,
    devGameCardReplayEpoch: 0,
    devNeonophisGridW: 12,
    devNeonophisGridH: 20,
    devNeonophisCellPx: 16,
    dayQueues: {},
    starCardsRevealed: {},
    devDayQueueSealed: {},
    daily: {},
    shopping: {},
    progressCycles: [],
    workoutLoads: {},
    pendingWeek1RestartAfterDateKey: null,
  }
}

const patchWorkoutState = async () => {
  const raf2 = () =>
    new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  const anchor = document.querySelector('.stack.workout-blocks')
  if (!anchor) return { ok: false, reason: 'no workout blocks' }

  const fiberKey = Object.keys(anchor).find((k) => k.startsWith('__reactFiber'))
  if (!fiberKey) return { ok: false, reason: 'no fiber key' }

  let fiber = anchor[fiberKey]
  while (fiber && (fiber.type?.name ?? fiber.elementType?.name) !== 'Workout') {
    fiber = fiber.return
  }
  if (!fiber) return { ok: false, reason: 'Workout fiber not found' }

  let hook = fiber.memoizedState
  const arrayHooks = []
  const nullableNumberHooks = []
  let hookIndex = 0
  while (hook) {
    const val = hook.memoizedState
    if (hook.queue?.dispatch) {
      if (Array.isArray(val)) arrayHooks.push(hook)
      if (val === null || typeof val === 'number') nullableNumberHooks.push(hook)
    }
    hook = hook.next
    hookIndex += 1
  }

  const firstBlock = document.querySelector('.block-card')
  let matchedIndex = -1
  for (let i = 0; i < arrayHooks.length; i++) {
    arrayHooks[i].queue.dispatch([0])
    await raf2()
    if (firstBlock?.classList.contains('is-done')) {
      matchedIndex = i
      break
    }
    arrayHooks[i].queue.dispatch([])
    await raf2()
  }
  if (matchedIndex < 0) {
    return { ok: false, reason: 'completedBlocks hook missing', hookIndex, arrayHooks: arrayHooks.length }
  }

  for (const h of nullableNumberHooks) {
    h.queue.dispatch(1)
    await raf2()
    if (document.querySelector('.block-iniciar-bloco-btn')) break
    h.queue.dispatch(null)
    await raf2()
  }

  return { ok: true, hookCount: hookIndex, arrayHookIndex: matchedIndex }
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const context = await browser.newContext()
  const seeded = JSON.stringify(seedState())
  await context.addInitScript(
    ({ key, value }) => {
      localStorage.setItem(key, value)
    },
    { key: STORAGE_KEY, value: seeded },
  )
  const page = await context.newPage()
  await page.goto(`${BASE}/treino`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.stack.workout-blocks', { timeout: 15000 })

  const patch = await page.evaluate(patchWorkoutState)
  await page.waitForTimeout(300)

  const btn = page.locator('.block-card').nth(1).getByRole('button', { name: 'Iniciar Bloco' })
  const visible = await btn.isVisible().catch(() => false)
  const text = visible ? (await btn.textContent())?.trim() : null
  const awaiting = await page.locator('.block-card.is-awaiting-block-start').count()

  console.log(
    JSON.stringify({
      patch,
      buttonVisibleOnBlock2: visible && text === 'Iniciar Bloco',
      text,
      awaitingCards: awaiting,
      url: page.url(),
    }),
  )

  await browser.close()
}

main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})