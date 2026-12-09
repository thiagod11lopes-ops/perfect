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
  const done = shop.items.filter((i) => checked[i.id]).length

  return (
    <div className="stack fade-in">
      <button type="button" className="btn btn-ghost btn-sm" style={{ width: 'fit-content' }} onClick={onBack}>
        ← Voltar à dieta
      </button>
      <header className="stack-sm">
        <p className="eyebrow">Cardápio da semana</p>
        <h1 className="display h1">Lista de compras</h1>
        <p className="muted" style={{ margin: 0 }}>
          Marque o que já comprou. Quantidades do plano alimentar.
        </p>
      </header>
      <div className="pill-tabs">
        {([1, 2, 3, 4] as const).map((w) => (
          <button key={w} type="button" className={week === w ? 'active' : ''} onClick={() => onWeekChange(w)}>
            Semana {w}
          </button>
        ))}
      </div>
      <div className="card accent stack-sm">
        <p className="eyebrow">
          Semana {week} · {shop.phase}
        </p>
        <p style={{ margin: 0 }}>Meta {shop.kcal} kcal/dia</p>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <span className="stat-chip">Usados {shop.costUsed}</span>
          <span className="stat-chip orange">Comprar {shop.costBuy}</span>
          <span className="stat-chip">
            {done}/{shop.items.length}
          </span>
        </div>
      </div>
      <div className="stack-sm">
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
