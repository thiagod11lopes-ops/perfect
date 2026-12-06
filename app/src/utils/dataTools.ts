import type { AppState } from '../data/types'

const PREFIX = 'zero-ao-topo-'
export const EXPORT_FORMAT = 'zero-ao-topo-export-v1'

/** Cópia completa dos dados do participante (portabilidade). Sem tokens de sessão. */
export function buildDataExport(state: AppState, now: Date = new Date()) {
  const { devMode: _dev, ...rest } = state
  void _dev
  return {
    format: EXPORT_FORMAT,
    exportedAt: now.toISOString(),
    note: 'Seus dados do app Desafio do Zero ao Topo guardados neste aparelho. Fotos de comprovante aparecem só como miniaturas.',
    data: rest,
  }
}

export function downloadJson(filename: string, payload: unknown) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Apaga TODOS os dados do app guardados no aparelho (progresso, fotos, sessão, preferências). */
export function wipeLocalData(): string[] {
  const removed: string[] = []
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(PREFIX)) {
        localStorage.removeItem(key)
        removed.push(key)
      }
    }
  } catch {
    // ignore
  }
  try {
    sessionStorage.clear()
  } catch {
    // ignore
  }
  return removed
}
