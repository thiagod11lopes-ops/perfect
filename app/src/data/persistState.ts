import { stripProgressPhotos } from './progressCycle'
import type { AppState } from './types'

/** Fotos acima deste tamanho (caracteres do data URL) não vão para o localStorage. */
export const MAX_PERSISTED_PHOTO_CHARS = 40_000
/** Só os baralhos dos últimos N dias guardam miniatura de comprovante. */
export const PERSIST_PHOTO_DAYS = 7

/**
 * Remove fotos pesadas/antigas do estado antes de gravar no localStorage
 * (limite típico de ~5 MB). Não altera o estado em memória.
 */
export function slimPhotosForStorage(
  state: AppState,
  opts: { maxChars: number; keepDays: number; dropProgressPhotos?: boolean } = {
    maxChars: MAX_PERSISTED_PHOTO_CHARS,
    keepDays: PERSIST_PHOTO_DAYS,
  },
): AppState {
  const keys = Object.keys(state.dayQueues).sort()
  const keep = new Set(opts.keepDays > 0 ? keys.slice(-opts.keepDays) : [])

  let changed = false
  const dayQueues: AppState['dayQueues'] = {}
  for (const key of keys) {
    const queue = state.dayQueues[key]
    const cards = queue.cards.map((card) => {
      const photo = card.photoDataUrl
      if (!photo) return card
      if (keep.has(key) && photo.length <= opts.maxChars) return card
      changed = true
      return { ...card, photoDataUrl: undefined }
    })
    dayQueues[key] = { ...queue, cards }
  }

  let next: AppState = changed ? { ...state, dayQueues } : state
  if (opts.dropProgressPhotos && (next.progressCycles?.length ?? 0) > 0) {
    next = { ...next, progressCycles: stripProgressPhotos(next.progressCycles ?? []) }
  }
  return next
}

/** Grava o estado no localStorage sem estourar a cota; devolve false se nada foi salvo. */
export function persistState(storageKey: string, state: AppState): boolean {
  try {
    localStorage.setItem(storageKey, JSON.stringify(slimPhotosForStorage(state)))
    return true
  } catch {
    // Cota cheia: tenta de novo sem nenhuma foto (progresso vale mais que comprovante).
  }
  try {
    localStorage.setItem(
      storageKey,
      JSON.stringify(
        slimPhotosForStorage(state, { maxChars: 0, keepDays: 0, dropProgressPhotos: true }),
      ),
    )
    return true
  } catch (err) {
    console.error('[persistState] não foi possível salvar o progresso', err)
    return false
  }
}
