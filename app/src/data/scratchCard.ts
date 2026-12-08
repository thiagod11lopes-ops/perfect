import { hashDateKey } from './dayGames'

/** Símbolos/desenhos de treino na raspadinha (9 células). */
export const SCRATCH_SYMBOLS = [
  { id: 'halter', label: 'Halter', emoji: '🏋️' },
  { id: 'tenis', label: 'Tênis', emoji: '👟' },
  { id: 'garrafa', label: 'Garrafa', emoji: '💧' },
  { id: 'corda', label: 'Corda', emoji: '🪢' },
  { id: 'crono', label: 'Cronômetro', emoji: '⏱️' },
  { id: 'coracao', label: 'Cardio', emoji: '❤️' },
] as const

export type ScratchSymbolId = (typeof SCRATCH_SYMBOLS)[number]['id']

export const SCRATCH_CELL_COUNT = 9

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

/**
 * Gera 9 símbolos com um “alvo” de 3–6 iguais (peso para prêmios médios).
 * Determinístico por dateKey para o mesmo dia.
 */
export function buildScratchBoard(dateKey: string): ScratchSymbolId[] {
  const rnd = mulberry32(hashDateKey(`${dateKey}:scratch-v1`))
  const matchRoll = rnd()
  const matchCount =
    matchRoll < 0.35 ? 3 : matchRoll < 0.65 ? 4 : matchRoll < 0.88 ? 5 : 6

  const primary = SCRATCH_SYMBOLS[Math.floor(rnd() * SCRATCH_SYMBOLS.length)]!.id
  const others = SCRATCH_SYMBOLS.map((s) => s.id).filter((id) => id !== primary)

  const cells: ScratchSymbolId[] = Array.from({ length: matchCount }, () => primary)
  while (cells.length < SCRATCH_CELL_COUNT) {
    const pick = others[Math.floor(rnd() * others.length)]!
    // Evita criar um empate maior que o alvo.
    const count = cells.filter((c) => c === pick).length
    if (count + 1 >= matchCount) continue
    cells.push(pick)
  }

  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[cells[i], cells[j]] = [cells[j]!, cells[i]!]
  }
  return cells
}

export function maxScratchMatchCount(cells: ScratchSymbolId[]): number {
  const tallies = new Map<ScratchSymbolId, number>()
  for (const id of cells) tallies.set(id, (tallies.get(id) ?? 0) + 1)
  let max = 0
  for (const n of tallies.values()) max = Math.max(max, n)
  return max
}

export function scratchSymbolMeta(id: ScratchSymbolId) {
  return SCRATCH_SYMBOLS.find((s) => s.id === id) ?? SCRATCH_SYMBOLS[0]!
}
