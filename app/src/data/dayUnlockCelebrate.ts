/** Próximo dia do mapa: cadeado abre ao concluir a última carta do dia atual. */

type Listener = () => void
const listeners = new Set<Listener>()

/** Dias já liberados no mapa (além do dia atual do relógio). */
const unlocked = new Set<number>()
/** Animações ainda não exibidas ao abrir o mapa. */
const pending: number[] = []
/** Animações já tocadas (não repetir). */
const animated = new Set<number>()
let displaying: number | null = null

function emit() {
  listeners.forEach((l) => l())
}

export function subscribeDayUnlock(listener: Listener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function isDayNodeUnlocked(day: number): boolean {
  return unlocked.has(day)
}

/** Depois de recarregar, o próximo dia continua liberado, sem repetir a animação. */
export function ensureDayUnlocked(day: number) {
  if (day < 2 || day > 28 || unlocked.has(day)) return
  unlocked.add(day)
  animated.add(day)
  emit()
}

/** Libera o dia seguinte e agenda a animação para quando o mapa abrir. */
export function queueDayUnlock(nextDay: number) {
  if (nextDay < 2 || nextDay > 28) return
  unlocked.add(nextDay)
  if (animated.has(nextDay) || displaying === nextDay) {
    emit()
    return
  }
  if (!pending.includes(nextDay)) {
    pending.push(nextDay)
    pending.sort((a, b) => a - b)
  }
  emit()
}

export function peekDayUnlock(): number | null {
  return pending[0] ?? null
}

export function shiftDayUnlock(): number | null {
  const next = pending.shift() ?? null
  if (next != null) displaying = next
  emit()
  return next
}

export function markDayUnlockDone(day: number) {
  unlocked.add(day)
  animated.add(day)
  if (displaying === day) displaying = null
  emit()
}

export function resetDayUnlockState() {
  unlocked.clear()
  pending.length = 0
  animated.clear()
  displaying = null
  emit()
}
