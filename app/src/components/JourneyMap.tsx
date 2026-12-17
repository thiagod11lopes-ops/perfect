import { useEffect, useMemo, useRef, useState } from 'react'
import {
  MAPPED_PHASE,
  PHASE1_ZONES,
  dayDateKey,
  dayRecap,
  isDeckEnabled,
  isViradaDay,
  nodeState,
  weekOfDay,
  type NodeState,
} from '../data/journey'
import { useAppClock } from '../hooks/useAppClock'
import { useApp } from '../store/AppContext'
import { formatCoins } from '../utils/format'

const STEP = 96
const TOP_PAD = 110
const BOTTOM_PAD = 90
const DAYS = 28
const HEAD = 84
const ZONE_H = 7 * STEP + HEAD
const MAP_H = 4 * ZONE_H + TOP_PAD + BOTTOM_PAD

const ZONE_DECOR: Record<string, { x: number; yOff: number; ico: string; size: number }[]> = {
  warmup: [
    { x: 8, yOff: 0.12, ico: '🔥', size: 34 },
    { x: 84, yOff: 0.3, ico: '🏃', size: 34 },
    { x: 10, yOff: 0.58, ico: '🧘', size: 32 },
    { x: 86, yOff: 0.82, ico: '⛺', size: 32 },
  ],
  nutrition: [
    { x: 85, yOff: 0.1, ico: '🥗', size: 34 },
    { x: 8, yOff: 0.34, ico: '🍎', size: 34 },
    { x: 87, yOff: 0.6, ico: '🥑', size: 32 },
    { x: 9, yOff: 0.85, ico: '🏡', size: 34 },
  ],
  strength: [
    { x: 9, yOff: 0.1, ico: '🏔️', size: 38 },
    { x: 86, yOff: 0.35, ico: '🏋️', size: 34 },
    { x: 9, yOff: 0.62, ico: '💪', size: 32 },
    { x: 87, yOff: 0.86, ico: '⛰️', size: 36 },
  ],
  arena: [
    { x: 84, yOff: 0.14, ico: '🏟️', size: 40 },
    { x: 9, yOff: 0.4, ico: '🥇', size: 32 },
    { x: 87, yOff: 0.66, ico: '🎖️', size: 32 },
    { x: 9, yOff: 0.88, ico: '🏁', size: 32 },
  ],
}

/** Base (embaixo) da zona da semana week. */
function zoneBottom(week: number): number {
  return MAP_H - BOTTOM_PAD - (week - 1) * ZONE_H
}

function dayY(day: number): number {
  const week = weekOfDay(day)
  const i = day - 1 - 7 * (week - 1)
  return zoneBottom(week) - HEAD - (i + 0.5) * STEP
}

function dayX(day: number): number {
  if (isViradaDay(day)) return 50
  return 50 + 27 * Math.sin((day - 1) * 1.05)
}

/** Curva suave (Catmull-Rom → Bézier) passando por todos os nós. */
function roadPath(points: { x: number; y: number }[]): string {
  if (points.length < 2) return ''
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(1)}`
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[i + 2] ?? p2
    const c1x = p1.x + (p2.x - p0.x) / 6
    const c1y = p1.y + (p2.y - p0.y) / 6
    const c2x = p2.x - (p3.x - p1.x) / 6
    const c2y = p2.y - (p3.y - p1.y) / 6
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(1)}, ${c2x.toFixed(2)} ${c2y.toFixed(1)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(1)}`
  }
  return d
}

