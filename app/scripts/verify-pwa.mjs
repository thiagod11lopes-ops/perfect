// Verifica manifest + service worker + abertura offline num build servido sob /perfect/.
// Uso: npx vite build --mode ghpages --outDir ../.tmp-pages-check
//      npx vite preview --mode ghpages --outDir ../.tmp-pages-check --port 4174
//      PERFECT_URL=http://localhost:4174/perfect/ node scripts/verify-pwa.mjs
import { chromium } from 'playwright'

const base = process.env.PERFECT_URL || 'http://localhost:4174/perfect/'
const browser = await chromium.launch()
const context = await browser.newContext()
const page = await context.newPage()
const fail = (m) => {
  console.error('FALHOU:', m)
  process.exit(1)
}

await page.goto(base, { waitUntil: 'networkidle' })

const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href')
const manifestRes = await page.request.get(new URL(manifestHref, base).href)
if (!manifestRes.ok()) fail(`manifest ${manifestRes.status()}`)
const manifest = await manifestRes.json()
for (const icon of manifest.icons) {
  const res = await page.request.get(new URL(icon.src, new URL(manifestHref, base)).href)
  if (!res.ok()) fail(`ícone ${icon.src} ${res.status()}`)
}

const swState = await page.evaluate(async () => {
  const reg = await navigator.serviceWorker.ready
  return { scope: reg.scope, active: Boolean(reg.active) }
})
if (!swState.active) fail('service worker não ativou')
if (!swState.scope.endsWith('/perfect/')) fail(`escopo inesperado ${swState.scope}`)

// recarrega uma vez para o SW controlar a página e popular o cache
await page.reload({ waitUntil: 'networkidle' })
await context.setOffline(true)
await page.reload({ waitUntil: 'domcontentloaded' })
await page.waitForSelector('#root > *', { timeout: 10000 }).catch(() => fail('app não abriu offline'))
const text = (await page.locator('body').innerText()).trim()
if (!text) fail('corpo vazio offline')

await browser.close()
console.log('OK (manifest, ícones, SW ativo, abre offline)')
