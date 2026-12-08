import { coinsEarnedFromQueues } from './coinEconomy'
import { CURRENT_SEASON } from './seasons'
import type { AppState, DayQueue } from './types'

/** Moedas creditadas em cartas concluídas (acumulado do desafio). */
export function rankingTotalCoins(state: Pick<AppState, 'dayQueues' | 'startDate'>): number {
  return coinsEarnedFromQueues(state.dayQueues, state.startDate)
}

/** Moedas creditadas só na temporada atual (por dateKey ≥ startsOn). */
export function rankingSeasonCoins(dayQueues: Record<string, DayQueue>): number {
  const start = CURRENT_SEASON.startsOn
  let total = 0
  for (const [dateKey, queue] of Object.entries(dayQueues)) {
    if (dateKey < start) continue
    for (const card of queue.cards) {
      if (card.status !== 'completed') continue
      total += card.coinsAwarded || card.coins || 0
    }
  }
  return total
}

export function rankingScores(state: Pick<AppState, 'dayQueues' | 'startDate'>) {
  return {
    totalCoins: rankingTotalCoins(state),
    seasonCoins: rankingSeasonCoins(state.dayQueues),
    seasonId: CURRENT_SEASON.id,
  }
}
