import { apiBase } from './apiConfig'

/**
 * Relógio do servidor: protege as janelas das cartas contra aparelho com hora errada/adulterada.
 * Só corrige quando a diferença passa de 2 min (pequenos desvios são normais). Sem rede, usa o
 * último desvio conhecido.
 */
const KEY = 'zero-ao-topo-server-offset-v1'
const THRESHOLD_MS = 2 * 60_000

function load(): number {
  try {
    const n = Number(localStorage.getItem(KEY))
    return Number.isFinite(n) ? n : 0
  } catch {
    return 0
  }
}

let offsetMs = load()

export function serverOffsetMs(): number {
  return Math.abs(offsetMs) >= THRESHOLD_MS ? offsetMs : 0
}

/** Data "verdadeira" (horário do servidor quando o aparelho está fora de hora). */
export function trueNow(): Date {
  return new Date(Date.now() + serverOffsetMs())
}

/** Consulta o servidor e atualiza o desvio. Retorna o desvio medido ou null se indisponível. */
export async function syncServerClock(): Promise<number | null> {
  const base = apiBase()
  if (!base) return null
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 6000)
  try {
    const t0 = Date.now()
    const res = await fetch(`${base}/api/time`, { signal: controller.signal })
    const t1 = Date.now()
    if (!res.ok) return null
    const data = (await res.json()) as { now?: number }
    if (typeof data.now !== 'number') return null
    offsetMs = data.now - (t0 + t1) / 2
    try {
      localStorage.setItem(KEY, String(Math.round(offsetMs)))
    } catch {
      // armazenamento cheio: o desvio vale só nesta sessão
    }
    return offsetMs
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
