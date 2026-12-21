import { useEffect, useRef, useState } from 'react'
import { resetWeekUnlockCelebrationState } from '../data/weekUnlockCelebrate'
import { useAppClock } from '../hooks/useAppClock'
import { useApp } from '../store/AppContext'
import { normalizeClockTimeWithSeconds } from '../utils/dates'
import { useCoinsDisplay } from './CoinsDisplay'
import { NumberDraftInput } from './NumberDraftInput'

/** Ferramentas de teste dentro do Controle: tempo, dia, moedas, teste de onboarding e reiniciar. */
export function DevTimeControlCard({ onStartOnboardingTest }: { onStartOnboardingTest: () => void }) {
  const { state, dispatch } = useApp()
  const { pinDisplayCoinsUntilSynced, alignDisplayWithAppWallet } = useCoinsDisplay()
  const { devMode, devDay, clockPaused, setDevDay, setDevTime, toggleDevClock } = useAppClock()
  const [coinsDraft, setCoinsDraft] = useState(String(state.coins))
  const [coinsEditing, setCoinsEditing] = useState(false)
  const prevWalletRef = useRef(state.coins)
  /** Âncora gravada — input type="time" não lida bem com tick do relógio ao vivo. */
  const devTimeAnchor = normalizeClockTimeWithSeconds(state.devTime)

  useEffect(() => {
    if (!devMode) return
    if (prevWalletRef.current === state.coins) return
    prevWalletRef.current = state.coins
    if (!coinsEditing) setCoinsDraft(String(state.coins))
  }, [devMode, state.coins, coinsEditing])

  const applyDevCoins = () => {
    const value = Math.max(0, Math.floor(Number(coinsDraft) || 0))
    dispatch({ type: 'SET_DEV_COINS', coins: value })
    pinDisplayCoinsUntilSynced(value)
    alignDisplayWithAppWallet(value)
    setCoinsDraft(String(value))
    setCoinsEditing(false)
  }

  const restartDevChallenge = () => {
    resetWeekUnlockCelebrationState(0)
    dispatch({ type: 'DEV_RESTART_CHALLENGE' })
    setCoinsEditing(false)
    setCoinsDraft('0')
    alignDisplayWithAppWallet(0)
  }

  if (!devMode) return null

  return (
    <div className="dev-time-card-fields" data-admin="clock">
      <label className="dev-time-card-field dev-time-card-field-hour" htmlFor="dev-time-card-hour">
        <span className="dev-time-card-label">Tempo</span>
        <div className="dev-time-card-hour-row">
          <input
            id="dev-time-card-hour"
            type="time"
            step={1}
            value={devTimeAnchor}
            onChange={(e) => setDevTime(e.target.value || '08:00:00')}
          />
          <button
            type="button"
            className={`dev-time-card-play${clockPaused ? ' is-paused' : ''}`}
            data-admin-clock-toggle
            onClick={toggleDevClock}
            aria-label={clockPaused ? 'Continuar relógio' : 'Pausar relógio'}
            title={clockPaused ? 'Play' : 'Pause'}
          >
            {clockPaused ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M8 5.5v13l11-6.5L8 5.5z" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            )}
          </button>
        </div>
      </label>

      <label className="dev-time-card-field" htmlFor="dev-time-card-day">
        <span className="dev-time-card-label">Dia</span>
        <div className="dev-time-card-day-row">
          <NumberDraftInput
            id="dev-time-card-day"
            min={1}
            max={28}
            value={devDay}
            onCommit={setDevDay}
          />
          <span className="dev-time-card-suffix">/28</span>
        </div>
      </label>

      <label className="dev-time-card-field dev-time-card-field-coins" htmlFor="dev-time-card-coins">
        <span className="dev-time-card-label">Moedas</span>
        <div className="dev-time-card-coins-row">
          <input
            id="dev-time-card-coins"
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            value={coinsDraft}
            onChange={(e) => setCoinsDraft(e.target.value)}
            onFocus={() => setCoinsEditing(true)}
            onBlur={() => setCoinsEditing(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                applyDevCoins()
              }
            }}
          />
          <button
            type="button"
            className="dev-time-card-apply"
            onClick={applyDevCoins}
            aria-label="Aplicar moedas"
            title="Aplicar"
          >
            OK
          </button>
        </div>
      </label>

      <button
        type="button"
        className="btn btn-ghost btn-block"
        data-admin-onboarding-test
        onClick={onStartOnboardingTest}
      >
        Tester Onboarding
      </button>

      <button type="button" className="dev-time-card-restart" onClick={restartDevChallenge}>
        Reiniciar
      </button>
      <p className="dev-time-card-restart-hint">
        Zera moedas, dia 1/28 às 05:00 (pausado) e baralho novo — perfil e rotina mantidos.
      </p>
    </div>
  )
}
