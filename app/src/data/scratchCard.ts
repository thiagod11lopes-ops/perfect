import { MEMORY_MATCH_FACE_VIDEOS } from './exerciseDemos'
import { hashDateKey } from './dayGames'
import { publicUrl } from '../utils/publicUrl'

/** Mesmos exercícios/vídeos do jogo da memória. */
export type ScratchSymbolId = (typeof MEMORY_MATCH_FACE_VIDEOS)[number]['faceSrc']

export const SCRATCH_CELL_COUNT = 9

export type ScratchSymbolMeta = {
  id: ScratchSymbolId
  label: string
  faceSrc: string
  /** Frame estático (boneco) para não ficar célula em branco antes do vídeo. */
  posterSrc: string
}

/** Prêmio: maior quantidade de iguais na grade. */
export function scratchRewardForMatchCount(matchCount: number): number {
  if (matchCount >= 6) return 60
  if (matchCount >= 5) return 50
  if (matchCount >= 4) return 40
  if (matchCount >= 3) return 30
  return 0
}

function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffleInPlace<T>(arr: T[], rnd: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j]!, arr[i]!]
  }
  return arr
}

/**
 * Gera 9 células:
 * - exatamente `matchCount` (3, 4 ou 6) do exercício vencedor
 * - demais células com exercícios **diferentes** entre si (máx. 1 cada)
 * - `playSeed` muda a cada “Raspar agora” para embaralhar de novo
 */
export function buildScratchBoard(
  dateKey: string,
  playSeed: number | string = 0,
): ScratchSymbolId[] {
  const rnd = mulberry32(hashDateKey(`${dateKey}:scratch-v4:${playSeed}`))
  const pool = [...MEMORY_MATCH_FACE_VIDEOS]
  shuffleInPlace(pool, rnd)

  const matchRoll = rnd()
  // Só 3, 4 ou 6 iguais (sem 5)
  const matchCount = matchRoll < 0.4 ? 3 : matchRoll < 0.75 ? 4 : 6

  const primary = pool[0]!.faceSrc
  const fillersNeeded = SCRATCH_CELL_COUNT - matchCount
  const fillerPool = pool.slice(1).map((s) => s.faceSrc)

  // Um de cada filler — nunca outro grupo com 3+ iguais
  const fillers = fillerPool.slice(0, fillersNeeded)
  while (fillers.length < fillersNeeded) {
    // Pool esgotado (improvável com 14 vídeos): completa com ítems ainda sem uso
    const used = new Set([primary, ...fillers])
    const extra = MEMORY_MATCH_FACE_VIDEOS.map((s) => s.faceSrc).find((id) => !used.has(id))
    if (!extra) break
    fillers.push(extra)
  }

  const cells: ScratchSymbolId[] = [
    ...Array.from({ length: matchCount }, () => primary),
    ...fillers,
  ]

  // Garante tamanho 9 sem inflar o grupo vencedor
  while (cells.length < SCRATCH_CELL_COUNT) {
    const used = new Set(cells)
    const extra = MEMORY_MATCH_FACE_VIDEOS.map((s) => s.faceSrc).find((id) => !used.has(id))
    if (!extra) break
    cells.push(extra)
  }

  shuffleInPlace(cells, rnd)
  return cells.slice(0, SCRATCH_CELL_COUNT)
}

export function maxScratchMatchCount(cells: ScratchSymbolId[]): number {
  const tallies = new Map<ScratchSymbolId, number>()
  for (const id of cells) tallies.set(id, (tallies.get(id) ?? 0) + 1)
  let max = 0
  for (const n of tallies.values()) max = Math.max(max, n)
  return max
}

/** Exercício com mais repetições (para destacar o grupo do prêmio). */
export function winningScratchSymbol(cells: ScratchSymbolId[]): ScratchSymbolId | null {
  const tallies = new Map<ScratchSymbolId, number>()
  for (const id of cells) tallies.set(id, (tallies.get(id) ?? 0) + 1)
  let bestId: ScratchSymbolId | null = null
  let best = 0
  for (const [id, n] of tallies) {
    if (n > best) {
      best = n
      bestId = id
    }
  }
  return best >= 3 ? bestId : null
}

/** Contagem por símbolo (útil em testes / UI). */
export function scratchBoardTallies(cells: ScratchSymbolId[]): Map<ScratchSymbolId, number> {
  const tallies = new Map<ScratchSymbolId, number>()
  for (const id of cells) tallies.set(id, (tallies.get(id) ?? 0) + 1)
  return tallies
}

function posterPathFromFaceSrc(faceSrc: string): string {
  // /exercises/leg-press-animacao.mp4 → /exercises/leg-press-boneco.jpg
  return faceSrc.replace(/-animacao\.mp4$/i, '-boneco.jpg')
}

export function scratchSymbolMeta(id: ScratchSymbolId): ScratchSymbolMeta {
  const entry =
    MEMORY_MATCH_FACE_VIDEOS.find((s) => s.faceSrc === id) ?? MEMORY_MATCH_FACE_VIDEOS[0]!
  return {
    id: entry.faceSrc,
    label: entry.title,
    faceSrc: publicUrl(entry.faceSrc),
    posterSrc: publicUrl(posterPathFromFaceSrc(entry.faceSrc)),
  }
}
