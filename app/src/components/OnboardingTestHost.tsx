import { useNavigate } from 'react-router-dom'
import { resetDayUnlockState } from '../data/dayUnlockCelebrate'
import { resetGateUnlockState } from '../data/gateUnlockCelebrate'
import { resetWeekUnlockCelebrationState } from '../data/weekUnlockCelebrate'
import { useAppBase } from '../hooks/useAppBase'
import { useApp } from '../store/AppContext'
import { clearRealSnapshot, loadRealSnapshot } from '../utils/adminSnapshot'

/** Saída do teste de onboarding, visível enquanto o cadastro de teste está aberto. */
export function OnboardingTestHost() {
  const { state, dispatch } = useApp()
  const { path } = useAppBase()
  const navigate = useNavigate()

  if (!state.onboardingTest) return null

  const leave = () => {
    const real = loadRealSnapshot()
    resetWeekUnlockCelebrationState(0)
    resetGateUnlockState()
    resetDayUnlockState()
    if (real) dispatch({ type: 'RESTORE_STATE', state: real })
    clearRealSnapshot()
    navigate(path('/'))
  }

  return (
    <button type="button" className="onboarding-test-exit" data-admin-onboarding-exit onClick={leave}>
      Sair do teste de onboarding
    </button>
  )
}
