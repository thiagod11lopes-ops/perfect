import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  appendPathDraft,
  getPathDraft,
  getPathHitDays,
  isPathDrawMode,
  markPathDayHit,
  resetPathDraft,
  stopPathDrawMode,
  subscribePathDraw,
  type JourneyProgressPt,
} from '../data/journeyPathDraw'
import type { JourneyProgressPathDoc } from '../data/journeyProgressPath'
import {
  publishJourneyProgressPath,
  publishJourneyProgressPathToRepo,
} from '../data/journeyProgressPathCloud'
import { weekOfDay, type ZoneId } from '../data/journey'
import { computeDayMarks } from '../lib/journeyProgressGeometry'

const HIT_RADIUS_PX = 48
const ZONE_BY_WEEK: Record<1 | 2 | 3 | 4, ZoneId> = {
  1: 'warmup',
  2: 'nutrition',
  3: 'strength',
  4: 'arena',
}

type Props = {
  onSaved: (doc: JourneyProgressPathDoc) => void
}

function getMapRoot() {
  return document.querySelector<HTMLElement>('[data-journey-map]')
}

function artEl(zone: HTMLElement) {
  return (
    zone.querySelector<HTMLElement>('.journey-art:not(.journey-art--progress)') ??
    zone.querySelector<HTMLElement>('.journey-art')
  )
}

/** Toque → ponto na arte da zona sob o dedo (ou a mais próxima). */
function clientToArtPt(
  clientX: number,
  clientY: number,
  mapRoot: HTMLElement,
): JourneyProgressPt | null {
  const zones = [...mapRoot.querySelectorAll<HTMLElement>('[data-journey-zone]')]
  let best: { week: 1 | 2 | 3 | 4; art: HTMLElement; score: number } | null = null

  for (const zone of zones) {
    const id = zone.getAttribute('data-journey-zone') as ZoneId | null
    const weekEntry = Object.entries(ZONE_BY_WEEK).find(([, z]) => z === id)
    const week = weekEntry ? (Number(weekEntry[0]) as 1 | 2 | 3 | 4) : null
    if (!week) continue
    const art = artEl(zone)
    if (!art) continue
    const zr = zone.getBoundingClientRect()
    const inside =
      clientX >= zr.left &&
      clientX <= zr.right &&
      clientY >= zr.top &&
      clientY <= zr.bottom
    const cx = (zr.left + zr.right) / 2
    const cy = (zr.top + zr.bottom) / 2
    const score = inside ? -1 : Math.hypot(clientX - cx, clientY - cy)
    if (!best || score < best.score) best = { week, art, score }
  }

  if (!best) return null
  const r = best.art.getBoundingClientRect()
  const x = ((clientX - r.left) / Math.max(1, r.width)) * 100
  const y = ((clientY - r.top) / Math.max(1, r.height)) * 100
  return {
    week: best.week,
    x: Math.min(100, Math.max(0, x)),
    y: Math.min(100, Math.max(0, y)),
  }
}

/** Ponto da arte → coords atuais da tela (acompanha o scroll). */
function artPtToClient(p: JourneyProgressPt, mapRoot: HTMLElement): { x: number; y: number } | null {
  const zone = mapRoot.querySelector<HTMLElement>(`[data-journey-zone="${ZONE_BY_WEEK[p.week]}"]`)
  const art = zone ? artEl(zone) : null
  if (!art) return null
  const r = art.getBoundingClientRect()
  return {
    x: r.left + (p.x / 100) * r.width,
    y: r.top + (p.y / 100) * r.height,
  }
}

function hitDaysNear(clientX: number, clientY: number, mapRoot: HTMLElement) {
  for (let day = 1; day <= 28; day += 1) {
    const el = mapRoot.querySelector<HTMLElement>(`[data-journey-day="${day}"]`)
    if (!el) continue
    const r = el.getBoundingClientRect()
    const cx = r.left + r.width / 2
    const cy = r.top + r.height / 2
    if (Math.hypot(clientX - cx, clientY - cy) <= HIT_RADIUS_PX) markPathDayHit(day)
  }
}

function autoScrollToward(clientY: number, mapRoot: HTMLElement) {
  const scroller = mapRoot.closest('.mobile-main, .main') as HTMLElement | null
  if (!scroller) return
  const s = scroller.getBoundingClientRect()
  const edge = 120
  if (clientY < s.top + edge + 40) {
    scroller.scrollTop = Math.max(0, scroller.scrollTop - 40)
  } else if (clientY > s.bottom - edge) {
    scroller.scrollTop += 24
  }
}

