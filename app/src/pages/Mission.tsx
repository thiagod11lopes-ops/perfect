import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageCoinsChip } from '../components/CoinsDisplay'
import type { WeekNum } from '../data/coinEconomy'
import { computeMissionProgress } from '../data/missionProgress'
import { getMission } from '../data/missions'
import {
  highestUnlockedShopWeek,
  shoppingListUnlockStatus,
} from '../data/shoppingUnlock'
import { useAppBase } from '../hooks/useAppBase'
import { useAppClock } from '../hooks/useAppClock'
import { useApp } from '../store/AppContext'
import { formatShortDate, parseISODate } from '../utils/dates'

export function Mission() {
  const { state } = useApp()
  const { ctx } = useAppClock()
  const { path } = useAppBase()
  const challengeDay = ctx.day
  const [week, setWeek] = useState<WeekNum>(() =>
    highestUnlockedShopWeek(ctx.day, state.coins),
  )
  const mission = getMission(week)
  const progress = computeMissionProgress(state, week)
  const unlock = useMemo(
    () => shoppingListUnlockStatus(week, challengeDay, state.coins),
    [week, challengeDay, state.coins],
  )

  return (
    <div className="stack fade-in">
      <header className="stack-sm">
        <div className="page-eyebrow-row">
          <h1 className="display h1" style={{ margin: 0 }}>
            Missões
          </h1>
          <PageCoinsChip />
        </div>
        <div className="pill-tabs week-lock-tabs">
          {([1, 2, 3, 4] as const).map((w) => {
            const st = shoppingListUnlockStatus(w, challengeDay, state.coins)
            return (
              <button
                key={w}
                type="button"
                className={`${week === w ? 'active' : ''}${st.unlocked ? '' : ' is-locked'}`}
                onClick={() => setWeek(w)}
                aria-label={st.unlocked ? `Semana ${w}` : `Semana ${w} bloqueada`}
              >
                {st.unlocked ? (
                  `Semana ${w}`
                ) : (
                  <>
                    <span aria-hidden>🔒</span> Semana {w}
                  </>
                )}
              </button>
            )
          })}
        </div>
      </header>

      <div
        className={`week-locked-preview${unlock.unlocked ? '' : ' is-locked'}`}
        aria-live="polite"
      >
        {!unlock.unlocked ? (
          <div className="week-locked-banner" role="status">
            <strong>Semana Bloqueada</strong>
            <span>Metas não concluídas</span>
          </div>
        ) : null}

        <section
          className="card stack week-locked-preview__body"
          aria-hidden={!unlock.unlocked}
        >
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
          {unlock.unlocked ? (
            <Link to={path('/')} className="btn btn-ghost btn-sm" style={{ width: 'fit-content' }}>
              Ir para as cartas de hoje
            </Link>
          ) : (
            <span className="btn btn-ghost btn-sm" style={{ width: 'fit-content', opacity: 0.55 }}>
              Ir para as cartas de hoje
            </span>
          )}
        </section>
      </div>
    </div>
  )
}
