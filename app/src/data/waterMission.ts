import type { DayQueue } from './types'

/** Volume fixo por carta de água (copo). */
export const WATER_CUP_ML = 300
/** Meta diária: peso (kg) × 35 ml. */
export const WATER_ML_PER_KG = 35
/** Moedas extras ao completar a meta de água do dia. */
export const WATER_MISSION_BONUS_COINS = 100

/** Momentos possíveis (manhã → noite); pos-treino e agua-descanso são mutuamente exclusivos no dia. */
export const WATER_PORTION_SUFFIXES = [
  'agua-manha',
  'agua-cafe',
  'agua-colacao',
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
  /-?(agua-manha|agua-cafe|agua-colacao|agua-meio|pos-treino|agua-descanso|agua-tarde|agua-jantar|agua-ceia|agua-noite)$/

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
export function waterCardCountForWeight(weightKg: number): number {
  const goal = dailyWaterGoalMl(weightKg)
  return Math.max(1, Math.ceil(goal / WATER_CUP_ML))
}

export function waterPlannedTotalMl(weightKg: number): number {
  return waterCardCountForWeight(weightKg) * WATER_CUP_ML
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

/** Volume da carta de água ativa (sempre 300 ml quando a carta entra no dia). */
export function waterMlForChallenge(
  challengeId: string,
  weightKg: number | null,
): number | undefined {
  if (weightKg == null) return undefined
  if (waterPortionIndex(challengeId) == null) return undefined
  return WATER_CUP_ML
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

export function crossedWaterMissionGoal(fromMl: number, toMl: number, goalMl: number): boolean {
  return fromMl < goalMl && toMl >= goalMl
}

/** Mantém só as primeiras N cartas de água do dia (ordem manhã → noite). */
export function trimWaterChallenges<T extends { kind?: string }>(
  challenges: T[],
  waterCardCount: number,
): T[] {
  let kept = 0
  return challenges.filter((c) => {
    if (c.kind !== 'agua') return true
    if (kept >= waterCardCount) return false
    kept++
    return true
  })
}