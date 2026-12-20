import { WEEK_UNLOCK_COINS } from './coinEconomy'
import { isGameCard } from './dayGames'
import type { DayCard, DayQueue } from './types'
import { diffDays, failedDaysBefore, parseISODate } from '../utils/dates'
import { CHALLENGE_FINALE_FAIL_GATE, evaluateWeekGate, type ChallengeFinaleOutcome } from './week1Fail'
import { weekEssentials } from './weekEssentials'

/** Meta de encerramento do ciclo de 28 dias (4× unlock semanal). */
export const CHALLENGE_FINALE_MIN_COINS = WEEK_UNLOCK_COINS * 4

export type ChallengeFinalePending = {
  outcome: ChallengeFinaleOutcome
  /** Motivo da reprovação (moedas ou essencial); sem isso usa o texto padrão. */
  message?: string
}

export function isSonoRoutineChallengeId(challengeId: string): boolean {
  return challengeId.endsWith('-sono')
}

export function challengeDayIndexForDateKey(
  startDate: string,
  dateKey: string,
  devMode: boolean,
  devDay: number,
  failedDates: readonly string[] = [],
): number {
  if (devMode) return Math.max(1, Math.min(28, devDay))
  const date = parseISODate(dateKey)
  return diffDays(parseISODate(startDate), date) + 1 - failedDaysBefore(failedDates, date)
}

function sortRoutineCards(cards: DayCard[]): DayCard[] {
  return [...cards].sort((a, b) => {
    if (a.windowStartMinutes !== b.windowStartMinutes) {
      return a.windowStartMinutes - b.windowStartMinutes
    }
    if (a.windowEndMinutes !== b.windowEndMinutes) {
      return a.windowEndMinutes - b.windowEndMinutes
    }
    return a.challengeId.localeCompare(b.challengeId)
  })
}

/** Carta de sono quando existe; senão a última rotina por horário (mesma ordem da UI). */
export function canonicalFinaleRoutineCard(queue: DayQueue): DayCard | null {
  const routine = queue.cards.filter((c) => !isGameCard(c))
  if (!routine.length) return null
  const sono = routine.find((c) => isSonoRoutineChallengeId(c.challengeId))
  if (sono) return sono
  return sortRoutineCards(routine).at(-1) ?? null
}

/** Última carta de rotina do baralho (por horário). */
export function lastRoutineCardInQueue(queue: DayQueue): DayCard | null {
  const routine = queue.cards.filter((c) => !isGameCard(c))
  if (!routine.length) return null
  return sortRoutineCards(routine).at(-1) ?? null
}

type RoutineChallengeLike = {
  id: string
  windowStartMinutes?: number
  unlockHour?: number
}

/** Id da rotina que encerra o dia 28 no DEV (sono priorizado). */
export function finaleRoutineChallengeId(
  routineChallenges: RoutineChallengeLike[],
): string | null {
  const sono = routineChallenges.find((c) => isSonoRoutineChallengeId(c.id))
  if (sono) return sono.id
  const sorted = [...routineChallenges].sort(
    (a, b) =>
      (a.windowStartMinutes ?? (a.unlockHour ?? 0) * 60) -
      (b.windowStartMinutes ?? (b.unlockHour ?? 0) * 60),
  )
  return sorted.at(-1)?.id ?? null
}

/**
 * Dia 28: carta `-sono` confirmada sempre encerra o ciclo (sem checar outras cartas).
 * Fallback: última rotina canônica do baralho.
 */
export function shouldTriggerChallengeFinale(
  queue: DayQueue,
  challengeId: string,
  dayIndex: number,
): boolean {
  if (dayIndex !== 28) return false
  const card = queue.cards.find((c) => c.challengeId === challengeId)
  if (!card || isGameCard(card)) return false

  if (isSonoRoutineChallengeId(challengeId)) {
    return true
  }

  const canonical = canonicalFinaleRoutineCard(queue)
  return canonical?.challengeId === challengeId
}

/** @deprecated use shouldTriggerChallengeFinale */
export function isFinaleLastRoutineCompletion(
  queue: DayQueue,
  challengeId: string,
  dayIndex: number,
): boolean {
  return shouldTriggerChallengeFinale(queue, challengeId, dayIndex)
}

export function finaleOutcomeFromCoins(totalCoins: number): ChallengeFinaleOutcome {
  return totalCoins >= CHALLENGE_FINALE_MIN_COINS ? 'success' : 'fail'
}

/** Resultado do dia 28: moedas >= 12.000 e essencial da semana 4 cumprido (fora do DEV). */
export function finaleResult(opts: {
  totalCoins: number
  dayQueues: Record<string, DayQueue>
  startDate: string
  devMode: boolean
  restDateKeys?: Record<string, boolean> | null
}): ChallengeFinalePending {
  const essentials = opts.devMode
    ? null
    : weekEssentials(opts.dayQueues, opts.startDate, 4, opts.restDateKeys)
  const fail = evaluateWeekGate(CHALLENGE_FINALE_FAIL_GATE, opts.totalCoins, essentials)
  return fail ? { outcome: 'fail', message: fail.message } : { outcome: 'success' }
}

export function challengeFinaleFailCopy() {
  return CHALLENGE_FINALE_FAIL_GATE
}
