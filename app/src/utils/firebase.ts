import type { Auth } from 'firebase/auth'
import type { Firestore } from 'firebase/firestore'
import { firebaseConfig, emulatorsEnabled } from './apiConfig'

/** Carrega o SDK do Firebase sob demanda (fora do pacote inicial; sem config = nunca carrega). */
export type Firebase = {
  auth: Auth
  db: Firestore
  authMod: typeof import('firebase/auth')
  fsMod: typeof import('firebase/firestore')
}

let loading: Promise<Firebase | null> | null = null

export function getFirebase(): Promise<Firebase | null> {
  const cfg = firebaseConfig()
  if (!cfg) return Promise.resolve(null)
  if (!loading) {
    loading = (async () => {
      try {
        const [appMod, authMod, fsMod] = await Promise.all([
          import('firebase/app'),
          import('firebase/auth'),
          import('firebase/firestore'),
        ])
        const app = appMod.getApps()[0] ?? appMod.initializeApp(cfg)
        const auth = authMod.getAuth(app)
        const db = fsMod.getFirestore(app)
        if (emulatorsEnabled()) {
          authMod.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
          fsMod.connectFirestoreEmulator(db, '127.0.0.1', 8085)
        }
        return { auth, db, authMod, fsMod }
      } catch {
        loading = null
        return null
      }
    })()
  }
  return loading
}
