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

const HIT_RADIUS_PX = 44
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

function clientToArtPt(
  clientX: number,
  clientY: number,
  mapRoot: HTMLElement,
): JourneyProgressPt | null {
  const zones = mapRoot.querySelectorAll<HTMLElement>('[data-journey-zone]')
  for (const zone of zones) {
    const id = zone.getAttribute('data-journey-zone') as ZoneId | null
    const week = (Object.entries(ZONE_BY_WEEK).find(([, z]) => z === id)?.[0] ??
      null) as unknown as 1 | 2 | 3 | 4 | null
    if (!week) continue
    const art = zone.querySelector<HTMLElement>('.journey-art:not(.journey-art--progress)')
    if (!art) continue
    const r = art.getBoundingClientRect()
    if (clientX < r.left - 8 || clientX > r.right + 8 || clientY < r.top - 8 || clientY > r.bottom + 8) {
      continue
    }
    const x = ((clientX - r.left) / Math.max(1, r.width)) * 100
    const y = ((clientY - r.top) / Math.max(1, r.height)) * 100
    return {
      week,
      x: Math.min(100, Math.max(0, x)),
      y: Math.min(100, Math.max(0, y)),
    }
  }
  return null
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
  const edge = 96
  if (clientY < s.top + edge + 40) {
    scroller.scrollTop = Math.max(0, scroller.scrollTop - 28)
  } else if (clientY > s.bottom - edge) {
    scroller.scrollTop = scroller.scrollTop + 18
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
    else {
      const week = weekOfDay(day)
      out.set(day, { week, x: 50, y: 50 })
    }
  }
  return out
}

export function JourneyPathDrawOverlay({ onSaved }: Props) {
  const [active, setActive] = useState(isPathDrawMode)
  const [draft, setDraft] = useState(getPathDraft)
  const [hits, setHits] = useState(() => new Set(getPathHitDays()))
  const [drawing, setDrawing] = useState(false)
  const [saveOpen, setSaveOpen] = useState(false)
  const [warn, setWarn] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const lastRef = useRef<{ x: number; y: number } | null>(null)
  const reached28 = useRef(false)

  useEffect(() => {
    return subscribePathDraw(() => {
      setActive(isPathDrawMode())
      setDraft([...getPathDraft()])
      setHits(new Set(getPathHitDays()))
    })
  }, [])

  useEffect(() => {
    if (!active) return
    const mapRoot = getMapRoot()
    const d1 = mapRoot?.querySelector<HTMLElement>('[data-journey-day="1"]')
    d1?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [active])

  useEffect(() => {
    if (hits.has(28) && draft.length > 8 && !reached28.current) {
      reached28.current = true
      setDrawing(false)
      const missing = []
      for (let d = 1; d <= 28; d += 1) if (!hits.has(d)) missing.push(d)
      setWarn(
        missing.length
          ? `Faltou passar perto dos dias: ${missing.join(', ')}. Pode salvar mesmo assim.`
          : '',
      )
      setSaveOpen(true)
    }
  }, [hits, draft.length])

  const [scrollTick, setScrollTick] = useState(0)
  useEffect(() => {
    if (!active) return
    const scroller = getMapRoot()?.closest('.mobile-main, .main')
    const onScroll = () => setScrollTick((n) => n + 1)
    scroller?.addEventListener('scroll', onScroll, { passive: true })
    return () => scroller?.removeEventListener('scroll', onScroll)
  }, [active])

  const screenPath = useMemo(() => {
    const mapRoot = getMapRoot()
    if (!mapRoot || draft.length < 2) return ''
    const parts: string[] = []
    for (const p of draft) {
      const zone = mapRoot.querySelector<HTMLElement>(`[data-journey-zone="${ZONE_BY_WEEK[p.week]}"]`)
      const art = zone?.querySelector<HTMLElement>('.journey-art:not(.journey-art--progress)')
      if (!art) continue
      const r = art.getBoundingClientRect()
      const absX = r.left + (p.x / 100) * r.width
      const absY = r.top + (p.y / 100) * r.height
      parts.push(`${parts.length ? 'L' : 'M'} ${absX.toFixed(1)} ${absY.toFixed(1)}`)
    }
    return parts.join(' ')
  }, [draft, scrollTick])

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      const mapRoot = getMapRoot()
      if (!active || !mapRoot || saveOpen) return
      e.currentTarget.setPointerCapture(e.pointerId)
      setDrawing(true)
      lastRef.current = { x: e.clientX, y: e.clientY }
      const pt = clientToArtPt(e.clientX, e.clientY, mapRoot)
      if (pt) appendPathDraft([pt])
      hitDaysNear(e.clientX, e.clientY, mapRoot)
      autoScrollToward(e.clientY, mapRoot)
    },
    [active, saveOpen],
  )

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const mapRoot = getMapRoot()
      if (!drawing || !mapRoot || saveOpen) return
      const last = lastRef.current
      if (last && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 4) return
      lastRef.current = { x: e.clientX, y: e.clientY }
      const pt = clientToArtPt(e.clientX, e.clientY, mapRoot)
      if (pt) appendPathDraft([pt])
      hitDaysNear(e.clientX, e.clientY, mapRoot)
      autoScrollToward(e.clientY, mapRoot)
    },
    [drawing, saveOpen],
  )

  const onPointerUp = useCallback(() => {
    setDrawing(false)
    lastRef.current = null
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
    const d1 = getMapRoot()?.querySelector<HTMLElement>('[data-journey-day="1"]')
    d1?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }

  const save = async () => {
    const mapRoot = getMapRoot()
    if (!mapRoot || draft.length < 2) return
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
    const bits = [
      cloud.ok ? 'Firebase ok' : `Firebase: ${cloud.message}`,
      repo.ok ? 'código/GitHub ok' : `repo: ${repo.message}`,
    ]
    setMsg(bits.join(' · '))
    onSaved(doc)
    window.setTimeout(() => {
      stopPathDrawMode()
      setSaveOpen(false)
    }, 900)
  }

  if (!active) return null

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
          Traçar pista · dias {hits.size}/28 · comece no 1 e suba até o 28
          <button
            type="button"
            className="btn btn-ghost"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={cancel}
          >
            Cancelar
          </button>
        </div>
        <svg className="journey-path-draw-svg" aria-hidden>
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
