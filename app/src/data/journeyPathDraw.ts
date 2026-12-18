/** Modo DEV: traçado livre da pista 1→28 no mapa. */

export type JourneyProgressPt = {
  /** 0–100 na arte da semana */
  x: number
  /** 0–100 na arte da semana (0 = topo) */
  y: number
  /** Semana 1–4 */
  week: 1 | 2 | 3 | 4
}

type Listener = () => void
const listeners = new Set<Listener>()

let drawing = false
let draft: JourneyProgressPt[] = []
let hitDays = new Set<number>()

function emit() {
  listeners.forEach((l) => l())
}

export function subscribePathDraw(listener: Listener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function isPathDrawMode() {
  return drawing
}

export function startPathDrawMode() {
  drawing = true
  draft = []
  hitDays = new Set()
  emit()
}

export function stopPathDrawMode() {
  drawing = false
  draft = []
  hitDays = new Set()
  emit()
}

export function getPathDraft() {
  return draft
}

export function getPathHitDays() {
  return hitDays
}

export function appendPathDraft(pts: JourneyProgressPt[]) {
  if (!drawing || pts.length === 0) return
  draft = draft.concat(pts)
  emit()
}

export function markPathDayHit(day: number) {
  if (!drawing || day < 1 || day > 28) return
  if (hitDays.has(day)) return
  hitDays = new Set(hitDays)
  hitDays.add(day)
  emit()
}

export function resetPathDraft() {
  draft = []
  hitDays = new Set()
  emit()
}
