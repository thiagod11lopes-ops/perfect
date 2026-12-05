// Verifica fileToResizedDataUrl no navegador real (usa o dev server em PERFECT_URL ou localhost:5173).
// Uso: node scripts/verify-image-resize.mjs
import { chromium } from 'playwright'

const base = process.env.PERFECT_URL || 'http://localhost:5173'
const browser = await chromium.launch()
const page = await browser.newPage()
await page.goto(base, { waitUntil: 'domcontentloaded' })

const result = await page.evaluate(async () => {
  const { fileToResizedDataUrl } = await import('/src/utils/imageResize.ts')

  const makeFile = async (w, h, type) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#336699'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#ffcc00'
    ctx.fillRect(0, 0, w / 2, h / 2)
    const blob = await new Promise((r) => c.toBlob(r, type, 0.95))
    return new File([blob], 'x', { type })
  }
  const dims = (dataUrl) =>
    new Promise((resolve) => {
      const img = new Image()
      img.onload = () => resolve([img.naturalWidth, img.naturalHeight])
      img.src = dataUrl
    })

  const big = await makeFile(3000, 2000, 'image/jpeg')
  const bigOut = await fileToResizedDataUrl(big)
  const small = await makeFile(400, 300, 'image/png')
  const smallOut = await fileToResizedDataUrl(small)
  let notImage = ''
  try {
    await fileToResizedDataUrl(new File(['abc'], 'a.txt', { type: 'text/plain' }))
  } catch (e) {
    notImage = e.message
  }
  return {
    bigDims: await dims(bigOut),
    bigPrefix: bigOut.slice(0, 22),
    bigLen: bigOut.length,
    bigInLen: big.size,
    smallDims: await dims(smallOut),
    notImage,
  }
})

await browser.close()
console.log(JSON.stringify(result, null, 2))

const ok =
  result.bigDims[0] === 1024 &&
  result.bigDims[1] === 683 &&
  result.bigPrefix === 'data:image/jpeg;base64' &&
  result.smallDims[0] === 400 &&
  result.smallDims[1] === 300 &&
  result.notImage.length > 0
if (!ok) {
  console.error('FALHOU')
  process.exit(1)
}
console.log('OK')
