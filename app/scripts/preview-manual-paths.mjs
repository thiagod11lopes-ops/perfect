/**
 * Overlay do JSON manual nas 4 artes — só preview, não altera o app.
 */
import sharp from 'sharp'
import { mkdirSync, readFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const outDir = join(
  'C:/Users/User/.grok/agent-host-daemon/projects/C-Users-User-Desktop-Thiago-Projetos-PERFECT/assets',
  'path-preview',
)
mkdirSync(outDir, { recursive: true })

const data = JSON.parse(readFileSync(join(root, 'src/data/journey-manual-paths.json'), 'utf8'))
const WEEKS = [
  { id: 'warmup', n: 1, label: 'Aquecimento' },
  { id: 'nutrition', n: 2, label: 'Nutrição' },
  { id: 'strength', n: 3, label: 'Força' },
  { id: 'arena', n: 4, label: 'Arena' },
]

async function render(week) {
  const pts = data.paths[week.id]
  const src = join(root, `src/assets/journey/phase1-week${week.n}.webp`)
  const W = 432
  const H = 768
  const d = pts
    .map((p, i) => `${i ? 'L' : 'M'} ${(p.x / 100) * W} ${(p.y / 100) * H}`)
    .join(' ')
  const dots = pts
    .map((p, i) => {
      const cx = (p.x / 100) * W
      const cy = (p.y / 100) * H
      const fill = i === 0 ? '#5ad67a' : i === pts.length - 1 ? '#6ab0ff' : '#ff8a2a'
      return `<circle cx="${cx}" cy="${cy}" r="3.2" fill="${fill}" stroke="#120a04" stroke-width="1"/>`
    })
    .join('')

  const svg = `
<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <path d="${d}" fill="none" stroke="#0a0a0c" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="${d}" fill="none" stroke="#ffb347" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
  ${dots}
  <rect x="10" y="10" width="260" height="36" rx="8" fill="rgba(8,10,14,0.72)"/>
  <text x="22" y="34" fill="#f5efe6" font-family="Segoe UI,sans-serif" font-size="16" font-weight="650">
    Semana ${week.n} · ${week.label} · ${pts.length} pts
  </text>
</svg>`

  const out = join(outDir, `week${week.n}-manual-preview.jpg`)
  await sharp(src)
    .resize(W, H, { fit: 'fill' })
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
    .jpeg({ quality: 88 })
    .toFile(out)
  console.log('wrote', out)
}

for (const w of WEEKS) await render(w)