function collectDayTargets(mapRoot: HTMLElement): Map<number, JourneyProgressPt> {
  const out = new Map<number, JourneyProgressPt>()
  for (let day = 1; day <= 28; day += 1) {
    const el = mapRoot.querySelector<HTMLElement>(`[data-journey-day="${day}"]`)
    if (!el) continue
    const r = el.getBoundingClientRect()
    const pt = clientToArtPt(r.left + r.width / 2, r.top + r.height / 2, mapRoot)
    out.set(day, pt ?? { week: weekOfDay(day), x: 50, y: 50 })
  }
  return out
}

function draftToScreenPath(draft: readonly JourneyProgressPt[], mapRoot: HTMLElement): string {
  if (draft.length < 2) return ''
  const parts: string[] = []
  for (const p of draft) {
    const c = artPtToClient(p, mapRoot)
    if (!c) continue
    parts.push(`${parts.length ? 'L' : 'M'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
  }
  return parts.length >= 2 ? parts.join(' ') : ''
}

export function JourneyPathDrawOverlay({ onSaved }: Props) {
  const [active, setActive] = useState(isPathDrawMode)
  const [draft, setDraft] = useState<JourneyProgressPt[]>(() => [...getPathDraft()])
  const [hits, setHits] = useState(() => new Set(getPathHitDays()))
  const [saveOpen, setSaveOpen] = useState(false)
  const [warn, setWarn] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [scrollTick, setScrollTick] = useState(0)
  const drawingRef = useRef(false)
  const lastClientRef = useRef<{ x: number; y: number } | null>(null)
  const lastArtRef = useRef<JourneyProgressPt | null>(null)
  const reached28 = useRef(false)
  const rafRef = useRef(0)
  const pendingRef = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    return subscribePathDraw(() => {
      setActive(isPathDrawMode())
      setDraft([...getPathDraft()])
      setHits(new Set(getPathHitDays()))
    })
  }, [])

  useEffect(() => {
    if (!active) {
      drawingRef.current = false
      return
    }
    getMapRoot()?.querySelector<HTMLElement>('[data-journey-day="1"]')?.scrollIntoView({
      block: 'center',
      behavior: 'smooth',
    })
  }, [active])

  useEffect(() => {
    if (!active) return
    const scroller = getMapRoot()?.closest('.mobile-main, .main')
    const onScroll = () => setScrollTick((n) => n + 1)
    scroller?.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      scroller?.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [active])

  useEffect(() => {
    if (hits.has(28) && draft.length > 8 && !reached28.current) {
      reached28.current = true
      drawingRef.current = false
      const missing: number[] = []
      for (let d = 1; d <= 28; d += 1) if (!hits.has(d)) missing.push(d)
      setWarn(
        missing.length
          ? `Faltou passar perto dos dias: ${missing.join(', ')}. Pode salvar mesmo assim.`
          : '',
      )
      setSaveOpen(true)
    }
  }, [hits, draft.length])

  const flushPoint = useCallback((clientX: number, clientY: number) => {
    const mapRoot = getMapRoot()
    if (!mapRoot) return

    const lastC = lastClientRef.current
    // Amostra densa o bastante para o traço acompanhar o dedo
    if (lastC && Math.hypot(clientX - lastC.x, clientY - lastC.y) < 2) return
    lastClientRef.current = { x: clientX, y: clientY }

    const pt = clientToArtPt(clientX, clientY, mapRoot)
    if (!pt) return

    // Evita “pulo” absurdo entre semanas distantes no mesmo frame
    const lastA = lastArtRef.current
    if (lastA && lastA.week !== pt.week) {
      const jump = Math.hypot(pt.x - lastA.x, pt.y - lastA.y)
      // week change is normal at seams; only skip if nonsense
      if (jump > 140) return
    }
    lastArtRef.current = pt
    appendPathDraft([pt])
    hitDaysNear(clientX, clientY, mapRoot)
    autoScrollToward(clientY, mapRoot)
  }, [])

  const queuePoint = useCallback(
    (clientX: number, clientY: number) => {
      pendingRef.current = { x: clientX, y: clientY }
      if (rafRef.current) return
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = 0
        const p = pendingRef.current
        pendingRef.current = null
        if (p && drawingRef.current) flushPoint(p.x, p.y)
      })
    },
    [flushPoint],
  )

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!active || saveOpen) return
      if ((e.target as HTMLElement).closest('button')) return
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      drawingRef.current = true
      lastClientRef.current = null
      lastArtRef.current = null
      flushPoint(e.clientX, e.clientY)
    },
    [active, saveOpen, flushPoint],
  )

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!drawingRef.current || saveOpen) return
      e.preventDefault()
      // Vários pontos por evento se o dedo andou muito (evita traços soltos)
      const last = lastClientRef.current
      if (last) {
        const dist = Math.hypot(e.clientX - last.x, e.clientY - last.y)
        if (dist > 18) {
          const steps = Math.min(6, Math.ceil(dist / 12))
          for (let i = 1; i <= steps; i += 1) {
            const t = i / steps
            flushPoint(last.x + (e.clientX - last.x) * t, last.y + (e.clientY - last.y) * t)
          }
          return
        }
      }
      queuePoint(e.clientX, e.clientY)
    },
    [saveOpen, flushPoint, queuePoint],
  )

  const onPointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    drawingRef.current = false
    lastClientRef.current = null
    lastArtRef.current = null
    pendingRef.current = null
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
  }, [])

  const cancel = () => {
    stopPathDrawMode()
    setSaveOpen(false)
    reached28.current = false
    setMsg('')
    setWarn('')
  }

  const redo = () => {
    resetPathDraft()
    reached28.current = false
    setSaveOpen(false)
    setWarn('')
    setMsg('')
    lastArtRef.current = null
    lastClientRef.current = null
    getMapRoot()?.querySelector<HTMLElement>('[data-journey-day="1"]')?.scrollIntoView({
      block: 'center',
      behavior: 'smooth',
    })
  }

  const save = async () => {
    const mapRoot = getMapRoot()
    const pts = getPathDraft()
    if (!mapRoot || pts.length < 2) {
      setMsg('Traço curto demais — desenhe do dia 1 ao 28.')
      return
    }
    setBusy(true)
    setMsg('')
    const targets = collectDayTargets(mapRoot)
    const dayMarks = computeDayMarks(pts, targets)
    const doc: JourneyProgressPathDoc = {
      version: 1,
      points: pts.map((p) => ({ ...p })),
      dayMarks,
      updatedAt: new Date().toISOString(),
    }
    const cloud = await publishJourneyProgressPath(doc)
    const repo = await publishJourneyProgressPathToRepo(doc)
    setBusy(false)
    if (!cloud.ok && !repo.ok) {
      setMsg(`Não salvou: ${cloud.message} / ${repo.message}`)
      return
    }
    setMsg(
      [
        cloud.ok ? 'Firebase ok' : `Firebase: ${cloud.message}`,
        repo.ok ? 'código/GitHub ok' : `repo: ${repo.message}`,
      ].join(' · '),
    )
    onSaved(doc)
    window.setTimeout(() => {
      stopPathDrawMode()
      setSaveOpen(false)
    }, 900)
  }

  const screenPath = useMemo(() => {
    const mapRoot = getMapRoot()
    if (!mapRoot) return ''
    return draftToScreenPath(draft, mapRoot)
  }, [draft, scrollTick])

  if (!active) return null

  const vw = typeof window !== 'undefined' ? window.innerWidth : 390
  const vh = typeof window !== 'undefined' ? window.innerHeight : 844

  return (
    <>
      <div
        className="journey-path-draw-layer"
        data-journey-path-draw
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className="journey-path-draw-hint">
          Traçar pista · dias {hits.size}/28
          <button
            type="button"
            className="btn btn-ghost"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={cancel}
          >
            Cancelar
          </button>
        </div>
        <svg
          className="journey-path-draw-svg"
          viewBox={`0 0 ${vw} ${vh}`}
          preserveAspectRatio="none"
          aria-hidden
        >
          {screenPath ? (
            <>
              <path className="journey-path-draw-glow" d={screenPath} />
              <path className="journey-path-draw-edge" d={screenPath} />
              <path className="journey-path-draw-core" d={screenPath} />
            </>
          ) : null}
        </svg>
      </div>

      {saveOpen ? (
        <div className="journey-path-save-modal" role="dialog" aria-modal="true">
          <div className="journey-path-save-card card stack-sm">
            <h2 className="display h2" style={{ margin: 0 }}>
              Salvar caminho?
            </h2>
            <p className="muted" style={{ margin: 0 }}>
              Essa pista vira a linha preta com neon do progresso para todos.
            </p>
            {warn ? <p className="form-error">{warn}</p> : null}
            {msg ? <p className="muted">{msg}</p> : null}
            <div className="form-row" style={{ gap: '0.5rem' }}>
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={redo}>
                Refazer
              </button>
              <button type="button" className="btn btn-ghost" disabled={busy} onClick={cancel}>
                Não
              </button>
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>
                {busy ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
