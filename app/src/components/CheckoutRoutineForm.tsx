import {
  cloneDailyRoutine,
  intervalFields,
  pointFields,
  syncSleepEndWithWake,
  type DailyRoutine,
  type RoutineIntervalSlot,
  type RoutinePointSlot,
  type WeekdayIndex,
  WEEKDAY_META,
} from '../data/routine'

const mealFields = pointFields.filter((f) => f.section === 'refeicoes')
const activityIntervals = intervalFields.filter((f) => f.section === 'atividade')
const agendaIntervals = intervalFields.filter((f) => f.section === 'agenda')

export function CheckoutRoutineForm({
  weekday,
  value,
  disabled = false,
  onChange,
}: {
  weekday: WeekdayIndex
  value: DailyRoutine
  disabled?: boolean
  onChange: (next: DailyRoutine) => void
}) {
  const meta = WEEKDAY_META[weekday]

  const updatePoint = (key: RoutinePointSlot, next: string) => {
    let draft = { ...value, [key]: next }
    if (key === 'wake') draft = syncSleepEndWithWake(draft)
    onChange(cloneDailyRoutine(draft))
  }

  const updateInterval = (
    key: RoutineIntervalSlot,
    edge: 'start' | 'end',
    next: string,
  ) => {
    onChange(
      cloneDailyRoutine({
        ...value,
        [key]: { ...value[key], [edge]: next },
      }),
    )
  }

  return (
    <div className="checkout-routine-form" data-checkout-routine>
      <p className="checkout-routine-heading">
        Rotina de <strong>{meta.long}</strong> (amanhã)
      </p>
      <p className="muted checkout-routine-hint">
        Confira os horários. Pode editar antes de confirmar. Se não concluir a carta, amanhã
        continua com a rotina do onboarding e você não ganha as moedas.
      </p>

      <div className="form-section">
        <p className="form-section-title">Refeições</p>
        <div className="form-row routine-grid">
          {mealFields.map((f) => (
            <div className="field" key={f.key}>
              <label htmlFor={`checkout-${f.key}`}>{f.label}</label>
              <input
                id={`checkout-${f.key}`}
                type="time"
                value={value[f.key]}
                disabled={disabled}
                onChange={(e) => updatePoint(f.key, e.target.value)}
                required
              />
            </div>
          ))}
        </div>
      </div>

      <div className="form-section">
        <p className="form-section-title">Treino e sono</p>
        {activityIntervals.map((f) => (
          <div className="routine-interval" key={f.key}>
            <p className="routine-interval-label">{f.label}</p>
            <div className="form-row">
              <div className="field">
                <label htmlFor={`checkout-${f.key}-start`}>Início</label>
                <input
                  id={`checkout-${f.key}-start`}
                  type="time"
                  value={value[f.key].start}
                  disabled={disabled}
                  onChange={(e) => updateInterval(f.key, 'start', e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor={`checkout-${f.key}-end`}>
                  Fim{f.key === 'sleep' ? ' (acompanha o Acorda)' : ''}
                </label>
                <input
                  id={`checkout-${f.key}-end`}
                  type="time"
                  value={value[f.key].end}
                  disabled={disabled || f.key === 'sleep'}
                  readOnly={f.key === 'sleep'}
                  onChange={(e) => {
                    if (f.key !== 'sleep') updateInterval(f.key, 'end', e.target.value)
                  }}
                  required
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="form-section">
        <p className="form-section-title">Opcionais</p>
        <p className="form-hint">Pode deixar em branco. Se preencher, informe início e fim.</p>
        {agendaIntervals.map((f) => (
          <div className="routine-interval" key={f.key}>
            <p className="routine-interval-label">{f.label} (opcional)</p>
            <div className="form-row">
              <div className="field">
                <label htmlFor={`checkout-${f.key}-start`}>Início</label>
                <input
                  id={`checkout-${f.key}-start`}
                  type="time"
                  value={value[f.key].start}
                  disabled={disabled}
                  onChange={(e) => updateInterval(f.key, 'start', e.target.value)}
                  required={Boolean(value[f.key].end)}
                />
              </div>
              <div className="field">
                <label htmlFor={`checkout-${f.key}-end`}>Fim</label>
                <input
                  id={`checkout-${f.key}-end`}
                  type="time"
                  value={value[f.key].end}
                  disabled={disabled}
                  onChange={(e) => updateInterval(f.key, 'end', e.target.value)}
                  required={Boolean(value[f.key].start)}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
