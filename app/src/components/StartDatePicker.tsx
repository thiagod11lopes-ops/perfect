import { useState } from 'react'
import { buildStartDateOptions, wakeTimeFor } from '../data/startDate'
import type { WeeklyRoutine } from '../data/routine'
import { parseISODate, weekdayLabel } from '../utils/dates'

interface Props {
  id: string
  value: string
  weekly: WeeklyRoutine
  onChange: (dateKey: string) => void
}

/** Escolha do dia de início do desafio (a partir de amanhã; hoje é dia de preparação). */
export function StartDatePicker({ id, value, weekly, onChange }: Props) {
  const [now] = useState(() => new Date())
  const options = buildStartDateOptions(now)
  // Se o valor salvo já não estiver na lista (ex.: agendado há dias), mantém-no visível.
  const known = options.some((o) => o.dateKey === value)
  const startDay = parseISODate(value)
  const wake = wakeTimeFor(weekly, startDay)

  return (
    <div className="form-section">
      <p className="form-section-title">Início do desafio</p>
      <div className="field">
        <label htmlFor={id}>Quando você quer começar?</label>
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
          {known ? null : (
            <option value={value}>
              {weekdayLabel(startDay)}, {startDay.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
            </option>
          )}
          {options.map((o) => (
            <option key={o.dateKey} value={o.dateKey}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>
        O dia do cadastro é para configurar e conhecer o app. O Dia 1 será {weekdayLabel(startDay).toLowerCase()}
        {wake ? `, com a primeira carta às ${wake}` : ''}. Até lá, nenhuma carta é perdida.
      </p>
    </div>
  )
}
