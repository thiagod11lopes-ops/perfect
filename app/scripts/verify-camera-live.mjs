// Foto de prova só pela câmera ao vivo + avisos da água + líquido que não é água.
// Usa a câmera falsa do próprio Chromium (--use-fake-device-for-media-stream).
// Executar: npx tsx scripts/verify-camera-live.mjs   (dev server em :5173)
import { chromium } from 'playwright'
import { enableAllDeckDays, openTodayDeck } from './_deck.mjs'
import { readFileSync } from 'node:fs'
import { fillSignupAndAccept } from './_onboard.mjs'

const base = process.env.PERFECT_URL || 'http://localhost:5173'
const results = []
const check = (name, ok, extra = '') => {
  results.push(ok)
  console.log(`${ok ? 'OK  ' : 'FALHA'} ${name}${extra ? ` — ${extra}` : ''}`)
}

// ---- 0) estático: fluxo normal = câmera; arquivo só atrás de allowGalleryImport (admin) ----
const src = readFileSync(new URL('../src/components/PhotoCapture.tsx', import.meta.url), 'utf8')
const fileInputs = src.match(/type=["']file["']/g) || []
check(
  'arquivo/galeria só com allowGalleryImport (admin)',
  src.includes('allowGalleryImport') &&
    src.includes('data-admin-file-input') &&
    /canImport\s*\?\s*\(/.test(src) &&
    fileInputs.length === 1 &&
    !/\bcapture=/.test(src),
)
check('PhotoCapture usa getUserMedia', src.includes('getUserMedia'))
check('sem botão de foto de teste', !src.includes('Foto de teste'))

const browser = await chromium.launch({
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
})

async function session(label, { init, body }) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['camera'] })
  const page = await context.newPage()
  await enableAllDeckDays(page)
  const t0 = new Date()
  const at = (d, h, m, s = 0) => new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + d, h, m, s)
  const api = { mode: 'ok', requests: [] }
  await page.addInitScript(() => {
    window.__streams = []
    const md = navigator.mediaDevices
    if (md?.getUserMedia) {
      const real = md.getUserMedia.bind(md)
      md.getUserMedia = async (c) => {
        const s = await real(c)
        window.__streams.push(s)
        return s
      }
    }
  })
  if (init) await page.addInitScript(init)
  await page.route('**/api/verify-photo', async (route) => {
    api.requests.push(JSON.parse(route.request().postData() || '{}'))
    const verdict =
      api.mode === 'ok'
        ? { approved: true, confidence: 0.9, message: 'Água ok: vi água no recipiente (90%).' }
        : { approved: false, confidence: 0.9, message: 'O líquido que vejo é amarelo, não é água. Carta reprovada: a missão pede água.' }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(verdict) })
  })
  await page.clock.install({ time: at(0, 15, 0) })
  await page.goto(`${base}/onboarding`, { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })
  await fillSignupAndAccept(page, 'Maria Teste', '70')
  await page.getByRole('button', { name: 'Continuar para a rotina' }).click()
  await page.getByRole('button', { name: 'Concluir e entrar' }).click()
  await page.getByText('Dia de preparação').waitFor()
  await page.clock.setFixedTime(at(2, 6, 1))
  await page.reload({ waitUntil: 'networkidle' })
  await openTodayDeck(page)
  await page.waitForTimeout(700)
  const card = () =>
    page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('zero-ao-topo-mvp-v1'))
      const c = Object.values(s.dayQueues)
        .flatMap((q) => q.cards)
        .filter((x) => x.challengeId.endsWith('-agua-manha'))
        .at(-1)
      return { status: c.status, coins: c.coinsAwarded }
    })
  const openCard = async () => {
    const tile = page.locator('button.deck-card', { hasText: 'Água' }).first()
    await tile.scrollIntoViewIfNeeded()
    await tile.click()
    await page.locator('.deck-modal-scroll').waitFor()
    await page.waitForTimeout(600)
  }
  const liveTracks = () =>
    page.evaluate(() => window.__streams.flatMap((s) => s.getTracks()).filter((t) => t.readyState === 'live').length)
  const waitLiveCamera = async () => {
    await page.locator('[data-camera-overlay]').waitFor()
    const deadline = Date.now() + 15_000
    while (Date.now() < deadline) {
      const ready = await page.evaluate(() => {
        const video = document.querySelector('video.photo-capture-video')
        const shutter = document.querySelector('button.photo-camera-shutter')
        return Boolean(video && video.videoWidth > 0 && shutter instanceof HTMLButtonElement && !shutter.disabled)
      })
      if (ready) return
      try {
        await page.clock.runFor(80)
      } catch {
        await page.waitForTimeout(80)
      }
    }
    throw new Error('câmera ao vivo não ficou pronta')
  }
  console.log(`\n== ${label}`)
  await body({ page, api, card, openCard, liveTracks, waitLiveCamera })
  await context.close()
}

