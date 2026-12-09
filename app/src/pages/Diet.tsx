import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageCoinsChip } from '../components/CoinsDisplay'
import {
  ShoppingListIntroModal,
  shouldSkipShopIntro,
} from '../components/ShoppingListIntroModal'
import { ShoppingListPanel } from '../components/ShoppingListPanel'
import { getEffectiveDiet } from '../data/adminContent'
import type { WeekNum } from '../data/coinEconomy'
import {
  highestUnlockedShopWeek,
  shoppingListUnlockStatus,
} from '../data/shoppingUnlock'
import { getSubstitutions, mealLabels, substitutionNote } from '../data/substitutions'
import type { MealKey } from '../data/types'
import { useAdminContent } from '../hooks/useAdminContent'
import { useAppBase } from '../hooks/useAppBase'
import { useAppClock } from '../hooks/useAppClock'
import { useApp } from '../store/AppContext'

export function Diet() {
  const { state, getDay } = useApp()
  const { ctx } = useAppClock()
  const { path } = useAppBase()
  useAdminContent()
  const challengeDay = ctx.day
  const [week, setWeek] = useState<WeekNum>(() =>
    highestUnlockedShopWeek(ctx.day, state.coins),
  )
  const [showSubs, setShowSubs] = useState(false)
  const [showShop, setShowShop] = useState(false)
  const [shopIntroOpen, setShopIntroOpen] = useState(false)

  const unlock = useMemo(
    () => shoppingListUnlockStatus(week, challengeDay, state.coins),
    [week, challengeDay, state.coins],
  )

  const diet = getEffectiveDiet(week)
  const subs = getSubstitutions(week)
  const day = getDay(ctx.dateKey)
  const isCurrent = week === ctx.week
  /** Só mostra Feito/Pendente quando o desafio já começou. */
  const trackable = isCurrent && ctx.started && unlock.unlocked

  const openShoppingList = () => {
    setShowSubs(false)
    setShopIntroOpen(false)
    setShowShop(true)
  }

  const requestShoppingList = () => {
    setShowSubs(false)
    if (shouldSkipShopIntro()) {
      openShoppingList()
      return
    }
    setShopIntroOpen(true)
  }

  if (showShop) {
    return (
      <ShoppingListPanel
        week={week}
        onWeekChange={setWeek}
        onBack={() => setShowShop(false)}
      />
    )
  }

  return (
    <div className="stack fade-in">
      <ShoppingListIntroModal
        open={shopIntroOpen}
        onClose={() => setShopIntroOpen(false)}
        onContinue={openShoppingList}
      />

      <header className="stack-sm">
        <div className="page-eyebrow-row">
          <p className="eyebrow">Plano alimentar</p>
          <PageCoinsChip />
        </div>
        <div className="diet-title-row">
          <h1 className="display h1" style={{ margin: 0 }}>
            Dieta
          </h1>
          <button type="button" className="diet-shop-btn" onClick={requestShoppingList}>
            <span className="diet-shop-btn__glow" aria-hidden />
            <span className="diet-shop-btn__icon" aria-hidden>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
                <path
                  d="M3.5 5h1.6l1.1 1.2L8.2 14h9.1l2.2-7.2H7.1"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="9.2" cy="18" r="1.35" fill="currentColor" />
                <circle cx="16.4" cy="18" r="1.35" fill="currentColor" />
              </svg>
            </span>
            <span className="diet-shop-btn__label">Lista de compra</span>
          </button>
        </div>
      </header>

      <section className="diet-plan-card" aria-label="Cardápio semanal">
        <div className="diet-plan-card__top">
          <div className="diet-plan-card__meta">
            <p className="eyebrow" style={{ margin: 0 }}>
              Semana {week} — {diet.phase}
            </p>
            <p className="diet-plan-card__kcal">
              Meta {diet.kcal} kcal · 4 refeições
            </p>
            <p className="diet-plan-card__hint">
              {unlock.unlocked
                ? trackable
                  ? 'Acompanhe o que já foi feito nesta semana'
                  : isCurrent
                    ? 'Cardápio da semana atual'
                    : 'Visualização — check-in só na semana atual'
                : 'Cardápio bloqueado — veja o motivo abaixo'}
            </p>
          </div>
          <button
            type="button"
            className={`diet-plan-card__subs${showSubs ? ' is-active' : ''}`}
            onClick={() => setShowSubs((v) => !v)}
            disabled={!unlock.unlocked}
          >
            {showSubs ? 'Ver cardápio' : 'Guia de substituições'}
          </button>
        </div>

        <div className="pill-tabs diet-plan-card__tabs">
          {([1, 2, 3, 4] as const).map((w) => {
            const st = shoppingListUnlockStatus(w, challengeDay, state.coins)
            return (
              <button
                key={w}
                type="button"
                className={`${week === w ? 'active' : ''}${st.unlocked ? '' : ' is-locked'}`}
                onClick={() => {
                  setShowSubs(false)
                  setWeek(w)
                }}
                aria-label={st.unlocked ? `Semana ${w}` : `Semana ${w} bloqueada`}
              >
                {st.unlocked ? `Semana ${w}` : `🔒 ${w}`}
              </button>
            )
          })}
        </div>

        {unlock.unlocked && trackable && !showSubs ? (
          <p className="diet-plan-card__note">
            Cada refeição é concluída com a foto do prato na carta da aba{' '}
            <Link to={path('/')}>Hoje</Link>. Aqui você acompanha o que já foi feito.
          </p>
        ) : null}
      </section>

      {!unlock.unlocked ? (
        <section className="shop-list-locked card stack-sm" aria-live="polite">
          <p className="eyebrow" style={{ margin: 0 }}>
            Semana {week} bloqueada
          </p>
          <h2 className="display h2" style={{ margin: 0, fontSize: '1.2rem' }}>
            Ainda não liberou este cardápio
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
      ) : !showSubs ? (
        <div className="stack">
          {diet.meals.map((meal) => {
            const done = !!day.meals[meal.key]
            return (
              <article key={meal.key} className="card meal-card">
                <div className="meal-head">
                  <div>
                    <p className="eyebrow" style={{ marginBottom: 0 }}>
                      {meal.time}
                    </p>
                    <h2 style={{ margin: '0.15rem 0 0', fontSize: '1.15rem' }}>{meal.title}</h2>
                  </div>
                  {trackable ? (
                    <span className={`stat-chip${done ? ' orange' : ''}`}>
                      {done ? 'Feito ✓' : 'Pendente'}
                    </span>
                  ) : null}
                </div>
                <div className="meal-body">
                  {meal.items.map((item) => (
                    <div className="food-line" key={`${meal.key}-${item.name}`}>
                      <strong>{item.name}</strong>
                      <span>{item.amount}</span>
                    </div>
                  ))}
                  {meal.prep ? (
                    <p className="muted" style={{ marginTop: '0.8rem', marginBottom: 0 }}>
                      {meal.prep}
                    </p>
                  ) : null}
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="stack">
          <div className="banner">{substitutionNote}</div>
          {(Object.keys(subs.meals) as MealKey[]).map((key) => (
            <section key={key} className="card stack-sm">
              <h3 style={{ margin: 0 }}>{mealLabels[key]}</h3>
              {subs.meals[key].map((row) => (
                <div key={row.original} className="card soft">
                  <strong>{row.original}</strong>
                  <p className="muted" style={{ margin: '0.35rem 0 0' }}>
                    Opção 1: {row.option1}
                    <br />
                    Opção 2: {row.option2}
                  </p>
                </div>
              ))}
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
