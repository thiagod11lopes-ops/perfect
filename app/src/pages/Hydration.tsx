import { PageCoinsChip } from '../components/CoinsDisplay'
import { WaterNavCup } from '../components/WaterNavCup'
import { hydrationDrinks } from '../data/content'
import {
  formatWaterMl,
  parseWeightKg,
  waterMissionGoalMl,
  waterMlFromQueue,
} from '../data/waterMission'
import { useAppClock } from '../hooks/useAppClock'
import { useApp } from '../store/AppContext'

export function Hydration() {
  const { state } = useApp()
  const { ctx } = useAppClock()
  const weightKg = parseWeightKg(state.profile.weight)
  const goalMl = waterMissionGoalMl(weightKg)
  const drunkMl = Math.max(
    state.daily[ctx.dateKey]?.waterMl ?? 0,
    waterMlFromQueue(state.dayQueues[ctx.dateKey]),
  )
  const pct =
    goalMl && goalMl > 0 ? Math.min(100, Math.round((drunkMl / goalMl) * 100)) : 0

  return (
    <div className="stack fade-in">
      <header className="stack-sm">
        <div className="page-eyebrow-row">
          <h1 className="display h1" style={{ margin: 0 }}>
            Hidratação
          </h1>
          <PageCoinsChip />
        </div>
      </header>

      <section className="card stack-sm hydration-today" aria-label="Água de hoje">
        <p className="eyebrow" style={{ margin: 0 }}>
          Hoje · dia {ctx.day}/28
        </p>
        <div className="hydration-today__row">
          <WaterNavCup percent={pct} size="lg" />
          <div className="stack-sm" style={{ minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>
              {formatWaterMl(drunkMl)}
              {goalMl != null ? (
                <span className="muted" style={{ fontWeight: 600 }}>
                  {' '}
                  / {formatWaterMl(goalMl)}
                </span>
              ) : null}
            </p>
            <p className="muted" style={{ margin: 0, fontSize: '0.86rem' }}>
              {goalMl != null
                ? `${pct}% da meta do dia (peso × 35 ml). Complete pelas cartas de água em Hoje.`
                : 'Informe seu peso no cadastro para calcular a meta diária.'}
            </p>
          </div>
        </div>
      </section>

      <div className="card stack-sm">
        <p className="eyebrow">Fórmula</p>
        <p style={{ margin: 0 }}>peso (kg) × 35 ml por dia</p>
      </div>

      <div className="card stack">
        <p className="eyebrow">Bebidas liberadas</p>
        {hydrationDrinks.map((d) => (
          <div key={d.name} className="row-between card soft">
            <strong>{d.name}</strong>
            <span className="muted">{d.tip}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
