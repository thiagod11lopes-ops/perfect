import type { DayQueue } from './types'

/** Volume de um copo. */
export const WATER_CUP_ML = 300
/** Copos agrupados em cada carta de água (menos cartas, mesma meta). */
export const WATER_CARD_CUPS = 2
/** Volume de uma carta de água completa (2 copos). */
export const WATER_CARD_ML = WATER_CUP_ML * WATER_CARD_CUPS
/** Moedas por carta de água de 600 ml (a carta final de 300 ml vale metade). */
export const WATER_CARD_COINS = 20
/** Meta diária: peso (kg) × 35 ml. */
export const WATER_ML_PER_KG = 35
/** Moedas extras ao completar a meta de água do dia. */
export const WATER_MISSION_BONUS_COINS = 100

/** Momentos possíveis (manhã → noite); pos-treino e agua-descanso são mutuamente exclusivos no dia. */
export const WATER_PORTION_SUFFIXES = [
  'agua-manha',
  'agua-cafe',
  'agua-meio',
  'pos-treino',
  'agua-descanso',
  'agua-tarde',
  'agua-jantar',
  'agua-ceia',
  'agua-noite',
] as const

/** Máximo de slots de água no baralho base (antes do corte por peso). */
export const WATER_SLOT_COUNT = WATER_PORTION_SUFFIXES.length

const WATER_SUFFIX_RE =
  /-?(agua-manha|agua-cafe|agua-meio|pos-treino|agua-descanso|agua-tarde|agua-jantar|agua-ceia|agua-noite)$/

export function parseWeightKg(weight: string | undefined): number | null {
  if (!weight?.trim()) return null
  const n = Number(String(weight).replace(',', '.').trim())
  if (!Number.isFinite(n) || n <= 0) return null
  return n
}

export function dailyWaterGoalMl(weightKg: number): number {
  return Math.round(weightKg * WATER_ML_PER_KG)
}

/**
 * Copos de 300 ml no dia: o mínimo cuja soma ≥ meta e ≤ meta + 300 ml
 * (equivale a ceil(meta / 300)).
 */
export function waterCupCountForWeight(weightKg: number): number {
  const goal = dailyWaterGoalMl(weightKg)
  return Math.max(1, Math.ceil(goal / WATER_CUP_ML))
}

/** Cartas de água do dia: 2 copos (600 ml) por carta; a última leva 1 copo se a conta for ímpar. */
export function waterCardCountForWeight(weightKg: number): number {
  return Math.ceil(waterCupCountForWeight(weightKg) / WATER_CARD_CUPS)
}

/** Volume da última carta do dia: 300 ml quando o total de copos é ímpar, senão 600 ml. */
export function waterLastCardMl(weightKg: number): number {
  return waterCupCountForWeight(weightKg) % WATER_CARD_CUPS === 1 ? WATER_CUP_ML : WATER_CARD_ML
}

export function waterPlannedTotalMl(weightKg: number): number {
  return waterCupCountForWeight(weightKg) * WATER_CUP_ML
}

export function waterPortionSuffix(challengeId: string): string | null {
  const m = WATER_SUFFIX_RE.exec(challengeId)
  return m?.[1] ?? null
}

export function waterPortionIndex(challengeId: string): number | null {
  const suffix = waterPortionSuffix(challengeId)
  if (!suffix) return null
  const idx = (WATER_PORTION_SUFFIXES as readonly string[]).indexOf(suffix)
  return idx >= 0 ? idx : null
}

export function waterMissionGoalMl(weightKg: number | null): number | null {
  if (weightKg == null) return null
  return dailyWaterGoalMl(weightKg)
}

/** Volume padrão da carta de água (600 ml; a última do dia pode ser 300 ml — ver waterLastCardMl). */
export function waterMlForChallenge(
  challengeId: string,
  weightKg: number | null,
): number | undefined {
  if (weightKg == null) return undefined
  if (waterPortionIndex(challengeId) == null) return undefined
  return WATER_CARD_ML
}

export function formatWaterMl(ml: number): string {
  if (ml >= 1000 && ml % 1000 === 0) return `${ml / 1000} L`
  if (ml >= 1000) return `${(ml / 1000).toFixed(1).replace('.', ',')} L`
  return `${ml} ml`
}

/** Soma ml das cartas de água concluídas no baralho do dia. */
export function waterMlFromQueue(queue: DayQueue | undefined): number {
  if (!queue) return 0
  let total = 0
  for (const card of queue.cards) {
    if (card.status === 'completed' && card.waterMl) total += card.waterMl
  }
  return total
}

export type NextWaterDrink =
  /** Janela de uma carta de água aberta: beber agora, até `remainingMs`. */
  | { mode: 'now'; ml: number; atMinutes: number; remainingMs: number }
  /** Próxima carta de água ainda fechada: abre em `remainingMs`. */
  | { mode: 'next'; ml: number; atMinutes: number; remainingMs: number }
  | { mode: 'none' }

/**
 * Próxima hora de beber água, a partir das cartas de água do dia.
 * `now` é o relógio do app (real ou simulado); os horários das cartas são minutos desde 00:00.
 */
export function nextWaterDrink(queue: DayQueue | undefined, now: Date): NextWaterDrink {
  if (!queue) return { mode: 'none' }
  const midnight = new Date(now)
  midnight.setHours(0, 0, 0, 0)
  const at = (min: number) => midnight.getTime() + min * 60_000
  const nowMs = now.getTime()
  const water = queue.cards.filter((c) => c.kind === 'agua')

  const open = water
    .filter((c) => c.status === 'active' || c.status === 'analyzing')
    .sort((a, b) => a.windowEndMinutes - b.windowEndMinutes)[0]
  if (open) {
    return {
      mode: 'now',
      ml: open.waterMl ?? 0,
      atMinutes: open.windowEndMinutes,
      remainingMs: Math.max(0, at(open.windowEndMinutes) - nowMs),
    }
  }

  const upcoming = water
    .filter((c) => c.status === 'locked' && at(c.unlockMinutes) > nowMs)
    .sort((a, b) => a.unlockMinutes - b.unlockMinutes)[0]
  if (upcoming) {
    return {
      mode: 'next',
      ml: upcoming.waterMl ?? 0,
      atMinutes: upcoming.unlockMinutes,
      remainingMs: at(upcoming.unlockMinutes) - nowMs,
    }
  }
  return { mode: 'none' }
}

/** 75 min → "1:15:00"; 9 min 5 s → "09:05". */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

export function formatClockMinutes(min: number): string {
  const h = Math.floor(min / 60) % 24
  return `${String(h).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
}

export function crossedWaterMissionGoal(fromMl: number, toMl: number, goalMl: number): boolean {
  return fromMl < goalMl && toMl >= goalMl
}

/** Escolhe N posições distribuídas de forma homogênea entre as posições disponíveis (manhã → noite). */
export function spreadIndices(total: number, n: number): Set<number> {
  if (n >= total) return new Set(Array.from({ length: total }, (_, i) => i))
  if (n <= 1) return new Set([0])
  return new Set(Array.from({ length: n }, (_, i) => Math.round((i * (total - 1)) / (n - 1))))
}

/** Mantém N cartas de água do dia, espalhadas da manhã à noite (não só as primeiras). */
export function trimWaterChallenges<T extends { kind?: string }>(
  challenges: T[],
  waterCardCount: number,
): T[] {
  const total = challenges.filter((c) => c.kind === 'agua').length
  const keep = spreadIndices(total, waterCardCount)
  let seen = 0
  return challenges.filter((c) => {
    if (c.kind !== 'agua') return true
    return keep.has(seen++)
  })
}