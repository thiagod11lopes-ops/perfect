/**
 * Demo visual: dispara celebração de moedas e deixa a janela aberta.
 */
import { chromium } from 'playwright'

const BASE = process.env.PERFECT_URL || 'http://127.0.0.1:5173'
const STORAGE_KEY = 'zero-ao-topo-mvp-v1'

async function main() {
  const browser = await chromium.launch({
    headless: false,
    args: ['--window-position=60,30', '--window-size=460,920'],
  })
  const context = await browser.newContext({ viewport: { width: 390, height: 780 } })

  await context.addInitScript((key) => {
    const today = new Date().toISOString().slice(0, 10)
    localStorage.setItem(
      key,
      JSON.stringify({
        onboardingComplete: true,
        acceptedRules: true,
        startDate: today,
        profile: {
          name: 'Demo Raspadinha',
          nickname: 'DemoRasp',
          birthDate: '1990-01-15',
          age: '36',
          sex: 'M',
          weight: '80',
          height: '178',
          goalKg: '75',
          health: 'Nenhum',
          meds: 'Não',
          allergies: 'Nenhuma',
        },
        coins: 120,
        coinEconomyVersion: 2,
        dayQueues: {},
        daily: {},
        shopping: {},
        workoutLoads: {},
        progressCycles: [],
        prizes: [],
        consents: {
          version: '1',
          aiPhotos: true,
          acceptedAt: new Date().toISOString(),
        },
        devMode: false,
      }),
    )
  }, STORAGE_KEY)

  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })

  await page.goto(`${BASE}/celular?demoCeleb=1`, { waitUntil: 'networkidle', timeout: 60000 })
  await page.waitForTimeout(2500)

  if (page.url().includes('onboarding')) {
    await page.evaluate((key) => {
      const cur = JSON.parse(localStorage.getItem(key) || '{}')
      cur.onboardingComplete = true
      cur.acceptedRules = true
      localStorage.setItem(key, JSON.stringify(cur))
    }, STORAGE_KEY)
    await page.goto(`${BASE}/celular?demoCeleb=1`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(2000)
  }

  await page.waitForFunction(() => typeof window.__PERFECT_FORCE_COIN_CELEB === 'function', null, {
    timeout: 15000,
  })

  const before = await page.evaluate(() => ({
    path: location.pathname,
    chip: !!document.querySelector('[data-coin-chip]'),
    celebBefore: !!document.querySelector('.coin-celeb'),
  }))
  console.log('before', before)

  await page.evaluate(() => {
    window.__PERFECT_FORCE_COIN_CELEB(40)
  })

  // state=attached: não exige "visible" do Playwright (opacity/animações)
  try {
    await page.waitForSelector('.coin-celeb', { state: 'attached', timeout: 8000 })
  } catch {
    const diag = await page.evaluate(() => ({
      bodyHasCeleb: !!document.body.querySelector('.coin-celeb'),
      allCeleb: document.querySelectorAll('.coin-celeb').length,
      htmlSnippet: document.body.innerHTML.slice(0, 500),
    }))
    console.error('diag after force', diag, 'errors', errors)
    await page.screenshot({ path: 'scripts/demo-coin-celeb-fail.png' })
    console.log('Janela fica 8s para inspeção…')
    await page.waitForTimeout(8000)
    await browser.close()
    process.exitCode = 1
    return
  }

  await page.waitForTimeout(600)
  const mid = await page.evaluate(() => {
    const el = document.querySelector('.coin-celeb')
    const card = document.querySelector('.coin-celeb-card')
    const amount = document.querySelector('.coin-celeb-amount')
    const s = el ? getComputedStyle(el) : null
    const r = el?.getBoundingClientRect()
    const cr = card?.getBoundingClientRect()
    return {
      amountText: amount?.textContent?.trim() ?? null,
      opacity: s?.opacity,
      visibility: s?.visibility,
      zIndex: s?.zIndex,
      w: r?.width ?? 0,
      h: r?.height ?? 0,
      cardW: cr?.width ?? 0,
      cardH: cr?.height ?? 0,
      parent: el?.parentElement?.tagName,
      errors: [],
    }
  })
  mid.errors = errors
  console.log('mid', mid)
  await page.screenshot({ path: 'scripts/demo-coin-celeb-mid.png' })

  console.log('>>> Olhe a janela do Chromium — animação rodando (~7s)')
  await page.waitForTimeout(7000)

  await page.screenshot({ path: 'scripts/demo-coin-celeb-end.png' })
  const end = await page.evaluate(() => ({
    still: !!document.querySelector('.coin-celeb'),
    chip: document.querySelector('[data-coin-chip]')?.textContent?.replace(/\s+/g, ' ').trim(),
  }))
  console.log('end', end)

  const ok = mid.w > 100 && mid.h > 100 && mid.cardW > 40 && (mid.amountText || '').includes('40')
  console.log(ok ? 'PASS' : 'FAIL')
  await page.waitForTimeout(1500)
  await browser.close()
  process.exitCode = ok ? 0 : 1
}

main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
