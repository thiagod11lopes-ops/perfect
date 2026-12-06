/**
 * Fotos aguardando verificação (verificador fora do ar). Ficam num armazenamento próprio —
 * o estado principal só guarda miniaturas. Limite pequeno para não estourar a cota do navegador.
 */
const KEY = 'zero-ao-topo-pending-photos-v1'
const MAX_ENTRIES = 8
const MAX_CHARS = 400_000

type Entry = { photo: string; at: number }

const memory = new Map<string, Entry>()

export function pendingPhotoKey(dateKey: string, challengeId: string) {
  return `${dateKey}::${challengeId}`
}

function readAll(): Record<string, Entry> {
  try {
    const raw = localStorage.getItem(KEY)
    const parsed = raw ? (JSON.parse(raw) as Record<string, Entry>) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeAll(all: Record<string, Entry>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all))
    return true
  } catch {
    return false
  }
}

export function savePendingPhoto(key: string, photo: string) {
  const entry: Entry = { photo, at: Date.now() }
  memory.set(key, entry)
  if (photo.length > MAX_CHARS) return
  const all = readAll()
  all[key] = entry
  const keys = Object.keys(all).sort((a, b) => all[a].at - all[b].at)
  while (keys.length > MAX_ENTRIES) delete all[keys.shift()!]
  // Se a cota estourar, a foto continua só na memória (vale até fechar o app).
  while (!writeAll(all) && keys.length > 1) {
    delete all[keys.shift()!]
    all[key] = entry
  }
}

export function loadPendingPhoto(key: string): string | null {
  return memory.get(key)?.photo ?? readAll()[key]?.photo ?? null
}

/** Há quanto tempo (relógio real) a foto aguarda; null se não existir. */
export function pendingPhotoAgeMs(key: string): number | null {
  const at = memory.get(key)?.at ?? readAll()[key]?.at
  return at == null ? null : Date.now() - at
}

export function removePendingPhoto(key: string) {
  memory.delete(key)
  const all = readAll()
  if (key in all) {
    delete all[key]
    writeAll(all)
  }
}
