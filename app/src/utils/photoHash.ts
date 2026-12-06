/**
 * Detecção de foto repetida (reaproveitada em outra carta ou em outro dia).
 *
 * Usa um "dHash" de 64 bits: a foto vira 9×8 px em tons de cinza e cada bit diz se um pixel
 * é mais claro que o vizinho da direita. Fotos iguais (mesmo recomprimidas ou redimensionadas)
 * ficam a poucos bits de distância; fotos novas, mesmo do mesmo objeto, ficam longe.
 * Tudo roda no aparelho: nenhum dado extra sai do celular.
 */

export const HASH_W = 9
export const HASH_H = 8
/** Distância máxima (bits de 64) para considerar a foto repetida. Conservador de propósito. */
export const DUPLICATE_MAX_DISTANCE = 4

const STORE_KEY = 'zero-ao-topo-photohash-v1'
const MAX_ENTRIES = 700

export const DUPLICATE_PHOTO_MESSAGE =
  'Esta foto é muito parecida com uma que você já enviou em outra carta. Tire uma foto nova, de agora.'

/** gray: HASH_W × HASH_H valores (linha a linha) → 16 caracteres hexadecimais. */
export function dHashFromGray(gray: ArrayLike<number>): string {
  let bits = ''
  for (let y = 0; y < HASH_H; y++) {
    for (let x = 0; x < HASH_W - 1; x++) {
      bits += gray[y * HASH_W + x] < gray[y * HASH_W + x + 1] ? '1' : '0'
    }
  }
  let hex = ''
  for (let i = 0; i < bits.length; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16)
  return hex
}

const POP = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4]

/** Distância de Hamming entre dois hashes hexadecimais de mesmo tamanho. */
export function hammingHex(a: string, b: string): number {
  if (a.length !== b.length) return 64
  let d = 0
  for (let i = 0; i < a.length; i++) {
    const x = parseInt(a[i], 16) ^ parseInt(b[i], 16)
    if (Number.isNaN(x)) return 64
    d += POP[x]
  }
  return d
}

/** Calcula o hash de uma foto (data URL). Devolve null se não der para ler a imagem. */
export async function photoHashFromDataUrl(dataUrl: string): Promise<string | null> {
  try {
    if (typeof document === 'undefined' || !dataUrl.startsWith('data:image/')) return null
    const img = new Image()
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('imagem'))
      img.src = dataUrl
    })
    if (img.naturalWidth < 1 || img.naturalHeight < 1) return null
    const canvas = document.createElement('canvas')
    canvas.width = HASH_W
    canvas.height = HASH_H
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, HASH_W, HASH_H)
    const { data } = ctx.getImageData(0, 0, HASH_W, HASH_H)
    const gray: number[] = []
    for (let i = 0; i < data.length; i += 4) {
      gray.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2])
    }
    return dHashFromGray(gray)
  } catch {
    return null
  }
}

interface Entry {
  h: string
  t: number
}

function readStore(): Record<string, Entry> {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, Entry>
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeStore(store: Record<string, Entry>) {
  try {
    const keys = Object.keys(store)
    if (keys.length > MAX_ENTRIES) {
      keys
        .sort((a, b) => store[a].t - store[b].t)
        .slice(0, keys.length - MAX_ENTRIES)
        .forEach((k) => delete store[k])
    }
    localStorage.setItem(STORE_KEY, JSON.stringify(store))
  } catch {
    // sem espaço: segue sem registrar
  }
}

export function photoHashKey(dateKey: string, challengeId: string) {
  return `${dateKey}::${challengeId}`
}

/** Procura outra carta (chave diferente) com foto quase idêntica. Devolve a chave ou null. */
export function findDuplicatePhoto(hash: string, ownKey: string): string | null {
  const store = readStore()
  for (const [key, entry] of Object.entries(store)) {
    if (key === ownKey) continue
    if (hammingHex(hash, entry.h) <= DUPLICATE_MAX_DISTANCE) return key
  }
  return null
}

export function recordPhotoHash(key: string, hash: string) {
  const store = readStore()
  store[key] = { h: hash, t: Date.now() }
  writeStore(store)
}

export function forgetPhotoHash(key: string) {
  const store = readStore()
  if (key in store) {
    delete store[key]
    writeStore(store)
  }
}

export function clearPhotoHashes() {
  try {
    localStorage.removeItem(STORE_KEY)
  } catch {
    // ignore
  }
}
