export type ChallengeFinaleFinishTrace = {
  challengeId: string
  dayIndex: number
  devDay: number
  devMode: boolean
  shouldTrigger: boolean
  sonoBypass: boolean
  pending: boolean
  awaitingCoins: boolean
  nextCoins: number
}

/** Trace no console (DEV) ao concluir carta que pode encerrar o dia 28. */
export function logChallengeFinaleFinishTrace(trace: ChallengeFinaleFinishTrace) {
  if (!import.meta.env.DEV) return
  console.info('[challenge-finale] FINISH_CARD_SUCCESS', trace)
}