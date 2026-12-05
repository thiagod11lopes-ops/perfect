import { useState } from 'react'
import { buildStartDateOptions, startingTodayLosesCards, wakeTimeFor } from '../data/startDate'
import type { WeeklyRoutine } from '../data/routine'
import { parseISODate, toISODate, weekdayLabel } from '../utils/dates'

interface Props {
  id: string
  value: string
  weekly: WeeklyRoutine
  onChange: (dateKey: string) => void
}

/** Escolha do dia de início do desafio, com aviso quando começar hoje já perde cartas. */
export function StartDatePicker({ id, value, weekly, onChange }: Props) {
  const [now] = useState(() => new Date())
  const options = buildStartDateOptions(now)
  const isToday = value === toISODate(now)
  const loses = isToday && startingTodayLosesCards(weekly, now)
  const startDay = parseISODate(value)
  const wake = wakeTimeFor(weekly, startDay)

  return (
    <div className="form-section">
      <p className="form-section-title">Início do desafio</p>
      <div className="field">
        <label htmlFor={id}>Quando você quer começar?</label>
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
          {options.map((o) => (
            <option key={o.dateKey} value={o.dateKey}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      {loses ? (
        <p className="field-error" role="status">
          As cartas de hoje que já passaram contam como perdidas. Para começar com o dia completo,
          escolha amanhã.
        </p>
      ) : isToday ? (
        <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>
          O desafio começa agora, com o dia completo de cartas.
        </p>
      ) : (
        <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>
          Dia 1 em {weekdayLabel(startDay).toLowerCase()}
          {wake ? `, a partir das ${wake}` : ''}. Até lá, nenhuma carta é perdida.
        </p>
      )}
    </div>
  )
}
