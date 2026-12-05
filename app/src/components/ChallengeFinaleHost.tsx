import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useApp } from '../store/AppContext'
import {
  challengeDayIndexForDateKey,
  challengeFinaleFailCopy,
} from '../data/challengeFinale'
import { useAppClock } from '../hooks/useAppClock'
import { resetWeekUnlockCelebrationState } from '../data/weekUnlockCelebrate'
import { useCoinsDisplay } from './CoinsDisplay'
import { Week1FailModal } from './Week1FailModal'
import { Challenge28SuccessCelebration } from './Challenge28SuccessCelebration'

function finalePortalTarget() {
  return document.querySelector('.phone-app') ?? document.body
}

/** Fim do dia 28: celebração ou falha após a tarja na última carta de rotina. */
export function ChallengeFinaleHost() {
  const { state, dispatch } = useApp()
  const { ctx } = useAppClock()
  const { coinCelebrating, alignDisplayWithAppWallet } = useCoinsDisplay()
  const pending = state.challengeFinalePending
  const challengeDay = challengeDayIndexForDateKey(
    state.startDate,
    ctx.dateKey,
    state.devMode,
    state.devDay,
  )

  useEffect(() => {
    if (!import.meta.env.DEV) return
    if (!pending) return
    if (state.challengeFinaleAwaitingCoins || coinCelebrating) {
      console.info('[challenge-finale] host aguardando', {
        awaitingCoins: state.challengeFinaleAwaitingCoins,
        coinCelebrating,
        outcome: pending.outcome,
      })
      return
    }
    console.info('[challenge-finale] host ABRIR modal', { outcome: pending.outcome })
  }, [
    pending,
    state.challengeFinaleAwaitingCoins,
    coinCelebrating,
  ])

  if (!pending || challengeDay !== 28) return null
  if (state.challengeFinaleAwaitingCoins || coinCelebrating) return null

  const finishCycle = () => {
    resetWeekUnlockCelebrationState(0)
    dispatch({ type: 'APPLY_CHALLENGE_CYCLE_RESTART' })
    alignDisplayWithAppWallet(0)
    if (import.meta.env.DEV) {
      console.info('[challenge-finale] APPLY_CHALLENGE_CYCLE_RESTART → dia 1/28')
    }
  }

  if (pending.outcome === 'success') {
    return <Challenge28SuccessCelebration onContinue={finishCycle} />
  }

  const failCopy = challengeFinaleFailCopy()
  return createPortal(
    <Week1FailModal
      open
      eyebrow={failCopy.eyebrow}
      title="Meta não alcançada"
      message={pending.message ?? failCopy.message}
      primaryLabel="Recomeçar do dia 1/28"
      onRestartWeek1={finishCycle}
    />,
    finalePortalTarget(),
  )
}