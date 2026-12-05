import { POINT_TOLERANCE_MIN, parseTimeToMinutes, type WeeklyRoutine } from './routine'
import { addDays, toISODate, weekdayLabel } from '../utils/dates'

/** Quantos dias à frente a pessoa pode agendar o início (além de hoje). */
export const START_DATE_MAX_AHEAD_DAYS = 7

export interface StartDateOption {
  dateKey: string
  label: string
  offsetDays: number
}

/** Hoje, amanhã e os próximos dias, com rótulo curto para o seletor. */
export function buildStartDateOptions(today: Date = new Date()): StartDateOption[] {
  return Array.from({ length: START_DATE_MAX_AHEAD_DAYS + 1 }, (_, offsetDays) => {
    const date = addDays(today, offsetDays)
    const short = `${weekdayLabel(date)}, ${date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`
    const label = offsetDays === 0 ? `Hoje (${short})` : offsetDays === 1 ? `Amanhã (${short})` : short
    return { dateKey: toISODate(date), label, offsetDays }
  })
}

function minutesOfDay(date: Date) {
  return date.getHours() * 60 + date.getMinutes()
}

/** Horário "Acorda" da rotina para o dia da semana da data informada. */
export function wakeTimeFor(weekly: WeeklyRoutine, date: Date): string {
  return weekly[date.getDay() as keyof WeeklyRoutine]?.wake ?? ''
}

/**
 * Começar hoje faz perder cartas quando as primeiras (ligadas ao "Acorda") já fecharam:
 * cada carta de horário pontual fica aberta só POINT_TOLERANCE_MIN minutos.
 */
export function startingTodayLosesCards(weekly: WeeklyRoutine, now: Date = new Date()): boolean {
  const wake = parseTimeToMinutes(wakeTimeFor(weekly, now))
  if (wake == null) return false
  return minutesOfDay(now) > wake + POINT_TOLERANCE_MIN
}

/** Sugestão: hoje se ainda dá tempo da primeira carta; senão amanhã. */
export function defaultStartDateKey(weekly: WeeklyRoutine, now: Date = new Date()): string {
  return toISODate(startingTodayLosesCards(weekly, now) ? addDays(now, 1) : now)
}
