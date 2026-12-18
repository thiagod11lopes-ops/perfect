import { getFirebase } from '../utils/firebase'
import type { JourneyProgressPathDoc } from './journeyProgressPath'
import type { JourneyProgressPt } from './journeyPathDraw'

const DOC_PATH = ['appConfig', 'journeyProgressPath'] as const

function isPt(v: unknown): v is JourneyProgressPt {
  if (!v || typeof v !== 'object') return false
  const p = v as JourneyProgressPt
  return (
    typeof p.x === 'number' &&
    typeof p.y === 'number' &&
    (p.week === 1 || p.week === 2 || p.week === 3 || p.week === 4)
  )
}

export function parseJourneyProgressPath(raw: unknown): JourneyProgressPathDoc | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  if (o.version !== 1 || !Array.isArray(o.points) || !Array.isArray(o.dayMarks)) return null
  const points = o.points.filter(isPt)
  const dayMarks = o.dayMarks.filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
  if (points.length < 2 || dayMarks.length !== 28) return null
  return {
    version: 1,
    points,
    dayMarks,
    updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt : undefined,
  }
}

/** Lê o path global no Firestore (null se indisponível). */
export async function fetchJourneyProgressPath(): Promise<JourneyProgressPathDoc | null> {
  const fb = await getFirebase()
  if (!fb) return null
  try {
    const ref = fb.fsMod.doc(fb.db, ...DOC_PATH)
    const snap = await fb.fsMod.getDoc(ref)
    if (!snap.exists()) return null
    return parseJourneyProgressPath(snap.data())
  } catch {
    return null
  }
}

/** Grava o path global (exige regras permitindo write autenticado). */
export async function publishJourneyProgressPath(
  doc: JourneyProgressPathDoc,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const fb = await getFirebase()
  if (!fb) return { ok: false, message: 'Firebase não configurado.' }
  const user = fb.auth.currentUser
  if (!user) return { ok: false, message: 'Faça login para publicar o caminho.' }
  try {
    const ref = fb.fsMod.doc(fb.db, ...DOC_PATH)
    await fb.fsMod.setDoc(ref, {
      version: 1,
      points: doc.points,
      dayMarks: doc.dayMarks,
      updatedAt: new Date().toISOString(),
    })
    return { ok: true }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Falha ao gravar no Firebase.'
    return { ok: false, message }
  }
}

/** DEV: grava arquivo no repo (+ commit/push via middleware Vite). */
export async function publishJourneyProgressPathToRepo(
  doc: JourneyProgressPathDoc,
): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const res = await fetch('/__dev/save-journey-path', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(doc),
    })
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string }
    if (!res.ok || !data.ok) {
      return { ok: false, message: data.message || `HTTP ${res.status}` }
    }
    return { ok: true }
  } catch {
    return { ok: false, message: 'Endpoint DEV indisponível (só no Vite local).' }
  }
}
