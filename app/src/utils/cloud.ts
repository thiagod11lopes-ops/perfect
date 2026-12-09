import type { User } from 'firebase/auth'
import { stripProgressPhotos } from '../data/progressCycle'
import type { AppState } from '../data/types'
import { hasApi } from './apiConfig'
import { getFirebase, type Firebase } from './firebase'

/** Conta (Firebase Auth) e backup do progresso (Firestore). */

const AUTH_KEY = 'zero-ao-topo-auth-v1'
const SYNC_KEY = 'zero-ao-topo-sync-v1'
const REQUEST_TIMEOUT_MS = 15_000
const MAX_STATE_CHARS = 900_000

/** Dados mínimos da conta logada (sem senha, sem token: o SDK guarda a sessão). */
export type CloudAuth = { uid: string; email: string; verified: boolean }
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

/** Dica da última conta logada, para a tela não piscar "Entrar" enquanto o SDK confirma a sessão. */
function loadAuthHint(): CloudAuth | null {
  if (!hasApi()) return null
  const auth = readJson<CloudAuth>(AUTH_KEY)
  return auth && typeof auth.uid === 'string' && typeof auth.email === 'string'
    ? { uid: auth.uid, email: auth.email, verified: auth.verified === true }
    : null
}

let snapshot: Snapshot = {
  auth: loadAuthHint(),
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

function setAuth(auth: CloudAuth | null) {
  const prev = snapshot.auth
  if (prev?.uid === auth?.uid && prev?.email === auth?.email && prev?.verified === auth?.verified) return
  if (auth) writeJson(AUTH_KEY, auth)
  else localStorage.removeItem(AUTH_KEY)
  // Outra conta neste aparelho: a versão conhecida da nuvem não vale mais.
  if (auth && prev && prev.uid !== auth.uid) set({ auth, sync: { ...emptySync } })
  else set({ auth })
}

export function setSync(patch: Partial<CloudSync>) {
  set({ sync: { ...snapshot.sync, ...patch } })
}

export function setCloudBusy(busy: boolean) {
  snapshot = { ...snapshot, busy }
  listeners.forEach((l) => l())
}

// ───────────────────────── sessão (Firebase Auth) ─────────────────────────

let firstAuthEvent: Promise<void> | null = null

/** Resolve na 1ª resposta do Firebase Auth (ou imediatamente se não houver backend). */
export function watchAuth(): Promise<void> {
  if (firstAuthEvent) return firstAuthEvent
  firstAuthEvent = new Promise<void>((resolve) => {
    if (!hasApi()) return resolve()
    void getFirebase().then((fb) => {
      if (!fb) {
        firstAuthEvent = null
        return resolve()
      }
      fb.authMod.onAuthStateChanged(fb.auth, (user) => {
        if (user && !user.isAnonymous) setAuth({ uid: user.uid, email: user.email ?? '', verified: user.emailVerified })
        else setAuth(null)
        resolve()
      })
    })
  })
  return firstAuthEvent
}

if (hasApi()) void watchAuth()

const NETWORK_MESSAGE = 'Sem conexão com o servidor. Verifique a internet e tente de novo.'

function withTimeout<T>(p: Promise<T>, ms = REQUEST_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'timeout' })), ms)
    p.then(
      (v) => {
        clearTimeout(timer)
        resolve(v)
      },
      (e) => {
        clearTimeout(timer)
        reject(e)
      },
    )
  })
}

/** SDK pronto e primeira checagem de sessão concluída (no máximo ~8 s). */
async function ready(): Promise<Firebase | null> {
  const fb = await getFirebase()
  if (!fb) return null
  await Promise.race([watchAuth(), new Promise<void>((r) => setTimeout(r, 8000))])
  return fb
}

function realUser(fb: Firebase): User | null {
  const user = fb.auth.currentUser
  return user && !user.isAnonymous ? user : null
}

