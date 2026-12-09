import { photoPoses } from './content'

export const PROGRESS_POSE_IDS = ['front', 'back', 'right', 'left'] as const
export type ProgressPoseId = (typeof PROGRESS_POSE_IDS)[number]

export const PROGRESS_POSES: { id: ProgressPoseId; label: string }[] = [
  { id: 'front', label: photoPoses[0]! },
  { id: 'back', label: photoPoses[1]! },
  { id: 'right', label: photoPoses[2]! },
  { id: 'left', label: photoPoses[3]! },
]

/** Registro de um ciclo de 28 dias (peso final + fotos opcionais no aparelho). */
export type CycleProgress = {
  /** 1, 2, 3… */
  cycle: number
  /** dateKey de início desse ciclo */
  startDate: string
  /** Peso ao final dos 28 dias (texto livre, kg). */
  weightFinal: string
  /** Fotos de evolução — data URLs; só no aparelho. */
  photos: Partial<Record<ProgressPoseId, string>>
}

export function emptyCycleProgress(cycle: number, startDate: string): CycleProgress {
  return { cycle, startDate, weightFinal: '', photos: {} }
}

export function currentCycleProgress(
  cycles: CycleProgress[] | undefined,
  startDate: string,
): CycleProgress {
  if (!cycles?.length) return emptyCycleProgress(1, startDate)
  const match = cycles.find((c) => c.startDate === startDate)
  if (match) return match
  return cycles[cycles.length - 1] ?? emptyCycleProgress(cycles.length + 1, startDate)
}

export function upsertCycleProgress(
  cycles: CycleProgress[],
  next: CycleProgress,
): CycleProgress[] {
  const idx = cycles.findIndex((c) => c.cycle === next.cycle || c.startDate === next.startDate)
  if (idx < 0) return [...cycles, next].sort((a, b) => a.cycle - b.cycle)
  const copy = [...cycles]
  copy[idx] = { ...copy[idx]!, ...next, photos: { ...next.photos } }
  return copy
}

/** Remove data URLs — seguro para backup na nuvem. */
export function stripProgressPhotos(cycles: CycleProgress[]): CycleProgress[] {
  return cycles.map((c) => ({
    cycle: c.cycle,
    startDate: c.startDate,
    weightFinal: c.weightFinal,
    photos: {},
  }))
}

export function countCyclePhotos(photos: Partial<Record<ProgressPoseId, string>>): number {
  return PROGRESS_POSE_IDS.filter((id) => Boolean(photos[id])).length
}
