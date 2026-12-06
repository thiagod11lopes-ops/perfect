import type { AppState } from '../data/types'
import { apiBase } from './apiConfig'

/** Sessão e backup na nuvem (Worker perfect-api). */

const AUTH_KEY = 'zero-ao-topo-auth-v1'
const SYNC_KEY = 'zero-ao-topo-sync-v1'
const REQUEST_TIMEOUT_MS = 15_000

export type CloudAuth = { token: string; email: string; expiresAt: number }
export type CloudSync = {
  /** Versão do backup na nuvem que este aparelho conhece. */
  version: number
  lastSyncAt: number | null
  /** Outra versão foi salva em outro aparelho: o envio automático para até o usuário escolher. */
  conflict: boolean
  error: string | null
}

type Snapshot = { auth: CloudAuth | null; sync: CloudSync; busy: boolean }

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // sem espaço: o estado fica só em memória
  }
}

const emptySync: CloudSync = { version: 0, lastSyncAt: null, conflict: false, error: null }

function loadAuth(): CloudAuth | null {
  const auth = readJson<CloudAuth>(AUTH_KEY)
  if (!auth || typeof auth.token !== 'string' || auth.expiresAt <= Date.now()) return null
  return auth
}

let snapshot: Snapshot = {
  auth: loadAuth(),
  sync: { ...emptySync, ...(readJson<CloudSync>(SYNC_KEY) ?? {}), error: null },
  busy: false,
}
const listeners = new Set<() => void>()

function set(next: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...next }
  writeJson(SYNC_KEY, { ...snapshot.sync, error: null })
  listeners.forEach((l) => l())
}

export const cloudStore = {
  subscribe(cb: () => void) {
    listeners.add(cb)
    return () => {
      listeners.delete(cb)
    }
  },
  getSnapshot: () => snapshot,
}

export function getAuthToken(): string | null {
  return snapshot.auth?.token ?? null
}

function setAuth(auth: CloudAuth | null) {
  if (auth) writeJson(AUTH_KEY, auth)
  else localStorage.removeItem(AUTH_KEY)
  set({ auth })
}

export function setSync(patch: Partial<CloudSync>) {
  set({ sync: { ...snapshot.sync, ...patch } })
}

export function setCloudBusy(busy: boolean) {
  snapshot = { ...snapshot, busy }
  listeners.forEach((l) => l())
}

type ApiResult<T> = { status: number; data: (T & { ok?: boolean; error?: string }) | null; networkError?: boolean }

async function api<T = Record<string, unknown>>(
  method: string,
  path: string,
  body?: unknown,
  authed = false,
): Promise<ApiResult<T>> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (authed && snapshot.auth) headers.Authorization = `Bearer ${snapshot.auth.token}`
    const res = await fetch(`${apiBase()}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    })
    const data = (await res.json().catch(() => null)) as ApiResult<T>['data']
    if (authed && res.status === 401) setAuth(null)
    return { status: res.status, data }
  } catch {
    return { status: 0, data: null, networkError: true }
  } finally {
    clearTimeout(timer)
  }
}

const NETWORK_MESSAGE = 'Sem conexão com o servidor. Verifique a internet e tente de novo.'

function messageOf(r: ApiResult<unknown>, fallback: string) {
  if (r.networkError) return NETWORK_MESSAGE
  return r.data?.error || fallback
}

export async function requestEmailCode(email: string): Promise<{ ok: boolean; message?: string; devCode?: string }> {
  const r = await api<{ devCode?: string }>('POST', '/api/auth/email/request', { email })
  if (r.status === 200 && r.data?.ok) return { ok: true, devCode: r.data.devCode }
  return { ok: false, message: messageOf(r, 'Não foi possível enviar o código.') }
}

type LoginData = { token: string; email: string; expiresAt: number }

async function finishLogin(r: ApiResult<LoginData>): Promise<{ ok: boolean; message?: string }> {
  if (r.status === 200 && r.data?.ok && r.data.token) {
    setSync({ ...emptySync })
    setAuth({ token: r.data.token, email: r.data.email, expiresAt: r.data.expiresAt })
    return { ok: true }
  }
  return { ok: false, message: messageOf(r, 'Não foi possível entrar.') }
}

export async function verifyEmailCode(email: string, code: string) {
  return finishLogin(await api<LoginData>('POST', '/api/auth/email/verify', { email, code }))
}

export async function googleLogin(idToken: string) {
  return finishLogin(await api<LoginData>('POST', '/api/auth/google', { idToken }))
}

export function logout() {
  setAuth(null)
  setSync({ ...emptySync })
}

/** Estado sem fotos (a nuvem guarda só progresso, textos e configurações). */
export function backupPayload(state: AppState): Partial<AppState> {
  const dayQueues = Object.fromEntries(
    Object.entries(state.dayQueues).map(([key, queue]) => [
      key,
      {
        ...queue,
        cards: queue.cards.map((c) => {
          const { photoDataUrl: _photo, pendingVerification: _pending, captureGraceUntil: _grace, ...rest } = c
          void _photo
          void _pending
          void _grace
          return rest
        }),
      },
    ]),
  )
  return { ...state, dayQueues, challengeFinalePending: null, challengeFinaleAwaitingCoins: false, devMode: false }
}

export type RemoteBackup = { exists: boolean; version: number; updatedAt?: number; state?: Partial<AppState> }

export async function fetchBackup(): Promise<{ ok: boolean; backup?: RemoteBackup; message?: string }> {
  const r = await api<RemoteBackup>('GET', '/api/backup', undefined, true)
  if (r.status === 200 && r.data?.ok) {
    const { exists, version, updatedAt, state } = r.data
    return { ok: true, backup: { exists: !!exists, version: version ?? 0, updatedAt, state } }
  }
  return { ok: false, message: messageOf(r, 'Não foi possível ler o backup.') }
}

export async function pushBackup(
  state: AppState,
  opts: { force?: boolean } = {},
): Promise<{ ok: boolean; conflict?: boolean; message?: string }> {
  if (!snapshot.auth) return { ok: false, message: 'Entre na sua conta primeiro.' }
  const r = await api<{ version: number; updatedAt: number }>(
    'PUT',
    '/api/backup',
    { state: backupPayload(state), baseVersion: snapshot.sync.version, force: opts.force === true },
    true,
  )
  if (r.status === 200 && r.data?.ok) {
    setSync({ version: r.data.version, lastSyncAt: r.data.updatedAt, conflict: false, error: null })
    return { ok: true }
  }
  if (r.status === 409) {
    setSync({ conflict: true })
    return { ok: false, conflict: true, message: messageOf(r, 'O backup mudou em outro aparelho.') }
  }
  const message = messageOf(r, 'Não foi possível salvar o backup.')
  setSync({ error: message })
  return { ok: false, message }
}

/** Marca a versão da nuvem como conhecida (após restaurar). */
export function adoptRemoteVersion(version: number, updatedAt?: number) {
  setSync({ version, lastSyncAt: updatedAt ?? Date.now(), conflict: false, error: null })
}

export async function deleteRemoteAccount(): Promise<{ ok: boolean; message?: string }> {
  if (!snapshot.auth) return { ok: true }
  const r = await api('DELETE', '/api/account', undefined, true)
  if (r.status === 200 && r.data?.ok) {
    logout()
    return { ok: true }
  }
  return { ok: false, message: messageOf(r, 'Não foi possível apagar a conta.') }
}