const AUTH_MESSAGES: Record<string, string> = {
  'auth/invalid-email': 'E-mail inválido.',
  'auth/missing-email': 'Informe o e-mail.',
  'auth/missing-password': 'Informe a senha.',
  'auth/weak-password': 'Senha fraca. Use pelo menos 8 caracteres.',
  'auth/email-already-in-use': 'Já existe uma conta com este e-mail. Use "Entrar" ou "Esqueci a senha".',
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/wrong-password': 'E-mail ou senha incorretos.',
  'auth/user-not-found': 'E-mail ou senha incorretos.',
  'auth/user-disabled': 'Esta conta foi desativada.',
  'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos e tente de novo.',
  'auth/network-request-failed': NETWORK_MESSAGE,
  'auth/popup-closed-by-user': 'Login com o Google cancelado.',
  'auth/cancelled-popup-request': 'Login com o Google cancelado.',
  'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Libere pop-ups e tente de novo.',
  'auth/operation-not-allowed': 'Este tipo de login ainda não foi ativado no servidor.',
  'auth/requires-recent-login': 'Por segurança, saia da conta, entre de novo e repita a operação.',
  'auth/unauthorized-domain': 'Este endereço do app não está autorizado para login com o Google.',
}

function errorCode(err: unknown): string {
  return typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : ''
}

function authMessage(err: unknown, fallback: string): string {
  const code = errorCode(err)
  if (code === 'timeout') return NETWORK_MESSAGE
  return AUTH_MESSAGES[code] ?? fallback
}

type Result = { ok: boolean; message?: string }

async function finishLogin(): Promise<Result> {
  setSync({ ...emptySync })
  return { ok: true }
}

const NO_BACKEND: Result = { ok: false, message: 'O backup na nuvem ainda não está ativado nesta versão do app.' }

export async function signInWithEmail(email: string, password: string): Promise<Result> {
  const fb = await ready()
  if (!fb) return NO_BACKEND
  try {
    await withTimeout(fb.authMod.signInWithEmailAndPassword(fb.auth, email.trim(), password))
    return await finishLogin()
  } catch (err) {
    return { ok: false, message: authMessage(err, 'Não foi possível entrar.') }
  }
}

export async function signUpWithEmail(email: string, password: string): Promise<Result> {
  const fb = await ready()
  if (!fb) return NO_BACKEND
  try {
    const cred = await withTimeout(fb.authMod.createUserWithEmailAndPassword(fb.auth, email.trim(), password))
    // Link de confirmação: o backup só é liberado depois que o e-mail é confirmado.
    await withTimeout(fb.authMod.sendEmailVerification(cred.user)).catch(() => undefined)
    return await finishLogin()
  } catch (err) {
    return { ok: false, message: authMessage(err, 'Não foi possível criar a conta.') }
  }
}

/** Reenvia o e-mail de confirmação da conta logada. */
export async function resendVerification(): Promise<Result> {
  const fb = await ready()
  const user = fb ? realUser(fb) : null
  if (!fb || !user) return { ok: false, message: 'Entre na sua conta primeiro.' }
  try {
    await withTimeout(fb.authMod.sendEmailVerification(user))
    return { ok: true }
  } catch (err) {
    return { ok: false, message: authMessage(err, 'Não foi possível reenviar o e-mail de confirmação.') }
  }
}

/** Confere de novo se o e-mail já foi confirmado (depois de clicar no link do e-mail). */
export async function refreshVerification(): Promise<boolean> {
  const fb = await ready()
  const user = fb ? realUser(fb) : null
  if (!fb || !user) return false
  try {
    await withTimeout(user.reload())
    if (user.emailVerified) await withTimeout(user.getIdToken(true))
  } catch {
    return false
  }
  setAuth({ uid: user.uid, email: user.email ?? '', verified: user.emailVerified })
  return user.emailVerified
}

const UNVERIFIED_MESSAGE =
  'Confirme seu e-mail para ativar o backup: abra o link que enviamos e toque em "Já confirmei".'

/** Conta de e-mail e senha ainda sem confirmação (Google já vem confirmado). */
export function isEmailUnverified(): boolean {
  return snapshot.auth != null && !snapshot.auth.verified
}

export async function sendPasswordReset(email: string): Promise<Result> {
  const fb = await ready()
  if (!fb) return NO_BACKEND
  try {
    await withTimeout(fb.authMod.sendPasswordResetEmail(fb.auth, email.trim()))
    return { ok: true }
  } catch (err) {
    // E-mail inexistente também vira "ok": não revelamos quais e-mails têm conta.
    if (errorCode(err) === 'auth/user-not-found') return { ok: true }
    return { ok: false, message: authMessage(err, 'Não foi possível enviar o e-mail de redefinição.') }
  }
}

