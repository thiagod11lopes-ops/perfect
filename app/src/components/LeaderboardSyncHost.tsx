import { useEffect, useRef } from 'react'
import { rankingScores } from '../data/rankingScores'
import { useApp } from '../store/AppContext'
import { syncLeaderboardRemote } from '../utils/leaderboardApi'

/** Mantém o placar na nuvem alinhado às moedas acumuladas (debounce). */
export function LeaderboardSyncHost() {
  const { state } = useApp()
  const timer = useRef(0)
  const nick = state.profile.nickname?.trim()
  const scores = rankingScores(state)
  const key = nick
    ? `${nick}|${scores.totalCoins}|${scores.seasonCoins}|${scores.seasonId}`
    : ''

  useEffect(() => {
    if (!key || !nick) return
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      void syncLeaderboardRemote(scores)
    }, 2500)
    return () => window.clearTimeout(timer.current)
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps

  return null
}
