import { dayLives } from '../data/dayLives'
import { failedDateKeys } from '../data/dayLives'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import warmupArt from '../assets/journey/phase1-week1.webp'
import nutritionArt from '../assets/journey/phase1-week2.webp'
import strengthArt from '../assets/journey/phase1-week3.webp'
import arenaArt from '../assets/journey/phase1-week4.webp'
import {
  MAPPED_PHASE,
  PHASE1_ZONES,
  ZONE_ART_NODES,
  ZONE_ART_PATHS,
  ZONE_ASPECT,
  dayDateKey,
  dayRecap,
  isDeckEnabled,
  isViradaDay,
  nodeState,
  weekOfDay,
  type NodeState,
  type ZoneId,
  type ZonePt,
} from '../data/journey'
import { AppClock, PageCoinsChip } from './CoinsDisplay'
import { StarsGainOverlay } from './StarsGainOverlay'
import {
  parseWeightKg,
  waterMissionGoalMl,
  waterMlFromQueue,
} from '../data/waterMission'
import { isGateOpen, subscribeGateUnlock } from '../data/gateUnlockCelebrate'
import {
  isDayNodeUnlocked,
  markDayUnlockDone,
  peekDayUnlock,
  shiftDayUnlock,
  subscribeDayUnlock,
} from '../data/dayUnlockCelebrate'
import { DayUnlockCelebration } from './DayUnlockCelebration'
import { useAppClock } from '../hooks/useAppClock'
import { useApp } from '../store/AppContext'
import { formatCoins } from '../utils/format'

const DAYS = 28
/** Arte de cada semana (as demais usam o cenário provisório). */
const ZONE_ART: Partial<Record<ZoneId, string>> = {
  warmup: warmupArt,
  nutrition: nutritionArt,
  strength: strengthArt,
  arena: arenaArt,
}

/** A caixa da zona tem proporção 2:3, então o SVG usa viewBox 100 × 150. */
const VB_H = 100 / ZONE_ASPECT

const ZONE_DECOR: Record<string, { x: number; y: number; ico: string; size: number }[]> = {
  nutrition: [
    { x: 85, y: 12, ico: '🥗', size: 34 },
    { x: 9, y: 34, ico: '🍎', size: 34 },
    { x: 87, y: 60, ico: '🥑', size: 32 },
    { x: 9, y: 85, ico: '🏡', size: 34 },
  ],
  strength: [
    { x: 9, y: 10, ico: '🏔️', size: 38 },
    { x: 86, y: 35, ico: '🏋️', size: 34 },
    { x: 9, y: 62, ico: '💪', size: 32 },
    { x: 87, y: 86, ico: '⛰️', size: 36 },
  ],
  arena: [
    { x: 84, y: 14, ico: '🏟️', size: 40 },
    { x: 9, y: 40, ico: '🥇', size: 32 },
    { x: 87, y: 66, ico: '🎖️', size: 32 },
    { x: 9, y: 88, ico: '🏁', size: 32 },
  ],
}

/** Pista provisória das semanas que ainda não têm arte (de baixo para cima). */
function placeholderPath(week: number): ZonePt[] {
  return Array.from({ length: 25 }, (_, k) => {
    const s = k / 24
    // A pista volta ao centro perto do topo, para a virada não colidir com o título da zona.
    return { x: 50 + 26 * Math.sin(s * 9 + week) * (1 - s ** 4), y: 96 - 90 * s }
  })
}

/** Comprimento acumulado em unidades de pixel da arte (576 × 864). */
function cumLengths(path: readonly ZonePt[]): number[] {
  const out = [0]
  for (let i = 1; i < path.length; i += 1) {
    const dx = (path[i].x - path[i - 1].x) * 5.76
    const dy = (path[i].y - path[i - 1].y) * 8.64
    out.push(out[i - 1] + Math.hypot(dx, dy))
  }
  return out
}

/** Ponto a t (0–1) do comprimento total da pista. */
function pointAt(path: readonly ZonePt[], cum: number[], t: number): ZonePt {
  const target = Math.min(1, Math.max(0, t)) * cum[cum.length - 1]
  for (let i = 1; i < path.length; i += 1) {
    if (cum[i] >= target) {
      const span = cum[i] - cum[i - 1] || 1
      const f = (target - cum[i - 1]) / span
      return {
        x: path[i - 1].x + (path[i].x - path[i - 1].x) * f,
        y: path[i - 1].y + (path[i].y - path[i - 1].y) * f,
      }
    }
  }
  return path[path.length - 1]
}

/** Trecho da pista do início até t. */
function pathUntil(path: readonly ZonePt[], cum: number[], t: number): ZonePt[] {
  const target = Math.min(1, Math.max(0, t)) * cum[cum.length - 1]
  const out: ZonePt[] = [path[0]]
  for (let i = 1; i < path.length; i += 1) {
    if (cum[i] < target) out.push(path[i])
    else break
  }
  out.push(pointAt(path, cum, t))
  return out
}

