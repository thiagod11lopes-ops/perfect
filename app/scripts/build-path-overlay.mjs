import sharp from 'sharp'
import { writeFileSync } from 'fs'

const W = 1152
const H = 2048
const pts = [
  [50.0, 98.5],
  [50.0, 94.0],
  [52.5, 89.5],
  [58.0, 85.0],
  [66.0, 80.0],
  [72.0, 75.0],
  [71.5, 70.0],
  [64.0, 65.0],
  [52.0, 60.0],
  [40.0, 55.0],
  [35.5, 50.0],
  [38.0, 45.0],
  [48.0, 40.0],
  [60.0, 35.0],
  [65.0, 30.0],
  [60.0, 25.0],
  [53.0, 20.0],
  [50.0, 15.0],
  [50.0, 10.0],
  [50.0, 5.5],
  [50.0, 2.0],
].map(([x, y]) => [(x / 100) * W, (y / 100) * H])

const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')

function makeSvg(bg, transparent = false) {
  const rect = transparent
    ? ''
    : `<rect width="100%" height="100%" fill="${bg}"/>`
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  ${rect}
  <path d="${d}" fill="none" stroke="rgba(255,140,40,0.7)" stroke-width="128" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="${d}" fill="none" stroke="#2a2c30" stroke-width="108" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="${d}" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="5" stroke-linecap="round" stroke-dasharray="20 24"/>
</svg>`)
}

const assets =
  'C:/Users/User/.grok/agent-host-daemon/projects/C-Users-User-Desktop-Thiago-Projetos-PERFECT/assets'

await sharp(makeSvg('#0e0e12')).png().toFile(`${assets}/path-template.png`)
await sharp(makeSvg('#000', true)).png().toFile(`${assets}/path-overlay.png`)
console.log('entry', pts[0], 'exit', pts.at(-1))
