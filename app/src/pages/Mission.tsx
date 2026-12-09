import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageCoinsChip } from '../components/CoinsDisplay'
import { brand } from '../data/content'
import { computeMissionProgress } from '../data/missionProgress'
import { getMission, missions } from '../data/missions'
import { formatWaterMl, parseWeightKg, waterMissionGoalMl } from '../data/waterMission'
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
  const allWeeksDone = missions.every((m) => computeMissionProgress(state, m.week).complete)

  const waterGoal = waterMissionGoalMl(parseWeightKg(state.profile.weight))
  const tasks = mission.tasks.map((task) =>
    week === 2 && task.label === 'Meta diária'
      ? {
          ...task,
          detail:
            waterGoal != null
              ? `${formatWaterMl(waterGoal)} de água (seu peso × 35 ml)`
              : 'Peso × 35 ml de água (informe seu peso no cadastro)',
        }
      : task,
  )

  return (
    <div className="stack fade-in">
      <header className="stack-sm">
        <div className="page-eyebrow-row">
          <p className="eyebrow">Missões de superação</p>
          <PageCoinsChip />
        </div>
        <h1 className="display h1">Missão</h1>
        <p className="muted">
          Panorama semanal · o progresso conta sozinho quando você conclui as cartas da missão na
          aba Hoje (foto/confirmação e moedinhas ficam lá)
        </p>
        <div className="pill-tabs">
          {([1, 2, 3, 4] as const).map((w) => (
            <button key={w} type="button" className={week === w ? 'active' : ''} onClick={() => setWeek(w)}>
              Semana {w}
            </button>
          ))}
        </div>
      </header>

      <section className="hero-panel stack">
        <p className="eyebrow">Missão semanal 0{week} · {mission.theme}</p>
        <h2 className="display h2">{mission.title}</h2>
        <p className="muted">{mission.summary}</p>
        <div className="stat-chip orange">{progress.done}/{progress.total} registros</div>
      </section>

      <section className="card accent stack">
        <p className="eyebrow">O que você precisa fazer</p>
        {tasks.map((task) => (
          <div key={task.label} className="card soft row-between">
            <strong>{task.label}</strong>
            <span className="muted">{task.detail}</span>
          </div>
        ))}
      </section>

      <section className="card stack">
        <p className="eyebrow">Progresso da missão</p>
        <p className="muted">{mission.validation}</p>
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

      <section className="banner">
        <strong>Prêmio final: 50% OFF</strong>
        <p style={{ margin: '0.35rem 0 0' }}>{brand.prize}</p>
        <p className="muted" style={{ margin: '0.45rem 0 0' }}>
          Marque {brand.handle} nos Stories. Missões não são obrigatórias para continuar no programa.
        </p>
        {allWeeksDone && (
          <p style={{ margin: '0.7rem 0 0', color: 'var(--success)', fontWeight: 800 }}>
            Você está no caminho do benefício — valide as 4 missões com o coach.
          </p>
        )}
        <Link
          to={path('/ranking?tab=premios')}
          className="btn btn-ghost btn-sm"
          style={{ width: 'fit-content', marginTop: '0.7rem' }}
        >
          Ver prêmios
        </Link>
      </section>
    </div>
  )
}
