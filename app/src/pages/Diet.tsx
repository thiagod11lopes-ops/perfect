import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageCoinsChip } from '../components/CoinsDisplay'
import {
  ShoppingListIntroModal,
  shouldSkipShopIntro,
} from '../components/ShoppingListIntroModal'
import { ShoppingListPanel } from '../components/ShoppingListPanel'
import { getEffectiveDiet } from '../data/adminContent'
import { getSubstitutions, mealLabels, substitutionNote } from '../data/substitutions'
import type { MealKey } from '../data/types'
import { useAdminContent } from '../hooks/useAdminContent'
import { useAppBase } from '../hooks/useAppBase'
import { useAppClock } from '../hooks/useAppClock'
import { useApp } from '../store/AppContext'

export function Diet() {
  const { getDay } = useApp()
  const { ctx } = useAppClock()
  const { path } = useAppBase()
  useAdminContent()
  const [week, setWeek] = useState<1 | 2 | 3 | 4>(ctx.week)
  const [showSubs, setShowSubs] = useState(false)
  const [showShop, setShowShop] = useState(false)
  const [shopIntroOpen, setShopIntroOpen] = useState(false)
  const diet = getEffectiveDiet(week)
  const subs = getSubstitutions(week)
  const day = getDay(ctx.dateKey)
  const isCurrent = week === ctx.week
  /** Só mostra Feito/Pendente quando o desafio já começou. */
  const trackable = isCurrent && ctx.started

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
        <p className="muted">
          Semana {week} — {diet.phase} · meta {diet.kcal} kcal · 4 refeições
        </p>
        <div className="pill-tabs">
          {([1, 2, 3, 4] as const).map((w) => (
            <button key={w} type="button" className={week === w ? 'active' : ''} onClick={() => setWeek(w)}>
              Semana {w}
            </button>
          ))}
        </div>
      </header>

      <div className="row" style={{ flexWrap: 'wrap' }}>
        <button type="button" className={`btn btn-sm ${showSubs ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setShowSubs((v) => !v)}>
          {showSubs ? 'Ver cardápio' : 'Guia de substituições'}
        </button>
        {!isCurrent && <span className="stat-chip">Visualização — check-in só na semana atual</span>}
      </div>

      {trackable && !showSubs ? (
        <p className="muted" style={{ margin: 0 }}>
          Cada refeição é concluída com a foto do prato na carta da aba{' '}
          <Link to={path('/')}>Hoje</Link>. Aqui você acompanha o que já foi feito.
        </p>
      ) : null}

      {!showSubs ? (
        <div className="stack">
          {diet.meals.map((meal) => {
            const done = !!day.meals[meal.key]
            return (
              <article key={meal.key} className="card meal-card">
                <div className="meal-head">
                  <div>
                    <p className="eyebrow" style={{ marginBottom: 0 }}>{meal.time}</p>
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
                  {meal.prep ? <p className="muted" style={{ marginTop: '0.8rem', marginBottom: 0 }}>{meal.prep}</p> : null}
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
                    Opção 1: {row.option1}<br />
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
