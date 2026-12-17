import { dateForChallengeDay, toISODate } from '../utils/dates'
import type { DayQueue } from './types'

/** Jornada completa: 13 fases de 28 dias (364 dias). Só a fase 1 tem mapa por enquanto. */
export interface JourneyPhase {
  n: number
  name: string
  startDay: number
  endDay: number
}

const PHASE_NAMES = [
  'Transformação',
  'Disciplina',
  'Condicionamento',
  'Alimentação',
  'Força',
  'Equilíbrio',
  'Resistência',
  'Consistência',
  'Evolução',
  'Qualidade de Vida',
  'Superação',
  'Autonomia',
  'O Seu Melhor',
] as const

export const JOURNEY_PHASES: readonly JourneyPhase[] = PHASE_NAMES.map((name, i) => ({
  n: i + 1,
  name,
  startDay: i * 28 + 1,
  endDay: (i + 1) * 28,
}))

/** Fase que o app já desenha em mapa (as demais virão depois). */
export const MAPPED_PHASE: JourneyPhase = JOURNEY_PHASES[0]

export type ZoneId = 'warmup' | 'nutrition' | 'strength' | 'arena'

export interface JourneyZone {
  id: ZoneId
  week: 1 | 2 | 3 | 4
  name: string
  tagline: string
}

/** Cenário de cada semana da fase 1. */
export const PHASE1_ZONES: readonly JourneyZone[] = [
  { id: 'warmup', week: 1, name: 'Aquecimento', tagline: 'Acorde o corpo' },
  { id: 'nutrition', week: 2, name: 'Nutrição', tagline: 'Comida de verdade' },
  { id: 'strength', week: 3, name: 'Força', tagline: 'Peso na barra' },
  { id: 'arena', week: 4, name: 'Arena de Finalização', tagline: 'Hora de fechar' },
]

/** Dias que já distribuem cartas pelo mapa (os demais virão depois). */
export const DECK_ENABLED_DAYS: readonly number[] = [1]

/** Chave só dos testes E2E: libera o baralho em todos os dias. */
const E2E_ALL_DAYS_KEY = 'perfect-e2e-deck-all-days'

export function isDeckEnabled(day: number): boolean {
  if (DECK_ENABLED_DAYS.includes(day)) return true
  try {
    return localStorage.getItem(E2E_ALL_DAYS_KEY) === '1'
  } catch {
    return false
  }
}

/** O 7º dia de cada semana é a virada. */
export function isViradaDay(day: number): boolean {
  return day % 7 === 0
}

export function weekOfDay(day: number): 1 | 2 | 3 | 4 {
  return Math.min(4, Math.max(1, Math.ceil(day / 7))) as 1 | 2 | 3 | 4
}

export function dayDateKey(
  startDate: string,
  day: number,
  failedDates: readonly string[] = [],
): string {
  return toISODate(dateForChallengeDay(startDate, day, failedDates))
}

export type DayStars = 0 | 1 | 2 | 3

export interface DayRecap {
  completed: number
  lost: number
  total: number
  /** Fração (0–100) de cartas concluídas. */
  pct: number
  stars: DayStars
}

/** 60% das cartas = 1 estrela, 80% = 2, 90% = 3 (abaixo de 60%, nenhuma). */
export function starsForRatio(ratio: number): DayStars {
  return ratio >= 0.9 ? 3 : ratio >= 0.8 ? 2 : ratio >= 0.6 ? 1 : 0
}

/** Resumo de um dia já fechado: estrelas pela fração de cartas concluídas. */
export function dayRecap(queue: DayQueue | undefined): DayRecap {
  const cards = queue?.cards ?? []
  const total = cards.length
  const completed = cards.filter((c) => c.status === 'completed').length
  const lost = cards.filter((c) => c.status === 'expired').length
  const ratio = total === 0 || queue?.failedAt ? 0 : completed / total
  return { completed, lost, total, pct: Math.round(ratio * 100), stars: starsForRatio(ratio) }
}

export type NodeState = 'done' | 'current' | 'future' | 'locked'

/**
 * done = dia já passado; current = dia de hoje; locked = dia futuro de semana ainda
 * não liberada por moedas; future = dia futuro de semana liberada.
 */
export function nodeState(
  day: number,
  currentDay: number,
  unlockedWeek: number,
): NodeState {
  if (day < currentDay) return 'done'
  if (day === currentDay) return 'current'
  return weekOfDay(day) > unlockedWeek ? 'locked' : 'future'
}


