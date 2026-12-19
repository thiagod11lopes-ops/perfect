import {
  isOptionalNotApplicable,
  type DailyRoutine,
  type OptionalAgendaSlot,
  type TimeInterval,
} from '../data/routine'

export function OptionalAgendaBlock({
  idPrefix,
  slot,
  label,
  value,
  routine,
  disabled = false,
  onIntervalChange,
  onToggle,
}: {
  idPrefix: string
  slot: OptionalAgendaSlot
  label: string
  value: TimeInterval
  routine: DailyRoutine
  disabled?: boolean
  onIntervalChange: (edge: 'start' | 'end', next: string) => void
  onToggle: () => void
}) {
  const notApplicable = isOptionalNotApplicable(routine, slot)
  const locked = disabled || notApplicable

  return (
    <div className={`routine-interval${notApplicable ? ' is-na' : ''}`}>
      <div className="routine-interval-head">
        <p className="routine-interval-label">{label} (opcional)</p>
        <button
          type="button"
          className="routine-na-btn"
          aria-pressed={notApplicable}
          disabled={disabled}
          onClick={onToggle}
        >
          {notApplicable ? 'Desmarcar' : 'Não se aplica'}
        </button>
      </div>
      <div className="routine-interval-times">
        <div className="form-row">
          <div className="field">
            <label htmlFor={`${idPrefix}-${slot}-start`}>Início</label>
            <input
              id={`${idPrefix}-${slot}-start`}
              type="time"
              value={value.start}
              disabled={locked}
              onChange={(e) => onIntervalChange('start', e.target.value)}
              required={!notApplicable && Boolean(value.end)}
            />
          </div>
          <div className="field">
            <label htmlFor={`${idPrefix}-${slot}-end`}>Fim</label>
            <input
              id={`${idPrefix}-${slot}-end`}
              type="time"
              value={value.end}
              disabled={locked}
              onChange={(e) => onIntervalChange('end', e.target.value)}
              required={!notApplicable && Boolean(value.start)}
            />
          </div>
        </div>
        {notApplicable ? (
          <div className="routine-interval-na" aria-hidden>
            Não se aplica
          </div>
        ) : null}
      </div>
    </div>
  )
}
