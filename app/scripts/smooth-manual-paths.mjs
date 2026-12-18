/**
 * Suaviza journey-manual-paths.json (simplify + Catmull-Rom) e gera prévias.
 * Não altera o app.
 */
import sharp from 'sharp'
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const outDir = join(
  'C:/Users/User/.grok/agent-host-daemon/projects/C-Users-User-Desktop-Thiago-Projetos-PERFECT/assets',
  'path-preview',
)
mkdirSync(outDir, { recursive: true })

const src = JSON.parse(readFileSync(join(root, 'src/data/journey-manual-paths.json'), 'utf8'))

const WEEKS = [
  { id: 'warmup', n: 1, label: 'Aquecimento' },
  { id: 'nutrition', n: 2, label: 'Nutrição' },
  { id: 'strength', n: 3, label: 'Força' },
  { id: 'arena', n: 4, label: 'Arena' },
]

function dist(a, b) {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return Math.hypot(dx, dy)
}

function perpDist(p, a, b) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  if (len2 < 1e-9) return dist(p, a)
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
  return dist(p, { x: a.x + t * dx, y: a.y + t * dy })
}

/** Ramer–Douglas–Peucker — remove micro-ziguezagues. */
function simplifyRDP(pts, epsilon) {
  if (pts.length < 3) return pts.slice()
  let maxD = 0
  let idx = 0
  const end = pts.length - 1
  for (let i = 1; i < end; i += 1) {
    const d = perpDist(pts[i], pts[0], pts[end])
    if (d > maxD) {
      maxD = d
      idx = i
    }
  }
  if (maxD > epsilon) {
    const left = simplifyRDP(pts.slice(0, idx + 1), epsilon)
    const right = simplifyRDP(pts.slice(idx), epsilon)
    return left.slice(0, -1).concat(right)
  }
  return [pts[0], pts[end]]
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t
  const t3 = t2 * t
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  }
}

/** Resample along Catmull-Rom with ~stepPct spacing. */
function smoothSpline(pts, stepPct = 1.15) {
  if (pts.length < 3) return pts.map((p) => ({ x: round2(p.x), y: round2(p.y) }))
  const out = []
  const push = (p) => {
    const q = {
      x: Math.min(100, Math.max(0, round2(p.x))),
      y: Math.min(100, Math.max(0, round2(p.y))),
    }
    if (!out.length || dist(out[out.length - 1], q) >= stepPct * 0.45) out.push(q)
  }
  push(pts[0])
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    const segLen = dist(p1, p2)
    const steps = Math.max(2, Math.ceil(segLen / stepPct))
    for (let s = 1; s <= steps; s += 1) {
      const t = s / steps
      push(catmullRom(p0, p1, p2, p3, t))
    }
  }
  const last = pts[pts.length - 1]
  out[out.length - 1] = { x: round2(last.x), y: round2(last.y) }
  return out
}

function round2(n) {
  return Math.round(n * 100) / 100
}

/** Chaikin corner-cutting — arredonda cantos angulosos. */
function chaikin(pts, iterations = 2) {
  let cur = pts
  for (let n = 0; n < iterations; n += 1) {
    if (cur.length < 3) break
    const next = [cur[0]]
    for (let i = 0; i < cur.length - 1; i += 1) {
      const a = cur[i]
      const b = cur[i + 1]
      next.push({
        x: 0.75 * a.x + 0.25 * b.x,
        y: 0.75 * a.y + 0.25 * b.y,
      })
      next.push({
        x: 0.25 * a.x + 0.75 * b.x,
        y: 0.25 * a.y + 0.75 * b.y,
      })
    }
    next.push(cur[cur.length - 1])
    cur = next
  }
  return cur
}

/** Só encaixa âncoras no ponto mais próximo — nunca bagunça a ordem. */
function snapPins(pts, pins) {
  if (!pins?.length) return pts
  const out = pts.map((p) => ({ ...p }))
  for (const pin of pins) {
    let best = 0
    let bestD = Infinity
    for (let i = 0; i < out.length; i += 1) {
      const d = dist(out[i], pin)
      if (d < bestD) {
        bestD = d
        best = i
      }
    }
    out[best] = { x: pin.x, y: pin.y }
  }
  return out
}

function smoothPath(pts, pins = []) {
  // 1) tira jitter / mini curvas
  const simplified = simplifyRDP(pts, 1.85)
  // 2) arredonda cantos (1 iter = menos “puxão” para dentro)
  const rounded = chaikin(simplified, 1)
  // 3) spline + snap nos dias obrigatórios
  return snapPins(smoothSpline(rounded, 0.9), pins)
}

/**
 * Arena: reconstroi o arco dia5 → dia6 → dia7 no centro da pista,
 * com ápice direito suave (sem V).
 */
