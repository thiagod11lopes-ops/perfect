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
            Missão
          </h1>
          <PageCoinsChip />
        </div>
        <div className="pill-tabs">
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
                {st.unlocked ? `Semana ${w}` : `🔒 ${w}`}
              </button>
            )
          })}
        </div>
      </header>

      {!unlock.unlocked ? (
        <section className="shop-list-locked card stack-sm" aria-live="polite">
          <p className="eyebrow" style={{ margin: 0 }}>
            Semana {week} bloqueada
          </p>
          <h2 className="display h2" style={{ margin: 0, fontSize: '1.2rem' }}>
            Ainda não liberou esta missão
          </h2>
          <ul className="shop-list-locked__reasons">
            {unlock.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
          <div className="shop-list-locked__meters">
            <div className={`shop-list-locked__meter${unlock.dayReady ? ' is-ok' : ''}`}>
              <span>Dia do desafio</span>
              <strong>
                {unlock.dayHave}/{unlock.unlockDay}
              </strong>
            </div>
            <div className={`shop-list-locked__meter${unlock.coinsReady ? ' is-ok' : ''}`}>
              <span>Moedas (70%)</span>
              <strong>
                {unlock.coinsHave.toLocaleString('pt-BR')}/{unlock.coinsRequired.toLocaleString('pt-BR')}
              </strong>
            </div>
          </div>
        </section>
      ) : (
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
      )}
    </div>
  )
}
