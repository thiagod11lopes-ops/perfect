/** Scripts de teste em Node (sem import.meta.env) podem definir globalThis.PERFECT_ENV. */
function envValue(name: string, read: () => unknown): string {
  try {
    const v = read()
    if (typeof v === 'string' && v.trim()) return v.trim()
  } catch {
    // fora do Vite (scripts de teste em Node): sem import.meta.env
  }
  const g = (globalThis as { PERFECT_ENV?: Record<string, string> }).PERFECT_ENV?.[name]
  if (typeof g === 'string' && g.trim()) return g.trim()
  return ''
}

export type FirebaseWebConfig = {
  apiKey: string
  authDomain: string
  projectId: string
  appId: string
  messagingSenderId?: string
}

/**
 * Configuração do app Web do Firebase (valores públicos por desenho; a segurança está nas
 * regras do Firestore e na autenticação). Sem ela o app roda 100% local, sem conta.
 */
export function firebaseConfig(): FirebaseWebConfig | null {
  const apiKey = envValue('VITE_FIREBASE_API_KEY', () => import.meta.env.VITE_FIREBASE_API_KEY)
  const projectId = envValue('VITE_FIREBASE_PROJECT_ID', () => import.meta.env.VITE_FIREBASE_PROJECT_ID)
  const appId = envValue('VITE_FIREBASE_APP_ID', () => import.meta.env.VITE_FIREBASE_APP_ID)
  if (!apiKey || !projectId || !appId) return null
  return {
    apiKey,
    projectId,
    appId,
    authDomain:
      envValue('VITE_FIREBASE_AUTH_DOMAIN', () => import.meta.env.VITE_FIREBASE_AUTH_DOMAIN) || `${projectId}.firebaseapp.com`,
    messagingSenderId: envValue('VITE_FIREBASE_MESSAGING_SENDER_ID', () => import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID) || undefined,
  }
}

export function hasApi(): boolean {
  return firebaseConfig() !== null
}

/** Testes locais: Auth :9099, Firestore :8085 e Functions :5001 do Firebase Emulator Suite. */
export function emulatorsEnabled(): boolean {
  return envValue('VITE_FIREBASE_EMULATOR', () => import.meta.env.VITE_FIREBASE_EMULATOR) === '1'
}

/** Base das Cloud Functions (`/time`, `/verify-photo`). Vazio = sem backend. */
export function apiBase(): string {
  const cfg = firebaseConfig()
  if (!cfg) return ''
  const override = envValue('VITE_API_URL', () => import.meta.env.VITE_API_URL)
  if (override) return override.replace(/\/$/, '')
  if (emulatorsEnabled()) return `http://127.0.0.1:5001/${cfg.projectId}/us-central1/api`
  return `https://us-central1-${cfg.projectId}.cloudfunctions.net/api`
}
