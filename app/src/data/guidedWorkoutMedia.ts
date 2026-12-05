import type { WorkoutLetter } from './types'
import { publicUrl } from '../utils/publicUrl'

/** Blocos com fluxo guiado (mesmo modelo do Bloco 1). Expandir bloco a bloco. */
const GUIDED_BLOCKS: Array<{
  week: 1 | 2 | 3 | 4
  letter: WorkoutLetter
  blockId: number
  exercise: string
}> = [
  // Treino A · Semana 1
  { week: 1, letter: 'A', blockId: 1, exercise: 'Supino reto' },
  { week: 1, letter: 'A', blockId: 2, exercise: 'Agachamento goblet' },
  { week: 1, letter: 'A', blockId: 3, exercise: 'Remada baixa' },
  { week: 1, letter: 'A', blockId: 4, exercise: 'Stiff com halteres' },
  { week: 1, letter: 'A', blockId: 5, exercise: 'Desenvolvimento com halteres' },
  // Treino B · Semana 1
  { week: 1, letter: 'B', blockId: 1, exercise: 'Puxada frontal' },
  { week: 1, letter: 'B', blockId: 2, exercise: 'Leg press' },
  { week: 1, letter: 'B', blockId: 3, exercise: 'Supino com halteres' },
  { week: 1, letter: 'B', blockId: 4, exercise: 'Mesa flexora' },
  { week: 1, letter: 'B', blockId: 5, exercise: 'Remada articulada' },
  // Treino C · Semana 1
  { week: 1, letter: 'C', blockId: 1, exercise: 'Agachamento no banco' },
  { week: 1, letter: 'C', blockId: 2, exercise: 'Remada articulada' },
  { week: 1, letter: 'C', blockId: 3, exercise: 'Flexão inclinada' },
  { week: 1, letter: 'C', blockId: 4, exercise: 'Elevação pélvica' },
  { week: 1, letter: 'C', blockId: 5, exercise: 'Desenvolvimento na máquina' },
]

const ACTIVE_CARDIO_VIDEOS: Array<{ match: RegExp; path: string }> = [
  { match: /polichinelos?\s+adaptados?/i, path: '/exercises/polichinelos-adaptados.mp4' },
  { match: /polichinelo/i, path: '/exercises/tia-re-polichinelo.mp4' },
  { match: /marcha\s*r[aá]pida/i, path: '/exercises/marcha-rapida.mp4' },
  { match: /passos?\s*laterais?/i, path: '/exercises/passos-laterais.mp4' },
  { match: /marcha\s*acelerada/i, path: '/exercises/marcha-acelerada.mp4' },
  { match: /eleva[cç][aã]o.*joelho/i, path: '/exercises/elevacao-alternada-joelhos.mp4' },
]

const CONTINUOUS_VIDEOS: Array<{ match: RegExp; path: string }> = [
  { match: /esteira/i, path: '/exercises/tia-re-esteira-2.mp4' },
  { match: /bicicleta|bike/i, path: '/exercises/bicicleta.mp4' },
  { match: /el[ií]ptico/i, path: '/exercises/eliptico.mp4' },
]

export function isGuidedWorkoutBlock(opts: {
  week: 1 | 2 | 3 | 4
  letter: WorkoutLetter
  blockId: number
  exercise: string
}): boolean {
  return GUIDED_BLOCKS.some(
    (b) =>
      b.week === opts.week &&
      b.letter === opts.letter &&
      b.blockId === opts.blockId &&
      b.exercise === opts.exercise,
  )
}

export function resolveGuidedActiveCardioVideo(activeCardio: string): string | undefined {
  const hit = ACTIVE_CARDIO_VIDEOS.find((v) => v.match.test(activeCardio))
  return hit ? publicUrl(hit.path) : undefined
}

export function resolveGuidedContinuousVideo(afterText: string): string | undefined {
  const hit = CONTINUOUS_VIDEOS.find((v) => v.match.test(afterText))
  return hit ? publicUrl(hit.path) : undefined
}
