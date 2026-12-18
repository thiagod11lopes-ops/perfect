import { useCallback, useEffect, useRef, useState } from 'react'
import { GateUnlockCelebration } from './GateUnlockCelebration'
import { useApp } from '../store/AppContext'
import { isWaterMissionBusy, subscribeWaterMission } from '../data/waterMissionCelebrate'
import {
  markGateUnlockDone,
  peekGateUnlock,
  shiftGateUnlock,
  subscribeGateUnlock,
  type GateWeek,
} from '../data/gateUnlockCelebrate'
import {
  hasPendingWeekUnlockForDay,
  isWeekUnlockFlushPaused,
  subscribeWeekUnlock,
} from '../data/weekUnlockCelebrate'
import { useAppClock } from '../hooks/useAppClock'

/** Mostra a animação do cadeado depois das moedas / outras celebrações. */
export function GateUnlockHost() {
  const { state } = useApp()
  const { ctx } = useAppClock()
  const [gate, setGate] = useState<GateWeek | null>(null)
  const [pulse, setPulse] = useState(0)
  const gateRef = useRef(gate)
  gateRef.current = gate

  useEffect(() => {
    const offs = [
      subscribeGateUnlock(() => setPulse((n) => n + 1)),
      subscribeWeekUnlock(() => setPulse((n) => n + 1)),
      subscribeWaterMission(() => setPulse((n) => n + 1)),
    ]
    return () => offs.forEach((off) => off())
  }, [])

  const showNext = useCallback(() => {
    if (state.challengeFinalePending) return
    if (isWeekUnlockFlushPaused()) return
    if (isWaterMissionBusy()) return
    if (hasPendingWeekUnlockForDay(ctx.day)) return
    if (!peekGateUnlock()) return
    setGate(shiftGateUnlock())
  }, [state.challengeFinalePending, ctx.day])

  const onDone = useCallback(() => {
    const current = gateRef.current
    if (current) markGateUnlockDone(current)
    setGate(null)
    window.setTimeout(() => {
      if (state.challengeFinalePending) return
      if (isWeekUnlockFlushPaused()) return
      if (isWaterMissionBusy()) return
      if (hasPendingWeekUnlockForDay(ctx.day)) return
      if (!peekGateUnlock()) return
      setGate(shiftGateUnlock())
    }, 80)
  }, [state.challengeFinalePending, ctx.day])

  useEffect(() => {
    if (state.challengeFinalePending) return
    if (gate) return
    if (isWeekUnlockFlushPaused()) return
    if (isWaterMissionBusy()) return
    if (hasPendingWeekUnlockForDay(ctx.day)) return
    if (!peekGateUnlock()) return
    showNext()
  }, [gate, showNext, pulse, state.challengeFinalePending, ctx.day])

  if (!gate) return null
  return <GateUnlockCelebration key={`gate-${gate}`} gateWeek={gate} onDone={onDone} />
}
