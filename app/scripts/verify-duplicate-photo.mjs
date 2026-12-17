// Item 9: foto repetida entre cartas é barrada antes de gastar a IA; foto nova passa.
// Executar: npx tsx scripts/verify-duplicate-photo.mjs   (dev server em :5173)
import { chromium } from 'playwright'
import { enableAllDeckDays, openTodayDeck } from './_deck.mjs'
import { fillSignupAndAccept } from './_onboard.mjs'
import { concludeApprovedPhoto, installFakeCamera, takeLivePhoto } from './_fakeCamera.mjs'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const { dHashFromGray, hammingHex, DUPLICATE_MAX_DISTANCE } = await import(
  pathToFileURL(join(root, 'src/utils/photoHash.ts')).href
)

let ok = 0
let bad = 0
const check = (name, cond, extra = '') => {
  if (cond) ok++
  else bad++
  console.log(`${cond ? 'OK  ' : 'FALHA'} ${name}${extra ? ` — ${extra}` : ''}`)
}

// ---- 1) unidade: hash e distância ----
const ramp = Array.from({ length: 72 }, (_, i) => (i % 9) * 20)
const rampBright = ramp.map((v) => v + 30) // mesma foto, mais clara
const noisy = ramp.map((v, i) => v + (i % 5)) // leve ruído de compressão
const reversed = Array.from({ length: 72 }, (_, i) => (8 - (i % 9)) * 20)
const h1 = dHashFromGray(ramp)
check('hash tem 16 hex', /^[0-9a-f]{16}$/.test(h1), h1)
check('mesma foto → distância 0', hammingHex(h1, dHashFromGray(rampBright)) === 0)
check('ruído leve → distância ≤ limite', hammingHex(h1, dHashFromGray(noisy)) <= DUPLICATE_MAX_DISTANCE)
check('foto diferente → distância grande', hammingHex(h1, dHashFromGray(reversed)) > 20)
check('tamanhos diferentes → 64', hammingHex('ab', 'abcd') === 64)

// ---- 2) E2E ----
const base = process.env.PERFECT_URL || 'http://localhost:5173'
const browser = await chromium.launch()
const gen = await browser.newPage({ viewport: { width: 390, height: 600 } })
const shot = async (html) => {
  await gen.setContent(html)
  return gen.screenshot({ type: 'png' })
}
const photoA = await shot(
  '<body style="margin:0;background:linear-gradient(90deg,#111,#eee)"><div style="position:absolute;left:30px;top:40px;width:120px;height:300px;background:#c33"></div></body>',
)
const photoB = await shot(
  '<body style="margin:0;background:linear-gradient(0deg,#222,#fafafa)"><div style="position:absolute;right:20px;bottom:60px;width:260px;height:90px;background:#27a"></div><div style="position:absolute;left:10px;top:20px;width:60px;height:60px;border-radius:50%;background:#fc0"></div></body>',
)
await gen.close()

const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
await enableAllDeckDays(page)
await installFakeCamera(page)
const t0 = new Date()
const at = (d, h, m, s = 0) => new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + d, h, m, s)
const api = { calls: 0 }
await page.route('**/api/verify-photo', async (route) => {
  api.calls++
  return route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ approved: true, confidence: 0.9, message: 'Água ok.' }),
  })
})
await page.clock.install({ time: at(0, 15, 0) })
await page.goto(`${base}/onboarding`, { waitUntil: 'domcontentloaded' })
await page.evaluate(() => localStorage.clear())
await page.reload({ waitUntil: 'networkidle' })
await fillSignupAndAccept(page, 'Maria Teste', '70')
await page.getByRole('button', { name: 'Continuar para a rotina' }).click()
await page.getByRole('button', { name: 'Concluir e entrar' }).click()
await page.getByText('Dia de preparação').waitFor()

const waterCards = () =>
  page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('zero-ao-topo-mvp-v1'))
    return Object.values(s.dayQueues)
      .flatMap((q) => q.cards)
      .filter((c) => c.kind === 'agua')
      .map((c) => ({ id: c.challengeId, status: c.status, start: c.windowStartMinutes, coins: c.coinsAwarded }))
  })

const goTo = async (d, h, m) => {
  await page.clock.setFixedTime(at(d, h, m))
  await page.reload({ waitUntil: 'networkidle' })
  await openTodayDeck(page)
  await page.waitForTimeout(700)
}

const openWater = async () => {
  const tile = page.locator('button.deck-card.is-current', { hasText: 'Água' }).first()
  await tile.scrollIntoViewIfNeeded()
  await tile.click()
  await page.locator('.deck-modal-scroll').waitFor()
  await page.waitForTimeout(500)
}

const sendAndConclude = async (buffer) => {
  await openWater()
  await takeLivePhoto(page, buffer)
  await concludeApprovedPhoto(page)
  await page.waitForTimeout(800)
}

// primeira carta de água do dia 2 (06:01) com a foto A → aprovada
await goTo(2, 6, 1)
await sendAndConclude(photoA)
let cards = await waterCards()
const first = cards.filter((c) => c.status === 'completed')
check('1ª carta de água concluída com foto A', first.length === 1, JSON.stringify(cards.map((c) => c.status)))
check('IA chamada 1 vez', api.calls === 1, `calls=${api.calls}`)

// próxima carta de água: abre na janela dela
const next = cards.find((c) => c.status !== 'completed')
const nextStart = next.start
await goTo(2, Math.floor(nextStart / 60), (nextStart % 60) + 1)
cards = await waterCards()
check('próxima carta de água está ativa', cards.find((c) => c.id === next.id)?.status === 'active', JSON.stringify(cards))

// repete a MESMA foto A → barrada, sem chamar a IA
const before = api.calls
await openWater()
await takeLivePhoto(page, photoA)
try {
  await page.clock.runFor(2_500)
} catch {
  /* sem clock */
}
await page.locator('[data-photo-verify="rejected"]').waitFor({ timeout: 15_000 })
const msg = (await page.locator('[data-photo-verify-message]').innerText()).toLowerCase()
check('mensagem de foto repetida aparece', msg.includes('muito parecida'), '')
await page.locator('[data-photo-verify-ok]').click()
await page.waitForTimeout(700)
check('IA NÃO foi chamada para a repetida', api.calls === before, `calls=${api.calls}`)
cards = await waterCards()
check('carta continua ativa (sem perder moedas)', cards.find((c) => c.id === next.id)?.status === 'active')

// foto nova B → aprovada
await openWater()
await takeLivePhoto(page, photoB)
await concludeApprovedPhoto(page)
await page.waitForTimeout(800)
cards = await waterCards()
check('foto nova → carta concluída', cards.find((c) => c.id === next.id)?.status === 'completed', JSON.stringify(cards.map((c) => c.status)))
check('IA chamada para a foto nova', api.calls === before + 1, `calls=${api.calls}`)

// o registro de hashes fica no aparelho e não vai para o backup/estado
const store = await page.evaluate(() => JSON.parse(localStorage.getItem('zero-ao-topo-photohash-v1') || '{}'))
check('2 hashes guardados', Object.keys(store).length === 2, Object.keys(store).join(','))
const inState = await page.evaluate(() => (localStorage.getItem('zero-ao-topo-mvp-v1') || '').includes('photohash'))
check('hash não entra no estado do app', !inState)

await browser.close()
console.log(`\n${ok}/${ok + bad} verificações ok`)
process.exit(bad ? 1 : 0)

