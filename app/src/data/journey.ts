import { addDays, parseISODate, toISODate } from '../utils/dates'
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

export function dayDateKey(startDate: string, day: number): string {
  return toISODate(addDays(parseISODate(startDate), day - 1))
}

export type DayStars = 0 | 1 | 2 | 3

export interface DayRecap {
  completed: number
  lost: number
  total: number
  stars: DayStars
}

/** Resumo de um dia já fechado: estrelas pela fração de cartas concluídas. */
export function dayRecap(queue: DayQueue | undefined): DayRecap {
  const cards = queue?.cards ?? []
  const total = cards.length
  const completed = cards.filter((c) => c.status === 'completed').length
  const lost = cards.filter((c) => c.status === 'expired').length
  const ratio = total === 0 ? 0 : completed / total
  const stars: DayStars = ratio >= 0.9 ? 3 : ratio >= 0.6 ? 2 : completed > 0 ? 1 : 0
  return { completed, lost, total, stars }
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