function Stars({ count }: { count: number }) {
  return (
    <span className="journey-stars" aria-label={`${count} de 3 estrelas`}>
      {[0, 1, 2].map((i) => (
        <span key={i} className={i < count ? 'on' : ''} aria-hidden>
          ★
        </span>
      ))}
    </span>
  )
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

  useEffect(() => {
    const id = window.setTimeout(() => {
      currentRef.current?.scrollIntoView({ block: 'center', behavior: 'auto' })
    }, 120)
    return () => window.clearTimeout(id)
  }, [])

  const points = useMemo(
    () =>
      Array.from({ length: DAYS }, (_, i) => ({ x: dayX(i + 1), y: dayY(i + 1) })),
    [],
  )
  const road = useMemo(() => roadPath(points), [points])
  const doneRoad = useMemo(
    () => roadPath(points.slice(0, Math.max(1, Math.min(DAYS, currentDay)))),
    [points, currentDay],
  )

  const recaps = useMemo(() => {
    const out: Record<number, ReturnType<typeof dayRecap>> = {}
    for (let d = 1; d <= DAYS; d += 1) {
      out[d] = dayRecap(state.dayQueues[dayDateKey(state.startDate, d)])
    }
    return out
  }, [state.dayQueues, state.startDate])

  const onNode = (day: number, st: NodeState) => {
    if (isDeckEnabled(day)) {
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

  const viradaCaption = (day: number) => {
    const w = weekOfDay(day)
    if (w >= 4) return 'Fim da fase 1'
    const next = w + 1
    if (unlockedWeek >= next) return `Semana ${next} liberada`
    if (up.nextWeek === next) {
      return `Faltam ${formatCoins(up.remaining)} moedas`
    }
    return `Libere a semana ${up.nextWeek} antes`
  }

  const sheetBody = (info: SheetInfo) => {
    const week = weekOfDay(info.day)
    const zone = PHASE1_ZONES[week - 1]
    if (!isDeckEnabled(info.day) && info.state !== 'locked') {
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
    <section className="journey" aria-label="Mapa da jornada" data-journey-map>
      <div className="journey-title">
        <span className="eyebrow">
          Fase {String(MAPPED_PHASE.n).padStart(2, '0')} · Dias {MAPPED_PHASE.startDay}–
          {MAPPED_PHASE.endDay}
        </span>
        <h2 className="display journey-phase-name">{MAPPED_PHASE.name}</h2>
      </div>

      <div className="journey-map" style={{ height: MAP_H }}>
        {PHASE1_ZONES.map((zone) => {
          const bottom = zoneBottom(zone.week)
          const top = bottom - ZONE_H
          const y0 = zone.week === 4 ? 0 : top
          const y1 = zone.week === 1 ? MAP_H : bottom
          const locked = zone.week > unlockedWeek
          return (
            <div
              key={zone.id}
              className={`journey-zone zone-${zone.id}${locked ? ' is-locked' : ''}`}
              style={{ top: y0, height: y1 - y0 }}
              data-journey-zone={zone.id}
            >
              {ZONE_DECOR[zone.id].map((d) => (
                <span
                  key={d.ico + d.x}
                  className="journey-decor"
                  aria-hidden
                  style={{
                    left: `${d.x}%`,
                    top: `${d.yOff * (y1 - y0)}px`,
                    fontSize: d.size,
                  }}
                >
                  {d.ico}
                </span>
              ))}
              <div className="journey-zone-banner" style={{ top: bottom - y0 - HEAD + 14 }}>
                <span className="eyebrow">Semana {zone.week}</span>
                <strong>{zone.name}</strong>
                <small>{locked ? '🔒 Bloqueada' : zone.tagline}</small>
              </div>
            </div>
          )
        })}

        <svg
          className="journey-road"
          viewBox={`0 0 100 ${MAP_H}`}
          preserveAspectRatio="none"
          aria-hidden
        >
          <path className="journey-road-bed" d={road} />
          <path className="journey-road-line" d={road} />
          <path className="journey-road-done" d={doneRoad} />
        </svg>

        <div className="journey-flag journey-flag-start" style={{ top: MAP_H - BOTTOM_PAD + 18 }}>
          🚩 Largada
        </div>
        <div className="journey-flag journey-flag-end" style={{ top: 30 }}>
          🏆 Fim da fase 1
        </div>

        {Array.from({ length: DAYS }, (_, i) => {
          const day = i + 1
          const st = nodeState(day, currentDay, unlockedWeek)
          const virada = isViradaDay(day)
          const r = recaps[day]
          return (
            <div
              key={day}
              className="journey-node-wrap"
              style={{ left: `${dayX(day)}%`, top: dayY(day) }}
            >
              <button
                type="button"
                ref={st === 'current' ? currentRef : undefined}
                className={`journey-node is-${st}${virada ? ' is-virada' : ''}`}
                data-journey-node={st}
                data-journey-day={day}
                aria-label={`Dia ${day}${virada ? ', a virada' : ''}${
                  st === 'locked' ? ', bloqueado' : st === 'current' ? ', hoje' : ''
                }`}
                onClick={() => onNode(day, st)}
              >
                {st === 'locked' ? (
                  <span aria-hidden>🔒</span>
                ) : virada && st !== 'done' ? (
                  <span aria-hidden>🏆</span>
                ) : (
                  <span>{day}</span>
                )}
                {st === 'current' ? <i className="journey-pin" aria-hidden /> : null}
              </button>
              {st === 'done' ? <Stars count={r.stars} /> : null}
              {virada ? (
                <span className="journey-virada-tag">
                  <b>A virada</b>
                  <small>{viradaCaption(day)}</small>
                </span>
              ) : null}
            </div>
          )
        })}
      </div>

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



