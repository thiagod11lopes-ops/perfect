import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { resetDayUnlockState } from '../data/dayUnlockCelebrate'
import { resetGateUnlockState } from '../data/gateUnlockCelebrate'
import { resetWeekUnlockCelebrationState } from '../data/weekUnlockCelebrate'
import { useAppBase } from '../hooks/useAppBase'
import { useAppClock } from '../hooks/useAppClock'
import { useIsAdmin } from '../hooks/useIsAdmin'
import { useApp } from '../store/AppContext'
import { clearRealSnapshot, loadRealSnapshot, saveRealSnapshot } from '../utils/adminSnapshot'
import { normalizeClockTimeWithSeconds } from '../utils/dates'
import { formatCoins } from '../utils/format'
import { useCoinsDisplay } from './CoinsDisplay'
import { DevTimeControlCard } from './DevTimeControlCard'
import { NumberDraftInput } from './NumberDraftInput'

/** Card "Controle" da aba Mais: só aparece para a conta de administrador. */
export function AdminControlCard() {
  const admin = useIsAdmin()
  const { state } = useApp()
  const { devDay, devTimeLive, devMode } = useAppClock()
  const [open, setOpen] = useState(false)

  if (!admin) return null
  return (
    <>
      <section className="card accent stack-sm" data-admin="card">
        <p className="eyebrow">Administrador</p>
        <h2 className="display h2" style={{ margin: 0 }}>Controle</h2>
        <p className="muted" style={{ margin: 0 }}>
          {devMode
            ? `Modo teste ligado · dia ${devDay}/28 · ${devTimeLive} · ${formatCoins(state.coins)} moedas`
            : 'Mude o dia, a hora e as moedas para testar o app. Só vale nesta conta.'}
        </p>
        <button type="button" className="btn btn-primary btn-block" data-admin-open onClick={() => setOpen(true)}>
          Abrir controle
        </button>
      </section>
      {open ? <AdminControlPanel onClose={() => setOpen(false)} /> : null}
    </>
  )
}

