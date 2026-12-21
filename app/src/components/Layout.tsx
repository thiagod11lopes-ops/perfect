import { useMemo } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import {
  parseWeightKg,
  waterMissionGoalMl,
  waterMlFromQueue,
} from '../data/waterMission'
import { brand } from '../data/content'
import { useApp } from '../store/AppContext'
import { useAppClock } from '../hooks/useAppClock'
import { publicUrl } from '../utils/publicUrl'
import { NavIcon } from './NavIcon'
import { WaterMissionHost } from './WaterMissionHost'
import { WaterNavCup } from './WaterNavCup'
import { GateUnlockHost } from './GateUnlockHost'
import { WeekUnlockHost } from './WeekUnlockHost'

const STORAGE_KEY = 'zero-ao-topo-mvp-v1'

export function Layout() {
  const { state, dispatch } = useApp()
  const { ctx } = useAppClock()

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
    { to: '/hidratacao', label: 'Hidratação', tab: 'hidratacao', kind: 'water' as const },
    { to: '/treino', label: 'Treino', tab: 'treino', icon: 'treino' as const },
    { to: '/', label: 'Mapa', tab: 'mapa', icon: 'mapa' as const, end: true as const },
    { to: '/dieta', label: 'Dieta', tab: 'dieta', icon: 'dieta' as const },
    { to: '/mais', label: 'Mais', tab: 'mais', kind: 'mais' as const },
  ]

  const handleExit = () => {
    if (!confirm('Sair e excluir todos os dados salvos neste dispositivo?')) return
    dispatch({ type: 'RESET' })
    localStorage.removeItem(STORAGE_KEY)
    window.location.href = publicUrl('onboarding')
  }

  return (
    <div className="app-shell with-nav">
      <aside className="sidebar">
        <div className="brand-lockup brand-lockup-text">
          <small>{brand.coach}</small>
        </div>
        <nav className="side-nav">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={'end' in l ? l.end : l.to === '/'}
              className={l.kind === 'mais' ? 'nav-tab-mais' : undefined}
              aria-label={l.label}
              data-tour-tab={l.tab}
            >
              {l.kind === 'water' ? (
                <WaterNavCup percent={waterPct} />
              ) : l.kind === 'mais' ? (
                <span className="nav-ico nav-ico-plus" aria-hidden>
                  +
                </span>
              ) : (
                <NavIcon name={'icon' in l ? l.icon : 'mapa'} />
              )}
              {l.kind === 'mais' ? null : l.label}
            </NavLink>
          ))}
          <NavLink to="/missao">
            <span className="nav-ico">★</span>
            Missões
          </NavLink>
          <NavLink to="/ranking">
            <span className="nav-ico">#</span>
            Ranking
          </NavLink>
          <NavLink to="/progresso">
            <span className="nav-ico">↗</span>
            Progresso
          </NavLink>
          <button type="button" className="btn-exit-nav" onClick={handleExit}>
            <span className="nav-ico">⎋</span>
            Sair
          </button>
        </nav>
      </aside>

      <div className="app-content">
        <main className="main">
          <Outlet />
        </main>
      </div>
      <WaterMissionHost />
      <WeekUnlockHost />
      <GateUnlockHost />

      <nav className="bottom-nav" aria-label="Navegação principal" data-tour="bottom-nav">
        <div className="bottom-nav-zone-slot" data-bottom-nav-zone />
        <div className="bottom-nav-tabs">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={'end' in l ? l.end : l.to === '/'}
              className={l.kind === 'mais' ? 'nav-tab-mais' : undefined}
              aria-label={l.label}
              data-tour-tab={l.tab}
            >
              {l.kind === 'water' ? (
                <WaterNavCup percent={waterPct} />
              ) : l.kind === 'mais' ? (
                <span className="nav-ico nav-ico-plus" aria-hidden>
                  +
                </span>
              ) : (
                <NavIcon name={'icon' in l ? l.icon : 'mapa'} />
              )}
              {l.kind === 'mais' ? null : l.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