await session('Fluxo normal: câmera ao vivo, avisos, reprovação por líquido e nova foto', {
  async body({ page, api, card, openCard, liveTracks, waitLiveCamera }) {
    await openCard()
    check('não existe campo de arquivo no cartão', (await page.locator('input[type="file"]').count()) === 0)
    const waterNote = await page.locator('[data-photo-note="water"]').innerText()
    check(
      'aviso: água real, sem medir ml, sem galeria',
      /foto é real/i.test(waterNote) && /mostra água/i.test(waterNote) && /não mede ml/i.test(waterNote) && /sem galeria/i.test(waterNote),
      waterNote,
    )
    check('sem retângulo vazio da câmera na carta', (await page.locator('.photo-capture-empty').count()) === 0)
    check('preview só depois da foto', (await page.locator('.photo-capture-viewfinder').count()) === 0)
    check('aviso único na água (sem nota duplicada)', (await page.locator('[data-photo-note="live-only"]').count()) === 0)
    check('sem badge Foto da…', (await page.locator('.photo-capture-badge').count()) === 0)
    const brief = await page.locator('.deck-brief__text').getAttribute('aria-label')
    check('O que fazer é frase curta de água', /recipiente.*água/i.test(brief || '') && !/cardápio/i.test(brief || ''), brief || '')
    check('concluir ausente sem foto', (await page.locator('[data-conclude-approved]').count()) === 0)

    api.mode = 'reject'
    await page.getByRole('button', { name: 'Abrir câmera' }).click()
    await waitLiveCamera()
    const shutter = page.getByRole('button', { name: 'Tirar foto' })
    const dims = await page.locator('video.photo-capture-video').evaluate((v) => ({ w: v.videoWidth, h: v.videoHeight }))
    check('vídeo ao vivo aparece com imagem', dims.w > 0 && dims.h > 0, JSON.stringify(dims))
    check('borda e grade da câmera', (await page.locator('.photo-camera-grid').count()) === 1 && (await page.locator('.photo-camera-frame').count()) === 1)
    check('1 faixa de câmera ativa', (await liveTracks()) === 1)
    check('concluir ainda ausente com câmera aberta', (await page.locator('[data-conclude-approved]').count()) === 0)

    await shutter.click()
    await page.locator('[data-camera-overlay] img.photo-capture-shot').waitFor()
    check('foto congelada na câmera', (await page.locator('[data-camera-overlay] img.photo-capture-shot').getAttribute('src'))?.startsWith('data:image/jpeg'))
    check('câmera desligada depois da foto', (await liveTracks()) === 0)
    check('animação de conferência na câmera', (await page.locator('[data-photo-verify="scanning"]').count()) === 1)
    await page.clock.runFor(2_500)
    await page.locator('[data-photo-verify="rejected"]').waitFor({ timeout: 25_000 })
    const bodyText = await page.locator('[data-photo-verify-message]').innerText()
    check('reprovação na câmera mostra a cor e "não é água"', /amarelo/.test(bodyText) && /não é água/.test(bodyText), bodyText.split('\n')[0])
    check('foto inteira na conferência', await page.locator('[data-camera-overlay].is-shot').evaluate((el) => getComputedStyle(el.querySelector('.photo-camera-video')).objectFit) === 'contain')
    await page.locator('[data-photo-verify-ok]').click()
    await page.waitForTimeout(350)
    await page.locator('.deck-modal-scroll').waitFor({ state: 'detached', timeout: 8_000 }).catch(() => undefined)
    check('modal fechou após OK', (await page.locator('.deck-modal-scroll').count()) === 0)
    check('sem aviso acima das cartas', (await page.locator('.deck-hold-notice').count()) === 0)
    const c1 = await card()
    check('carta fica ativa (não conclui)', c1.status === 'active' || c1.status === 'analyzing', JSON.stringify(c1))
    const req = api.requests.at(-1)
    check('enviado ao verificador como carta de água', req?.mode === 'agua', String(req?.mode))
    check('foto enviada é JPEG da câmera', req?.photoDataUrl?.startsWith('data:image/jpeg'), String(req?.photoDataUrl).slice(0, 24))

    api.mode = 'ok'
    await openCard()
    check('sem galeria ao reabrir', (await page.locator('input[type="file"]').count()) === 0)
    await page.getByRole('button', { name: 'Abrir câmera' }).click()
    await waitLiveCamera()
    await page.getByRole('button', { name: 'Tirar foto' }).click()
    await page.locator('[data-photo-verify="scanning"]').waitFor()
    await page.clock.runFor(2_500)
    await page.locator('[data-photo-verify="approved"]').waitFor({ timeout: 25_000 })
    const okText = await page.locator('[data-photo-verify-message]').innerText()
    check('aprovação na câmera', /água/i.test(okText), okText)
    await page.locator('[data-photo-verify-ok]').click()
    await page.waitForTimeout(350)
    await page.waitForFunction(
      () => {
        const s = JSON.parse(localStorage.getItem('zero-ao-topo-mvp-v1') || '{}')
        const c = Object.values(s.dayQueues)
          .flatMap((q) => q.cards)
          .filter((x) => x.challengeId.endsWith('-agua-manha'))
          .at(-1)
        return c?.status === 'completed' && c.coinsAwarded > 0
      },
      null,
      { timeout: 25_000 },
    )
    check('modal fechou após OK da aprovação', (await page.locator('.deck-modal-scroll').count()) === 0)
    const c2 = await card()
    check('nova foto aprovada → carta concluída com moedas', c2.status === 'completed' && c2.coins > 0, JSON.stringify(c2))
    check('nenhuma câmera ficou ligada', (await liveTracks()) === 0)
  },
})