/** Altura do HUD fixo (sincronizada com --hud-h no CSS). */
const HUD_H = 138
/** Meia altura do nó da virada (círculo + etiqueta), para não ficar sob o HUD. */
const VIRADA_HALF = 55
/** Folga na base da zona (o rótulo agora vive dentro da barra de abas). */
const ZONE_DOCK_H = 16
/** Distância mínima entre anilhas vizinhas (px). */
const NODE_GAP = 72
/** Folga extra entre o dia 6 e a anilha maior da virada (px). */
const VIRADA_GAP = 80

/**
 * Posição (fração da pista) dos 7 nós: espalha do fim ao topo da pista visível,
 * mantendo distância entre anilhas e fora do HUD / base.
 */
function nodeTs(path: readonly ZonePt[], cum: number[], w: number, h: number): number[] {
  const artH = Math.max(w * 1.5, h)
  const artTop = (h - artH) / 2
  const minY = HUD_H + VIRADA_HALF + 8
  const maxY = h - ZONE_DOCK_H - 28
  const artW = Math.max(w, h / 1.5)
  const yPx = (t: number) => artTop + (pointAt(path, cum, t).y / 100) * artH
  const xPx = (t: number) => (pointAt(path, cum, t).x / 100) * artW
  const dist = (a: number, b: number) => {
    const dx = xPx(a) - xPx(b)
    const dy = yPx(a) - yPx(b)
    return Math.hypot(dx, dy)
  }

  let tLo = 0.03
  let tHi = 0.96
  while (tLo < 0.45 && yPx(tLo) > maxY) tLo += 0.004
  while (tHi > 0.5 && yPx(tHi) < minY) tHi -= 0.004
  if (tHi - tLo < 0.28) {
    tLo = Math.max(0.02, tLo - 0.06)
    tHi = Math.min(0.98, tHi + 0.06)
  }

  const out = Array.from({ length: 7 }, (_, i) => tLo + (i * (tHi - tLo)) / 6)
  for (let pass = 0; pass < 48; pass += 1) {
    let moved = false
    for (let i = 1; i < 7; i += 1) {
      const need = i === 6 ? VIRADA_GAP : NODE_GAP
      while (out[i] < tHi - 0.001 && dist(out[i - 1], out[i]) < need) {
        out[i] = Math.min(tHi, out[i] + 0.003)
        moved = true
      }
    }
    for (let i = 5; i >= 0; i -= 1) {
      const need = i === 5 ? VIRADA_GAP : NODE_GAP
      while (out[i] > tLo + 0.001 && dist(out[i], out[i + 1]) < need) {
        out[i] = Math.max(tLo, out[i] - 0.003)
        moved = true
      }
    }
    if (yPx(out[6]) < minY) {
      out[6] = Math.max(tLo + 0.2, out[6] - 0.004)
      moved = true
    }
    if (yPx(out[0]) > maxY) {
      out[0] = Math.min(tHi - 0.2, out[0] + 0.004)
      moved = true
    }
    if (!moved) break
  }
  return out
}

function AnilhaLock() {
  return (
    <svg
      className="journey-anilha-lock"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      aria-hidden
    >
      <path
        fill="none"
        stroke="#ffd34d"
        strokeWidth="2.2"
        strokeLinecap="round"
        d="M7.5 10.5V8a4.5 4.5 0 0 1 9 0v2.5"
      />
      <rect
        x="5"
        y="10.5"
        width="14"
        height="10"
        rx="2.5"
        fill="#ffd34d"
        stroke="#a86a00"
        strokeWidth="1.4"
      />
      <circle cx="12" cy="15" r="1.5" fill="#6a4200" />
      <rect x="11.2" y="15" width="1.6" height="3.2" rx="0.5" fill="#6a4200" />
    </svg>
  )
}

