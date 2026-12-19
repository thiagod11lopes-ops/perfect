import { dateForChallengeDay, toISODate } from '../utils/dates'
import type { DayQueue } from './types'
import manualPaths from './journey-manual-paths-smooth.json'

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

/** Em produção: o dia atual do progresso. No modo DEV/E2E: qualquer dia 1–28. */
export function isDeckEnabled(day: number, devMode = false, currentDay?: number): boolean {
  if (devMode && day >= 1 && day <= 28) return true
  if (currentDay != null && day === currentDay && day >= 1 && day <= 28) return true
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
 * 7 marcas numeradas já pintadas em cada arte (baixo→topo).
 * As anilhas do app cobrem exatamente esses pontos.
 */
export const WEEK1_ART_NODES: readonly ZonePt[] = [
  { x: 50.1, y: 90.5 },
  { x: 75.4, y: 75.7 },
  { x: 24.2, y: 56.9 },
  { x: 50.4, y: 47.3 },
  { x: 74.1, y: 38.7 },
  { x: 27.3, y: 21.9 },
  { x: 49.9, y: 9.7 },
]

/** Nutrição: marcas 1–7 lidas na grade da arte. */
export const NUTRITION_ART_NODES: readonly ZonePt[] = [
  { x: 50.0, y: 92.0 },
  { x: 73.0, y: 78.0 },
  { x: 28.0, y: 65.0 },
  { x: 50.0, y: 46.0 },
  { x: 72.0, y: 29.0 },
  { x: 27.0, y: 19.0 },
  { x: 50.0, y: 8.0 },
]

export const STRENGTH_ART_NODES: readonly ZonePt[] = [
  { x: 50.1, y: 89.5 },
  { x: 72.1, y: 73.7 },
  { x: 44.2, y: 58.0 },
  { x: 40.2, y: 42.4 },
  { x: 71.8, y: 33.7 },
  { x: 54.6, y: 23.0 },
  { x: 50.0, y: 11.2 },
]

/** Arena: marcas 1–7 lidas na grade da arte (ordem baixo→topo). */
export const ARENA_ART_NODES: readonly ZonePt[] = [
  { x: 48.0, y: 93.0 },
  { x: 65.0, y: 82.0 },
  { x: 28.0, y: 67.0 },
  { x: 68.0, y: 52.0 },
  { x: 32.0, y: 38.0 },
  { x: 66.0, y: 23.0 },
  { x: 50.0, y: 13.0 },
]

export const ZONE_ART_NODES: Partial<Record<ZoneId, readonly ZonePt[]>> = {
  warmup: WEEK1_ART_NODES,
  nutrition: NUTRITION_ART_NODES,
  strength: STRENGTH_ART_NODES,
  arena: ARENA_ART_NODES,
}

/** Pista oficial = traçado manual suavizado (journey-manual-paths-smooth.json). */
function ensurePathTips(pts: readonly ZonePt[]): ZonePt[] {
  if (pts.length < 2) return [...pts]
  const out = pts.map((p) => ({ x: p.x, y: p.y }))
  if (out[0].y < 97) out.unshift({ x: out[0].x, y: 98.5 })
  const last = out[out.length - 1]
  if (last.y > 3) out.push({ x: last.x, y: 2.0 })
  return out
}

export const WEEK1_ART_PATH: readonly ZonePt[] = ensurePathTips(manualPaths.paths.warmup)
export const NUTRITION_ART_PATH: readonly ZonePt[] = ensurePathTips(manualPaths.paths.nutrition)
export const STRENGTH_ART_PATH: readonly ZonePt[] = ensurePathTips(manualPaths.paths.strength)
export const ARENA_ART_PATH: readonly ZonePt[] = ensurePathTips(manualPaths.paths.arena)

export const ZONE_ART_PATHS: Partial<Record<ZoneId, readonly ZonePt[]>> = {
  warmup: WEEK1_ART_PATH,
  nutrition: NUTRITION_ART_PATH,
  strength: STRENGTH_ART_PATH,
  arena: ARENA_ART_PATH,
}

/** Proporção (largura / altura) da arte de cada semana. */
export const ZONE_ASPECT = 576 / 1024
