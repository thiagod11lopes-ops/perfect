import { getTodayChallenges } from './dailyChallenges'
import type { DayQueue } from './types'
import { failedDateKeys } from './dayLives'
import { dateForChallengeDay, isChallengeRestDay, toISODate } from '../utils/dates'

/**
 * Piso semanal do essencial: treino, dieta e sono pesam mais nas moedas e também
 * precisam ser cumpridos — moedas de água, jogos e hábitos leves não substituem.
 */
export const ESSENTIAL_MIN_PCT = { treino: 75, dieta: 70, sono: 70 } as const

export type EssentialKey = keyof typeof ESSENTIAL_MIN_PCT

export type EssentialTally = {
  done: number
  expected: number
  /** Mínimo de cartas concluídas para passar no portão. */
  required: number
}

export type WeekEssentials = Record<EssentialKey, EssentialTally>

export const ESSENTIAL_ORDER: EssentialKey[] = ['treino', 'dieta', 'sono']

export const ESSENTIAL_LABEL: Record<EssentialKey, { plural: string; singular: string }> = {
  treino: { plural: 'treinos', singular: 'treino' },
  dieta: { plural: 'refeições', singular: 'refeição' },
  sono: { plural: 'noites de sono', singular: 'noite de sono' },
}

type CardLike = { id?: string; challengeId?: string; kind: string }

export function essentialKeyOf(card: CardLike): EssentialKey | null {
  const id = card.id ?? card.challengeId ?? ''
  if (id.endsWith('-sono')) return 'sono'
  if (card.kind === 'treino') return 'treino'
  if (card.kind === 'dieta') return 'dieta'
  return null
}

export function requiredForExpected(expected: number, pct: number): number {
  return Math.ceil((expected * pct) / 100 - 1e-9)
}

/**
 * Conta, nos 7 dias da semana do desafio, quantas cartas essenciais eram esperadas
 * (pelo baralho oficial e pelos dias de descanso) e quantas foram concluídas.
 */
export function weekEssentials(
  dayQueues: Record<string, DayQueue>,
  startDate: string,
  week: 1 | 2 | 3 | 4,
  restDateKeys?: Record<string, boolean> | null,
): WeekEssentials {
  const tally: WeekEssentials = {
    treino: { done: 0, expected: 0, required: 0 },
    dieta: { done: 0, expected: 0, required: 0 },
    sono: { done: 0, expected: 0, required: 0 },
  }
  const failed = failedDateKeys(dayQueues)
  for (let i = 0; i < 7; i++) {
    // Dias reprovados são refeitos: o dia N do desafio usa a data da tentativa válida.
    const date = dateForChallengeDay(startDate, (week - 1) * 7 + i + 1, failed)
    const isRest = isChallengeRestDay(date, restDateKeys)
    for (const c of getTodayChallenges(week, date.getDay(), isRest)) {
      const key = essentialKeyOf(c)
      if (key) tally[key].expected += 1
    }
    const queue = dayQueues[toISODate(date)]
    if (!queue) continue
    for (const c of queue.cards) {
      if (c.status !== 'completed') continue
      const key = essentialKeyOf(c)
      if (key) tally[key].done += 1
    }
  }
  for (const key of ESSENTIAL_ORDER) {
    tally[key].required = requiredForExpected(tally[key].expected, ESSENTIAL_MIN_PCT[key])
    // Nunca exige mais do que o possível.
    tally[key].done = Math.min(tally[key].done, tally[key].expected)
  }
  return tally
}

/** Primeiro essencial abaixo do piso, ou null se todos cumpridos. */
export function essentialShortfall(
  essentials: WeekEssentials,
): { key: EssentialKey; tally: EssentialTally } | null {
  for (const key of ESSENTIAL_ORDER) {
    const tally = essentials[key]
    if (tally.expected > 0 && tally.done < tally.required) return { key, tally }
  }
  return null
}

export function essentialShortfallMessage(
  goal: string,
  shortfall: { key: EssentialKey; tally: EssentialTally },
): string {
  const { key, tally } = shortfall
  return `Para ${goal} é preciso cumprir o essencial da semana: pelo menos ${tally.required} de ${tally.expected} ${ESSENTIAL_LABEL[key].plural} (você fez ${tally.done}). Moedas de água, jogos e hábitos leves não substituem treino, dieta e sono.`
}
