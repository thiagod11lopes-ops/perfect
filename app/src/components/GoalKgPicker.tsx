import { MAX_GOAL_KG, parseDecimal } from '../data/profileValidation'

const GOAL_STEP = 0.5
const GOAL_PRESETS = [2, 3, 4, 5] as const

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

      <div className="goal-kg-picker__control">
        <button
          type="button"
          className="goal-kg-picker__step"
          aria-label="Diminuir meta"
          disabled={current <= 0}
          onClick={() => setGoal(current - GOAL_STEP)}
        >
          −
        </button>
        <div className="goal-kg-picker__value" aria-live="polite">
          <strong>{current <= 0 ? '0' : formatGoal(current)}</strong>
          <span>kg</span>
        </div>
        <button
          type="button"
          className="goal-kg-picker__step"
          aria-label="Aumentar meta"
          disabled={current >= MAX_GOAL_KG}
          onClick={() => setGoal(current + GOAL_STEP)}
        >
          +
        </button>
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
          aria-valuetext={
            current <= 0 ? 'Sem meta' : `${formatGoal(current)} quilogramas`
          }
        />
        <div className="goal-kg-picker__slider-ends" aria-hidden>
          <span>0</span>
          <span>{MAX_GOAL_KG} kg</span>
        </div>
      </label>

      <div className="goal-kg-picker__presets" role="group" aria-label="Sugestões de meta">
        <button
          type="button"
          className={`goal-kg-picker__chip${current <= 0 ? ' is-active' : ''}`}
          onClick={() => setGoal(0)}
        >
          Sem meta
        </button>
        {GOAL_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            className={`goal-kg-picker__chip${current === preset ? ' is-active' : ''}`}
            onClick={() => setGoal(preset)}
          >
            {preset} kg
          </button>
        ))}
      </div>

      <p className="goal-kg-picker__hint">
        {current <= 0
          ? 'Opcional — você pode definir depois, até 5 kg no desafio.'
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
