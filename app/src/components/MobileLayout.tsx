import { NavLink, Outlet } from 'react-router-dom'
import { useAppBase } from '../hooks/useAppBase'
import { useAppClock } from '../hooks/useAppClock'
import { WaterMissionHost } from './WaterMissionHost'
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
  const { ctx } = useAppClock()
  const { path } = useAppBase()

  const links = [
    { to: path('/treino'), label: 'Treino', ico: '🏋' },
    { to: path('/dieta'), label: 'Dieta', ico: '🍽' },
    { to: path('/'), label: 'Hoje', end: true as const },
    { to: path('/ranking'), label: 'Ranking', ico: '#' },
    { to: path('/mais'), label: 'Mais', ico: '☰' },
  ]

  return (
    <div className="app-shell with-nav mobile-only">
      <main className="main mobile-main">
        <Outlet />
      </main>
      <WaterMissionHost />
      <WeekUnlockHost />

      <nav className="bottom-nav mobile-tabbar" aria-label="Navegação celular">
        {links.map((l) => (
          <NavLink key={l.to} to={l.to} end={'end' in l ? l.end : undefined}>
            {l.label === 'Hoje' ? (
              <HojeTabDayMark day={ctx.day} />
            ) : (
              <span className="nav-ico">{'ico' in l ? l.ico : ''}</span>
            )}
            <span className="nav-label">{l.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
