import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useAppClock } from '../hooks/useAppClock'
import { useDevToolsAllowed } from '../hooks/useIsAdmin'
import { useApp } from '../store/AppContext'
import { formatClockTime } from '../utils/dates'
import { formatCoins } from '../utils/format'
import { AccountAvatarMenu } from './AccountAvatarMenu'
import { CoinIcon } from './CoinIcon'
import {
  CoinRewardCelebration,
  type CoinCelebrationMode,
} from './CoinRewardCelebration'

type CoinsDisplayCtx = {
  displayCoins: number
  setDisplayCoins: (value: number | ((prev: number) => number)) => void
  /** Mantém o chip até o Redux alcançar o mesmo saldo (ex.: liquidação da roleta). */
  pinDisplayCoinsUntilSynced: (value: number) => void
  /** Alinha chip ao state.coins e remove pin (ex.: editar moedas no DEV). */
  alignDisplayWithAppWallet: (value?: number) => void
  coinCelebrating: boolean
  setCoinCelebrating: (value: boolean) => void
}

const CoinsDisplayContext = createContext<CoinsDisplayCtx | null>(null)

type ForceCeleb = {
  amount: number
  fromBalance: number
  toBalance: number
  title: string
  mode: CoinCelebrationMode
}

export function CoinsDisplayProvider({ children }: { children: ReactNode }) {
  const { state } = useApp()
  const [displayCoins, setDisplayCoins] = useState(state.coins)
  const [celebrating, setCelebrating] = useState(false)
  const [forceCeleb, setForceCeleb] = useState<ForceCeleb | null>(null)
  const pinnedUntilSyncRef = useRef<number | null>(null)

  const pinDisplayCoinsUntilSynced = useCallback((value: number) => {
    const n = Math.max(0, Math.floor(value))
    pinnedUntilSyncRef.current = n
    setDisplayCoins(n)
  }, [])

  const alignDisplayWithAppWallet = useCallback(
    (value?: number) => {
      pinnedUntilSyncRef.current = null
      const n = value !== undefined ? Math.max(0, Math.floor(value)) : state.coins
      setDisplayCoins(n)
    },
    [state.coins],
  )

  useEffect(() => {
    const pinned = pinnedUntilSyncRef.current
    if (pinned !== null) {
      setDisplayCoins(pinned)
      if (!celebrating && !forceCeleb && state.coins >= pinned) {
        pinnedUntilSyncRef.current = null
        setDisplayCoins(state.coins)
      }
      return
    }
    if (celebrating || forceCeleb) return
    setDisplayCoins(state.coins)
  }, [state.coins, celebrating, forceCeleb])

  const setCoinCelebrating = useCallback((value: boolean) => {
    setCelebrating(value)
  }, [])

  // QA / demo: window.__PERFECT_FORCE_COIN_CELEB(40)
  useEffect(() => {
    const w = window as Window & {
      __PERFECT_FORCE_COIN_CELEB?: (amount?: number) => void
    }
    w.__PERFECT_FORCE_COIN_CELEB = (amount = 40) => {
      const reward = Math.max(10, Math.floor(amount))
      const fromBalance = state.coins
      const toBalance = fromBalance + reward
      setDisplayCoins(fromBalance)
      setCelebrating(true)
      setForceCeleb({
        amount: reward,
        fromBalance,
        toBalance,
        title: 'Raspadinha do treino',
        mode: 'reward',
      })
    }
    return () => {
      delete w.__PERFECT_FORCE_COIN_CELEB
    }
  }, [state.coins])

  const value = useMemo(
    () => ({
      displayCoins,
      setDisplayCoins,
      pinDisplayCoinsUntilSynced,
      alignDisplayWithAppWallet,
      coinCelebrating: celebrating || !!forceCeleb,
      setCoinCelebrating,
    }),
    [
      alignDisplayWithAppWallet,
      celebrating,
      forceCeleb,
      displayCoins,
      pinDisplayCoinsUntilSynced,
      setCoinCelebrating,
    ],
  )

  return (
    <CoinsDisplayContext.Provider value={value}>
      {children}
      {forceCeleb ? (
        <CoinRewardCelebration
          key={`force-${forceCeleb.fromBalance}-${forceCeleb.toBalance}`}
          amount={forceCeleb.amount}
          fromBalance={forceCeleb.fromBalance}
          toBalance={forceCeleb.toBalance}
          missionTitle={forceCeleb.title}
          mode={forceCeleb.mode}
          targetSelector="[data-coin-chip]"
          onBalanceChange={setDisplayCoins}
          onDone={() => {
            setDisplayCoins(forceCeleb.toBalance)
            setForceCeleb(null)
            setCelebrating(false)
          }}
        />
      ) : null}
    </CoinsDisplayContext.Provider>
  )
}

export function useCoinsDisplay() {
  const ctx = useContext(CoinsDisplayContext)
  if (!ctx) throw new Error('useCoinsDisplay must be used within CoinsDisplayProvider')
  return ctx
}

/**
 * Chip de moedas + relógio digital do app (HH:MM).
 * O horário é o mesmo das cartas: aparelho (+ ajuste do servidor) ou modo teste do administrador.
 */
/** Relógio digital (HH:MM). Só aparece para o administrador / build de desenvolvimento. */
export function AppClock({ className = '' }: { className?: string }) {
  const allowed = useDevToolsAllowed()
  const { now, devMode, clockPaused } = useAppClock()
  if (!allowed) return null
  const time = formatClockTime(now)
  const clockLabel = devMode
    ? clockPaused
      ? `Horário de teste pausado ${time}`
      : `Horário de teste ${time}`
    : `Horário do app ${time}`
  return (
    <time
      className={`app-digital-clock${devMode ? ' is-dev' : ''}${clockPaused ? ' is-paused' : ''} ${className}`.trim()}
      dateTime={time}
      aria-label={clockLabel}
      title={clockLabel}
      data-app-clock
      data-dev-clock={devMode ? '1' : '0'}
    >
      {time}
    </time>
  )
}

export function PageCoinsChip({
  className = '',
  showClock = true,
}: {
  className?: string
  /** Nos modais de jogo o espaço é curto: dá para ocultar o relógio. */
  showClock?: boolean
}) {
  const { displayCoins } = useCoinsDisplay()

  return (
    <div className={`page-coins-clock ${className}`.trim()} data-coins-clock>
      <div className="page-coins-row">
        <span
          className="stat-chip coin-chip page-coins-chip"
          data-coin-chip
          aria-label={`${formatCoins(displayCoins)} moedas`}
        >
          <CoinIcon />
          <span className="coin-chip-value">{formatCoins(displayCoins)}</span>
        </span>
        <AccountAvatarMenu />
      </div>
      {showClock ? <AppClock /> : null}
    </div>
  )
}
