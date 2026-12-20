import { failedDateKeys } from '../data/dayLives'
import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { makePrizeCode } from '../data/prize'
import { useAppBase } from '../hooks/useAppBase'
import { createPortal } from 'react-dom'
import { useApp } from '../store/AppContext'
import {
  challengeDayIndexForDateKey,
  challengeFinaleFailCopy,
  finaleResult,
} from '../data/challengeFinale'
import { useAppClock } from '../hooks/useAppClock'
import { resetWeekUnlockCelebrationState } from '../data/weekUnlockCelebrate'
import { addDays, parseISODate, toISODate } from '../utils/dates'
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
  const navigate = useNavigate()
  const { path } = useAppBase()
  const storedPending = state.challengeFinalePending
  const challengeDay = challengeDayIndexForDateKey(
    state.startDate,
    ctx.dateKey,
    state.devMode,
    state.devDay,
    failedDateKeys(state.dayQueues),
  )

  // Usuário que não abriu o app no dia 28: o resultado sai na primeira abertura depois dele.
  const pending =
    storedPending ??
    (!state.devMode && ctx.started && challengeDay >= 29
      ? finaleResult({
          totalCoins: state.coins,
          dayQueues: state.dayQueues,
          startDate: state.startDate,
          restDateKeys: state.restDateKeys,
          devMode: state.devMode,
        })
      : null)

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

  const showSuccess =
    pending?.outcome === 'success' &&
    challengeDay >= 28 &&
    !(storedPending && (state.challengeFinaleAwaitingCoins || coinCelebrating))
  const prizeCodeRef = useRef<string | null>(null)
  const cycleStart = state.startDate
  // O prêmio é registrado assim que a celebração aparece (um por ciclo, idempotente).
  useEffect(() => {
    if (!showSuccess) return
    prizeCodeRef.current ??= makePrizeCode()
    dispatch({
      type: 'RECORD_PRIZE',
      code: prizeCodeRef.current,
      earnedAt: new Date().toISOString(),
      cycleStart,
    })
  }, [showSuccess, cycleStart, dispatch])

  if (!pending || challengeDay < 28) return null
  if (storedPending && (state.challengeFinaleAwaitingCoins || coinCelebrating)) return null

  const finishCycle = () => {
    resetWeekUnlockCelebrationState(0)
    // Novo ciclo começa amanhã (dia de preparação hoje); no DEV mantém a data simulada.
    dispatch({
      type: 'APPLY_CHALLENGE_CYCLE_RESTART',
      startDate: state.devMode ? undefined : toISODate(addDays(parseISODate(toISODate(new Date())), 1)),
    })
    alignDisplayWithAppWallet(0)
    if (import.meta.env.DEV) {
      console.info('[challenge-finale] APPLY_CHALLENGE_CYCLE_RESTART → dia 1/28')
    }
  }

  if (pending.outcome === 'success') {
    return (
      <Challenge28SuccessCelebration
        onContinue={finishCycle}
        onRedeemPrize={() => {
          finishCycle()
          navigate(path('/ranking?tab=premios'))
        }}
      />
    )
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

