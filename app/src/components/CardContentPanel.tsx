import { Link } from 'react-router-dom'
import { weekFromChallengeId } from '../data/coinEconomy'
import type { DayCard } from '../data/types'
import { useAppBase } from '../hooks/useAppBase'
import { getExpectedMealItems } from '../utils/geminiVerifyPhoto'
import { formatCoins } from '../utils/format'

/** Conteúdo da carta para consulta: cardápio da refeição, meta de água ou atalho do treino. */
export function CardContentPanel({ card }: { card: DayCard }) {
  const { path } = useAppBase()
  const week = weekFromChallengeId(card.challengeId) ?? 1
  const meal = card.kind === 'dieta' ? getExpectedMealItems(week, card.challengeId) : null

  if (meal) {
    return (
      <div className="card soft stack-sm" aria-label={`Cardápio: ${meal.title}`}>
        <p className="eyebrow" style={{ margin: 0 }}>Cardápio · {meal.title}</p>
        {meal.items.map((item) => (
          <div className="food-line" key={`${card.challengeId}-${item.name}`}>
            <strong>{item.name}</strong>
            <span>{item.amount}</span>
          </div>
        ))}
      </div>
    )
  }

  if (card.kind === 'agua' && card.waterMl) {
    return (
      <div className="card soft stack-sm">
        <p className="eyebrow" style={{ margin: 0 }}>Meta desta carta</p>
        <p style={{ margin: 0 }}>
          <strong>{formatCoins(card.waterMl)} ml</strong> de água
        </p>
      </div>
    )
  }

  if (card.kind === 'treino') {
    return (
      <div className="card soft stack-sm">
        <p className="eyebrow" style={{ margin: 0 }}>Exercícios</p>
        <p style={{ margin: 0 }}>
          Veja séries e repetições na aba <Link to={path('/treino')}>Treino</Link>.
        </p>
      </div>
    )
  }

  return null
}
