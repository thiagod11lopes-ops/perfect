import { WEEK_UNLOCK_MILESTONES, type WeekNum } from './coinEconomy'

/** Dia da semana do desafio (1–7) a partir do qual a lista da semana seguinte pode liberar. */
export const SHOP_UNLOCK_WEEKDAY = 5

/** Fração do portão de moedas da semana-alvo exigida para liberar a lista. */
export const SHOP_UNLOCK_COIN_RATIO = 0.7

export const SHOP_UNLOCK_CELEBRATED_KEY = 'perfect-shop-unlock-celebrated-v1'

export type ShopUnlockStatus = {
  week: WeekNum
  unlocked: boolean
  /** Dia absoluto do desafio em que a lista pode abrir (ex.: sem. 2 → dia 5). */
  unlockDay: number
  /** Semana do desafio cujo dia 5 libera esta lista (lista 2 ← semana 1). */
  unlockFromWeek: WeekNum | null
  coinsRequired: number
  coinsHave: number
  dayHave: number
  dayReady: boolean
  coinsReady: boolean
  reasons: string[]
}

/** Dia absoluto do desafio necessário para liberar a lista da semana `week`. */
export function shopUnlockDayForWeek(week: WeekNum): number {
  if (week <= 1) return 1
  // Lista da semana W libera no dia 5 da semana W-1 → dia absoluto (W-2)*7 + 5
  return (week - 2) * 7 + SHOP_UNLOCK_WEEKDAY
}

export function shopUnlockCoinsRequired(week: WeekNum): number {
  if (week <= 1) return 0
  const milestone = WEEK_UNLOCK_MILESTONES[week as 2 | 3 | 4]
  return Math.ceil(milestone * SHOP_UNLOCK_COIN_RATIO)
}

export function shoppingListUnlockStatus(
  week: WeekNum,
  challengeDay: number,
  totalCoins: number,
): ShopUnlockStatus {
  const dayHave = Math.max(0, Math.floor(challengeDay) || 0)
  const coinsHave = Math.max(0, Math.floor(totalCoins) || 0)

  if (week <= 1) {
    return {
      week,
      unlocked: true,
      unlockDay: 1,
      unlockFromWeek: null,
      coinsRequired: 0,
      coinsHave,
      dayHave,
      dayReady: true,
      coinsReady: true,
      reasons: [],
    }
  }

  const unlockDay = shopUnlockDayForWeek(week)
  const unlockFromWeek = (week - 1) as WeekNum
  const coinsRequired = shopUnlockCoinsRequired(week)
  const dayReady = dayHave >= unlockDay
  const coinsReady = coinsHave >= coinsRequired
  const reasons: string[] = []

  if (!dayReady) {
    reasons.push(
      `Libera no dia ${SHOP_UNLOCK_WEEKDAY} da semana ${unlockFromWeek} (dia ${unlockDay} do desafio). Você está no dia ${Math.min(dayHave || 0, 28) || 0}.`,
    )
  }
  if (!coinsReady) {
    const missing = Math.max(0, coinsRequired - coinsHave)
    reasons.push(
      `Precisa de ${coinsRequired.toLocaleString('pt-BR')} moedas (70% de ${(WEEK_UNLOCK_MILESTONES[week as 2 | 3 | 4]).toLocaleString('pt-BR')} da semana ${week}). Faltam ${missing.toLocaleString('pt-BR')}.`,
    )
  }

  return {
    week,
    unlocked: dayReady && coinsReady,
    unlockDay,
    unlockFromWeek,
    coinsRequired,
    coinsHave,
    dayHave,
    dayReady,
    coinsReady,
    reasons,
  }
}

export function highestUnlockedShopWeek(challengeDay: number, totalCoins: number): WeekNum {
  let best: WeekNum = 1
  for (const w of [4, 3, 2, 1] as const) {
    if (shoppingListUnlockStatus(w, challengeDay, totalCoins).unlocked) {
      best = w
      break
    }
  }
  return best
}

export function newlyUnlockedShopWeeks(
  challengeDay: number,
  totalCoins: number,
  alreadyCelebrated: Iterable<WeekNum>,
): Array<2 | 3 | 4> {
  const seen = new Set(alreadyCelebrated)
  const out: Array<2 | 3 | 4> = []
  for (const w of [2, 3, 4] as const) {
    if (seen.has(w)) continue
    if (shoppingListUnlockStatus(w, challengeDay, totalCoins).unlocked) out.push(w)
  }
  return out
}

export function loadCelebratedShopWeeks(): Array<2 | 3 | 4> {
  try {
    const raw = localStorage.getItem(SHOP_UNLOCK_CELEBRATED_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((w): w is 2 | 3 | 4 => w === 2 || w === 3 || w === 4)
  } catch {
    return []
  }
}

export function markShopWeekCelebrated(week: 2 | 3 | 4) {
  const next = new Set(loadCelebratedShopWeeks())
  next.add(week)
  try {
    localStorage.setItem(SHOP_UNLOCK_CELEBRATED_KEY, JSON.stringify([...next].sort()))
  } catch {
    /* ignore */
  }
}
