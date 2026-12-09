import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageCoinsChip } from '../components/CoinsDisplay'
import { computeMissionProgress } from '../data/missionProgress'
import { getMission } from '../data/missions'
import { useAppBase } from '../hooks/useAppBase'
import { useAppClock } from '../hooks/useAppClock'
import { useApp } from '../store/AppContext'
import { formatShortDate, parseISODate } from '../utils/dates'

export function Mission() {
  const { state } = useApp()
  const { ctx } = useAppClock()
  const { path } = useAppBase()
  const [week, setWeek] = useState<1 | 2 | 3 | 4>(ctx.week)
  const mission = getMission(week)
  const progress = computeMissionProgress(state, week)

  return (
    <div className="stack fade-in">
      <header className="stack-sm">
        <div className="page-eyebrow-row">
          <h1 className="display h1" style={{ margin: 0 }}>
            Missão
          </h1>
          <PageCoinsChip />
        </div>
        <div className="pill-tabs">
          {([1, 2, 3, 4] as const).map((w) => (
            <button key={w} type="button" className={week === w ? 'active' : ''} onClick={() => setWeek(w)}>
              Semana {w}
            </button>
          ))}
        </div>
      </header>

      <section className="card stack">
        <p className="eyebrow" style={{ margin: 0 }}>
          Missão semanal 0{week} · {mission.theme}
        </p>
        <h2 className="display h2" style={{ margin: 0 }}>
          {mission.title}
        </h2>
        <div className="stat-chip orange">
          {progress.done}/{progress.total} registros
        </div>
        {progress.slots.map((slot) => (
          <div key={slot.label} className={`check-row ${slot.done ? 'done' : ''}`}>
            <span className="check-box">{slot.done ? '✓' : ''}</span>
            <span>{slot.label}</span>
            <span className="muted">
              {slot.done && slot.doneDateKey
                ? formatShortDate(parseISODate(slot.doneDateKey))
                : 'pendente'}
            </span>
          </div>
        ))}
        <Link to={path('/')} className="btn btn-ghost btn-sm" style={{ width: 'fit-content' }}>
          Ir para as cartas de hoje
        </Link>
      </section>
    </div>
  )
}
