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

/** Painel do Controle. `docked`: fixo ao lado do celular (/celular em localhost), sem modal. */
export function AdminControlPanel({ onClose, docked = false }: { onClose: () => void; docked?: boolean }) {
  const { state, dispatch } = useApp()
  const { path } = useAppBase()
  const navigate = useNavigate()
  const { devMode } = useAppClock()
  const { alignDisplayWithAppWallet } = useCoinsDisplay()
  const [day, setDay] = useState(1)
  const [time, setTime] = useState('08:00')
  const [startCoins, setStartCoins] = useState(0)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (docked) return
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
  }, [onClose, docked])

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

  const panel = (
      <div
        className={`admin-modal${docked ? ' admin-dock' : ''}`}
        role={docked ? 'complementary' : 'dialog'}
        aria-modal={docked ? undefined : true}
        aria-label="Controle do administrador"
        data-admin="panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row-between">
          <div>
            <p className="eyebrow" style={{ margin: 0 }}>Administrador</p>
            <h2 className="display h2" style={{ margin: 0 }}>Controle</h2>
          </div>
          {docked ? null : (
            <button type="button" className="btn btn-ghost btn-sm" data-admin-close onClick={onClose} aria-label="Fechar controle">
              Fechar
            </button>
          )}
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
            <DevTimeControlCard onStartOnboardingTest={startOnboardingTest} />
            <button type="button" className="btn btn-ghost btn-block" data-admin-off onClick={turnOff}>
              Desligar modo teste e voltar aos meus dados
            </button>
          </div>
        )}
        {message ? <p className="form-error" role="status">{message}</p> : null}
      </div>
  )
  if (docked) return panel
  return createPortal(
    <div className="admin-overlay" data-admin="overlay" onClick={onClose}>
      {panel}
    </div>,
    document.body,
  )
}
