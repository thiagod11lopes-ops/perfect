import sharp from 'sharp'
import { statSync } from 'fs'

const W = 1152
const H = 2048
const assets =
  'C:/Users/User/.grok/agent-host-daemon/projects/C-Users-User-Desktop-Thiago-Projetos-PERFECT/assets'
const outDir = 'src/assets/journey'

const jobs = [
  ['bg-w1-warmup.jpg', 'phase1-week1.webp'],
  ['bg-w2-nutrition.jpg', 'phase1-week2.webp'],
  ['bg-w3-strength.jpg', 'phase1-week3.webp'],
  ['bg-w4-arena.jpg', 'phase1-week4.webp'],
]

const overlay = await sharp(`${assets}/path-overlay.png`)
  .resize(W, H, { fit: 'fill' })
  .ensureAlpha()
  .toBuffer()

for (const [bgName, destName] of jobs) {
  const dest = `${outDir}/${destName}`
  await sharp(`${assets}/${bgName}`)
    .resize(W, H, { fit: 'cover', position: 'centre' })
    .composite([{ input: overlay, blend: 'over' }])
    .webp({ quality: 84 })
    .toFile(dest)
  console.log(dest, statSync(dest).size)
}

// Verify dark path midpoints at top/bottom for week1
async function sample(path, label) {
  const { data, info } = await sharp(path).raw().ensureAlpha().toBuffer({ resolveWithObject: true })
  const w = info.width
  const h = info.height
  for (const [name, yFrac] of [
    ['bottom', 0.97],
    ['top', 0.03],
  ]) {
    const y = Math.floor(h * yFrac)
    let best = null
    let inRun = false
    let start = 0
    const runs = []
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      const lum = 0.299 * r + 0.587 * g + 0.114 * b
      // road body ~ #2a2c30
      const isRoad = lum > 25 && lum < 90 && Math.abs(r - g) < 25 && Math.abs(g - b) < 25
      if (isRoad && !inRun) {
        inRun = true
        start = x
      }
      if (!isRoad && inRun) {
        inRun = false
        runs.push([start, x - 1])
      }
    }
    if (inRun) runs.push([start, w - 1])
    runs.sort((a, b) => b[1] - b[0] - (a[1] - a[0]))
    best = runs[0]
    if (!best) {
      console.log(label, name, 'NO_ROAD')
      continue
    }
    const mid = (((best[0] + best[1]) / 2 / w) * 100).toFixed(1)
    console.log(label, name, 'midX%', mid, 'widthPx', best[1] - best[0] + 1)
  }
}

for (const n of [1, 2, 3, 4]) {
  await sample(`${outDir}/phase1-week${n}.webp`, `w${n}`)
}
