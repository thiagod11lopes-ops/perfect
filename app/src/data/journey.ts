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

/** Centro da pista desenhada na arte da semana 1 (de baixo para cima), em % da imagem cortada. */
export const WEEK1_ART_PATH: readonly ZonePt[] = [
  { x: 38.0, y: 98.4 },
  { x: 37.8, y: 93.8 },
  { x: 45.2, y: 89.1 },
  { x: 56.3, y: 84.5 },
  { x: 69.0, y: 79.9 },
  { x: 77.0, y: 75.2 },
  { x: 76.9, y: 70.6 },
  { x: 70.9, y: 66.0 },
  { x: 57.9, y: 61.3 },
  { x: 41.6, y: 56.7 },
  { x: 31.7, y: 52.1 },
  { x: 32.7, y: 47.5 },
  { x: 40.7, y: 42.8 },
  { x: 53.3, y: 38.2 },
  { x: 66.1, y: 33.6 },
  { x: 66.2, y: 28.9 },
  { x: 56.9, y: 24.3 },
  { x: 47.9, y: 19.7 },
  { x: 48.6, y: 15.0 },
  { x: 51.7, y: 10.4 },
  { x: 49.3, y: 5.8 },
  { x: 48.7, y: 2.3 },
]

/**
 * Semanas 2–4: mesma curva em S da semana 1, mas entra/sai a ~49%
 * para encaixar no topo da pista da semana 1 (referência).
 */
function connectPathFromWeek1(gateX = 48.7): ZonePt[] {
  const path = WEEK1_ART_PATH
  const n = path.length - 1
  const oldEntry = path[0].x
  const oldExit = path[n].x
  return path.map((p, i) => {
    const t = i / n
    const oldBase = oldEntry + (oldExit - oldEntry) * t
    return {
      x: Math.min(92, Math.max(8, p.x - oldBase + gateX)),
      y: p.y,
    }
  })
}

export const WEEK_CONNECT_ART_PATH: readonly ZonePt[] = connectPathFromWeek1(48.7)

/** Semanas com arte própria. */
export const ZONE_ART_PATHS: Partial<Record<ZoneId, readonly ZonePt[]>> = {
  warmup: WEEK1_ART_PATH,
  nutrition: WEEK_CONNECT_ART_PATH,
  strength: WEEK_CONNECT_ART_PATH,
  arena: WEEK_CONNECT_ART_PATH,
}

/** Proporção (largura / altura) da arte de cada semana. */
export const ZONE_ASPECT = 576 / 864
