import { useEffect, useRef, useState } from 'react'
import { buildReminderPlan } from '../data/calendarExport'
import { useApp } from '../store/AppContext'
import {
  applyReminders,
  clearReminders,
  NATIVE_HORIZON_H,
  notifyChannel,
  reminderPermission,
  REMINDERS_EVENT,
  remindersEnabled,
  WEB_HORIZON_H,
} from '../utils/notifications'

const REFRESH_MS = 20 * 60_000

/**
 * Mantém os lembretes de carta agendados enquanto o usuário os tiver ligado
 * (Mais → Privacidade e dados). Reagenda ao mudar rotina/data e a cada 20 min.
 */
export function ReminderHost() {
  const { state } = useApp()
  const [tick, setTick] = useState(0)
  const stateRef = useRef(state)
  stateRef.current = state

  useEffect(() => {
    const bump = () => setTick((n) => n + 1)
    window.addEventListener(REMINDERS_EVENT, bump)
    document.addEventListener('visibilitychange', bump)
    const id = window.setInterval(bump, REFRESH_MS)
    return () => {
      window.removeEventListener(REMINDERS_EVENT, bump)
      document.removeEventListener('visibilitychange', bump)
      window.clearInterval(id)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      const s = stateRef.current
      if (!remindersEnabled() || !s.onboardingComplete || s.devMode) {
        await clearReminders()
        return
      }
      if ((await reminderPermission()) !== 'granted') {
        await clearReminders()
        return
      }
      if (cancelled) return
      const hours = notifyChannel() === 'native' ? NATIVE_HORIZON_H : WEB_HORIZON_H
      const plan = buildReminderPlan({
        startDate: s.startDate,
        routine: s.routine,
        profileWeight: s.profile.weight,
        from: new Date(),
        hours,
        restDateKeys: s.restDateKeys,
      })
      await applyReminders(plan)
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [tick, state.startDate, state.routine, state.restDateKeys, state.profile.weight, state.onboardingComplete, state.devMode])

  return null
}