/** Ponto em % da caixa da zona (x: 0–100 da largura, y: 0–100 da altura). */
export interface ZonePt {
  x: number
  y: number
}

/**
 * Pista dos dias: entra/sai perto do centro para continuidade entre semanas,
 * mas com amplitude baixa (~44–56%) para ficar no chão livre entre aparelhos
 * — sem atravessar racks, mesas, esteiras etc.
 */
export const WEEK1_ART_PATH: readonly ZonePt[] = [
  { x: 50.0, y: 98.5 },
  { x: 50.0, y: 93.0 },
  { x: 52.0, y: 87.0 },
  { x: 54.5, y: 81.0 },
  { x: 55.5, y: 75.0 },
  { x: 53.5, y: 69.0 },
  { x: 50.0, y: 63.0 },
  { x: 46.5, y: 57.0 },
  { x: 44.5, y: 51.0 },
  { x: 46.0, y: 45.0 },
  { x: 49.5, y: 39.0 },
  { x: 53.5, y: 33.0 },
  { x: 55.0, y: 27.0 },
  { x: 53.0, y: 21.0 },
  { x: 50.5, y: 15.0 },
  { x: 50.0, y: 9.0 },
  { x: 50.0, y: 4.0 },
  { x: 50.0, y: 2.0 },
]

/** Nutrição: corredor laranja central; desvia de geladeiras/mesas nas laterais. */
export const NUTRITION_ART_PATH: readonly ZonePt[] = [
  { x: 50.0, y: 98.5 },
  { x: 50.0, y: 93.0 },
  { x: 48.0, y: 87.0 },
  { x: 46.0, y: 80.0 },
  { x: 47.5, y: 73.0 },
  { x: 51.0, y: 66.0 },
  { x: 54.0, y: 59.0 },
  { x: 53.0, y: 52.0 },
  { x: 49.0, y: 45.0 },
  { x: 46.5, y: 38.0 },
  { x: 48.0, y: 31.0 },
  { x: 51.5, y: 24.0 },
  { x: 52.5, y: 17.0 },
  { x: 50.5, y: 10.0 },
  { x: 50.0, y: 4.0 },
  { x: 50.0, y: 2.0 },
]

/** Força: corredor entre racks; evita bancos que avançam para o centro. */
export const STRENGTH_ART_PATH: readonly ZonePt[] = [
  { x: 50.0, y: 98.5 },
  { x: 50.0, y: 93.0 },
  { x: 51.5, y: 87.0 },
  { x: 53.5, y: 80.0 },
  { x: 52.0, y: 73.0 },
  { x: 48.5, y: 66.0 },
  { x: 46.0, y: 59.0 },
  { x: 47.5, y: 52.0 },
  { x: 51.0, y: 45.0 },
  { x: 54.0, y: 38.0 },
  { x: 53.0, y: 31.0 },
  { x: 50.0, y: 24.0 },
  { x: 48.5, y: 17.0 },
  { x: 49.5, y: 10.0 },
  { x: 50.0, y: 4.0 },
  { x: 50.0, y: 2.0 },
]

/** Arena: passa pelos vãos entre rigs/cones, sem cruzar plataformas. */
export const ARENA_ART_PATH: readonly ZonePt[] = [
  { x: 50.0, y: 98.5 },
  { x: 49.0, y: 93.0 },
  { x: 46.5, y: 86.0 },
  { x: 45.0, y: 79.0 },
  { x: 47.5, y: 72.0 },
  { x: 51.5, y: 65.0 },
  { x: 54.5, y: 58.0 },
  { x: 53.0, y: 51.0 },
  { x: 48.5, y: 44.0 },
  { x: 45.5, y: 37.0 },
  { x: 47.0, y: 30.0 },
  { x: 51.0, y: 23.0 },
  { x: 53.5, y: 16.0 },
  { x: 51.5, y: 10.0 },
  { x: 50.0, y: 4.0 },
  { x: 50.0, y: 2.0 },
]

/** Traçado por semana — alinhado aos vãos livres de cada arte. */
export const ZONE_ART_PATHS: Partial<Record<ZoneId, readonly ZonePt[]>> = {
  warmup: WEEK1_ART_PATH,
  nutrition: NUTRITION_ART_PATH,
  strength: STRENGTH_ART_PATH,
  arena: ARENA_ART_PATH,
}

/** Proporção (largura / altura) da arte de cada semana. */
export const ZONE_ASPECT = 576 / 864
