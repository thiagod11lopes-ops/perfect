import { dayLives } from '../data/dayLives'
import { failedDateKeys } from '../data/dayLives'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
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
import { isStarExtraCard } from '../data/dayGames'
import { isGateOpen, subscribeGateUnlock } from '../data/gateUnlockCelebrate'
import {
  ensureDayUnlocked,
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

/** Trecho da pista entre t0 e t1 (fração do comprimento). */
function pathBetween(path: readonly ZonePt[], cum: number[], t0: number, t1: number): ZonePt[] {
  const a = Math.min(1, Math.max(0, Math.min(t0, t1)))
  const b = Math.min(1, Math.max(0, Math.max(t0, t1)))
  if (b - a < 1e-6) return [pointAt(path, cum, b)]
  const total = cum[cum.length - 1] || 1
  const start = a * total
  const end = b * total
  const out: ZonePt[] = [pointAt(path, cum, a)]
  for (let i = 1; i < path.length; i += 1) {
    if (cum[i] <= start) continue
    if (cum[i] >= end) break
    out.push(path[i])
  }
  out.push(pointAt(path, cum, b))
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

/** Portão B: muro baixo contínuo; arco some ao abrir, muro permanece. */
function JourneyFence({
  week,
  gateX = 50,
  gateOpen = false,
}: {
  week: number
  gateX?: number
  gateOpen?: boolean
}) {
  const W = 400
  const WH = 36
  const gateInnerW = 78
  const pierW = 14
  const archThick = 12
  const wallTop = 6
  const wallH = 24
  const gateOuterW = gateInnerW + pierW * 2
  // viewBox do portão = largura dos pilares (mesmo sistema do muro → cola sem vão)
  const gateBoxW = gateOuterW
  const gateBoxH = 118
  const cx = (gateX / 100) * W
  // muro encosta no face externo do pilar (leve overlap de 1u sob o portão)
  const gapL = Math.max(4, cx - gateOuterW / 2 + 1)
  const gapR = Math.min(W - 4, cx + gateOuterW / 2 - 1)
  const id = `jf${week}`

  const meshPanel = (x0: number, x1: number, key: string) => {
    const mid = (x0 + x1) / 2
    const w = x1 - x0
    if (w < 10) return null
    return (
      <g key={key} className="journey-fence-panel">
        <rect
          x={x0}
          y={wallTop}
          width={w}
          height={wallH}
          rx={2}
          fill={`url(#${id}-panel)`}
          stroke="rgba(255,140,40,0.55)"
          strokeWidth="1.1"
        />
        <rect
          x={x0 + 2.5}
          y={wallTop + 2.5}
          width={Math.max(0, w - 5)}
          height={wallH - 5}
          fill={`url(#${id}-hex)`}
          opacity="0.9"
        />
        <path
          d={`M${x0 + 3} ${wallTop + 9} H${x1 - 3} M${x0 + 3} ${wallTop + 16} H${x1 - 3}`}
          className="journey-fence-circuit"
          fill="none"
          stroke="rgba(255,170,60,0.5)"
          strokeWidth="0.8"
        />
        <rect
          x={mid - 1.8}
          y={wallTop - 1.5}
          width={3.6}
          height={wallH + 3}
          rx={1}
          fill="#1a1a1e"
          stroke="rgba(255,150,50,0.7)"
          strokeWidth="0.7"
        />
        <rect
          x={mid - 0.55}
          y={wallTop + 3}
          width={1.1}
          height={wallH - 6}
          fill="rgba(255,160,50,0.85)"
          className="journey-fence-neon-bar"
        />
      </g>
    )
  }

  const splitWall = (from: number, to: number, prefix: string) => {
    const span = to - from
    if (span < 12) return null
    const a = from + span * 0.33
    const b = from + span * 0.66
    return (
      <>
        {meshPanel(from, a, `${prefix}0`)}
        {meshPanel(a, b, `${prefix}1`)}
        {meshPanel(b, to, `${prefix}2`)}
      </>
    )
  }

  const gCx = gateBoxW / 2
  const gOuterL = 0
  const gOuterR = gateBoxW
  const gInnerL = pierW
  const gInnerR = gateBoxW - pierW
  const gFloor = gateBoxH - 2
  const springY = 78
  const archPeak = 10
  const springYIn = 74
  const archPeakIn = archPeak + archThick + 2
  // Centro do vão (não no topo do arco)
  const voidTop = archPeakIn + 8
  const lockY = (voidTop + gFloor) / 2
  const beams = [lockY - 16, lockY + 2, lockY + 20]
  const sparks = [
    [gCx - 16, lockY - 18],
    [gCx + 14, lockY - 8],
    [gCx - 6, lockY + 4],
    [gCx + 18, lockY + 14],
    [gCx - 20, lockY + 22],
    [gCx + 8, lockY + 28],
  ] as const

  const portalPath = [
    `M ${gOuterL} ${gFloor}`,
    `L ${gOuterL} ${springY}`,
    `Q ${gCx} ${archPeak} ${gOuterR} ${springY}`,
    `L ${gOuterR} ${gFloor}`,
    `L ${gInnerR} ${gFloor}`,
    `L ${gInnerR} ${springYIn}`,
    `Q ${gCx} ${archPeakIn} ${gInnerL} ${springYIn}`,
    `L ${gInnerL} ${gFloor}`,
    'Z',
  ].join(' ')

  const gateWidthPct = (gateOuterW / W) * 100

  return (
    <div
      className={`journey-fence is-energy is-arch-tunnel${gateOpen ? ' is-gate-open' : ''}`}
      data-journey-fence={week}
      data-gate-open={gateOpen ? '1' : '0'}
      aria-hidden
    >
      <svg className="journey-fence-wall" viewBox={`0 0 ${W} ${WH}`} preserveAspectRatio="none">
        <defs>
          <linearGradient id={`${id}-panel`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2a2a30" />
            <stop offset="55%" stopColor="#141418" />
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
        </defs>
        <rect x="4" y={wallTop - 2} width={Math.max(0, gapL - 4)} height="2.5" rx="1" fill="rgba(255,140,40,0.4)" />
        <rect
          x={gapR}
          y={wallTop - 2}
          width={Math.max(0, W - 4 - gapR)}
          height="2.5"
          rx="1"
          fill="rgba(255,140,40,0.4)"
        />
        <rect x="4" y={WH - 5} width={Math.max(0, gapL - 4)} height="2.5" rx="1" fill="rgba(255,140,40,0.35)" />
        <rect
          x={gapR}
          y={WH - 5}
          width={Math.max(0, W - 4 - gapR)}
          height="2.5"
          rx="1"
          fill="rgba(255,140,40,0.35)"
        />
        {splitWall(4, gapL, 'L')}
        {splitWall(gapR, W - 4, 'R')}
      </svg>

      {!gateOpen ? (
        <svg
          className="journey-fence-gate"
          viewBox={`0 0 ${gateBoxW} ${gateBoxH}`}
          style={{ left: `${gateX}%`, width: `${gateWidthPct}%` }}
          preserveAspectRatio="xMidYMax meet"
        >
          <defs>
            <linearGradient id={`${id}-arch`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3a3a44" />
              <stop offset="45%" stopColor="#18181e" />
              <stop offset="100%" stopColor="#0a0a0e" />
            </linearGradient>
            <linearGradient id={`${id}-beam`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="rgba(255,120,20,0.12)" />
              <stop offset="18%" stopColor="rgba(255,180,60,0.95)" />
              <stop offset="50%" stopColor="rgba(255,240,180,1)" />
              <stop offset="82%" stopColor="rgba(255,180,60,0.95)" />
              <stop offset="100%" stopColor="rgba(255,120,20,0.12)" />
            </linearGradient>
            <radialGradient id={`${id}-aura`} cx="50%" cy="55%" r="55%">
              <stop offset="0%" stopColor="rgba(255,170,50,0.5)" />
              <stop offset="70%" stopColor="rgba(255,120,20,0.1)" />
              <stop offset="100%" stopColor="rgba(255,100,0,0)" />
            </radialGradient>
            <filter id={`${id}-glow`} x="-40%" y="-80%" width="180%" height="260%">
              <feGaussianBlur stdDeviation="2.2" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <g className="journey-fence-arch">
            <path
              d={portalPath}
              fill={`url(#${id}-arch)`}
              stroke="rgba(255,150,50,0.75)"
              strokeWidth="1.4"
            />
            <path
              d={`M ${gOuterL + 3} ${springY - 2} Q ${gCx} ${archPeak + 4} ${gOuterR - 3} ${springY - 2}`}
              fill="none"
              stroke="rgba(255,170,60,0.95)"
              strokeWidth="2.8"
              className="journey-fence-neon-bar"
            />
            <path
              d={`M ${gInnerL + 2} ${springYIn - 1} Q ${gCx} ${archPeakIn + 3} ${gInnerR - 2} ${springYIn - 1}`}
              fill="none"
              stroke="rgba(255,150,50,0.35)"
              strokeWidth="4"
            />
            <rect
              x={gOuterL + 4}
              y={springY}
              width={3}
              height={gFloor - springY - 2}
              fill="rgba(255,170,60,0.95)"
              className="journey-fence-neon-bar"
            />
            <rect
              x={gOuterR - 7}
              y={springY}
              width={3}
              height={gFloor - springY - 2}
              fill="rgba(255,170,60,0.95)"
              className="journey-fence-neon-bar"
            />
          </g>

          <ellipse
            cx={gCx}
            cy={lockY}
            rx={gateInnerW * 0.52}
            ry={30}
            fill={`url(#${id}-aura)`}
            className="journey-fence-aura"
          />
          <g className="journey-fence-beams" filter={`url(#${id}-glow)`}>
            {beams.map((y) => (
              <g key={y}>
                <line
                  x1={gInnerL + 5}
                  y1={y}
                  x2={gInnerR - 5}
                  y2={y}
                  stroke={`url(#${id}-beam)`}
                  strokeWidth="5"
                  strokeLinecap="round"
                  opacity="0.45"
                />
                <line
                  x1={gInnerL + 5}
                  y1={y}
                  x2={gInnerR - 5}
                  y2={y}
                  stroke={`url(#${id}-beam)`}
                  strokeWidth="2"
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
              r={i % 2 ? 1.7 : 1.15}
              fill="rgba(255,220,140,0.95)"
            />
          ))}

          <g className="journey-fence-lock" transform={`translate(${gCx} ${lockY})`} data-gate-lock={week}>
            <circle r="18" fill="rgba(8,8,12,0.92)" stroke="rgba(255,170,60,0.98)" strokeWidth="1.7" />
            <path
              d="M -7 -4 v -6.5 c 0 -3.8 2.9 -6.8 7 -6.8 s 7 3 7 6.8 V -4"
              fill="none"
              stroke="rgba(255,210,110,1)"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <rect
              x="-9"
              y="-4"
              width="18"
              height="15"
              rx="2.5"
              fill="#1a1410"
              stroke="rgba(255,170,60,0.95)"
              strokeWidth="1.4"
            />
            <circle cx="0" cy="1.8" r="2" fill="rgba(255,220,140,0.98)" />
            <rect x="-0.85" y="3.5" width="1.7" height="4" rx="0.6" fill="rgba(255,220,140,0.95)" />
          </g>
        </svg>
      ) : null}
    </div>
  )
}

/** Curva suave (Catmull-Rom → Bézier) passando por todos os pontos. */
function roadPath(points: readonly ZonePt[], tension = 1 / 6): string {
  if (points.length < 2) return ''
  const clampX = (n: number) => Math.min(100, Math.max(0, n))
  const clampY = (n: number) => Math.min(VB_H, Math.max(0, n))
  const v = points.map((p) => ({
    x: clampX(p.x),
    y: clampY(p.y * (VB_H / 100)),
  }))
  let d = `M ${v[0].x.toFixed(2)} ${v[0].y.toFixed(2)}`
  for (let i = 0; i < v.length - 1; i += 1) {
    const p0 = v[i - 1] ?? v[i]
    const p1 = v[i]
    const p2 = v[i + 1]
    const p3 = v[i + 2] ?? p2
    const c1x = clampX(p1.x + (p2.x - p0.x) * tension)
    const c1y = clampY(p1.y + (p2.y - p0.y) * tension)
    const c2x = clampX(p2.x - (p3.x - p1.x) * tension)
    const c2y = clampY(p2.y - (p3.y - p1.y) * tension)
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`
  }
  return d
}

/** Progresso laranja: curva mais curta (menos overshoot) e pontos na pista. */
function progressRoadPath(points: readonly ZonePt[]): string {
  return roadPath(points, 1 / 10)
}

/** Fim do rastro na zona: dia atual + dias liberados à frente (contíguos). */
function zoneTrailEndDay(zoneWeek: number, currentDay: number): number {
  const firstDay = (zoneWeek - 1) * 7 + 1
  const lastDay = zoneWeek * 7
  let end = currentDay
  for (let d = Math.max(currentDay + 1, firstDay); d <= lastDay; d += 1) {
    if (isDayNodeUnlocked(d)) end = d
    else break
  }
  return end
}

/**
 * Ponte reta entre semanas (1→2, 2→3, 3→4): último dia já alcançado
 * ou próximo dia/portão liberado.
 */
function shouldShowWeekBridge(zoneWeek: number, currentDay: number): boolean {
  if (zoneWeek < 1 || zoneWeek > 3) return false
  const lastDay = zoneWeek * 7
  return (
    currentDay >= lastDay ||
    isDayNodeUnlocked(lastDay + 1) ||
    isGateOpen(zoneWeek)
  )
}

/**
 * Traço de progresso na zona: só a pista dentro da semana (dia1→atual/dia7).
 * Ligações 7→8, 14→15 e 21→22 são retas no overlay do mapa.
 */
function progressTrailPoints(
  path: readonly ZonePt[],
  cum: number[],
  ts: number[],
  zoneWeek: number,
  currentDay: number,
  /** Durante o draw: para o rastro base antes do segmento animado. */
  holdBeforeDay: number | null = null,
): ZonePt[] {
  const firstDay = (zoneWeek - 1) * 7 + 1
  const lastDay = zoneWeek * 7
  let endDay = zoneTrailEndDay(zoneWeek, currentDay)
  if (holdBeforeDay != null && holdBeforeDay >= firstDay && holdBeforeDay <= lastDay) {
    endDay = Math.min(endDay, holdBeforeDay - 1)
  }
  if (endDay < firstDay || path.length < 2) return []

  const tDay1 = ts[0] ?? 0
  const tDay7 = ts[6] ?? 1

  // Chegou no dia 7 (ou passou): trilha até o 7; a ponte reta é o overlay do mapa.
  if (endDay >= lastDay) {
    return pathBetween(path, cum, tDay1, tDay7)
  }

  const local = Math.min(6, Math.max(0, endDay - firstDay))
  // Dia 1: sem traço vindo de baixo. A partir do dia 2: dia1 → atual.
  if (local === 0) return []
  return pathBetween(path, cum, tDay1, ts[local] ?? tDay1)
}

/** Segmento da pista entre dois dias (para animação de unlock). */
function unlockSegmentPoints(
  path: readonly ZonePt[],
  cum: number[],
  ts: number[],
  zoneWeek: number,
  toDay: number,
): ZonePt[] {
  const firstDay = (zoneWeek - 1) * 7 + 1
  const lastDay = zoneWeek * 7
  if (toDay < firstDay || toDay > lastDay || path.length < 2) return []
  const localTo = toDay - firstDay
  // Virada de semana: a reta dia7→dia1 é o overlay do mapa (não desenha pedaço local).
  if (localTo === 0) return []
  const tFrom = ts[localTo - 1] ?? 0
  const tTo = ts[localTo] ?? 0
  return pathBetween(path, cum, tFrom, tTo)
}

type WeekBridge = {
  fromDay: number
  toDay: number
  x1: number
  y1: number
  x2: number
  y2: number
}

/** Retas 7→8, 14→15 e 21→22 (todas as costuras da fase 1). */
function measureWeekBridges(
  mapEl: HTMLElement,
  currentDay: number,
): WeekBridge[] {
  const mapRect = mapEl.getBoundingClientRect()
  if (mapRect.width < 1 || mapRect.height < 1) return []
  const out: WeekBridge[] = []
  // Semanas 1, 2 e 3 → cada uma liga ao 1º dia da seguinte.
  for (let week = 1; week <= 3; week += 1) {
    if (!shouldShowWeekBridge(week, currentDay)) continue
    const lastDay = week * 7
    const nextDay = lastDay + 1
    const a = mapEl.querySelector(`[data-journey-day="${lastDay}"]`) as HTMLElement | null
    const b = mapEl.querySelector(`[data-journey-day="${nextDay}"]`) as HTMLElement | null
    if (!a || !b) continue
    const ar = a.getBoundingClientRect()
    const br = b.getBoundingClientRect()
    if (ar.width < 1 || br.width < 1) continue
    out.push({
      fromDay: lastDay,
      toDay: nextDay,
      x1: ((ar.left + ar.width / 2 - mapRect.left) / mapRect.width) * 100,
      y1: ((ar.top + ar.height / 2 - mapRect.top) / mapRect.height) * 100,
      x2: ((br.left + br.width / 2 - mapRect.left) / mapRect.width) * 100,
      y2: ((br.top + br.height / 2 - mapRect.top) / mapRect.height) * 100,
    })
  }
  return out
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
  /** Dia que recebeu a linha do dia atual. Só ele pisca enquanto estiver liberado. */
  const lineReceiverDay =
    currentDay < 28 && isDayNodeUnlocked(currentDay + 1) ? currentDay + 1 : null

  const rootRef = useRef<HTMLElement | null>(null)
  const [zoneH, setZoneH] = useState(() =>
    typeof window === 'undefined' ? 640 : Math.max(480, window.innerHeight - 72),
  )
  const [zoneW, setZoneW] = useState(() => (typeof window === 'undefined' ? 390 : window.innerWidth))
  const [viewWeek, setViewWeek] = useState<number>(() => weekOfDay(ctx.day))
  const [gatePulse, setGatePulse] = useState(0)
  const [dayUnlockPulse, setDayUnlockPulse] = useState(0)
  const [dayUnlockAnim, setDayUnlockAnim] = useState<number | null>(null)
  /** Após o cadeado: desenha a linha do dia anterior até o liberado. */
  const [pathRevealDay, setPathRevealDay] = useState<number | null>(null)
  const [pathRevealPhase, setPathRevealPhase] = useState<'draw' | 'arrive' | null>(null)
  const [weekBridges, setWeekBridges] = useState<WeekBridge[]>([])
  const mapElRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => subscribeGateUnlock(() => setGatePulse((n) => n + 1)), [])
  useEffect(() => subscribeDayUnlock(() => setDayUnlockPulse((n) => n + 1)), [])

  // Dia fechado: o próximo fica liberado no mapa mesmo depois de recarregar.
  useEffect(() => {
    const queue = state.dayQueues[ctx.dateKey]
    if (!queue || currentDay >= 28) return
    const routines = queue.cards.filter((card) => !isStarExtraCard(card))
    if (!routines.length) return
    const settled = routines.every(
      (card) => card.status === 'completed' || card.status === 'expired',
    )
    if (settled) ensureDayUnlocked(currentDay + 1)
  }, [state.dayQueues, ctx.dateKey, currentDay])

  // Retas únicas dia7→dia1 entre semanas (coordenadas do .journey-map).
  useLayoutEffect(() => {
    const map = mapElRef.current
    if (!map) return
    const sync = () => setWeekBridges(measureWeekBridges(map, currentDay))
    sync()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null
    ro?.observe(map)
    const scroller = map.closest('.mobile-main, .main')
    scroller?.addEventListener('scroll', sync, { passive: true })
    window.addEventListener('resize', sync)
    return () => {
      ro?.disconnect()
      scroller?.removeEventListener('scroll', sync)
      window.removeEventListener('resize', sync)
    }
  }, [
    currentDay,
    unlockedWeek,
    dayUnlockPulse,
    gatePulse,
    zoneH,
    zoneW,
    pathRevealDay,
    pathRevealPhase,
  ])

  // Ao abrir o mapa: animação do cadeado do próximo dia (se a última carta do dia anterior fechou).
  useEffect(() => {
    if (dayUnlockAnim != null || pathRevealDay != null) return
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
  }, [dayUnlockAnim, pathRevealDay, currentDay, dayUnlockPulse])

  // Traço cresce contínuo e lento; ponta brilha; ao chegar, halter pisca 3×.
  // Virada de semana: anima a reta única do overlay (dia7→dia1).
  useEffect(() => {
    if (pathRevealDay == null || pathRevealPhase !== 'draw') return
    const root = rootRef.current
    const core = root?.querySelector<SVGPathElement>(
      `[data-path-reveal-core="${pathRevealDay}"]`,
    )
    const tips = root?.querySelectorAll<SVGCircleElement>(
      `[data-path-reveal-tip="${pathRevealDay}"]`,
    )
    let layers = root?.querySelectorAll<SVGPathElement>(
      `[data-path-reveal="${pathRevealDay}"]`,
    )
    // Dia 1 de semana 2–4: usa a ponte reta do mapa.
    if ((!layers || layers.length === 0) && pathRevealDay % 7 === 1 && pathRevealDay > 1) {
      const fromDay = pathRevealDay - 1
      layers = root?.querySelectorAll<SVGPathElement>(
        `[data-week-bridge="${fromDay}-${pathRevealDay}"] path`,
      )
    }
    if (!layers?.length) {
      setPathRevealPhase('arrive')
      return
    }
    const guide = core ?? layers[0]
    // pathLength=1 → dash contínuo (não “parte” no stretch do SVG).
    layers.forEach((el) => {
      el.setAttribute('pathLength', '1')
      el.style.strokeDasharray = '1'
      el.style.strokeDashoffset = '1'
    })
    const geomLen = Math.max(1, guide.getTotalLength())
    const placeTips = (x: number, y: number, opacity: string) => {
      tips?.forEach((tip) => {
        tip.setAttribute('cx', String(x))
        tip.setAttribute('cy', String(y))
        tip.style.opacity = opacity
      })
    }
    if (tips?.length && core) {
      const start = core.getPointAtLength(0)
      placeTips(start.x, start.y, '1')
    }
    const DURATION = 3200
    let raf = 0
    const t0 = performance.now()
    const tick = (now: number) => {
      // Linear = crescimento constante, sem “pulo” no meio.
      const p = Math.min(1, (now - t0) / DURATION)
      layers.forEach((el) => {
        el.style.strokeDashoffset = String(1 - p)
      })
      if (tips?.length && core) {
        const pt = core.getPointAtLength(geomLen * p)
        placeTips(pt.x, pt.y, '1')
      }
      if (p < 1) raf = window.requestAnimationFrame(tick)
      else setPathRevealPhase('arrive')
    }
    raf = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(raf)
  }, [pathRevealDay, pathRevealPhase, weekBridges])

  useEffect(() => {
    if (pathRevealPhase !== 'arrive') return
    rootRef.current
      ?.querySelectorAll<SVGCircleElement>(
        pathRevealDay != null ? `[data-path-reveal-tip="${pathRevealDay}"]` : '',
      )
      .forEach((tip) => {
        tip.style.opacity = '0'
      })
    // 3 piscadas bem lentas/suaves + folga.
    const done = window.setTimeout(() => {
      setPathRevealDay(null)
      setPathRevealPhase(null)
    }, 4200)
    return () => window.clearTimeout(done)
  }, [pathRevealPhase, pathRevealDay])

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
    if (isDeckEnabled(day, devMode, currentDay)) {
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
    if (info.state === 'future') {
      return (
        <>
          <strong>Dia {info.day}</strong>
          <span>
            Esse dia ainda não chegou. Ele só pode ser aberto quando for o seu dia no progresso.
          </span>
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
      className={`journey${
        lineReceiverDay != null || pathRevealDay != null || dayUnlockAnim != null
          ? ' has-line-receiver'
          : ''
      }`}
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
          </div>
        </div>
        <div className="journey-rails" style={{ top: Math.round(zoneH / 2) }}>
        <div className="journey-lives-rail" data-journey-lives-rail>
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
              // Perde de baixo para cima (o último coração some primeiro).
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
        <div className="journey-water-rail" data-journey-water-rail>
          <span
            className="journey-water-col"
            role="progressbar"
            title="Hidratação de hoje"
            aria-label={`Hidratação de hoje: ${waterPct}%`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={waterPct}
          >
            <span className="ico" aria-hidden>
              💧
            </span>
            <span className="journey-water-track">
              <i style={{ height: `${waterPct}%` }} />
            </span>
            <b>{waterPct}%</b>
          </span>
          <span className="journey-hud-lives-label journey-water-label">Hidratação</span>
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
      <div className="journey-map" ref={mapElRef}>
        {weekBridges.length > 0 ? (
          <svg
            className="journey-week-bridges"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden
          >
            {weekBridges.map((b) => {
              const d = `M ${b.x1.toFixed(3)} ${b.y1.toFixed(3)} L ${b.x2.toFixed(3)} ${b.y2.toFixed(3)}`
              const revealing =
                pathRevealDay === b.toDay && pathRevealPhase === 'draw'
              return (
                <g
                  key={`bridge-${b.fromDay}-${b.toDay}`}
                  className={`journey-week-bridge${revealing ? ' is-revealing' : ''}`}
                  data-week-bridge={`${b.fromDay}-${b.toDay}`}
                >
                  <path className="journey-road-done-glow" d={d} pathLength={1} />
                  <path className="journey-road-done-edge" d={d} pathLength={1} />
                  <path className="journey-road-done" d={d} pathLength={1} />
                </g>
              )
            })}
          </svg>
        ) : null}
        {[...zones].reverse().map(({ zone, path, cum, nodes, ts, art }) => {
          const locked = zone.week > unlockedWeek
          const firstDay = (zone.week - 1) * 7 + 1
          const trail = progressTrailPoints(
            path,
            cum,
            ts,
            zone.week,
            currentDay,
            pathRevealDay,
          )
          const trailD = trail.length > 1 ? progressRoadPath(trail) : ''
          const revealPts =
            pathRevealDay != null
              ? unlockSegmentPoints(path, cum, ts, zone.week, pathRevealDay)
              : []
          const revealD = revealPts.length > 1 ? progressRoadPath(revealPts) : ''
          // Muro nas costuras 1–3; ao abrir, some só o arco (vão fica livre).
          const showFence = zone.week < 4
          const gateOpen = isGateOpen(zone.week)
          return (
            <div
              key={zone.id}
              className={`journey-zone zone-${zone.id}${art ? ' has-art' : ''}${
                locked ? ' is-locked' : ''
              }`}
              data-journey-zone={zone.id}
            >
              {showFence ? (
                <JourneyFence
                  week={zone.week}
                  gateX={path[path.length - 1]?.x ?? 50}
                  gateOpen={gateOpen}
                />
              ) : null}
              {/* Arte no clip; progresso e anilhas fora — traço sob os halteres, costura livre. */}
              <div className="journey-zone-clip">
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

                  {!art ? (
                    <svg
                      className="journey-road"
                      viewBox={`0 0 100 ${VB_H}`}
                      preserveAspectRatio="none"
                      aria-hidden
                    >
                      <path className="journey-road-bed" d={roadPath(path)} />
                      <path className="journey-road-line" d={roadPath(path)} />
                    </svg>
                  ) : null}
                </div>
              </div>
              {trailD || revealD ? (
                <div className="journey-art journey-art--progress" aria-hidden>
                  <svg
                    className="journey-road journey-road--progress"
                    viewBox={`0 0 100 ${VB_H}`}
                    preserveAspectRatio="none"
                  >
                    {trailD ? (
                      <>
                        <path className="journey-road-done-glow" d={trailD} />
                        <path className="journey-road-done-edge" d={trailD} />
                        <path className="journey-road-done" d={trailD} />
                      </>
                    ) : null}
                    {revealD ? (
                      <g
                        className={`journey-road-reveal is-${pathRevealPhase ?? 'draw'}`}
                        data-path-reveal-group={pathRevealDay}
                      >
                        <path
                          className="journey-road-reveal-glow"
                          d={revealD}
                          pathLength={1}
                          data-path-reveal={pathRevealDay}
                        />
                        <path
                          className="journey-road-reveal-edge"
                          d={revealD}
                          pathLength={1}
                          data-path-reveal={pathRevealDay}
                        />
                        <path
                          className="journey-road-reveal-core"
                          d={revealD}
                          pathLength={1}
                          data-path-reveal={pathRevealDay}
                          data-path-reveal-core={pathRevealDay}
                        />
                        <circle
                          className="journey-road-reveal-tip-bloom"
                          r="9"
                          data-path-reveal-tip={pathRevealDay}
                          opacity="0"
                        />
                        <circle
                          className="journey-road-reveal-tip"
                          r="5.2"
                          data-path-reveal-tip={pathRevealDay}
                          opacity="0"
                        />
                        <circle
                          className="journey-road-reveal-tip-core"
                          r="2.2"
                          data-path-reveal-tip={pathRevealDay}
                          opacity="0"
                        />
                      </g>
                    ) : null}
                  </svg>
                </div>
              ) : null}
              <div className="journey-art journey-art--nodes">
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
                      }${dayUnlocked && st === 'future' ? ' is-day-unlocked' : ''}${
                        pathRevealDay === day && pathRevealPhase === 'draw'
                          ? ' is-path-await'
                          : ''
                      }${
                        pathRevealDay === day && pathRevealPhase === 'arrive'
                          ? ' is-path-arrive'
                          : ''
                      }${
                        pathRevealDay === day + 1 && pathRevealPhase === 'arrive'
                          ? ' is-path-source'
                          : ''
                      }`}
                      style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                    >
                      <button
                        type="button"
                        ref={st === 'current' ? currentRef : undefined}
                        className={`journey-node is-anilha is-${st}${virada ? ' is-virada' : ''}${
                          day === lineReceiverDay && st === 'future' ? ' is-ready' : ''
                        }`}
                        data-journey-node={
                          st === 'future' && day === lineReceiverDay ? 'ready' : st
                        }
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
            const unlocked = dayUnlockAnim
            markDayUnlockDone(unlocked)
            setDayUnlockAnim(null)
            setPathRevealDay(unlocked)
            setPathRevealPhase('draw')
            const el = document.querySelector(`[data-journey-day="${unlocked}"]`)
            el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
          }}
        />
      ) : null}
      {sheet && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="journey-sheet"
              role="dialog"
              aria-modal="true"
              aria-label={`Aviso do dia ${sheet.day}`}
              data-journey-sheet
              onClick={(e) => {
                if (e.target === e.currentTarget) setSheet(null)
              }}
            >
              <div className="journey-sheet-card">
                <div className="journey-sheet-body">{sheetBody(sheet)}</div>
                <button type="button" className="btn btn-ghost" onClick={() => setSheet(null)}>
                  Fechar
                </button>
              </div>
            </div>,
            document.querySelector('.phone-app') ?? document.body,
          )
        : null}
    </section>
  )
}





