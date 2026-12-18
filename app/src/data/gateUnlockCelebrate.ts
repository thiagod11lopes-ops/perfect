/** Portão entre semanas: cadeado abre com chave ao fechar o 7º dia (última carta). */

export type GateWeek = 1 | 2 | 3

type Listener = () => void
const listeners = new Set<Listener>()

const opened = new Set<GateWeek>()
const pending: GateWeek[] = []
let displaying: GateWeek | null = null

function emit() {
  listeners.forEach((l) => l())
}

export function subscribeGateUnlock(listener: Listener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Semana do portão que a virada do dia libera (7→1, 14→2, 21→3). */
export function gateWeekForViradaDay(day: number): GateWeek | null {
  if (day === 7) return 1
  if (day === 14) return 2
  if (day === 21) return 3
  return null
}

export function isGateOpen(week: number): boolean {
  return week === 1 || week === 2 || week === 3 ? opened.has(week) : false
}

export function queueGateUnlock(week: GateWeek) {
  if (opened.has(week)) return
  if (displaying === week) return
  if (pending.includes(week)) return
  pending.push(week)
  pending.sort((a, b) => a - b)
  emit()
}

export function peekGateUnlock(): GateWeek | null {
  return pending[0] ?? null
}

export function shiftGateUnlock(): GateWeek | null {
  const next = pending.shift() ?? null
  if (next) displaying = next
  emit()
  return next
}

export function markGateUnlockDone(week: GateWeek) {
  opened.add(week)
  if (displaying === week) displaying = null
  emit()
}

export function resetGateUnlockState() {
  opened.clear()
  pending.length = 0
  displaying = null
  emit()
}
