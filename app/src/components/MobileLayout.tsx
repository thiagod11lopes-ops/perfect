import { useMemo } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import {
  parseWeightKg,
  waterMissionGoalMl,
  waterMlFromQueue,
} from '../data/waterMission'
import { useAppBase } from '../hooks/useAppBase'
import { useAppClock } from '../hooks/useAppClock'
import { useApp } from '../store/AppContext'
import { WaterMissionHost } from './WaterMissionHost'
import { WaterNavCup } from './WaterNavCup'
import { WeekUnlockHost } from './WeekUnlockHost'

/** Dia do desafio (1–28) — mesmo índice do app. */
function HojeTabDayMark({ day }: { day: number }) {
  return (
    <span className="nav-ico nav-ico-day" aria-hidden>
      {day}/28
    </span>
  )
}

export function MobileLayout() {
  const { state } = useApp()
  const { ctx } = useAppClock()
  const { path } = useAppBase()

  const waterPct = useMemo(() => {
    const goal = waterMissionGoalMl(parseWeightKg(state.profile.weight))
    if (!goal || goal <= 0) return 0
    const drunk = Math.max(
      state.daily[ctx.dateKey]?.waterMl ?? 0,
      waterMlFromQueue(state.dayQueues[ctx.dateKey]),
    )
    return Math.min(100, Math.round((drunk / goal) * 100))
  }, [state.profile.weight, state.daily, state.dayQueues, ctx.dateKey])

  const links = [
    { to: path('/hidratacao'), label: 'Hidratação', kind: 'water' as const },
    { to: path('/treino'), label: 'Treino', ico: '🏋' },
    { to: path('/dieta'), label: 'Dieta', ico: '🍽' },
    { to: path('/'), label: 'Hoje', end: true as const, kind: 'hoje' as const },
    { to: path('/missao'), label: 'Missões', ico: '★' },
    { to: path('/ranking'), label: 'Ranking', ico: '#' },
    { to: path('/mais'), label: 'Mais', kind: 'mais' as const },
  ]

  return (
    <div className="app-shell with-nav mobile-only">
      <main className="main mobile-main">
        <Outlet />
      </main>
      <WaterMissionHost />
      <WeekUnlockHost />

      <nav className="bottom-nav mobile-tabbar mobile-tabbar--7" aria-label="Navegação celular">
        {links.map((l) => (
          <NavLink
            key={l.to}
            to={l.to}
            end={'end' in l ? l.end : undefined}
            className={l.kind === 'mais' ? 'nav-tab-mais' : undefined}
            aria-label={l.label}
          >
            {l.kind === 'water' ? (
              <WaterNavCup percent={waterPct} />
            ) : l.kind === 'hoje' ? (
              <HojeTabDayMark day={ctx.day} />
            ) : l.kind === 'mais' ? (
              <span className="nav-ico nav-ico-plus" aria-hidden>
                +
              </span>
            ) : (
              <span className="nav-ico">{'ico' in l ? l.ico : ''}</span>
            )}
            {l.kind === 'mais' ? null : <span className="nav-label">{l.label}</span>}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
