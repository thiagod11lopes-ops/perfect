import { useCallback, useEffect, useRef, useState } from 'react'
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

type ScreenPt = { x: number; y: number }

function getMapRoot() {
  return document.querySelector<HTMLElement>('[data-journey-map]')
}

/** Converte toque → ponto na arte; se estiver na zona (mesmo fora da arte), projeta/clamp. */
function clientToArtPt(
  clientX: number,
  clientY: number,
  mapRoot: HTMLElement,
): JourneyProgressPt | null {
  const zones = [...mapRoot.querySelectorAll<HTMLElement>('[data-journey-zone]')]
  let best: { week: 1 | 2 | 3 | 4; art: HTMLElement; dist: number } | null = null

  for (const zone of zones) {
    const id = zone.getAttribute('data-journey-zone') as ZoneId | null
    const weekEntry = Object.entries(ZONE_BY_WEEK).find(([, z]) => z === id)
    const week = weekEntry ? (Number(weekEntry[0]) as 1 | 2 | 3 | 4) : null
    if (!week) continue
    const art =
      zone.querySelector<HTMLElement>('.journey-art:not(.journey-art--progress)') ??
      zone.querySelector<HTMLElement>('.journey-art')
    if (!art) continue
    const zr = zone.getBoundingClientRect()
    const ar = art.getBoundingClientRect()
    // Prefer zona sob o dedo; senão a mais próxima.
    const inside =
      clientX >= zr.left - 4 &&
      clientX <= zr.right + 4 &&
      clientY >= zr.top - 4 &&
      clientY <= zr.bottom + 4
    const cx = (zr.left + zr.right) / 2
    const cy = (zr.top + zr.bottom) / 2
    const dist = inside ? 0 : Math.hypot(clientX - cx, clientY - cy)
    if (!best || dist < best.dist) best = { week, art, dist }
    void ar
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

function hitDaysNear(clientX: number, clientY: number, mapRoot: HTMLElement) {
  for (let day = 1; day <= 28; day += 1) {
    const el = mapRoot.querySelector<HTMLElement>(`[data-journey-day="${day}"]`)
    if (!el) continue
    const r = el.getBoundingClientRect()
    const cx = r.left + r.width / 2
    const cy = r.top + r.height / 2
    if (Math.hypot(clientX - cx, clientY - cy) <= HIT_RADIUS_PX) {
      markPathDayHit(day)
    }
  }
}

function autoScrollToward(clientY: number, mapRoot: HTMLElement) {
  const scroller = mapRoot.closest('.mobile-main, .main') as HTMLElement | null
  if (!scroller) return
  const s = scroller.getBoundingClientRect()
  const edge = 110
  if (clientY < s.top + edge + 48) {
    scroller.scrollTop = Math.max(0, scroller.scrollTop - 36)
  } else if (clientY > s.bottom - edge) {
    scroller.scrollTop += 22
  }
}

function collectDayTargets(mapRoot: HTMLElement): Map<number, JourneyProgressPt> {
  const out = new Map<number, JourneyProgressPt>()
  for (let day = 1; day <= 28; day += 1) {
    const el = mapRoot.querySelector<HTMLElement>(`[data-journey-day="${day}"]`)
    if (!el) continue
    const r = el.getBoundingClientRect()
    const pt = clientToArtPt(r.left + r.width / 2, r.top + r.height / 2, mapRoot)
    if (pt) out.set(day, pt)
    else out.set(day, { week: weekOfDay(day), x: 50, y: 50 })
  }
  return out
}

function screenPathD(pts: ScreenPt[]) {
  if (pts.length < 2) return ''
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`
  for (let i = 1; i < pts.length; i += 1) {
    d += ` L ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`
  }
  return d
}

export function JourneyPathDrawOverlay({ onSaved }: Props) {
  const [active, setActive] = useState(isPathDrawMode)
  const [draftLen, setDraftLen] = useState(() => getPathDraft().length)
  const [hits, setHits] = useState(() => new Set(getPathHitDays()))
  const [saveOpen, setSaveOpen] = useState(false)
  const [warn, setWarn] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  /** Traço imediato na tela (coords do viewport) — não depende da conversão arte. */
  const [screenPts, setScreenPts] = useState<ScreenPt[]>([])
  const drawingRef = useRef(false)
  const lastRef = useRef<ScreenPt | null>(null)
  const reached28 = useRef(false)

  useEffect(() => {
    return subscribePathDraw(() => {
      setActive(isPathDrawMode())
      setDraftLen(getPathDraft().length)
      setHits(new Set(getPathHitDays()))
    })
  }, [])

  useEffect(() => {
    if (!active) {
      setScreenPts([])
      drawingRef.current = false
      return
    }
    const mapRoot = getMapRoot()
    const d1 = mapRoot?.querySelector<HTMLElement>('[data-journey-day="1"]')
    d1?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [active])

  useEffect(() => {
    if (hits.has(28) && draftLen > 8 && !reached28.current) {
      reached28.current = true
      drawingRef.current = false
      const missing = []
      for (let d = 1; d <= 28; d += 1) if (!hits.has(d)) missing.push(d)
      setWarn(
        missing.length
          ? `Faltou passar perto dos dias: ${missing.join(', ')}. Pode salvar mesmo assim.`
          : '',
      )
      setSaveOpen(true)
    }
  }, [hits, draftLen])

  const ingest = useCallback((clientX: number, clientY: number) => {
    const mapRoot = getMapRoot()
    if (!mapRoot) return
    const last = lastRef.current
    if (last && Math.hypot(clientX - last.x, clientY - last.y) < 3) return
    lastRef.current = { x: clientX, y: clientY }
    setScreenPts((prev) => [...prev, { x: clientX, y: clientY }])
    const pt = clientToArtPt(clientX, clientY, mapRoot)
    if (pt) appendPathDraft([pt])
    hitDaysNear(clientX, clientY, mapRoot)
    autoScrollToward(clientY, mapRoot)
  }, [])

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!active || saveOpen) return
      if ((e.target as HTMLElement).closest('button')) return
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      drawingRef.current = true
      lastRef.current = null
      ingest(e.clientX, e.clientY)
    },
    [active, saveOpen, ingest],
  )

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!drawingRef.current || saveOpen) return
      e.preventDefault()
      ingest(e.clientX, e.clientY)
    },
    [saveOpen, ingest],
  )

  const onPointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    drawingRef.current = false
    lastRef.current = null
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
  }, [])

  const cancel = () => {
    stopPathDrawMode()
    setSaveOpen(false)
    setScreenPts([])
    reached28.current = false
    setMsg('')
    setWarn('')
  }

  const redo = () => {
    resetPathDraft()
    reached28.current = false
    setSaveOpen(false)
    setScreenPts([])
    setWarn('')
    setMsg('')
    const d1 = getMapRoot()?.querySelector<HTMLElement>('[data-journey-day="1"]')
    d1?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }

  const save = async () => {
    const mapRoot = getMapRoot()
    const draft = getPathDraft()
    if (!mapRoot || draft.length < 2) {
      setMsg('Traço curto demais — desenhe do dia 1 ao 28.')
      return
    }
    setBusy(true)
    setMsg('')
    const targets = collectDayTargets(mapRoot)
    const dayMarks = computeDayMarks(draft, targets)
    const doc: JourneyProgressPathDoc = {
      version: 1,
      points: draft.map((p) => ({ ...p })),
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
      [cloud.ok ? 'Firebase ok' : `Firebase: ${cloud.message}`, repo.ok ? 'código/GitHub ok' : `repo: ${repo.message}`].join(
        ' · ',
      ),
    )
    onSaved(doc)
    window.setTimeout(() => {
      stopPathDrawMode()
      setSaveOpen(false)
      setScreenPts([])
    }, 900)
  }

  if (!active) return null

  const d = screenPathD(screenPts)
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
          Traçar pista · dias {hits.size}/28 · pts {screenPts.length}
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
          {d ? (
            <>
              <path className="journey-path-draw-glow" d={d} />
              <path className="journey-path-draw-edge" d={d} />
              <path className="journey-path-draw-core" d={d} />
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
