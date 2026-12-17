// Treino/hábitos com foto passam pelo Gemini (mode "atividade"); sono vale 30 min.
import { chromium } from 'playwright'
import { enableAllDeckDays, openTodayDeck } from './_deck.mjs'
import { fillSignupAndAccept } from './_onboard.mjs'
import { installFakeCamera, takeLivePhoto } from './_fakeCamera.mjs'

const base = process.env.PERFECT_URL || 'http://localhost:5173'
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
await enableAllDeckDays(page)
await installFakeCamera(page)
const fail = (m) => {
  console.error('FALHOU:', m)
  process.exit(1)
}
const t0 = new Date()
const at = (d, h, m, s = 0) => new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + d, h, m, s)

// Primeiro dia (>= Dia 2) que cai em segunda ou quinta (treino A).
let D = 2
while (![1, 4].includes(at(D, 0, 0).getDay())) D++

let verdict = { approved: true, confidence: 0.9, message: 'Vi academia e pesos: treino ok.' }
const requests = []
await page.route('**/api/verify-photo', async (route) => {
  requests.push(JSON.parse(route.request().postData() || '{}'))
  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(verdict),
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

// ---- Sono: janela de 30 minutos a partir do horário de dormir ----
async function sonoCard() {
  return page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('zero-ao-topo-mvp-v1'))
    const out = []
    for (const q of Object.values(s.dayQueues)) {
      for (const c of q.cards) if (c.challengeId.endsWith('-sono')) out.push(c)
    }
    return out.at(-1) || null
  })
}

await page.clock.setFixedTime(at(D, 12, 0)) // Dia 2 (segunda se hoje é sábado)
await page.reload({ waitUntil: 'networkidle' })
await openTodayDeck(page)
await page.waitForTimeout(600)
const card0 = await sonoCard()
if (!card0) fail('carta de sono não encontrada')
const dur = (card0.windowEndMinutes - card0.windowStartMinutes + 1440) % 1440
if (card0.windowKind !== 'tolerance' || dur !== 30)
  fail(`sono deveria ter janela de 30 min, veio ${card0.windowKind} ${dur} min`)
const startMin = card0.windowStartMinutes
const clockAt = (extraMin, sec = 0) =>
  at(D, Math.floor((startMin + extraMin) / 60), (startMin + extraMin) % 60, sec)

// O teste salta o relógio até a noite: sem isto todas as cartas do dia expirariam e o dia seria
// reprovado (todos os corações perdidos). Mantém só sono e treino como cartas "em jogo".
await page.evaluate(() => {
  const k = 'zero-ao-topo-mvp-v1'
  const s = JSON.parse(localStorage.getItem(k))
  for (const q of Object.values(s.dayQueues)) {
    for (const c of q.cards) {
      if (!c.challengeId.endsWith('-sono') && !/treino/.test(c.challengeId)) c.status = 'completed'
    }
  }
  localStorage.setItem(k, JSON.stringify(s))
})
await page.reload({ waitUntil: 'networkidle' })

await page.clock.setFixedTime(clockAt(-1))
await page.clock.runFor(3000)
await page.waitForTimeout(400)
if ((await sonoCard()).status === 'active') fail('sono ativo antes do horário')

await page.clock.setFixedTime(clockAt(5))
await page.clock.runFor(3000)
await page.waitForTimeout(400)
if ((await sonoCard()).status !== 'active') fail('sono deveria estar ativo no minuto 5')

await page.clock.setFixedTime(clockAt(31))
await page.clock.runFor(3000)
await page.waitForTimeout(400)
if ((await sonoCard()).status !== 'expired') fail('sono deveria estar perdido após 30 minutos')

// ---- Treino: foto vai ao Gemini como atividade "treino" (janela padrão 18:00–19:00) ----
await page.clock.setFixedTime(at(D, 18, 15))
await page.clock.runFor(3000)
// Evita overlay/animação das cartas extras atrapalhar o modal do treino.
await page.evaluate(() => {
  const raw = localStorage.getItem('zero-ao-topo-mvp-v1')
  if (!raw) return
  const s = JSON.parse(raw)
  s.starCardsRevealed = s.starCardsRevealed || {}
  for (const key of Object.keys(s.dayQueues || {})) s.starCardsRevealed[key] = true
  localStorage.setItem('zero-ao-topo-mvp-v1', JSON.stringify(s))
})
await page.reload({ waitUntil: 'networkidle' })
await openTodayDeck(page)
await page.waitForTimeout(600)
const treino = page.locator('button.deck-card', { hasText: /Treino A/ }).first()
await treino.waitFor({ timeout: 8000 }).catch(() => fail('carta Treino A não encontrada (deveria ser dia de treino A)'))
await treino.scrollIntoViewIfNeeded()
await treino.click()
await page.locator('.deck-modal-scroll').waitFor()
await page.waitForTimeout(700)
const photo = await page.screenshot()
await takeLivePhoto(page, photo)
await page.clock.runFor(3_000)
await page.locator('[data-photo-verify-ok]').waitFor({ timeout: 15_000 })
await page.locator('[data-photo-verify-ok]').click()
await page.waitForTimeout(350)
await page
  .waitForFunction(
    () => {
      const s = JSON.parse(localStorage.getItem('zero-ao-topo-mvp-v1') || '{}')
      const card = Object.values(s.dayQueues || {})
        .flatMap((q) => q.cards)
        .find((c) => /^w\d+-treino$/.test(c.challengeId))
      return card?.status === 'completed'
    },
    null,
    { timeout: 15_000 },
  )
  .catch(() => fail('treino aprovado deveria concluir'))
const req = requests.find((r) => r.mode === 'atividade')
if (!req) fail('nenhuma requisição "atividade" enviada ao verificador')
if (req.activity !== 'treino') fail(`activity esperado "treino", veio "${req.activity}"`)
if (!req.photoDataUrl?.startsWith('data:image/')) fail('foto não enviada')

const treinoState = await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('zero-ao-topo-mvp-v1'))
  return Object.values(s.dayQueues)
    .flatMap((q) => q.cards)
    .find((c) => /^w\d+-treino$/.test(c.challengeId))?.status
})
if (treinoState !== 'completed') fail(`treino aprovado deveria concluir, status: ${treinoState}`)

await browser.close()
console.log('OK', { sonoJanela: `${dur} min`, requests: requests.length })

