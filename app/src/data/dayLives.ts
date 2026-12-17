import type { DayQueue } from './types'

/** Corações do dia: metade das cartas (arredondada para baixo), no mínimo 1. */
export function livesTotal(cardCount: number): number {
  if (cardCount <= 0) return 0
  return Math.max(1, Math.floor(cardCount / 2))
}

/** Cartas perdidas (expiradas) no dia. */
export function livesLost(queue: DayQueue | undefined): number {
  if (!queue) return 0
  return queue.cards.filter((c) => c.status === 'expired').length
}

export interface DayLives {
  total: number
  lost: number
  left: number
  failed: boolean
}

export function dayLives(queue: DayQueue | undefined): DayLives {
  const total = livesTotal(queue?.cards.length ?? 0)
  const lost = Math.min(total, livesLost(queue))
  return { total, lost, left: total - lost, failed: Boolean(queue?.failedAt) }
}

/** Perdeu o último coração: o dia deve ser reprovado. */
export function shouldFailDay(queue: DayQueue | undefined): boolean {
  if (!queue || queue.failedAt || queue.cards.length === 0) return false
  return livesLost(queue) >= livesTotal(queue.cards.length)
}

/** Datas (YYYY-MM-DD) dos dias reprovados, em ordem. */
export function failedDateKeys(dayQueues: Record<string, DayQueue>): string[] {
  const out: string[] = []
  for (const [key, q] of Object.entries(dayQueues)) if (q.failedAt) out.push(key)
  return out.sort()
}

/** Baralhos sem os dias reprovados (não entram em estatísticas, moedas nem estrelas). */
export function activeDayQueues(dayQueues: Record<string, DayQueue>): Record<string, DayQueue> {
  if (!Object.values(dayQueues).some((q) => q.failedAt)) return dayQueues
  const out: Record<string, DayQueue> = {}
  for (const [k, q] of Object.entries(dayQueues)) if (!q.failedAt) out[k] = q
  return out
}
