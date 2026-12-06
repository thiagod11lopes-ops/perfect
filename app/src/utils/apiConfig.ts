function envValue(read: () => unknown, override?: string): string {
  try {
    const v = read()
    if (typeof v === 'string' && v.trim()) return v.trim()
  } catch {
    // fora do Vite (scripts de teste em Node): sem import.meta.env
  }
  return override?.trim() || ''
}

const testOverrides = globalThis as { PERFECT_API_URL?: string }

/** URL pública do Worker `perfect-api` (conta, backup, horário do servidor). Vazio = sem backend. */
export function apiBase(): string {
  return envValue(() => import.meta.env.VITE_API_URL, testOverrides.PERFECT_API_URL).replace(/\/$/, '')
}

export function hasApi(): boolean {
  return apiBase().length > 0
}

/** ID de cliente OAuth "Web" do Google (opcional). Sem ele o botão do Google não aparece. */
export function googleClientId(): string {
  return envValue(() => import.meta.env.VITE_GOOGLE_CLIENT_ID)
}