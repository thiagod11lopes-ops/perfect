import { parseISODate } from '../utils/dates'
import { weekFromChallengeId } from './coinEconomy'
import { getMission } from './missions'
import type { AppState, DayQueue } from './types'
import { parseWeightKg, waterMissionGoalMl, waterMlFromQueue } from './waterMission'

export interface MissionSlot {
  label: string
  done: boolean
  /** Dia (YYYY-MM-DD) em que a carta/meta foi concluída na aba Hoje. */
  doneDateKey?: string
}

export interface MissionProgress {
  week: 1 | 2 | 3 | 4
  done: number
  total: number
  complete: boolean
  slots: MissionSlot[]
}

function queueWeek(queue: DayQueue): number | null {
  for (const card of queue.cards) {
    const w = weekFromChallengeId(card.challengeId)
    if (w) return w
  }
  return null
}

function weekQueues(state: AppState, week: number): Array<[string, DayQueue]> {
  return Object.entries(state.dayQueues)
    .filter(([, queue]) => queueWeek(queue) === week)
    .sort(([a], [b]) => a.localeCompare(b))
}

function weekdayOf(dateKey: string) {
  return parseISODate(dateKey).getDay()
}

function cardDone(queue: DayQueue, challengeId: string) {
  return queue.cards.some((c) => c.challengeId === challengeId && c.status === 'completed')
}

/** Um registro por dia da semana em que a carta de missão foi concluída. */
function slotsByWeekday(
  state: AppState,
  week: 1 | 2 | 3 | 4,
  cardId: string,
  weekdays: number[],
  labels: string[],
): MissionSlot[] {
  const queues = weekQueues(state, week)
  return weekdays.map((weekday, i) => {
    const hit = queues.find(
      ([dateKey, queue]) => weekdayOf(dateKey) === weekday && cardDone(queue, `w${week}-${cardId}`),
    )
    return { label: labels[i] ?? `Registro ${i + 1}`, done: !!hit, doneDateKey: hit?.[0] }
  })
}

/** Semana 2: cada dia em que a meta de água (peso × 35 ml) foi batida conta 1 registro. */
function waterSlots(state: AppState, total: number): MissionSlot[] {
  const goal = waterMissionGoalMl(parseWeightKg(state.profile.weight))
  const days =
    goal == null
      ? []
      : weekQueues(state, 2).filter(([, queue]) => waterMlFromQueue(queue) >= goal)
  return Array.from({ length: total }, (_, i) => ({
    label: `Dia ${i + 1}`,
    done: i < days.length,
    doneDateKey: days[i]?.[0],
  }))
}

/**
 * Progresso semanal da missão, calculado a partir das cartas concluídas na aba Hoje
 * (sem checklist manual).
 */
export function computeMissionProgress(state: AppState, week: 1 | 2 | 3 | 4): MissionProgress {
  const mission = getMission(week)
  let slots: MissionSlot[]

  switch (week) {
    case 1:
      slots = slotsByWeekday(
        state,
        1,
        'jejum-fim',
        [2, 4, 6],
        mission.tasks.map((t) => t.label),
      )
      break
    case 2:
      slots = waterSlots(state, mission.records)
      break
    case 3:
      slots = slotsByWeekday(state, 3, 'estrela-abs', [1, 3, 5], ['Segunda', 'Quarta', 'Sexta'])
      break
    default:
      slots = slotsByWeekday(
        state,
        4,
        'estrela-aula',
        [1, 4],
        ['Aula de segunda', 'Aula de quinta'],
      )
  }

  const done = slots.filter((s) => s.done).length
  return { week, done, total: slots.length, complete: done >= slots.length, slots }
}
