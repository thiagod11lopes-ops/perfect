import { MAX_GOAL_KG, parseDecimal } from '../data/profileValidation'

const GOAL_STEP = 0.5

function clampGoal(n: number): number {
  const stepped = Math.round(n / GOAL_STEP) * GOAL_STEP
  return Math.min(MAX_GOAL_KG, Math.max(0, Number(stepped.toFixed(1))))
}

function formatGoal(n: number): string {
  return n.toFixed(1).replace('.', ',')
}

type GoalKgPickerProps = {
  value: string
  weightKg: string
  error?: string
  onChange: (next: string) => void
}

/** Seletor moderno de meta de perda (0–5 kg nos 28 dias). */
export function GoalKgPicker({ value, weightKg, error, onChange }: GoalKgPickerProps) {
  const goal = parseDecimal(value)
  const current = goal == null || goal <= 0 ? 0 : clampGoal(goal)
  const weight = parseDecimal(weightKg)
  const target =
    weight != null && current > 0 ? Number((weight - current).toFixed(1)) : null
  const noGoal = current <= 0

  const setGoal = (n: number) => {
    const next = clampGoal(n)
    onChange(next <= 0 ? '' : String(next))
  }

  return (
    <div className={`goal-kg-picker${error ? ' has-error' : ''}`} data-goal-picker>
      <div className="goal-kg-picker__head">
        <div>
          <p className="goal-kg-picker__eyebrow">Meta dos 28 dias</p>
          <p className="goal-kg-picker__title">Quanto quer perder?</p>
        </div>
        <p className="goal-kg-picker__cap">máx. {MAX_GOAL_KG} kg</p>
      </div>

      <div className="goal-kg-picker__value" aria-live="polite">
        <strong>{noGoal ? '0' : formatGoal(current)}</strong>
        <span>kg</span>
      </div>

      <label className="goal-kg-picker__slider-wrap">
        <span className="sr-only">Meta de perda em quilogramas</span>
        <input
          id="profile-goal"
          type="range"
          min={0}
          max={MAX_GOAL_KG}
          step={GOAL_STEP}
          value={current}
          onChange={(e) => setGoal(Number(e.target.value))}
          aria-valuemin={0}
          aria-valuemax={MAX_GOAL_KG}
          aria-valuenow={current}
          aria-valuetext={noGoal ? 'Sem meta' : `${formatGoal(current)} quilogramas`}
        />
        <div className="goal-kg-picker__slider-ends" aria-hidden>
          <span>0</span>
          <span>{MAX_GOAL_KG} kg</span>
        </div>
      </label>

      <div className="goal-kg-picker__no-goal">
        <button
          type="button"
          className={`goal-kg-picker__sem-meta${noGoal ? ' is-active' : ''}`}
          aria-pressed={noGoal}
          onClick={() => setGoal(0)}
        >
          <span className="goal-kg-picker__sem-meta-glow" aria-hidden />
          <span className="goal-kg-picker__sem-meta-label">Sem meta</span>
        </button>
      </div>

      <p className="goal-kg-picker__hint">
        {noGoal
          ? 'Opcional — deslize para definir até 5 kg, ou siga sem meta.'
          : target != null && target > 0
            ? `Peso alvo ≈ ${formatGoal(target)} kg ao fim dos 28 dias.`
            : `Meta de −${formatGoal(current)} kg nos 28 dias.`}
      </p>
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