/** Portão opção B: arco túnel alto + cadeado fechado no vão; laterais hex mais baixas. */
function JourneyFence({ week, gateX = 50 }: { week: number; gateX?: number }) {
  const W = 400
  const H = 108
  const cx = (gateX / 100) * W
  const gateW = 92
  const gl = cx - gateW / 2
  const gr = cx + gateW / 2
  const postW = 9
  const archBase = 92
  const archRx = gateW / 2
  const archRy = 72
  const panelTop = 48
  const panelH = 44
  const beams = [48, 62, 76]
  const sparks = [
    [cx - 22, 40],
    [cx + 18, 46],
    [cx - 8, 58],
    [cx + 24, 66],
    [cx - 26, 74],
    [cx + 10, 82],
  ] as const
  const id = `jf${week}`

  const meshPanel = (x0: number, x1: number, key: string) => {
    const mid = (x0 + x1) / 2
    return (
      <g key={key} className="journey-fence-panel">
        <rect
          x={x0}
          y={panelTop}
          width={x1 - x0}
          height={panelH}
          rx={2}
          fill={`url(#${id}-panel)`}
          stroke="rgba(255,140,40,0.55)"
          strokeWidth="1.2"
        />
        <rect
          x={x0 + 3}
          y={panelTop + 3}
          width={Math.max(0, x1 - x0 - 6)}
          height={panelH - 6}
          fill={`url(#${id}-hex)`}
          opacity="0.9"
        />
        <path
          d={`M${x0 + 4} ${panelTop + 14} H${x1 - 4} M${x0 + 4} ${panelTop + 28} H${x1 - 4}`}
          className="journey-fence-circuit"
          fill="none"
          stroke="rgba(255,170,60,0.55)"
          strokeWidth="0.9"
        />
        <rect
          x={mid - 2.2}
          y={panelTop - 2}
          width={4.4}
          height={panelH + 4}
          rx={1}
          fill="#1a1a1e"
          stroke="rgba(255,150,50,0.7)"
          strokeWidth="0.8"
        />
        <rect
          x={mid - 0.7}
          y={panelTop + 4}
          width={1.4}
          height={panelH - 8}
          fill="rgba(255,160,50,0.85)"
          className="journey-fence-neon-bar"
        />
      </g>
    )
  }

  const leftEnd = Math.max(6, gl - postW)
  const rightStart = Math.min(W - 6, gr + postW)
  const leftSegs = [
    [6, leftEnd * 0.34],
    [leftEnd * 0.34, leftEnd * 0.67],
    [leftEnd * 0.67, leftEnd],
  ] as const
  const rightSegs = [
    [rightStart, rightStart + (W - 6 - rightStart) * 0.33],
    [rightStart + (W - 6 - rightStart) * 0.33, rightStart + (W - 6 - rightStart) * 0.66],
    [rightStart + (W - 6 - rightStart) * 0.66, W - 6],
  ] as const

  return (
    <div className="journey-fence is-energy is-arch-tunnel" data-journey-fence={week} aria-hidden>
      <svg className="journey-fence-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        <defs>
          <linearGradient id={`${id}-panel`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2a2a30" />
            <stop offset="50%" stopColor="#141418" />
            <stop offset="100%" stopColor="#1c1c22" />
          </linearGradient>
          <pattern id={`${id}-hex`} width="10" height="17.32" patternUnits="userSpaceOnUse">
            <path
              d="M5 0 L9.5 2.5 L9.5 7.5 L5 10 L0.5 7.5 L0.5 2.5 Z M5 10 L9.5 12.5 L9.5 17.32 L5 17.32 L0.5 17.32 L0.5 12.5 Z"
              fill="none"
              stroke="rgba(255,150,50,0.28)"
              strokeWidth="0.6"
            />
          </pattern>
          <linearGradient id={`${id}-beam`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="rgba(255,120,20,0.15)" />
            <stop offset="18%" stopColor="rgba(255,180,60,0.95)" />
            <stop offset="50%" stopColor="rgba(255,240,180,1)" />
            <stop offset="82%" stopColor="rgba(255,180,60,0.95)" />
            <stop offset="100%" stopColor="rgba(255,120,20,0.15)" />
          </linearGradient>
          <radialGradient id={`${id}-aura`} cx="50%" cy="55%" r="55%">
            <stop offset="0%" stopColor="rgba(255,170,50,0.55)" />
            <stop offset="70%" stopColor="rgba(255,120,20,0.12)" />
            <stop offset="100%" stopColor="rgba(255,100,0,0)" />
          </radialGradient>
          <linearGradient id={`${id}-arch`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#32323a" />
            <stop offset="55%" stopColor="#141418" />
            <stop offset="100%" stopColor="#0c0c10" />
          </linearGradient>
          <filter id={`${id}-glow`} x="-40%" y="-80%" width="180%" height="260%">
            <feGaussianBlur stdDeviation="2.2" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* trilho das laterais (mais baixo que o arco) */}
        <rect x="4" y={panelTop - 2} width={Math.max(0, gl - postW - 4)} height="3" rx="1" fill="rgba(255,140,40,0.35)" />
        <rect
          x={gr + postW}
          y={panelTop - 2}
          width={Math.max(0, W - 4 - (gr + postW))}
          height="3"
          rx="1"
          fill="rgba(255,140,40,0.35)"
        />
        <rect x="4" y={H - 10} width={W - 8} height="3" rx="1" fill="rgba(255,140,40,0.35)" />

        {leftSegs.map(([a, b], i) => (b - a > 8 ? meshPanel(a, b, `L${i}`) : null))}
        {rightSegs.map(([a, b], i) => (b - a > 8 ? meshPanel(a, b, `R${i}`) : null))}

        {/* Arco túnel (semicírculo) */}
        <g className="journey-fence-arch">
          <path
            d={`M ${gl} ${archBase} A ${archRx} ${archRy} 0 0 1 ${gr} ${archBase}`}
            fill="none"
            stroke={`url(#${id}-arch)`}
            strokeWidth="14"
            strokeLinecap="butt"
          />
          <path
            d={`M ${gl} ${archBase} A ${archRx} ${archRy} 0 0 1 ${gr} ${archBase}`}
            fill="none"
            stroke="rgba(255,160,50,0.95)"
            strokeWidth="3.2"
            className="journey-fence-neon-bar"
          />
          <path
            d={`M ${gl + 5} ${archBase} A ${archRx - 5} ${archRy - 5} 0 0 1 ${gr - 5} ${archBase}`}
            fill="none"
            stroke="rgba(255,150,50,0.28)"
            strokeWidth="6"
          />
        </g>

        {/* postes nas bases do arco */}
        <g className="journey-fence-post">
          <rect
            x={gl - postW}
            y={panelTop - 4}
            width={postW}
            height={H - panelTop - 4}
            rx={1.5}
            fill="#121216"
            stroke="rgba(255,160,50,0.9)"
            strokeWidth="1.2"
          />
          <rect
            x={gl - postW + 2.6}
            y={panelTop + 2}
            width={3}
            height={H - panelTop - 16}
            fill="rgba(255,170,60,0.95)"
            className="journey-fence-neon-bar"
          />
          <rect
            x={gr}
            y={panelTop - 4}
            width={postW}
            height={H - panelTop - 4}
            rx={1.5}
            fill="#121216"
            stroke="rgba(255,160,50,0.9)"
            strokeWidth="1.2"
          />
          <rect
            x={gr + 2.6}
            y={panelTop + 2}
            width={3}
            height={H - panelTop - 16}
            fill="rgba(255,170,60,0.95)"
            className="journey-fence-neon-bar"
          />
        </g>

        {/* aura + barras de energia no vão do túnel */}
        <ellipse cx={cx} cy={58} rx={gateW * 0.55} ry={34} fill={`url(#${id}-aura)`} className="journey-fence-aura" />
        <g className="journey-fence-beams" filter={`url(#${id}-glow)`}>
          {beams.map((y) => (
            <g key={y}>
              <line
                x1={gl + 6}
                y1={y}
                x2={gr - 6}
                y2={y}
                stroke={`url(#${id}-beam)`}
                strokeWidth="5.5"
                strokeLinecap="round"
                opacity="0.5"
              />
              <line
                x1={gl + 6}
                y1={y}
                x2={gr - 6}
                y2={y}
                stroke={`url(#${id}-beam)`}
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </g>
          ))}
        </g>
        {sparks.map(([x, y], i) => (
          <circle
            key={i}
            className="journey-fence-spark"
            cx={x}
            cy={y}
            r={i % 2 ? 1.8 : 1.2}
            fill="rgba(255,220,140,0.95)"
          />
        ))}

        {/* Cadeado fechado — bem visível no centro do arco */}
        <g className="journey-fence-lock" transform={`translate(${cx} 58)`} data-gate-lock={week}>
          <circle r="22" fill="rgba(8,8,12,0.92)" stroke="rgba(255,170,60,0.98)" strokeWidth="1.8" />
          <path
            d="M -8 -5 v -7.5 c 0 -4.5 3.5 -8 8 -8 s 8 3.5 8 8 V -5"
            fill="none"
            stroke="rgba(255,210,110,1)"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <rect
            x="-11"
            y="-5"
            width="22"
            height="18"
            rx="3"
            fill="#1a1410"
            stroke="rgba(255,170,60,0.95)"
            strokeWidth="1.5"
          />
          <circle cx="0" cy="2.5" r="2.4" fill="rgba(255,220,140,0.98)" />
          <rect x="-1" y="4.5" width="2" height="5" rx="0.7" fill="rgba(255,220,140,0.95)" />
        </g>
      </svg>
    </div>
  )
}

/** Curva suave (Catmull-Rom → Bézier) passando por todos os pontos. */
function roadPath(points: readonly ZonePt[]): string {
  if (points.length < 2) return ''
  const v = points.map((p) => ({ x: p.x, y: p.y * (VB_H / 100) }))
  let d = `M ${v[0].x.toFixed(2)} ${v[0].y.toFixed(2)}`
  for (let i = 0; i < v.length - 1; i += 1) {
    const p0 = v[i - 1] ?? v[i]
    const p1 = v[i]
    const p2 = v[i + 1]
    const p3 = v[i + 2] ?? p2
    const c1x = p1.x + (p2.x - p0.x) / 6
    const c1y = p1.y + (p2.y - p0.y) / 6
    const c2x = p2.x - (p3.x - p1.x) / 6
    const c2y = p2.y - (p3.y - p1.y) / 6
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`
  }
  return d
}

function Stars({ count, fresh = false }: { count: number; fresh?: boolean }) {
  return (
    <span className={`journey-stars${fresh ? ' is-new' : ''}`} aria-label={`${count} de 3 estrelas`}>
      {[0, 1, 2].map((i) => (
        <span key={i} className={i < count ? 'on' : ''} aria-hidden>
          ★
        </span>
      ))}
    </span>
  )
}

function readSeenStars(key: string): number[] {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(raw) ? raw.filter((n): n is number => typeof n === 'number') : []
  } catch {
    return []
  }
}

function writeSeenStars(key: string, days: number[]) {
  try {
    localStorage.setItem(key, JSON.stringify(days))
  } catch {
    /* ignore */
  }
}

type SheetInfo = { day: number; state: NodeState }

export function JourneyMap({ onOpenDeck }: { onOpenDeck: () => void }) {
  const { state } = useApp()
  const { ctx, devMode, setDevDay } = useAppClock()
  const currentRef = useRef<HTMLButtonElement | null>(null)
  const [sheet, setSheet] = useState<SheetInfo | null>(null)

  const currentDay = ctx.day
  const unlockedWeek = ctx.unlockedWeek
  const up = ctx.unlockProgress

  const rootRef = useRef<HTMLElement | null>(null)
  const [zoneH, setZoneH] = useState(() =>
    typeof window === 'undefined' ? 640 : Math.max(480, window.innerHeight - 72),
  )
  const [zoneW, setZoneW] = useState(() => (typeof window === 'undefined' ? 390 : window.innerWidth))
  const [viewWeek, setViewWeek] = useState<number>(() => weekOfDay(ctx.day))
  const [, setGatePulse] = useState(0)
  const [dayUnlockPulse, setDayUnlockPulse] = useState(0)
  const [dayUnlockAnim, setDayUnlockAnim] = useState<number | null>(null)
  useEffect(() => subscribeGateUnlock(() => setGatePulse((n) => n + 1)), [])
  useEffect(() => subscribeDayUnlock(() => setDayUnlockPulse((n) => n + 1)), [])

  // Ao abrir o mapa: animação do cadeado do próximo dia (se a última carta do dia anterior fechou).
  useEffect(() => {
    if (dayUnlockAnim != null) return
    if (!peekDayUnlock()) return
    const id = window.setTimeout(() => {
      const next = shiftDayUnlock()
      if (next != null) {
        setDayUnlockAnim(next)
        const el = document.querySelector(`[data-journey-day="${next}"]`)
        el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      }
    }, 280)
    return () => window.clearTimeout(id)
  }, [dayUnlockAnim, currentDay, dayUnlockPulse])

  // Tela cheia: tira o padding do contêiner de rolagem e mede a área visível (sem a barra de abas).
  useEffect(() => {
    const root = rootRef.current
    const scroller = root?.closest('.mobile-main, .main') as HTMLElement | null
    const shell = scroller?.closest('.app-shell') as HTMLElement | null
    const nav = shell?.querySelector('.bottom-nav') as HTMLElement | null
    scroller?.classList.add('is-journey')
    const measure = () => {
      const navH = nav?.offsetHeight ?? 72
      if (scroller) scroller.style.paddingBottom = `${navH + 2}px`
      const scrolls = scroller ? getComputedStyle(scroller).overflowY !== 'visible' : false
      const h = scrolls && scroller ? scroller.clientHeight : window.innerHeight
      setZoneH(Math.max(480, Math.round(h - navH)))
      setZoneW(Math.round(root?.clientWidth || window.innerWidth))
    }
    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    if (ro && scroller) ro.observe(scroller)
    if (ro && nav) ro.observe(nav)
    window.addEventListener('resize', measure)
    return () => {
      scroller?.classList.remove('is-journey')
      if (scroller) scroller.style.paddingBottom = ''
      ro?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])

  // O rótulo na base acompanha a semana cuja arte está sob o ponto de leitura (abaixo do HUD).
  useEffect(() => {
    const root = rootRef.current
    const scroller = root?.closest('.mobile-main, .main') as HTMLElement | null
    if (!root || !scroller) return
    let raf = 0
    const sync = () => {
      raf = 0
      const sRect = scroller.getBoundingClientRect()
      const probeY = sRect.top + HUD_H + Math.max(40, (sRect.height - HUD_H) * 0.35)
      let bestId: string | null = null
      let bestDist = Infinity
      root.querySelectorAll<HTMLElement>('[data-journey-zone]').forEach((el) => {
        const r = el.getBoundingClientRect()
        if (r.bottom <= sRect.top || r.top >= sRect.bottom) return
        const c = (r.top + r.bottom) / 2
        const d = Math.abs(c - probeY)
        if (d < bestDist) {
          bestDist = d
          bestId = el.getAttribute('data-journey-zone')
        }
      })
      const week = PHASE1_ZONES.find((z) => z.id === bestId)?.week
      if (week) setViewWeek(week)
    }
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(sync)
    }
    scroller.addEventListener('scroll', onScroll, { passive: true })
    sync()
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      if (raf) window.cancelAnimationFrame(raf)
    }
  }, [zoneH])

  // Ao entrar no mapa / mudar o dia: centraliza a semana atual uma vez (não re-briga com o arraste).
  const centeredForDayRef = useRef<number | null>(null)
  useEffect(() => {
    if (centeredForDayRef.current === ctx.day) return
    let cancelled = false
    const centerCurrentWeek = () => {
      if (cancelled) return
      const scroller = rootRef.current?.closest('.mobile-main, .main') as HTMLElement | null
      const zone = currentRef.current?.closest('.journey-zone') as HTMLElement | null
      const target = zone ?? currentRef.current
      if (!scroller || !target) return
      const sRect = scroller.getBoundingClientRect()
      const tRect = target.getBoundingClientRect()
      // Semana 4: alinha o topo da zona logo abaixo do HUD para o dia 28 ficar visível.
      const isArena = zone?.getAttribute('data-journey-zone') === 'arena'
      const align = isArena ? HUD_H : (sRect.height - tRect.height) / 2
      const delta = tRect.top - sRect.top - align
      scroller.scrollTo({ top: Math.max(0, scroller.scrollTop + delta), behavior: 'auto' })
      setViewWeek(weekOfDay(ctx.day))
      centeredForDayRef.current = ctx.day
    }
    // Duplo rAF + timeout: espera layout/altura da zona estabilizar no mobile.
    const raf = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(centerCurrentWeek)
    })
    const id = window.setTimeout(centerCurrentWeek, 180)
    return () => {
      cancelled = true
      window.cancelAnimationFrame(raf)
      window.clearTimeout(id)
    }
  }, [ctx.day, zoneH])

  const waterPct = useMemo(() => {
    const goal = waterMissionGoalMl(parseWeightKg(state.profile.weight))
    if (!goal || goal <= 0) return 0
    const drunk = Math.max(
      state.daily[ctx.dateKey]?.waterMl ?? 0,
      waterMlFromQueue(state.dayQueues[ctx.dateKey]),
    )
    return Math.min(100, Math.round((drunk / goal) * 100))
  }, [state.profile.weight, state.daily, state.dayQueues, ctx.dateKey])

  const lives = dayLives(state.dayQueues[ctx.dateKey])
  const viewZone = PHASE1_ZONES[Math.min(PHASE1_ZONES.length, Math.max(1, viewWeek)) - 1]

  const zones = useMemo(
    () =>
      PHASE1_ZONES.map((zone) => {
        const path = ZONE_ART_PATHS[zone.id] ?? placeholderPath(zone.week)
        const cum = cumLengths(path)
        const fixed = ZONE_ART_NODES[zone.id]
        // Com arte marcada: anilhas exatamente sobre os números 1–7 da imagem.
        if (fixed && fixed.length === 7) {
          const ts = fixed.map((_, i) => {
            const pt = fixed[i]
            // t ≈ posição no comprimento da pista (nós = índices 1..7 do path)
            let best = 0
            let bestD = Infinity
            for (let pi = 0; pi < path.length; pi += 1) {
              const d = Math.hypot(path[pi].x - pt.x, path[pi].y - pt.y)
              if (d < bestD) {
                bestD = d
                best = pi
              }
            }
            return cum[best] / (cum[cum.length - 1] || 1)
          })
          return { zone, path, cum, nodes: [...fixed], ts, art: ZONE_ART[zone.id] }
        }
        const ts = nodeTs(path, cum, zoneW, zoneH)
        const nodes = ts.map((t) => pointAt(path, cum, t))
        return { zone, path, cum, nodes, ts, art: ZONE_ART[zone.id] }
      }),
    [zoneW, zoneH],
  )

  const recaps = useMemo(() => {
    const out: Record<number, ReturnType<typeof dayRecap>> = {}
    for (let d = 1; d <= DAYS; d += 1) {
      out[d] = dayRecap(state.dayQueues[dayDateKey(state.startDate, d, failedDateKeys(state.dayQueues))])
    }
    return out
  }, [state.dayQueues, state.startDate])

  const failedToday = !devMode && lives.failed

  // Dia anterior com estrelas ainda não celebradas: a animação toca ao abrir o mapa.
  const seenKey = `perfect-stars-seen-${state.startDate}`
  const [, bumpSeen] = useState(0)
  const seenDays = readSeenStars(seenKey)
  const [freshDay, setFreshDay] = useState<number | null>(null)
  const prevDay = currentDay - 1
  const prevRecap = prevDay >= 1 ? recaps[prevDay] : undefined
  const celebration =
    !devMode && prevRecap && prevRecap.stars > 0 && !seenDays.includes(prevDay) ? prevRecap : null
  const closeCelebration = () => {
    const next = [...seenDays, prevDay]
    bumpSeen((n) => n + 1)
    setFreshDay(prevDay)
    writeSeenStars(seenKey, next)
  }

  const onNode = (day: number, st: NodeState) => {
    if (isDeckEnabled(day, devMode)) {
      if (st === 'current' && failedToday) {
        setSheet({ day, state: st })
        return
      }
      if (st === 'current') {
        onOpenDeck()
        return
      }
      if (devMode && st !== 'locked') {
        setDevDay(day)
        onOpenDeck()
        return
      }
    }
    setSheet({ day, state: st })
  }

  const sheetBody = (info: SheetInfo) => {
    const week = weekOfDay(info.day)
    const zone = PHASE1_ZONES[week - 1]
    if (failedToday && info.state === 'current') {
      return (
        <>
          <strong>
            Dia {info.day} · {zone.name}
          </strong>
          <span>
            Você perdeu todos os corações hoje. Volte amanhã para repetir o dia {info.day} (só o
            treino e a dieta mudam).
          </span>
        </>
      )
    }
    if (!isDeckEnabled(info.day, devMode) && info.state !== 'locked') {
      return (
        <>
          <strong>
            Dia {info.day} · {zone.name}
          </strong>
          <span>As cartas deste dia chegam em breve.</span>
        </>
      )
    }
    if (info.state === 'done') {
      const r = recaps[info.day]
      return (
        <>
          <strong>
            Dia {info.day} · {zone.name}
          </strong>
          <Stars count={r.stars} />
          <span>
            {r.total === 0
              ? 'Sem cartas registradas neste dia.'
              : `${r.completed} de ${r.total} cartas concluídas · ${r.lost} perdidas`}
          </span>
        </>
      )
    }
    if (info.state === 'locked') {
      return (
        <>
          <strong>
            Dia {info.day} · semana {week} bloqueada
          </strong>
          <span>
            {up.nextWeek && week === up.nextWeek
              ? `Faltam ${formatCoins(up.remaining)} moedas para liberar a semana ${week}.`
              : `Libere a semana ${up.nextWeek ?? week - 1} primeiro com moedas.`}
          </span>
        </>
      )
    }
    return (
      <>
        <strong>Dia {info.day}</strong>
        <span>Esse dia ainda não chegou. Termine as cartas de hoje e volte amanhã.</span>
      </>
    )
  }

  return (
    <section
      ref={rootRef}
      className="journey"
      aria-label="Mapa da jornada"
      data-journey-map
      style={{ ['--journey-zone-h' as string]: `${zoneH}px` }}
    >
      <div className="journey-hud" data-journey-hud>
        <div className="journey-hud-card">
          <div className="journey-hud-top">
            <div className="journey-hud-day" data-journey-day-chip>
              <AppClock className="journey-hud-clock" />
              <span className="journey-hud-day-sep journey-hud-day-sep--clock" aria-hidden />
              <b>
                Dia <em>{ctx.day}</em>/28
              </b>
              <span className="journey-hud-day-sep" aria-hidden />
              <span className="journey-hud-day-phase">
                Fase {String(MAPPED_PHASE.n).padStart(2, '0')}
              </span>
            </div>
            <PageCoinsChip className="journey-hud-coins" showClock={false} />
          </div>
          <div className="journey-hud-bars">
            <div className="journey-hud-meter is-week">
              <span
                className={`journey-hud-slot is-week${up.nextWeek ? '' : ' is-done'}`}
                role="progressbar"
                title={
                  up.nextWeek
                    ? `Faltam ${formatCoins(up.remaining)} p/ prox. semana`
                    : 'Semanas liberadas'
                }
                aria-label={
                  up.nextWeek
                    ? `Faltam ${formatCoins(up.remaining)} moedas para a próxima semana`
                    : 'Semanas liberadas'
                }
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={up.nextWeek ? up.percent : 100}
              >
                <span className="journey-hud-bar">
                  <i style={{ width: `${up.nextWeek ? up.percent : 100}%` }} />
                </span>
                {up.nextWeek ? up.percent : 100}%
              </span>
              <span className="journey-hud-meter-label">
                {up.nextWeek
                  ? `Faltam ${formatCoins(up.remaining)} p/ prox. semana`
                  : 'Semanas liberadas'}
              </span>
            </div>
            <div className="journey-hud-meter">
              <span className="journey-hud-slot is-water" title="Hidratação de hoje">
                <span className="ico" aria-hidden>
                  💧
                </span>
                <span className="journey-hud-bar">
                  <i style={{ width: `${waterPct}%` }} />
                </span>
                {waterPct}%
              </span>
              <span className="journey-hud-meter-label">Hidratação</span>
            </div>
            <div className="journey-hud-meter is-lives">
              <span className="journey-hud-lives-label">Vidas diárias</span>
              <span
                className={`journey-hud-slot is-lives${lives.left === 0 && lives.total > 0 ? ' is-empty' : ''}`}
                title={`Corações: ${lives.left} de ${lives.total}`}
                aria-label={`${lives.left} de ${lives.total} vidas`}
                data-lives-left={lives.left}
                data-lives-lost={lives.lost}
                data-lives-total={lives.total}
              >
                {Array.from({ length: lives.total }, (_, i) => {
                  // Perde da direita para a esquerda.
                  const lost = i >= lives.total - lives.lost
                  return (
                    <span
                      key={i}
                      className={`ico journey-heart${lost ? ' is-lost' : ''}`}
                      aria-hidden
                    >
                      {lost ? '💔' : '❤️'}
                    </span>
                  )
                })}
              </span>
            </div>
          </div>
        </div>
      </div>
      {typeof document !== 'undefined' &&
        createPortal(
          <div className="journey-zone-dock is-nav-tier" data-journey-zone-dock>
            <div
              className={`journey-hud-zone${viewZone.week > unlockedWeek ? ' is-locked' : ''}`}
              data-journey-zone-label={viewZone.id}
              title={viewZone.tagline}
            >
              <span className="journey-hud-zone-eyebrow">
                {MAPPED_PHASE.name} · Semana {viewZone.week}
              </span>
              <span className="journey-hud-zone-sep" aria-hidden>
                —
              </span>
              <strong key={viewZone.id}>{viewZone.name}</strong>
              {viewZone.week > unlockedWeek ? <span aria-label="Bloqueada">🔒</span> : null}
            </div>
          </div>,
          document.querySelector('[data-bottom-nav-zone]') ??
            document.querySelector('.phone-app') ??
            document.body,
        )}
      <div className="journey-map">
        {[...zones].reverse().map(({ zone, path, cum, nodes, ts, art }) => {
          const locked = zone.week > unlockedWeek
          const firstDay = (zone.week - 1) * 7 + 1
          const localCurrent = currentDay - firstDay
          const trailT =
            localCurrent >= 7 ? 1 : localCurrent >= 0 ? ts[localCurrent] : null
          const trail = trailT == null ? [] : pathUntil(path, cum, trailT)
          // Cerca no topo da semana; some após o cadeado abrir (virada) ou passar o troféu.
          const showFence =
            zone.week < 4 &&
            currentDay <= zone.week * 7 &&
            !isGateOpen(zone.week)
          return (
            <div
              key={zone.id}
              className={`journey-zone zone-${zone.id}${art ? ' has-art' : ''}${
                locked ? ' is-locked' : ''
              }`}
              data-journey-zone={zone.id}
            >
              {showFence ? (
                <JourneyFence week={zone.week} gateX={path[path.length - 1]?.x ?? 50} />
              ) : null}
              <div
                className="journey-art"
                style={{ backgroundImage: art ? `url(${art})` : undefined }}
              >
              {!art
                ? (ZONE_DECOR[zone.id] ?? []).map((d) => (
                    <span
                      key={d.ico + d.x}
                      className="journey-decor"
                      aria-hidden
                      style={{ left: `${d.x}%`, top: `${d.y}%`, fontSize: d.size }}
                    >
                      {d.ico}
                    </span>
                  ))
                : null}

              <svg
                className="journey-road"
                viewBox={`0 0 100 ${VB_H}`}
                preserveAspectRatio="none"
                aria-hidden
              >
                {!art ? (
                  <>
                    <path className="journey-road-bed" d={roadPath(path)} />
                    <path className="journey-road-line" d={roadPath(path)} />
                  </>
                ) : null}
                {trail.length > 1 ? (
                  <path className="journey-road-done" d={roadPath(trail)} />
                ) : null}
              </svg>

              {nodes.map((pt, i) => {
                const day = firstDay + i
                const st = nodeState(day, currentDay, unlockedWeek)
                const dayUnlocked = isDayNodeUnlocked(day)
                const showLock =
                  st === 'locked' || (st === 'future' && !dayUnlocked)
                const virada = isViradaDay(day)
                const r = recaps[day]
                return (
                  <div
                    key={day}
                    className={`journey-node-wrap${
                      dayUnlockAnim === day ? ' is-day-unlocking' : ''
                    }${dayUnlocked && st === 'future' ? ' is-day-unlocked' : ''}`}
                    style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                  >
                    <button
                      type="button"
                      ref={st === 'current' ? currentRef : undefined}
                      className={`journey-node is-anilha is-${st}${virada ? ' is-virada' : ''}${
                        dayUnlocked && st === 'future' ? ' is-ready' : ''
                      }`}
                      data-journey-node={st === 'future' && dayUnlocked ? 'ready' : st}
                      data-journey-day={day}
                      aria-label={`Dia ${day}${virada ? ', a virada' : ''}${
                        st === 'locked'
                          ? ', bloqueado'
                          : st === 'current'
                            ? ', hoje'
                            : dayUnlocked
                              ? ', liberado'
                              : ''
                      }`}
                      onClick={() => onNode(day, st)}
                    >
                      <span className="journey-anilha-rim" aria-hidden />
                      <span className="journey-anilha-hub" aria-hidden />
                      <span className="journey-anilha-face">
                        {virada && st !== 'done' ? (
                          <span className="journey-anilha-trophy" aria-hidden>
                            🏆
                          </span>
                        ) : showLock ? (
                          <AnilhaLock />
                        ) : (
                          <span className="journey-anilha-num">{day}</span>
                        )}
                      </span>
                      {st === 'current' ? <i className="journey-pin" aria-hidden /> : null}
                    </button>
                    {st === 'done' ? <Stars count={r.stars} fresh={freshDay === day} /> : null}
                  </div>
                )
              })}
              </div>
            </div>
          )
        })}
      </div>

      {celebration ? (
        <StarsGainOverlay
          day={prevDay}
          stars={celebration.stars}
          pct={celebration.pct}
          completed={celebration.completed}
          total={celebration.total}
          onClose={closeCelebration}
        />
      ) : null}
      {dayUnlockAnim != null ? (
        <DayUnlockCelebration
          key={`day-unlock-${dayUnlockAnim}`}
          day={dayUnlockAnim}
          onDone={() => {
            markDayUnlockDone(dayUnlockAnim)
            setDayUnlockAnim(null)
          }}
        />
      ) : null}
      {sheet ? (
        <div className="journey-sheet" role="status" data-journey-sheet>
          <div className="journey-sheet-body">{sheetBody(sheet)}</div>
          <button type="button" className="btn btn-ghost" onClick={() => setSheet(null)}>
            Fechar
          </button>
        </div>
      ) : null}
    </section>
  )
}





