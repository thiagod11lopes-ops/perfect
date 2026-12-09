// Gera os ícones do PWA a partir de public/logo.jpg (fundo preto, recorte circular).
// Uso: node scripts/generate-pwa-icons.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const logoB64 = fs.readFileSync(path.join(root, 'public/logo.jpg')).toString('base64')
const outDir = path.join(root, 'public/icons')
fs.mkdirSync(outDir, { recursive: true })

/** size: lado do PNG; fill: fração do lado ocupada pela logo (maskable precisa de margem de segurança). */
const targets = [
  { file: 'icon-192.png', size: 192, fill: 0.92 },
  { file: 'icon-512.png', size: 512, fill: 0.92 },
  { file: 'icon-maskable-512.png', size: 512, fill: 0.72 },
  { file: 'apple-touch-icon.png', size: 180, fill: 0.9 },
]

const browser = await chromium.launch()
const page = await browser.newPage()
for (const t of targets) {
  const dataUrl = await page.evaluate(
    async ({ b64, size, fill }) => {
      const img = new Image()
      img.src = `data:image/jpeg;base64,${b64}`
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = size
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#000000'
      ctx.fillRect(0, 0, size, size)
      const side = Math.min(img.width, img.height)
      const sx = (img.width - side) / 2
      const sy = (img.height - side) / 2
      const draw = size * fill
      const dx = (size - draw) / 2
      const dy = (size - draw) / 2
      ctx.imageSmoothingQuality = 'high'
      ctx.beginPath()
      ctx.arc(size / 2, size / 2, draw / 2, 0, Math.PI * 2)
      ctx.closePath()
      ctx.clip()
      ctx.drawImage(img, sx, sy, side, side, dx, dy, draw, draw)
      return canvas.toDataURL('image/png')
    },
    { b64: logoB64, size: t.size, fill: t.fill },
  )
  fs.writeFileSync(path.join(outDir, t.file), Buffer.from(dataUrl.split(',')[1], 'base64'))
  console.log('wrote', t.file)
}
await browser.close()