type CapacitorGlobal = { isNativePlatform?: () => boolean; getPlatform?: () => string }

function nativePlatform(): string | null {
  const cap = (globalThis as { Capacitor?: CapacitorGlobal }).Capacitor
  return cap?.isNativePlatform?.() ? (cap.getPlatform?.() ?? 'native') : null
}

/**
 * Login com o Google: janela no navegador/PWA e seletor de contas nativo no Android.
 * No iOS ainda depende do GoogleService-Info.plist (feito num Mac), então fica só e-mail e senha.
 */
export function googleLoginSupported(): boolean {
  if (!hasApi()) return false
  const native = nativePlatform()
  return native == null || native === 'android'
}

async function signInWithGoogleNative(fb: Firebase): Promise<void> {
  const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication')
  // skipNativeAuth: o login nativo só entrega o token; quem autentica é o SDK web (único usado no app).
  const result = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true })
  const idToken = result.credential?.idToken
  if (!idToken) throw new Error('google-no-token')
  const credential = fb.authMod.GoogleAuthProvider.credential(idToken, result.credential?.accessToken)
  await fb.authMod.signInWithCredential(fb.auth, credential)
}

function googleCancelled(err: unknown): boolean {
  const text = `${errorCode(err)} ${err instanceof Error ? err.message : String(err ?? '')}`.toLowerCase()
  return /cancel|popup-closed|12501|user.?canceled/.test(text)
}

export async function signInWithGoogle(): Promise<Result> {
  const fb = await ready()
  if (!fb) return NO_BACKEND
  try {
    if (nativePlatform()) {
      await signInWithGoogleNative(fb)
    } else {
      const provider = new fb.authMod.GoogleAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account' })
      await fb.authMod.signInWithPopup(fb.auth, provider)
    }
    return await finishLogin()
  } catch (err) {
    if (googleCancelled(err)) return { ok: false, message: 'Login com o Google cancelado.' }
    return { ok: false, message: authMessage(err, 'Não foi possível entrar com o Google.') }
  }
}

export async function logout(): Promise<void> {
  setAuth(null)
  setSync({ ...emptySync })
  const fb = await getFirebase()
  if (fb) await fb.authMod.signOut(fb.auth).catch(() => undefined)
}

/**
 * Token para as Cloud Functions (verificação de foto). Sem conta, usa uma sessão anônima só
 * para contar a cota diária; nunca vira "conta logada" na interface.
 */
export async function getApiToken(): Promise<string | null> {
  const fb = await ready()
  if (!fb) return null
  try {
    if (!fb.auth.currentUser) await withTimeout(fb.authMod.signInAnonymously(fb.auth), 8000)
    return (await fb.auth.currentUser?.getIdToken()) ?? null
  } catch {
    return null
  }
}

/** Token só de conta real (e-mail/Google) — ranking/apelido não aceitam anônimo. */
export async function getAccountApiToken(): Promise<string | null> {
  const fb = await ready()
  if (!fb) return null
  try {
    const user = realUser(fb)
    if (!user) return null
    return (await user.getIdToken()) ?? null
  } catch {
    return null
  }
}

// ───────────────────────── backup (Firestore) ─────────────────────────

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
  return {
    ...state,
    dayQueues,
    // Fotos de evolução e de prova nunca sobem para a nuvem.
    progressCycles: stripProgressPhotos(state.progressCycles ?? []),
    challengeFinalePending: null,
    challengeFinaleAwaitingCoins: false,
    devMode: false,
  }
}

export type RemoteBackup = { exists: boolean; version: number; updatedAt?: number; state?: Partial<AppState> }

function backupRef(fb: Firebase, uid: string) {
  return fb.fsMod.doc(fb.db, 'users', uid, 'backup', 'current')
}

function firestoreMessage(err: unknown, fallback: string): string {
  const code = errorCode(err)
  if (code === 'timeout' || code === 'unavailable' || code === 'deadline-exceeded') return NETWORK_MESSAGE
  if (code === 'permission-denied') return 'Sem permissão para acessar o backup. Entre na conta de novo.'
  return fallback
}

