import { useEffect, useRef, useSyncExternalStore } from 'react'
import { useApp } from '../store/AppContext'
import { hasApi } from '../utils/apiConfig'
import { cloudStore, pushBackup, setCloudBusy } from '../utils/cloud'
import { syncServerClock } from '../utils/serverClock'

const AUTO_BACKUP_DELAY_MS = 20_000

/**
 * Em segundo plano: (1) corrige o relógio com o horário do servidor; (2) salva o progresso
 * na nuvem alguns segundos depois de cada mudança, quando o usuário está logado.
 */
export function CloudSyncHost() {
  const { state } = useApp()
  const cloud = useSyncExternalStore(cloudStore.subscribe, cloudStore.getSnapshot)
  const stateRef = useRef(state)
  stateRef.current = state

  useEffect(() => {
    if (!hasApi()) return
    void syncServerClock()
    const onVisible = () => {
      if (document.visibilityState === 'visible') void syncServerClock()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  const loggedIn = cloud.auth != null
  const blocked =
    cloud.sync.conflict || state.devMode || state.onboardingTest || !state.onboardingComplete

  const timerRef = useRef<number | null>(null)

  // Agenda um envio 20 s depois da primeira mudança (não reinicia a cada mudança seguinte).
  useEffect(() => {
    if (!hasApi() || !loggedIn || blocked || timerRef.current != null) return
    timerRef.current = window.setTimeout(async () => {
      timerRef.current = null
      setCloudBusy(true)
      try {
        await pushBackup(stateRef.current)
      } finally {
        setCloudBusy(false)
      }
    }, AUTO_BACKUP_DELAY_MS)
  }, [state, loggedIn, blocked])

  // Saiu da conta / conflito: cancela o envio agendado.
  useEffect(() => {
    if ((!loggedIn || blocked) && timerRef.current != null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [loggedIn, blocked])

  return null
}