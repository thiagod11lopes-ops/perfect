import { useEffect, useMemo, useState } from 'react'
import type { WeekNum } from '../data/coinEconomy'
import { getShopping } from '../data/shopping'
import {
  loadCelebratedShopWeeks,
  markShopWeekCelebrated,
  newlyUnlockedShopWeeks,
  shoppingListUnlockStatus,
} from '../data/shoppingUnlock'
import { useAppClock } from '../hooks/useAppClock'
import { useApp } from '../store/AppContext'
import { ShoppingListUnlockCelebration } from './ShoppingListUnlockCelebration'

type ShoppingListPanelProps = {
  week: 1 | 2 | 3 | 4
  onWeekChange: (week: 1 | 2 | 3 | 4) => void
  onBack: () => void
}

/** Checklist semanal do cardápio — vive na aba Dieta. */
export function ShoppingListPanel({ week, onWeekChange, onBack }: ShoppingListPanelProps) {
  const { state, dispatch } = useApp()
  const { ctx } = useAppClock()
  const challengeDay = ctx.day
  const shop = getShopping(week)
  const checked = state.shopping[String(week)] ?? {}
  const total = shop.items.length
  const done = shop.items.filter((i) => checked[i.id]).length
  const pct = total > 0 ? Math.round((done / total) * 100) : 0

  const unlock = useMemo(
    () => shoppingListUnlockStatus(week, challengeDay, state.coins),
    [week, challengeDay, state.coins],
  )

  const [celebrateWeek, setCelebrateWeek] = useState<2 | 3 | 4 | null>(null)

  useEffect(() => {
    const pending = newlyUnlockedShopWeeks(challengeDay, state.coins, loadCelebratedShopWeeks())
    if (pending.length === 0) return
    setCelebrateWeek(pending[pending.length - 1]!)
  }, [challengeDay, state.coins])

  const selectWeek = (w: WeekNum) => onWeekChange(w)

  return (
    <div className="shop-list-page fade-in">
      {celebrateWeek ? (
        <ShoppingListUnlockCelebration
          unlockedWeek={celebrateWeek}
          onDone={() => {
            const justUnlocked = celebrateWeek
            markShopWeekCelebrated(justUnlocked)
            const more = newlyUnlockedShopWeeks(challengeDay, state.coins, loadCelebratedShopWeeks())
            if (more.length > 0) {
              const next = more[more.length - 1]!
              setCelebrateWeek(next)
              onWeekChange(next)
              return
            }
            setCelebrateWeek(null)
            onWeekChange(justUnlocked)
          }}
        />
      ) : null}

      <div className="shop-list-sticky">
        <button type="button" className="btn btn-ghost btn-sm shop-list-back" onClick={onBack}>
          ← Voltar à dieta
        </button>
        <p className="eyebrow" style={{ margin: 0 }}>
          Cardápio da semana
        </p>
        <h1 className="display h1 shop-list-title">Lista de compras</h1>

        <section className="shop-list-card">
          <div className="shop-list-card__top">
            <div className="shop-list-card__meta">
              <p className="eyebrow" style={{ margin: 0 }}>
                Semana {week} · {shop.phase}
              </p>
              <p className="shop-list-card__kcal">Meta {shop.kcal} kcal/dia</p>
              <p className="shop-list-card__hint">
                {unlock.unlocked ? 'Marque o que já comprou' : 'Lista bloqueada — veja o motivo abaixo'}
              </p>
            </div>
            <div className="shop-progress" aria-label={`${done} de ${total} itens marcados`}>
              <div className="shop-progress__ring" style={{ ['--shop-pct' as string]: `${pct}` }}>
                <span className="shop-progress__count">
                  <strong>{done}</strong>
                  <span>/{total}</span>
                </span>
              </div>
              <span className="shop-progress__label">selecionados</span>
            </div>
          </div>
          <div className="pill-tabs shop-list-card__tabs">
            {([1, 2, 3, 4] as const).map((w) => {
              const st = shoppingListUnlockStatus(w, challengeDay, state.coins)
              return (
                <button
                  key={w}
                  type="button"
                  className={`${week === w ? 'active' : ''}${st.unlocked ? '' : ' is-locked'}`}
                  onClick={() => selectWeek(w)}
                  aria-label={st.unlocked ? `Semana ${w}` : `Semana ${w} bloqueada`}
                >
                  {st.unlocked ? `Sem. ${w}` : `🔒 ${w}`}
                </button>
              )
            })}
          </div>
        </section>
      </div>

      {unlock.unlocked ? (
        <div className="shop-list-items stack-sm">
          {shop.items.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`check-row ${checked[item.id] ? 'done' : ''}`}
              onClick={() => dispatch({ type: 'TOGGLE_SHOP', week, id: item.id })}
            >
              <span className="check-box">{checked[item.id] ? '✓' : ''}</span>
              <span>
                <strong>{item.name}</strong>
                <br />
                <span className="muted">{item.weeklyTotal}</span>
              </span>
              <span className="muted">{item.buy}</span>
            </button>
          ))}
        </div>
      ) : (
        <section className="shop-list-locked card stack-sm" aria-live="polite">
          <p className="eyebrow" style={{ margin: 0 }}>
            Semana {week} bloqueada
          </p>
          <h2 className="display h2" style={{ margin: 0, fontSize: '1.2rem' }}>
            Ainda não liberou esta lista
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
      )}
    </div>
  )
}
