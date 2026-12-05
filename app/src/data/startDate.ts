import type { WeeklyRoutine } from './routine'
import { addDays, toISODate, weekdayLabel } from '../utils/dates'

/**
 * O dia do cadastro é sempre de preparação (configurar e conhecer o app):
 * o desafio só pode começar do dia seguinte em diante.
 */
export const START_DATE_MAX_AHEAD_DAYS = 7

export interface StartDateOption {
  dateKey: string
  label: string
  offsetDays: number
}

/** Amanhã e os próximos dias (até START_DATE_MAX_AHEAD_DAYS à frente), com rótulo curto. */
export function buildStartDateOptions(today: Date = new Date()): StartDateOption[] {
  return Array.from({ length: START_DATE_MAX_AHEAD_DAYS }, (_, i) => {
    const offsetDays = i + 1
    const date = addDays(today, offsetDays)
    const short = `${weekdayLabel(date)}, ${date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`
    return { dateKey: toISODate(date), label: offsetDays === 1 ? `Amanhã (${short})` : short, offsetDays }
  })
}

/** Sugestão padrão: amanhã. */
export function defaultStartDateKey(today: Date = new Date()): string {
  return toISODate(addDays(today, 1))
}

/** Horário "Acorda" da rotina para o dia da semana da data informada. */
export function wakeTimeFor(weekly: WeeklyRoutine, date: Date): string {
  return weekly[date.getDay() as keyof WeeklyRoutine]?.wake ?? ''
}
