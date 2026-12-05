// Verifica persistState/slimPhotosForStorage e dataUrlToThumbnail no navegador (dev server em PERFECT_URL ou :5173).
import { chromium } from 'playwright'

const base = process.env.PERFECT_URL || 'http://localhost:5173'
const browser = await chromium.launch()
const page = await browser.newPage()
await page.goto(base, { waitUntil: 'domcontentloaded' })

const result = await page.evaluate(async () => {
  const { slimPhotosForStorage, persistState, MAX_PERSISTED_PHOTO_CHARS } = await import(
    '/src/data/persistState.ts'
  )
  const { dataUrlToThumbnail, fileToResizedDataUrl } = await import('/src/utils/imageResize.ts')

  const card = (id, photo) => ({ challengeId: id, photoDataUrl: photo })
  const small = 'data:image/jpeg;base64,' + 'a'.repeat(1000)
  const huge = 'data:image/jpeg;base64,' + 'a'.repeat(MAX_PERSISTED_PHOTO_CHARS + 10)
  const dayQueues = {}
  for (let d = 1; d <= 10; d++) {
    const key = `2026-12-${String(d).padStart(2, '0')}`
    dayQueues[key] = { dateKey: key, cards: [card('w1-a', small), card('w1-b', huge), card('w1-c', undefined)] }
  }
  const state = { dayQueues }
  const slim = slimPhotosForStorage(state)
  const keys = Object.keys(slim.dayQueues).sort()
  const photoKeptByDay = keys.map((k) => slim.dayQueues[k].cards.map((c) => !!c.photoDataUrl).join(','))
  const originalUntouched = !!state.dayQueues['2026-12-01'].cards[0].photoDataUrl
  const noChangeSameRef = slimPhotosForStorage({ dayQueues: { x: { dateKey: 'x', cards: [card('a', undefined)] } } })
  const sameRef = noChangeSameRef.dayQueues.x.cards[0].photoDataUrl === undefined

  // miniatura real a partir de uma foto grande
  const c = document.createElement('canvas')
  c.width = 3000
  c.height = 2000
  const ctx = c.getContext('2d')
  const g = ctx.createLinearGradient(0, 0, 3000, 2000)
  g.addColorStop(0, '#f07000')
  g.addColorStop(1, '#0b0b0c')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 3000, 2000)
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.95))
  const full = await fileToResizedDataUrl(new File([blob], 'f.jpg', { type: 'image/jpeg' }))
  const thumb = await dataUrlToThumbnail(full)
  const thumbDims = await new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve([img.naturalWidth, img.naturalHeight])
    img.src = thumb
  })

  // persistência: grava e lê de volta
  localStorage.removeItem('__test_key')
  const saved = persistState('__test_key', state)
  const stored = JSON.parse(localStorage.getItem('__test_key'))
  const storedKeys = Object.keys(stored.dayQueues).sort()
  const storedPhotoDays = storedKeys.filter((k) => stored.dayQueues[k].cards.some((x) => x.photoDataUrl)).length
  localStorage.removeItem('__test_key')

  return {
    photoKeptByDay,
    originalUntouched,
    sameRef,
    fullLen: full.length,
    thumbLen: thumb.length,
    thumbDims,
    saved,
    storedPhotoDays,
  }
})

await browser.close()
console.log(JSON.stringify(result, null, 2))

const first3 = result.photoKeptByDay.slice(0, 3).every((s) => s === 'false,false,false')
const last7 = result.photoKeptByDay.slice(3).every((s) => s === 'true,false,false')
const ok =
  first3 &&
  last7 &&
  result.originalUntouched &&
  result.sameRef &&
  result.thumbLen < result.fullLen &&
  result.thumbDims[0] === 200 &&
  result.saved === true &&
  result.storedPhotoDays === 7
if (!ok) {
  console.error('FALHOU')
  process.exit(1)
}
console.log('OK')