await session('Fechar o cartão com a câmera ligada desliga a câmera', {
  async body({ page, openCard, liveTracks, waitLiveCamera }) {
    await openCard()
    await page.getByRole('button', { name: 'Abrir câmera' }).click()
    await waitLiveCamera()
    check('câmera ligada', (await liveTracks()) === 1)
    await page.getByRole('button', { name: 'Fechar câmera' }).click()
    await page.waitForTimeout(400)
    check('X da câmera desliga a câmera', (await liveTracks()) === 0)
    await page.locator('.deck-modal-close').click()
    await page.waitForTimeout(1200)
    check('ao fechar o cartão a câmera desliga', (await liveTracks()) === 0)
  },
})

await session('Câmera negada: bloqueia e explica, sem alternativa de arquivo', {
  init: () => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('negado', 'NotAllowedError')
    }
  },
  async body({ page, openCard }) {
    await openCard()
    await page.getByRole('button', { name: 'Abrir câmera' }).click()
    await page.locator('[data-camera-error]').waitFor()
    const msg = await page.locator('[data-camera-error]').innerText()
    check('mensagem de câmera bloqueada', /câmera está bloqueada/i.test(msg) && /não dá para concluir/i.test(msg), msg)
    check('sem foto, concluir não aparece', (await page.locator('[data-conclude-approved]').count()) === 0)
    check('continua sem campo de arquivo', (await page.locator('input[type="file"]').count()) === 0)
    check('pode tentar abrir a câmera de novo', (await page.getByRole('button', { name: 'Abrir câmera' }).count()) === 1)
  },
})

await session('Aparelho sem câmera ao vivo: bloqueia e explica', {
  init: () => {
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true })
  },
  async body({ page, openCard }) {
    await openCard()
    await page.getByRole('button', { name: 'Abrir câmera' }).click()
    await page.locator('[data-camera-error]').waitFor()
    const msg = await page.locator('[data-camera-error]').innerText()
    check('mensagem de câmera indisponível', /não permite usar a câmera ao vivo/i.test(msg), msg)
    check('concluir não aparece', (await page.locator('[data-conclude-approved]').count()) === 0)
  },
})

await browser.close()
const fail = results.filter((x) => !x).length
console.log(`\n${results.length - fail}/${results.length} verificações ok`)
process.exit(fail ? 1 : 0)

