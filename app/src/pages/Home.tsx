import { DayFailHost } from '../components/DayFailHost'
import { failedDateKeys } from '../data/dayLives'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { ChallengeNotStarted } from '../components/ChallengeNotStarted'
import { DailyChallenges } from '../components/DailyChallenges'
import { JourneyMap } from '../components/JourneyMap'
import { Week1FailModal } from '../components/Week1FailModal'
import { PageCoinsChip, useCoinsDisplay } from '../components/CoinsDisplay'
import { StarCardsUnlockButton } from '../components/StarCardsUnlockButton'
import {
  buildDayChallenges,
  isStarCardsLockWindow,
  morningCheckInStartMinutesFromChallenges,
  starCardsUnlockAvailable,
} from '../data/dailyChallenges'
import { getRoutineForWeekday, resolveRoutineMinutes } from '../data/routine'
import { useAppClock } from '../hooks/useAppClock'
import { useApp } from '../store/AppContext'
import { weekdayLabel } from '../utils/dates'
import { formatCoins } from '../utils/format'
import { scrollPhoneContentToTop } from '../utils/scrollPhoneToTop'
import {
  challengeGateDayIndex,
  pendingWeekGate,
} from '../data/week1Fail'
import { weekEssentials } from '../data/weekEssentials'
import { resetWeekUnlockCelebrationState } from '../data/weekUnlockCelebrate'
export function Home() {
  const { state, dispatch } = useApp()
  /** Mapa da jornada é a tela inicial; o baralho abre ao tocar no dia no mapa. */
  const [tourDeck, setTourDeck] = useState(false)
  const [deckOpen, setDeckOpenState] = useState(() => {
    try {
      return sessionStorage.getItem('perfect-deck-open') === '1'
    } catch {
      return false
    }
  })
  // Voltar para a aba Mapa (de outra aba, ou tocando nela de novo) sempre mostra o mapa.
  const location = useLocation()
  const firstKey = useRef(location.key)
  useEffect(() => {
    if (location.key !== firstKey.current) {
      firstKey.current = location.key
      setDeckOpenState(false)
      try {
        sessionStorage.removeItem('perfect-deck-open')
      } catch {
        /* sessionStorage indisponível */
      }
    }
  }, [location.key])
  // Ao sair da Home o baralho aberto é esquecido (recarregar a página o mantém).
  useEffect(
    () => () => {
      try {
        sessionStorage.removeItem('perfect-deck-open')
      } catch {
        /* sessionStorage indisponível */
      }
    },
    [],
  )
  useEffect(() => {
    const onTour = (event: Event) => {
      const detail = (event as CustomEvent<{ deck?: boolean }>).detail
      if (detail?.deck === true) {
        setTourDeck(true)
        setDeckOpen(true)
      }
      if (detail?.deck === false) {
        setTourDeck(false)
        setDeckOpen(false)
      }
    }
    window.addEventListener('perfect-app-tour', onTour)
    return () => window.removeEventListener('perfect-app-tour', onTour)
  }, [])

  const setDeckOpen = (open: boolean) => {
    setDeckOpenState(open)
    try {
      if (open) sessionStorage.setItem('perfect-deck-open', '1')
      else sessionStorage.removeItem('perfect-deck-open')
    } catch {
      /* sessionStorage indisponível */
    }
  }
  useLayoutEffect(() => {
    scrollPhoneContentToTop()
    requestAnimationFrame(scrollPhoneContentToTop)
  }, [deckOpen])
  const { ctx, now, devMode, weekday } = useAppClock()
  const [starRevealedSession, setStarRevealedSession] = useState(false)
  const [starRevealAnimating, setStarRevealAnimating] = useState(false)
  const starAlreadyRevealed = Boolean(state.starCardsRevealed[ctx.dateKey])

  const dayRoutine = useMemo(
    () => getRoutineForWeekday(state.routine, weekday),
    [state.routine, weekday],
  )
  const routineChallenges = useMemo(
    () =>
      buildDayChallenges(
        ctx.week,
        weekday,
        ctx.isRest,
        ctx.letter,
        dayRoutine,
        state.profile.weight,
      ),
    [ctx.week, weekday, ctx.isRest, ctx.letter, dayRoutine, state.profile.weight],
  )
  const morningCheckInMin = morningCheckInStartMinutesFromChallenges(routineChallenges)
  const sleepStartMin = resolveRoutineMinutes(dayRoutine, 'sleep', 'start')
  const starCardsInLockWindow = isStarCardsLockWindow(
    now,
    sleepStartMin,
    morningCheckInMin,
  )
  const starCardsUnlockReady = starCardsUnlockAvailable(
    ctx.dateKey,
    now,
    sleepStartMin,
    morningCheckInMin,
  )

  useEffect(() => {
    setStarRevealedSession(false)
  }, [ctx.dateKey])

  useEffect(() => {
    if (starCardsInLockWindow) setStarRevealedSession(false)
  }, [starCardsInLockWindow])

  /** Depois do clique (ou se já revelou neste dia), as estrelas ficam visíveis fora da janela de tranca. */
  const starCardsRevealed =
    (starRevealedSession || starAlreadyRevealed) && !starCardsInLockWindow
  const {
    setDisplayCoins,
    pinDisplayCoinsUntilSynced,
    setCoinCelebrating,
    alignDisplayWithAppWallet,
  } = useCoinsDisplay()
  const firstName = state.profile.name.split(' ')[0] || 'Atleta'
  const weekLabel =
    ctx.weekLocked && ctx.calendarWeek !== ctx.week
      ? `Semana ${ctx.week} (calendário ${ctx.calendarWeek})`
      : `Semana ${ctx.week}`
  const { challenge } = ctx
  const challengeTone =
    challenge.resolved === 0
      ? ''
      : challenge.percent >= 80
        ? ' complete'
        : challenge.percent < 50
          ? ' urgent'
          : ''

  const gateDayIndex = challengeGateDayIndex(
    state.startDate,
    now,
    state.devMode,
    state.devDay,
    failedDateKeys(state.dayQueues),
  )
  const weekGateFail = pendingWeekGate({
    gateDayIndex,
    totalCoins: state.coins,
    exactDayOnly: state.devMode,
    essentialsForWeek: (week) =>
      state.devMode ? null : weekEssentials(state.dayQueues, state.startDate, week, state.restDateKeys),
  })
  const showWeek1FailModal = weekGateFail != null && !state.pendingWeek1RestartAfterDateKey

  const todayQueue = state.dayQueues[ctx.dateKey]
  const dayFailPending = !state.devMode && Boolean(todayQueue?.failedAt) && !todayQueue?.failAck
  const dayFailed = !state.devMode && Boolean(todayQueue?.failedAt)

  useEffect(() => {
    // Dia reprovado e já confirmado: o baralho fica fechado até o dia seguinte.
    if (tourDeck) return
    if (dayFailed && !dayFailPending && deckOpen) setDeckOpen(false)
  }, [dayFailed, dayFailPending, deckOpen, tourDeck])

  if (!ctx.started) return <ChallengeNotStarted />

  return (
    <div className={`stack fade-in home-simple${deckOpen ? '' : ' is-journey-view'}`}>
      <DayFailHost
        open={dayFailPending}
        day={ctx.day}
        onAck={() => {
          dispatch({ type: 'ACK_DAY_FAIL', dateKey: ctx.dateKey })
          setDeckOpen(false)
        }}
      />
      <Week1FailModal
        open={showWeek1FailModal}
        eyebrow={weekGateFail?.eyebrow ?? ''}
        message={weekGateFail?.message ?? ''}
        onRestartWeek1={() => {
          resetWeekUnlockCelebrationState(0)
          dispatch({ type: 'SCHEDULE_WEEK1_RESTART', anchorDateKey: ctx.dateKey })
          alignDisplayWithAppWallet(0)
        }}
      />
      {deckOpen ? (
      <header className="home-hero-card" aria-label="Resumo do dia">
        <div className="home-hero-top">
          <div className="home-hero-main">
            <p className="eyebrow">
              Dia {ctx.day}/28 · {weekdayLabel(now)} · {weekLabel}
              {devMode ? ' · DEV' : ''}
            </p>
            <h1 className="display h1" style={{ margin: 0 }}>
              Olá, {firstName}
            </h1>
          </div>
          <PageCoinsChip className="home-hero-coins" />
        </div>

        <div className="home-hero-progress" aria-label="Progresso do desafio">
          <div className="coin-economy-split">
            <div className="coin-economy-row">
              <div className="coin-economy-copy">
                <span className="eyebrow">Crescimento</span>
                <strong>
                  {challenge.percent}%
                  {' · '}
                  {challenge.lost}{' '}
                  {challenge.lost === 1 ? 'carta perdida' : 'cartas perdidas'}
                </strong>
              </div>
              <div
                className="progress-track coin-economy-track"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={challenge.percent}
                aria-label="Crescimento do desafio"
              >
                <div
                  className={`progress-fill${challengeTone}`}
                  style={{ width: `${challenge.percent}%` }}
                />
              </div>
            </div>

            {ctx.unlockProgress.nextWeek ? (
              <div className="coin-economy-row">
                <div className="coin-economy-copy">
                  <span className="eyebrow">Liberar semana {ctx.unlockProgress.nextWeek}</span>
                  <strong>
                    {ctx.unlockProgress.remaining === 1
                      ? 'Falta 1 moeda'
                      : `Faltam ${formatCoins(ctx.unlockProgress.remaining)} moedas`}
                  </strong>
                </div>
                <div className="progress-track coin-economy-track" aria-hidden>
                  <div
                    className="progress-fill"
                    style={{ width: `${ctx.unlockProgress.percent}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="coin-economy-row">
                <div className="coin-economy-copy">
                  <span className="eyebrow">Semanas</span>
                  <strong>Semana 4 liberada</strong>
                </div>
              </div>
            )}
          </div>

          {ctx.weekLocked ? (
            <p className="coin-economy-hint">
              Faltam {formatCoins(ctx.unlockProgress.remaining)} moedas para liberar a semana{' '}
              {ctx.unlockProgress.nextWeek} (marco {formatCoins(ctx.unlockProgress.need)}).
              Enquanto isso, o baralho continua na semana {ctx.week}.
            </p>
          ) : null}
        </div>
      </header>
      ) : null}

      {deckOpen ? null : <JourneyMap onOpenDeck={() => setDeckOpen(true)} />}

      {/* O baralho continua montado (fila do dia, expiração) e só aparece ao abrir o dia no mapa. */}
      <div className="home-deck-view stack" hidden={!deckOpen}>
        {starCardsUnlockReady &&
        !starAlreadyRevealed &&
        !starRevealedSession &&
        !starRevealAnimating ? (
          <StarCardsUnlockButton
            onClick={() => {
              dispatch({ type: 'REVEAL_STAR_CARDS', dateKey: ctx.dateKey })
              setStarRevealAnimating(true)
            }}
          />
        ) : null}

        <DailyChallenges
          setDisplayCoins={setDisplayCoins}
          pinDisplayCoinsUntilSynced={pinDisplayCoinsUntilSynced}
          setCoinCelebrating={setCoinCelebrating}
          starCardsRevealed={starCardsRevealed}
          starRevealAnimating={starRevealAnimating}
          onStarRevealAnimEnd={() => {
            setStarRevealedSession(true)
            setStarRevealAnimating(false)
          }}
        />
      </div>
    </div>
  )
}




