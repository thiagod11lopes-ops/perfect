import { dayLives } from '../data/dayLives'
import { failedDateKeys } from '../data/dayLives'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import warmupArt from '../assets/journey/phase1-week1.webp'
import {
  MAPPED_PHASE,
  PHASE1_ZONES,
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
import {
  parseWeightKg,
  waterMissionGoalMl,
  waterMlFromQueue,
} from '../data/waterMission'
import { useAppClock } from '../hooks/useAppClock'
import { useApp } from '../store/AppContext'
import { formatCoins } from '../utils/format'

const DAYS = 28
/** Arte de cada semana (as demais usam o cenário provisório). */
const ZONE_ART: Partial<Record<ZoneId, string>> = { warmup: warmupArt }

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

/** Posição (fração da pista) do nó i (0–6) dentro da semana. */
function nodeT(i: number): number {
  return 0.07 + i * 0.128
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

  const rootRef = useRef<HTMLElement | null>(null)
  const [zoneH, setZoneH] = useState(() =>
    typeof window === 'undefined' ? 640 : Math.max(480, window.innerHeight - 72),
  )

  // Tela cheia: tira o padding do contêiner de rolagem e mede a área visível (sem a barra de abas).
  useEffect(() => {
    const root = rootRef.current
    const scroller = root?.closest('.mobile-main, .main') as HTMLElement | null
    scroller?.classList.add('is-journey')
    const measure = () => {
      const shell = scroller?.closest('.app-shell')
      const navH = (shell?.querySelector('.bottom-nav') as HTMLElement | null)?.offsetHeight ?? 72
      const scrolls = scroller ? getComputedStyle(scroller).overflowY !== 'visible' : false
      const h = scrolls && scroller ? scroller.clientHeight : window.innerHeight
      setZoneH(Math.max(480, Math.round(h - navH)))
    }
    measure()
    const ro = scroller && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    if (ro && scroller) ro.observe(scroller)
    window.addEventListener('resize', measure)
    return () => {
      scroller?.classList.remove('is-journey')
      ro?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])

  // O rótulo da zona nunca cobre um dia: escolhe o canto livre (ou o de menor sobreposição).
  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root) return
    const place = () => {
      for (const zoneEl of root.querySelectorAll<HTMLElement>('.journey-zone')) {
        const banner = zoneEl.querySelector<HTMLElement>('.journey-zone-banner')
        if (!banner) continue
        const nodes = Array.from(zoneEl.querySelectorAll('.journey-node-wrap')).map((n) =>
          n.getBoundingClientRect(),
        )
        let best = 'bl:'
        let bestArea = Infinity
        // Primeiro em uma linha; se não houver canto livre, empilhado (mais estreito).
        const options = ['', 'stack'].flatMap((layout) =>
          ['bl', 'br', 'tl', 'tr'].map((pos) => `${pos}:${layout}`),
        )
        for (const opt of options) {
          const [pos, layout] = opt.split(':')
          banner.dataset.pos = pos
          banner.dataset.layout = layout
          const b = banner.getBoundingClientRect()
          let area = 0
          for (const r of nodes) {
            const w = Math.min(b.right + 6, r.right) - Math.max(b.left - 6, r.left)
            const h = Math.min(b.bottom + 6, r.bottom) - Math.max(b.top - 6, r.top)
            if (w > 0 && h > 0) area += w * h
          }
          if (area < bestArea) {
            best = opt
            bestArea = area
          }
          if (area === 0) break
        }
        const [bestPos, bestLayout] = best.split(':')
        banner.dataset.pos = bestPos
        banner.dataset.layout = bestLayout
      }
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [zoneH, currentDay, unlockedWeek])

  useEffect(() => {
    const id = window.setTimeout(() => {
      const zone = currentRef.current?.closest('.journey-zone')
      ;(zone ?? currentRef.current)?.scrollIntoView({ block: 'start', behavior: 'auto' })
    }, 160)
    return () => window.clearTimeout(id)
  }, [])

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

  const zones = useMemo(
    () =>
      PHASE1_ZONES.map((zone) => {
        const path = ZONE_ART_PATHS[zone.id] ?? placeholderPath(zone.week)
        const cum = cumLengths(path)
        const nodes = Array.from({ length: 7 }, (_, i) => pointAt(path, cum, nodeT(i)))
        return { zone, path, cum, nodes, art: ZONE_ART[zone.id] }
      }),
    [],
  )

  const recaps = useMemo(() => {
    const out: Record<number, ReturnType<typeof dayRecap>> = {}
    for (let d = 1; d <= DAYS; d += 1) {
      out[d] = dayRecap(state.dayQueues[dayDateKey(state.startDate, d, failedDateKeys(state.dayQueues))])
    }
    return out
  }, [state.dayQueues, state.startDate])

  const failedToday = !devMode && lives.failed

  const onNode = (day: number, st: NodeState) => {
    if (isDeckEnabled(day)) {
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
    <section
      ref={rootRef}
      className="journey"
      aria-label="Mapa da jornada"
      data-journey-map
      style={{ ['--journey-zone-h' as string]: `${zoneH}px` }}
    >
      <div className="journey-hud" data-journey-hud>
        <div className="journey-hud-top">
          <AppClock className="journey-hud-clock" />
          <div className="journey-hud-unlock">
            <div className="journey-hud-unlock-row">
              <b>
                Dia {ctx.day}/28 · Fase {String(MAPPED_PHASE.n).padStart(2, '0')}
              </b>
              <span>
                {up.nextWeek
                  ? `Faltam ${formatCoins(up.remaining)} p/ semana ${up.nextWeek}`
                  : 'Semanas liberadas'}
              </span>
            </div>
            <div
              className="journey-hud-bar"
              role="progressbar"
              aria-label="Moedas para liberar a próxima semana"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={up.nextWeek ? up.percent : 100}
            >
              <i style={{ width: `${up.nextWeek ? up.percent : 100}%` }} />
            </div>
          </div>
          <PageCoinsChip className="journey-hud-coins" showClock={false} />
        </div>
        <div className="journey-hud-bars">
          <span
            className="journey-hud-slot is-lives"
            title={`Corações: ${lives.left} de ${lives.total}`}
            aria-label={`${lives.left} de ${lives.total} corações`}
            data-lives-left={lives.left}
            data-lives-lost={lives.lost}
            data-lives-total={lives.total}
          >
            {lives.total === 0 ? (
              <span className="ico" aria-hidden>
                ❤️
              </span>
            ) : (
              Array.from({ length: lives.total }, (_, i) => (
                <span
                  key={i}
                  className={`ico journey-heart${i < lives.left ? '' : ' is-lost'}`}
                  aria-hidden
                >
                  {i < lives.left ? '❤️' : '💔'}
                </span>
              ))
            )}
          </span>
          <span className="journey-hud-slot" title="Crescimento do desafio">
            <span className="ico" aria-hidden>
              🔥
            </span>
            <span className="journey-hud-bar">
              <i style={{ width: `${ctx.challenge.percent}%` }} />
            </span>
            {ctx.challenge.percent}%
          </span>
          <span className="journey-hud-slot is-water" title="Água de hoje">
            <span className="ico" aria-hidden>
              💧
            </span>
            <span className="journey-hud-bar">
              <i style={{ width: `${waterPct}%` }} />
            </span>
            {waterPct}%
          </span>
        </div>
      </div>
      <div className="journey-map">
        {[...zones].reverse().map(({ zone, path, cum, nodes, art }) => {
          const locked = zone.week > unlockedWeek
          const firstDay = (zone.week - 1) * 7 + 1
          const localCurrent = currentDay - firstDay
          const trailT =
            localCurrent >= 7 ? 1 : localCurrent >= 0 ? nodeT(localCurrent) : null
          const trail = trailT == null ? [] : pathUntil(path, cum, trailT)
          return (
            <div
              key={zone.id}
              className={`journey-zone zone-${zone.id}${art ? ' has-art' : ''}${
                locked ? ' is-locked' : ''
              }`}
              data-journey-zone={zone.id}
            >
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
                const virada = isViradaDay(day)
                const r = recaps[day]
                return (
                  <div
                    key={day}
                    className="journey-node-wrap"
                    style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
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

              <div className="journey-zone-banner" data-pos="bl" title={zone.tagline}>
                <span className="eyebrow">{MAPPED_PHASE.name} · Semana {zone.week}</span>
                <strong>{zone.name}</strong>
                {locked ? <small>🔒</small> : null}
              </div>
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