export async function fetchBackup(): Promise<{ ok: boolean; backup?: RemoteBackup; message?: string }> {
  const fb = await ready()
  const user = fb ? realUser(fb) : null
  if (!fb || !user) return { ok: false, message: 'Entre na sua conta primeiro.' }
  if (!user.emailVerified) return { ok: false, message: UNVERIFIED_MESSAGE }
  try {
    const snap = await withTimeout(fb.fsMod.getDoc(backupRef(fb, user.uid)))
    if (!snap.exists()) return { ok: true, backup: { exists: false, version: 0 } }
    const data = snap.data() as { version?: number; updatedAt?: { toMillis?: () => number }; stateJson?: string }
    const state = JSON.parse(data.stateJson ?? '{}') as Partial<AppState>
    return {
      ok: true,
      backup: {
        exists: true,
        version: Number(data.version) || 0,
        updatedAt: data.updatedAt?.toMillis?.(),
        state,
      },
    }
  } catch (err) {
    return { ok: false, message: firestoreMessage(err, 'Não foi possível ler o backup.') }
  }
}

class ConflictError extends Error {}

export async function pushBackup(
  state: AppState,
  opts: { force?: boolean } = {},
): Promise<{ ok: boolean; conflict?: boolean; message?: string }> {
  const fb = await ready()
  const user = fb ? realUser(fb) : null
  if (!fb || !user) return { ok: false, message: 'Entre na sua conta primeiro.' }
  if (!user.emailVerified) return { ok: false, message: UNVERIFIED_MESSAGE }
  const stateJson = JSON.stringify(backupPayload(state))
  if (stateJson.length > MAX_STATE_CHARS) {
    const message = 'Backup grande demais para a nuvem.'
    setSync({ error: message })
    return { ok: false, message }
  }
  const baseVersion = snapshot.sync.version
  const ref = backupRef(fb, user.uid)
  try {
    const nextVersion = await withTimeout(
      fb.fsMod.runTransaction(fb.db, async (tx) => {
        const cur = await tx.get(ref)
        const remote = cur.exists() ? Number((cur.data() as { version?: number }).version) || 0 : 0
        if (remote !== baseVersion && opts.force !== true) throw new ConflictError()
        const version = remote + 1
        tx.set(ref, { version, updatedAt: fb.fsMod.serverTimestamp(), stateJson })
        return version
      }),
    )
    const now = Date.now()
    setSync({ version: nextVersion, lastSyncAt: now, conflict: false, error: null })
    return { ok: true }
  } catch (err) {
    if (err instanceof ConflictError) {
      setSync({ conflict: true })
      return { ok: false, conflict: true, message: 'O backup na nuvem mudou em outro aparelho.' }
    }
    const message = firestoreMessage(err, 'Não foi possível salvar o backup.')
    setSync({ error: message })
    return { ok: false, message }
  }
}

/** Marca a versão da nuvem como conhecida (após restaurar). */
export function adoptRemoteVersion(version: number, updatedAt?: number) {
  setSync({ version, lastSyncAt: updatedAt ?? Date.now(), conflict: false, error: null })
}

/** Apaga o backup e a conta de login (LGPD). Pode pedir novo login por segurança do Firebase. */
export async function deleteRemoteAccount(): Promise<Result> {
  const fb = await ready()
  const user = fb ? realUser(fb) : null
  if (!fb || !user) {
    if (snapshot.auth) await logout()
    return { ok: true }
  }
  try {
    try {
      const { purgeLeaderboardRemote } = await import('./leaderboardApi')
      await purgeLeaderboardRemote()
    } catch {
      // ranking é complementar; não bloqueia exclusão da conta
    }
    await withTimeout(fb.fsMod.deleteDoc(backupRef(fb, user.uid)))
    await withTimeout(fb.authMod.deleteUser(user))
    setAuth(null)
    setSync({ ...emptySync })
    return { ok: true }
  } catch (err) {
    return { ok: false, message: authMessage(err, firestoreMessage(err, 'Não foi possível apagar a conta.')) }
  }
}
