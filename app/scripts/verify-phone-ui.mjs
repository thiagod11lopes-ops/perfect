// No celular/PWA a UI deve ser a do modo /celular (classe .phone-app), sem moldura.
// Executar: npx tsx scripts/verify-phone-ui.mjs   (dev server em :5173)
import { chromium } from 'playwright'
import { fillSignupAndAccept } from './_onboard.mjs'

const base = process.env.PERFECT_URL || 'http://localhost:5173'
const results = []
const check = (name, ok, extra = '') => {
  results.push(ok)
  console.log(`${ok ? 'OK  ' : 'FALHA'} ${name}${extra ? ` — ${extra}` : ''}`)
}

const browser = await chromium.launch()

async function onboard(page) {
  await page.goto(`${base}/onboarding`, { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })
  await fillSignupAndAccept(page, 'Maria Teste', '70')
  await page.getByRole('button', { name: 'Continuar para a rotina' }).click()
  await page.getByRole('button', { name: 'Concluir e entrar' }).click()
  await page.getByText('Dia de preparação').waitFor()
}

{
  console.log('\n== Viewport de celular na raiz /')
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await onboard(page)
  check('html.phone-ui ligado', await page.evaluate(() => document.documentElement.classList.contains('phone-ui')))
  check('raiz nativa .phone-app-native', (await page.locator('.phone-app.phone-app-native').count()) === 1)
  check('sem moldura do simulador', (await page.locator('.phone-device').count()) === 0)
  check('barra de abas mobile', (await page.locator('nav.bottom-nav.mobile-tabbar').count()) === 1)
  check('aba Hoje ativa', await page.locator('nav.mobile-tabbar a.active').innerText().then((t) => /Hoje/.test(t)))
  const metrics = await page.evaluate(() => {
    const nav = document.querySelector('nav.bottom-nav.mobile-tabbar')
    const main = document.querySelector('.phone-app-native .mobile-main')
    const app = document.querySelector('.phone-app-native')
    const nr = nav?.getBoundingClientRect()
    const mr = main?.getBoundingClientRect()
    const ar = app?.getBoundingClientRect()
    return {
      navH: nr?.height ?? 0,
      mainW: mr?.width ?? 0,
      appH: ar?.height ?? 0,
      appW: ar?.width ?? 0,
      btnMin: Math.min(
        ...[...document.querySelectorAll('nav.mobile-tabbar a')].map((a) => a.getBoundingClientRect().height),
      ),
    }
  })
  check('app nativo ocupa a tela', metrics.appW >= 380 && metrics.appH >= 800, JSON.stringify(metrics))
  check('abas com altura confortável para toque', metrics.navH >= 56 && metrics.btnMin >= 44, JSON.stringify(metrics))
  check('conteúdo usa a largura do celular', metrics.mainW >= 360 && metrics.mainW <= 390, `mainW=${metrics.mainW}`)
  await page.locator('nav.mobile-tabbar a', { hasText: 'Treino' }).click()
  await page.waitForURL(/\/treino\/?$/)
  check('navegação mobile fica em /treino (sem /celular)', /\/treino\/?$/.test(page.url()) && !page.url().includes('/celular'))
  await page.close()
}

{
  console.log('\n== Viewport de celular em /celular (sem moldura)')
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await page.goto(`${base}/celular`, { waitUntil: 'networkidle' })
  // já pode ter estado do teste anterior no mesmo browser profile? nova page, localStorage limpo no onboard
  await page.evaluate(() => localStorage.clear())
  await page.goto(`${base}/celular/onboarding`, { waitUntil: 'networkidle' })
  await fillSignupAndAccept(page, 'Maria Cel', '70')
  await page.getByRole('button', { name: 'Continuar para a rotina' }).click()
  await page.getByRole('button', { name: 'Concluir e entrar' }).click()
  await page.getByText('Dia de preparação').waitFor()
  check('/celular no celular: .phone-app-native', (await page.locator('.phone-app.phone-app-native').count()) === 1)
  check('/celular no celular: sem moldura', (await page.locator('.phone-device').count()) === 0)
  const treinoHref = await page.locator('nav.mobile-tabbar a', { hasText: 'Treino' }).getAttribute('href')
  check('links usam prefixo /celular', /\/celular\/treino\/?$/.test(treinoHref || ''), treinoHref)
  await page.close()
}

{
  console.log('\n== Desktop largo: simulador /celular com moldura; raiz sem phone-app')
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  await page.goto(`${base}/`, { waitUntil: 'networkidle' })
  await page.evaluate(() => localStorage.clear())
  await page.goto(`${base}/onboarding`, { waitUntil: 'networkidle' })
  await fillSignupAndAccept(page, 'Maria Desk', '70')
  await page.getByRole('button', { name: 'Continuar para a rotina' }).click()
  await page.getByRole('button', { name: 'Concluir e entrar' }).click()
  await page.getByText('Dia de preparação').waitFor()
  check('desktop na raiz: sem phone-app-native', (await page.locator('.phone-app-native').count()) === 0)
  check('desktop na raiz: sem html.phone-ui', !(await page.evaluate(() => document.documentElement.classList.contains('phone-ui'))))
  check('desktop na raiz: tem sidebar', (await page.locator('.sidebar').count()) === 1)

  await page.goto(`${base}/celular`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  check('desktop /celular: moldura visível', (await page.locator('.phone-device').count()) === 1)
  check('desktop /celular: .phone-app dentro da moldura', (await page.locator('.phone-device .phone-app').count()) === 1)
  check('desktop /celular: sem phone-app-native', (await page.locator('.phone-app-native').count()) === 0)
  await page.close()
}

await browser.close()
const fail = results.filter((x) => !x).length
console.log(`\n${results.length - fail}/${results.length} verificações ok`)
process.exit(fail ? 1 : 0)
