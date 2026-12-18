/**
 * Pista oficial do progresso (linha preta + neon).
 * Fonte no build; em runtime o app tenta Firebase e cai aqui se falhar.
 * Gerada pelo modo DEV “Traçar caminho 1–28”.
 */
import type { JourneyProgressPt } from './journeyPathDraw'

export type JourneyProgressPathDoc = {
  version: 1
  /** Índice no polyline do ponto mais próximo de cada dia 1..28 (monotônico). */
  dayMarks: number[]
  points: JourneyProgressPt[]
  updatedAt?: string
}

/** Fallback local (vazio = usa as pistas por semana da arte). */
export const BUNDLED_JOURNEY_PROGRESS_PATH: JourneyProgressPathDoc | null = null
