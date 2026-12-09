import { getShopping } from '../data/shopping'
import { useApp } from '../store/AppContext'

type ShoppingListPanelProps = {
  week: 1 | 2 | 3 | 4
  onWeekChange: (week: 1 | 2 | 3 | 4) => void
  onBack: () => void
}

/** Checklist semanal do cardápio — vive na aba Dieta. */
export function ShoppingListPanel({ week, onWeekChange, onBack }: ShoppingListPanelProps) {
  const { state, dispatch } = useApp()
  const shop = getShopping(week)
  const checked = state.shopping[String(week)] ?? {}
  const total = shop.items.length
  const done = shop.items.filter((i) => checked[i.id]).length
  const pct = total > 0 ? Math.round((done / total) * 100) : 0

  return (
    <div className="shop-list-page fade-in">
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
              <p className="shop-list-card__hint">Marque o que já comprou</p>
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
            {([1, 2, 3, 4] as const).map((w) => (
              <button
                key={w}
                type="button"
                className={week === w ? 'active' : ''}
                onClick={() => onWeekChange(w)}
              >
                Sem. {w}
              </button>
            ))}
          </div>
        </section>
      </div>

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
    </div>
  )
}
