import type { AppState } from '../data/types'

/**
 * O modo teste troca os dados do aparelho por uma participante de teste. Antes de ligar, guardamos
 * os dados reais aqui para devolvê-los ao sair do modo teste (nada disso vai para a nuvem).
 */
const KEY = 'zero-ao-topo-admin-real-state-v1'

export function saveRealSnapshot(state: AppState): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

export function hasRealSnapshot(): boolean {
  try {
    return localStorage.getItem(KEY) != null
  } catch {
    return false
  }
}

export function loadRealSnapshot(): Partial<AppState> | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Partial<AppState>) : null
  } catch {
    return null
  }
}

export function clearRealSnapshot() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // sem acesso ao armazenamento: nada a limpar
  }
}
