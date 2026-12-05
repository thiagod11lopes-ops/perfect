// Verifica, num build de produção servido por `vite preview`, que ferramentas DEV ficam ocultas.
// Uso: npx vite build --outDir ../.tmp-prod-check && npx vite preview --outDir ../.tmp-prod-check --port 4173
//      PERFECT_URL=http://localhost:4173 node scripts/verify-prod-hides-dev.mjs
import { chromium } from 'playwright'

const base = process.env.PERFECT_URL || 'http://localhost:4173'
const KEY = 'zero-ao-topo-mvp-v1'
const browser = await chromium.launch()
const page = await browser.newPage()
const fail = (m) => {
  console.error('FALHOU:', m)
  process.exit(1)
}

// 1) /adm não renderiza o painel
await page.goto(`${base}/adm`, { waitUntil: 'networkidle' })
const admText = await page.locator('body').innerText()
if (/painel admin|administra/i.test(admText) && !/onboarding|inscri|come[cç]ar/i.test(admText)) {
  fail('/adm mostrou painel')
}
if (new URL(page.url()).pathname === '/adm') fail('/adm não redirecionou')

// 2) onboarding passo 1 sem "Preencher exemplo"
await page.goto(`${base}/onboarding`, { waitUntil: 'networkidle' })
await page.evaluate(() => localStorage.removeItem('zero-ao-topo-mvp-v1'))
if ((await page.getByText('Preencher exemplo').count()) > 0) fail('Preencher exemplo visível (intro)')
const start = page.getByRole('button', { name: /come[cç]ar|iniciar|continuar|pr[oó]ximo/i }).first()
if (await start.count()) await start.click()
if ((await page.getByText('Preencher exemplo').count()) > 0) fail('Preencher exemplo visível (form)')

// 3) estado salvo em modo DEV é descartado em produção
await page.evaluate((k) => {
  localStorage.setItem(k, JSON.stringify({ devMode: true, onboardingComplete: true, coins: 9999 }))
}, KEY)
await page.goto(`${base}/mais`, { waitUntil: 'networkidle' })
const onboardingAgain = new URL(page.url()).pathname.includes('onboarding')
if (!onboardingAgain) fail('estado DEV não foi descartado')

// 4) Mais sem Desenvolvimento (estado normal)
await page.evaluate((k) => {
  localStorage.setItem(k, JSON.stringify({ onboardingComplete: true, startDate: '2026-12-01' }))
}, KEY)
await page.goto(`${base}/mais`, { waitUntil: 'networkidle' })
const maisText = await page.locator('body').innerText()
if (!/Sair/.test(maisText)) fail('Mais não carregou')
if (/Desenvolvimento/.test(maisText)) fail('Desenvolvimento visível em produção')

await browser.close()
console.log('OK')
