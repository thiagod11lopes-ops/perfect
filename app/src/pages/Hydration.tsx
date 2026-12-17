import { PageCoinsChip } from '../components/CoinsDisplay'
import { WaterNavCup } from '../components/WaterNavCup'
import { hydrationDrinks } from '../data/content'
import {
  formatClockMinutes,
  formatCountdown,
  formatWaterMl,
  nextWaterDrink,
  parseWeightKg,
  waterMissionGoalMl,
  waterMlFromQueue,
} from '../data/waterMission'
import { useAppClock } from '../hooks/useAppClock'
import { useApp } from '../store/AppContext'

export function Hydration() {
  const { state } = useApp()
  const { ctx, now } = useAppClock()
  const weightKg = parseWeightKg(state.profile.weight)
  const goalMl = waterMissionGoalMl(weightKg)
  const drunkMl = Math.max(
    state.daily[ctx.dateKey]?.waterMl ?? 0,
    waterMlFromQueue(state.dayQueues[ctx.dateKey]),
  )
  const pct =
    goalMl && goalMl > 0 ? Math.min(100, Math.round((drunkMl / goalMl) * 100)) : 0
  const todayQueue = state.dayQueues[ctx.dateKey]
  const failedDay = !state.devMode && Boolean(todayQueue?.failedAt)
  const next = failedDay ? ({ mode: 'none' } as const) : nextWaterDrink(todayQueue, now)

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
                ? `${pct}% da meta do dia (peso × 35 ml). Complete pelas cartas de água no Mapa.`
                : 'Informe seu peso no cadastro para calcular a meta diária.'}
            </p>
          </div>
        </div>
      </section>

      <section
        className={`card stack-sm hydration-next${next.mode === 'now' ? ' is-now' : ''}`}
        aria-label="Próxima hidratação"
        data-hydration-next={next.mode}
      >
        <p className="eyebrow" style={{ margin: 0 }}>
          {next.mode === 'now' ? 'Beba agora' : 'Próxima hidratação'}
        </p>
        {next.mode === 'none' ? (
          <p className="muted" style={{ margin: 0 }}>
            {failedDay
              ? 'Dia reprovado: as hidratações voltam amanhã.'
              : 'Sem mais lembretes de água hoje.'}
          </p>
        ) : (
          <>
            <div className="hydration-next__row">
              <time
                className="hydration-next__timer"
                data-hydration-countdown
                aria-live="off"
              >
                {formatCountdown(next.remainingMs)}
              </time>
              <div className="hydration-next__meta">
                <strong>
                  {next.mode === 'now'
                    ? `até ${formatClockMinutes(next.atMinutes)}`
                    : `às ${formatClockMinutes(next.atMinutes)}`}
                </strong>
                {next.ml > 0 ? <span className="muted">{formatWaterMl(next.ml)}</span> : null}
              </div>
            </div>
            <p className="muted" style={{ margin: 0, fontSize: '0.82rem' }}>
              {next.mode === 'now'
                ? 'Tempo restante da janela desta carta de água.'
                : 'Contagem regressiva até a próxima carta de água abrir.'}
            </p>
          </>
        )}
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
