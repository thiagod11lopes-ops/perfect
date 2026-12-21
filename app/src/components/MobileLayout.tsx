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
import { NavIcon } from './NavIcon'
import { WaterMissionHost } from './WaterMissionHost'
import { WaterNavCup } from './WaterNavCup'
import { GateUnlockHost } from './GateUnlockHost'
import { WeekUnlockHost } from './WeekUnlockHost'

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
    { to: path('/hidratacao'), label: 'Hidratação', tab: 'hidratacao', kind: 'water' as const },
    { to: path('/treino'), label: 'Treino', tab: 'treino', icon: 'treino' as const },
    { to: path('/'), label: 'Mapa', tab: 'mapa', end: true as const, kind: 'hoje' as const },
    { to: path('/dieta'), label: 'Dieta', tab: 'dieta', icon: 'dieta' as const },
    { to: path('/mais'), label: 'Mais', tab: 'mais', kind: 'mais' as const },
  ]

  return (
    <div className="app-shell with-nav mobile-only">
      <main className="main mobile-main">
        <Outlet />
      </main>
      <WaterMissionHost />
      <WeekUnlockHost />
      <GateUnlockHost />

      <nav className="bottom-nav mobile-tabbar" aria-label="Navegação celular" data-tour="bottom-nav">
        <div className="bottom-nav-zone-slot" data-bottom-nav-zone />
        <div className="bottom-nav-tabs">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={'end' in l ? l.end : undefined}
              className={l.kind === 'mais' ? 'nav-tab-mais' : undefined}
              aria-label={l.label}
              data-tour-tab={l.tab}
            >
              {l.kind === 'water' ? (
                <WaterNavCup percent={waterPct} />
              ) : l.kind === 'hoje' ? (
                <NavIcon name="mapa" day={ctx.day} />
              ) : l.kind === 'mais' ? (
                <span className="nav-ico nav-ico-plus" aria-hidden>
                  +
                </span>
              ) : (
                <NavIcon name={'icon' in l ? l.icon : 'mapa'} />
              )}
              {l.kind === 'mais' ? null : <span className="nav-label">{l.label}</span>}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
