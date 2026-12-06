// Gera os ícones do app Android (mipmap-*) a partir dos ícones do PWA.
// Uso (em app/): node scripts/generate-android-icons.mjs   — requer `npx cap add android` já executado.
import { chromium } from 'playwright'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const res = join(root, 'android', 'app', 'src', 'main', 'res')
if (!existsSync(res)) {
  console.error('Pasta android/ não existe. Rode `npx cap add android` primeiro.')
  process.exit(1)
}
const icon = `data:image/png;base64,${readFileSync(join(root, 'public/icons/icon-512.png')).toString('base64')}`
const maskable = `data:image/png;base64,${readFileSync(join(root, 'public/icons/icon-maskable-512.png')).toString('base64')}`

// densidade → tamanho do ícone legado (48dp) e do foreground adaptativo (108dp)
const densities = { mdpi: [48, 108], hdpi: [72, 162], xhdpi: [96, 216], xxhdpi: [144, 324], xxxhdpi: [192, 432] }

const browser = await chromium.launch()
const page = await browser.newPage()
const render = (src, size, round) =>
  page.evaluate(
    async ({ src, size, round }) => {
      const img = new Image()
      await new Promise((r, j) => {
        img.onload = r
        img.onerror = j
        img.src = src
      })
      const c = document.createElement('canvas')
      c.width = c.height = size
      const ctx = c.getContext('2d')
      if (round) {
        ctx.beginPath()
        ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2)
        ctx.clip()
      }
      ctx.drawImage(img, 0, 0, size, size)
      return c.toDataURL('image/png').split(',')[1]
    },
    { src, size, round },
  )

for (const [density, [legacy, foreground]] of Object.entries(densities)) {
  const dir = join(res, `mipmap-${density}`)
  writeFileSync(join(dir, 'ic_launcher.png'), Buffer.from(await render(icon, legacy, false), 'base64'))
  writeFileSync(join(dir, 'ic_launcher_round.png'), Buffer.from(await render(icon, legacy, true), 'base64'))
  writeFileSync(join(dir, 'ic_launcher_foreground.png'), Buffer.from(await render(maskable, foreground, false), 'base64'))
}
writeFileSync(
  join(res, 'values', 'ic_launcher_background.xml'),
  '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0B0B0C</color>\n</resources>\n',
)
await browser.close()
console.log('Ícones Android gerados.')
