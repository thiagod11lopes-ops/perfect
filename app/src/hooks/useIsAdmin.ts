import { useSyncExternalStore } from 'react'
import { cloudStore } from '../utils/cloud'
import { DEV_TOOLS_ENABLED, isAdminAuth } from '../utils/devTools'

/** Conta de administrador logada neste aparelho. */
export function useIsAdmin(): boolean {
  const cloud = useSyncExternalStore(cloudStore.subscribe, cloudStore.getSnapshot)
  return isAdminAuth(cloud.auth)
}

/** Simulação permitida (build de desenvolvimento ou administrador logado). */
export function useDevToolsAllowed(): boolean {
  const admin = useIsAdmin()
  return DEV_TOOLS_ENABLED || admin
}
