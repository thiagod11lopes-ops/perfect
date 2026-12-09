/** Bloco 1 com Pular → celebração → transição com Pular → "Iniciar Bloco". */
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

async function clickIfVisible(locator) {
  if (await locator.isVisible({ timeout: 120 }).catch(() => false)) {
    await locator.click()
    return true
  }
  return false
}

async function drive(page) {
  await page.getByRole('button', { name: 'Iniciar Treino' }).click()

  for (let step = 0; step < 120; step++) {
  const iniciarBloco = page.locator('.block-iniciar-bloco-btn')
    if (await iniciarBloco.isVisible({ timeout: 250 }).catch(() => false)) {
      return { ok: true, step }
    }

    await clickIfVisible(page.locator('.rest-timer-skip-btn'))
    await clickIfVisible(page.getByRole('button', { name: 'Iniciar Exercício' }))
    await clickIfVisible(page.getByRole('button', { name: 'INICIAR', exact: true }))
    await clickIfVisible(page.getByRole('button', { name: 'OK' }))
    await clickIfVisible(page.locator('.rest-timer-play').first())

    const celeb = page.locator('.coin-celeb')
    if (await celeb.isVisible({ timeout: 80 }).catch(() => false)) {
      await celeb.waitFor({ state: 'hidden', timeout: 8000 }).catch(() => {})
      await page.waitForTimeout(150)
    }
  }

  return { ok: false, step: 120 }
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const context = await browser.newContext()
  await context.addInitScript(
    ({ key, value }) => localStorage.setItem(key, value),
    { key: STORAGE_KEY, value: JSON.stringify(seedState()) },
  )
  const page = await context.newPage()
  page.setDefaultTimeout(20000)
  await page.goto(`${BASE}/treino`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.workout-start-btn')

  const flow = await drive(page)

  const block1Done = await page
    .locator('.block-card')
    .first()
    .evaluate((el) => el.classList.contains('is-done'))
  const btn = page.locator('.block-card').nth(1).getByRole('button', { name: 'Iniciar Bloco' })
  const visible = await btn.isVisible().catch(() => false)

  console.log(
    JSON.stringify(
      {
        flow,
        block1Done,
        iniciarBlocoVisible: visible,
        iniciarBlocoText: visible ? (await btn.textContent())?.trim() : null,
        url: page.url(),
      },
      null,
      2,
    ),
  )

  await browser.close()
  process.exitCode = visible && block1Done ? 0 : 1
}

main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})