function rebuildArenaDay6Arc(pts) {
  const day5 = { x: 32.0, y: 38.0 }
  const day6 = { x: 66.0, y: 23.0 }
  const day7 = { x: 50.0, y: 13.0 }

  const nearest = (target) => {
    let best = 0
    let bestD = Infinity
    for (let i = 0; i < pts.length; i += 1) {
      const d = dist(pts[i], target)
      if (d < bestD) {
        bestD = d
        best = i
      }
    }
    return best
  }

  const i5 = nearest(day5)
  const i7 = nearest(day7)
  const lo = Math.min(i5, i7)
  const hi = Math.max(i5, i7)

  // Controles do arco (ordem baixo→topo). Dia 6 = ápice direito.
  const arcControls = [
    day5,
    { x: 34.5, y: 35.5 },
    { x: 40.0, y: 33.2 },
    { x: 48.0, y: 31.0 },
    { x: 56.0, y: 28.8 },
    { x: 61.5, y: 26.8 },
    { x: 64.8, y: 25.0 },
    { x: 66.2, y: 24.0 },
    day6,
    { x: 65.4, y: 21.8 },
    { x: 62.5, y: 19.6 },
    { x: 57.5, y: 17.2 },
    { x: 53.0, y: 14.8 },
    day7,
  ]
  const arc = smoothSpline(arcControls, 0.75)
  return [...pts.slice(0, lo), ...arc, ...pts.slice(hi + 1)]
}

/** Dias oficiais da Arena que a curva deve atravessar. */
const PINS = {
  arena: [
    { x: 32.0, y: 38.0 }, // dia 5
    { x: 66.0, y: 23.0 }, // dia 6
    { x: 50.0, y: 13.0 }, // dia 7
  ],
}

const smoothed = {
  version: 1,
  note: 'Suavizado a partir do traçado manual (RDP + Catmull-Rom). % (x,y) baixo→topo.',
  aspect: 0.5625,
  source: 'journey-manual-paths.json',
  paths: {},
}

for (const w of WEEKS) {
  const raw = src.paths[w.id]
  const pins = PINS[w.id] || []
  let path = smoothPath(raw, pins)
  if (w.id === 'arena') path = rebuildArenaDay6Arc(path)
  smoothed.paths[w.id] = path
  console.log(
    `${w.id}: ${raw.length} → ${smoothed.paths[w.id].length} pts (pins=${pins.length})`,
  )
}

const outJson = join(root, 'src/data/journey-manual-paths-smooth.json')
writeFileSync(outJson, JSON.stringify(smoothed, null, 2) + '\n')
console.log('wrote', outJson)

async function render(week) {
  const pts = smoothed.paths[week.id]
  const art = join(root, `src/assets/journey/phase1-week${week.n}.webp`)
  const W = 432
  const H = 768
  const d = pts
    .map((p, i) => `${i ? 'L' : 'M'} ${(p.x / 100) * W} ${(p.y / 100) * H}`)
    .join(' ')
  const first = pts[0]
  const last = pts[pts.length - 1]
  const dayPins =
    week.id === 'arena'
      ? [
          { x: 32.0, y: 38.0, label: '5' },
          { x: 66.0, y: 23.0, label: '6' },
          { x: 50.0, y: 13.0, label: '7' },
        ]
      : []
  const pinMarks = dayPins
    .map((p) => {
      const cx = (p.x / 100) * W
      const cy = (p.y / 100) * H
      return `
        <circle cx="${cx}" cy="${cy}" r="8" fill="none" stroke="#fff" stroke-width="2.4"/>
        <circle cx="${cx}" cy="${cy}" r="4.8" fill="#ff3d3d" stroke="#120a04" stroke-width="1"/>
        <text x="${cx}" y="${cy - 11}" text-anchor="middle" fill="#fff" font-size="12" font-family="Segoe UI,sans-serif" font-weight="700">${p.label}</text>
      `
    })
    .join('')
  const dots = `
    <circle cx="${(first.x / 100) * W}" cy="${(first.y / 100) * H}" r="5" fill="#5ad67a" stroke="#120a04" stroke-width="1.2"/>
    <circle cx="${(last.x / 100) * W}" cy="${(last.y / 100) * H}" r="5" fill="#6ab0ff" stroke="#120a04" stroke-width="1.2"/>
    ${pinMarks}
  `

  const svg = `
<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <path d="${d}" fill="none" stroke="#0a0a0c" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="${d}" fill="none" stroke="#ffb347" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
  ${dots}
  <rect x="10" y="10" width="300" height="36" rx="8" fill="rgba(8,10,14,0.72)"/>
  <text x="22" y="34" fill="#f5efe6" font-family="Segoe UI,sans-serif" font-size="15" font-weight="650">
    Semana ${week.n} · ${week.label} · suave ${pts.length} pts
  </text>
</svg>`

  const out = join(outDir, `week${week.n}-manual-smooth.jpg`)
  await sharp(art)
    .resize(W, H, { fit: 'fill' })
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
    .jpeg({ quality: 88 })
    .toFile(out)
  console.log('wrote', out)
}

for (const w of WEEKS) await render(w)