function AdminControlPanel({ onClose }: { onClose: () => void }) {
  const { state, dispatch } = useApp()
  const { path } = useAppBase()
  const navigate = useNavigate()
  const { devMode, devDay, devTimeLive, clockPaused, setDevDay, setDevTime, toggleDevClock } = useAppClock()
  const { pinDisplayCoinsUntilSynced, alignDisplayWithAppWallet } = useCoinsDisplay()
  const [day, setDay] = useState(1)
  const [time, setTime] = useState('08:00')
  const [startCoins, setStartCoins] = useState(0)
  const [amount, setAmount] = useState('100')
  const [message, setMessage] = useState('')
  const [resetWeek, setResetWeek] = useState<1 | 2 | 3 | 4>(1)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose])

  const turnOn = () => {
    // Guarda os dados reais para devolver ao sair; sem isso não liga (evita perder o progresso).
    if (!state.devMode && !loadRealSnapshot() && !saveRealSnapshot(state)) {
      setMessage('Não consegui guardar seus dados reais neste aparelho (sem espaço). O modo teste não foi ligado.')
      return
    }
    const safeDay = Math.min(28, Math.max(1, Math.floor(Number(day) || 1)))
    const safeCoins = Math.max(0, Math.floor(Number(startCoins) || 0))
    resetWeekUnlockCelebrationState(0)
    resetGateUnlockState()
    resetDayUnlockState()
    dispatch({ type: 'LOAD_DEV_MODE', day: safeDay, time: time || '08:00:00', coins: safeCoins })
    alignDisplayWithAppWallet(safeCoins)
    setMessage('')
  }

  const turnOff = () => {
    const real = loadRealSnapshot()
    resetWeekUnlockCelebrationState(0)
    resetGateUnlockState()
    resetDayUnlockState()
    if (real) dispatch({ type: 'RESTORE_STATE', state: real })
    else dispatch({ type: 'EXIT_DEV_MODE' })
    clearRealSnapshot()
    setMessage('')
  }

  const startOnboardingTest = () => {
    if (!loadRealSnapshot() && !saveRealSnapshot(state)) {
      setMessage('Não consegui guardar seus dados reais neste aparelho (sem espaço). O teste não começou.')
      return
    }
    try {
      sessionStorage.removeItem('perfect-onboard-draft')
      sessionStorage.removeItem('perfect-onboard-step')
    } catch {
      /* sessionStorage indisponível */
    }
    resetWeekUnlockCelebrationState(0)
    resetGateUnlockState()
    resetDayUnlockState()
    dispatch({ type: 'START_ONBOARDING_TEST' })
    onClose()
    navigate(path('/onboarding'))
  }

  const changeCoins = (sign: 1 | -1) => {
    const delta = Math.max(0, Math.floor(Number(amount) || 0))
    if (!delta) return
    const next = Math.max(0, state.coins + sign * delta)
    dispatch({ type: 'SET_DEV_COINS', coins: next })
    pinDisplayCoinsUntilSynced(next)
    alignDisplayWithAppWallet(next)
  }

  return createPortal(
    <div className="admin-overlay" data-admin="overlay" onClick={onClose}>
      <div
        className="admin-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Controle do administrador"
        data-admin="panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row-between">
          <div>
            <p className="eyebrow" style={{ margin: 0 }}>Administrador</p>
            <h2 className="display h2" style={{ margin: 0 }}>Controle</h2>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" data-admin-close onClick={onClose} aria-label="Fechar controle">
            Fechar
          </button>
        </div>

        {!devMode ? (
          <div className="stack-sm" data-admin="off">
            <p className="muted" style={{ margin: 0 }}>
              Ao ligar o modo teste, o app passa a usar uma participante de teste no dia e na hora que você escolher.
              Seus dados reais ficam guardados e voltam quando você desligar. Nada do modo teste vai para a nuvem,
              e a hora do servidor deixa de valer só para esta conta.
            </p>
            <div className="form-row">
              <div className="field">
                <label htmlFor="admin-day">Dia do desafio</label>
                <NumberDraftInput id="admin-day" min={1} max={28} value={day} onCommit={setDay} />
              </div>
              <div className="field">
                <label htmlFor="admin-time">Hora</label>
                <input id="admin-time" type="time" step={1} value={time} onChange={(e) => setTime(e.target.value)} />
              </div>
            </div>
            <div className="field">
              <label htmlFor="admin-start-coins">Moedas iniciais</label>
              <NumberDraftInput
                id="admin-start-coins"
                min={0}
                value={startCoins}
                onCommit={setStartCoins}
              />
            </div>
            <button type="button" className="btn btn-primary btn-block" data-admin-on onClick={turnOn}>
              Ligar modo teste
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-block"
              data-admin-onboarding-test
              onClick={startOnboardingTest}
            >
              Tester Onboarding
            </button>
            {state.onboardingTest ? (
              <button type="button" className="btn btn-ghost btn-block" onClick={turnOff}>
                Sair do teste de onboarding e voltar aos meus dados
              </button>
            ) : null}
          </div>
        ) : (
          <div className="stack-sm" data-admin="on">
            <div className="card soft stack-sm">
              <p className="eyebrow" style={{ margin: 0 }}>Moedas · {formatCoins(state.coins)} agora</p>
              <div className="field">
                <label htmlFor="admin-amount">Quantidade</label>
                <input id="admin-amount" type="number" min={0} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
              <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary" data-admin-coins-add onClick={() => changeCoins(1)}>
                  + Adicionar
                </button>
                <button type="button" className="btn btn-ghost" data-admin-coins-remove onClick={() => changeCoins(-1)}>
                  − Retirar
                </button>
              </div>
            </div>
            <div className="card soft stack-sm" data-admin="clock">
              <p className="eyebrow" style={{ margin: 0 }}>
                Dia e hora · {devDay}/28 · {devTimeLive}{clockPaused ? ' · pausado' : ''}
              </p>
              <div className="form-row">
                <div className="field">
                  <label htmlFor="admin-live-day">Dia do desafio</label>
                  <NumberDraftInput
                    id="admin-live-day"
                    min={1}
                    max={28}
                    value={devDay}
                    onCommit={setDevDay}
                  />
                </div>
                <div className="field">
                  <label htmlFor="admin-live-time">Hora</label>
                  <input
                    id="admin-live-time"
                    type="time"
                    step={1}
                    value={normalizeClockTimeWithSeconds(state.devTime)}
                    onChange={(e) => setDevTime(e.target.value || '08:00:00')}
                  />
                </div>
              </div>
              <button type="button" className="btn btn-ghost" data-admin-clock-toggle onClick={toggleDevClock}>
                {clockPaused ? 'Continuar relógio' : 'Pausar relógio'}
              </button>
            </div>
            <div className="card soft stack-sm" data-admin="force-card">
              <label className="admin-check" htmlFor="admin-force-any-card">
                <input
                  id="admin-force-any-card"
                  type="checkbox"
                  checked={state.devForceAnyCard}
                  onChange={(e) =>
                    dispatch({ type: 'SET_DEV_FORCE_ANY_CARD', enabled: e.target.checked })
                  }
                />
                <span>
                  Permitir virar qualquer carta
                  <small className="muted">
                    {' '}
                    — no topo da carta: concluir ou perder na hora (qualquer dia/horário)
                  </small>
                </span>
              </label>
            </div>
            <div className="card soft stack-sm" data-admin="reset">
              <p className="eyebrow" style={{ margin: 0 }}>Reset de progresso</p>
              <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>
                Zera cartas/dias como se não tivesse jogado. Moedas do saldo permanecem.
              </p>
              <div className="form-row" style={{ alignItems: 'end' }}>
                <div className="field">
                  <label htmlFor="admin-reset-week">Semana</label>
                  <select
                    id="admin-reset-week"
                    value={resetWeek}
                    onChange={(e) => setResetWeek(Number(e.target.value) as 1 | 2 | 3 | 4)}
                  >
                    <option value={1}>1 · Aquecimento</option>
                    <option value={2}>2 · Nutrição</option>
                    <option value={3}>3 · Força</option>
                    <option value={4}>4 · Arena</option>
                  </select>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost"
                  data-admin-reset-week
                  onClick={() => {
                    resetWeekUnlockCelebrationState(0)
                    resetGateUnlockState()
                    resetDayUnlockState()
                    dispatch({ type: 'DEV_RESET_PROGRESS', week: resetWeek })
                    setMessage(`Semana ${resetWeek} resetada (moedas mantidas).`)
                  }}
                >
                  Resetar semana
                </button>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-block"
                data-admin-reset-all
                onClick={() => {
                  if (!window.confirm('Resetar todo o progresso do modo teste? As moedas do saldo ficam.')) {
                    return
                  }
                  resetWeekUnlockCelebrationState(0)
                  resetGateUnlockState()
                  resetDayUnlockState()
                  dispatch({ type: 'DEV_RESET_PROGRESS' })
                  setMessage('Progresso geral resetado (moedas mantidas).')
                }}
              >
                Reset geral
              </button>
            </div>
            <details className="card soft stack-sm">
              <summary>Mais ferramentas de teste</summary>
              <DevTimeControlCard />
            </details>
            <button
              type="button"
              className="btn btn-ghost btn-block"
              data-admin-onboarding-test
              onClick={startOnboardingTest}
            >
              Tester Onboarding
            </button>
            <button type="button" className="btn btn-ghost btn-block" data-admin-off onClick={turnOff}>
              Desligar modo teste e voltar aos meus dados
            </button>
          </div>
        )}
        {message ? <p className="form-error" role="status">{message}</p> : null}
      </div>
    </div>,
    document.body,
  )
}
