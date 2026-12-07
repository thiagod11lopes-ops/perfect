import { useEffect } from 'react'
import { useDevToolsAllowed } from '../hooks/useIsAdmin'
import { useApp } from '../store/AppContext'
import { clearRealSnapshot, loadRealSnapshot } from '../utils/adminSnapshot'

/**
 * O modo teste só vale para a conta de administrador logada. Se a sessão acabar (sair da conta,
 * outro usuário no aparelho), a simulação é desligada e os dados reais voltam.
 */
export function DevModeGuard() {
  const { state, dispatch } = useApp()
  const allowed = useDevToolsAllowed()

  useEffect(() => {
    if (!state.devMode || allowed) return
    const real = loadRealSnapshot()
    if (real) dispatch({ type: 'RESTORE_STATE', state: real })
    else dispatch({ type: 'RESET' })
    clearRealSnapshot()
  }, [state.devMode, allowed, dispatch])

  return null
}
