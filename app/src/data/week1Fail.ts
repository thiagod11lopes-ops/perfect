import { WEEK_UNLOCK_COINS } from './coinEconomy'
import {
  essentialShortfall,
  essentialShortfallMessage,
  type EssentialKey,
  type WeekEssentials,
} from './weekEssentials'
import { diffDays, failedDaysBefore, parseISODate } from '../utils/dates'

/** Verificação de portão no dia N (sem teto em 28 — inclui dia 29). */
export function challengeGateDayIndex(
  startDate: string,
  date: Date,
  devMode: boolean,
  devDay: number,
  failedDates: readonly string[] = [],
): number {
  if (devMode) return Math.max(1, devDay)
  return diffDays(parseISODate(startDate), date) + 1 - failedDaysBefore(failedDates, date)
}

export type WeekGateCheckpoint = {
  day: number
  /** Semana do desafio que está sendo avaliada neste portão. */
  week: 1 | 2 | 3 | 4
  minCoins: number
  eyebrow: string
  message: string
  /** Complemento de frase: "Para {goal} é preciso…". */
  goal: string
}

const MESSAGE_PREFIX =
  'Você não completou o mínimo de moedas da semana para seguir para '

export type ChallengeFinaleOutcome = 'success' | 'fail'

export const WEEK_GATE_CHECKPOINTS: WeekGateCheckpoint[] = [
  {
    day: 8,
    week: 1,
    minCoins: WEEK_UNLOCK_COINS,
    eyebrow: 'Fim da semana 1',
    message: `${MESSAGE_PREFIX}segunda semana`,
    goal: 'seguir para a segunda semana',
  },
  {
    day: 15,
    week: 2,
    minCoins: WEEK_UNLOCK_COINS * 2,
    eyebrow: 'Fim da semana 2',
    message: `${MESSAGE_PREFIX}terceira semana`,
    goal: 'seguir para a terceira semana',
  },
  {
    day: 22,
    week: 3,
    minCoins: WEEK_UNLOCK_COINS * 3,
    eyebrow: 'Fim da semana 3',
    message: `${MESSAGE_PREFIX}quarta semana`,
    goal: 'seguir para a quarta semana',
  },
  {
    day: 29,
    week: 4,
    minCoins: WEEK_UNLOCK_COINS * 4,
    eyebrow: 'Fim do desafio',
    message:
      'Você não completou o mínimo de moedas da semana para alcançar o encerramento do desafio com 12.000 moedas',
    goal: 'concluir o desafio',
  },
]

export const CHALLENGE_FINALE_FAIL_GATE = WEEK_GATE_CHECKPOINTS.find((g) => g.day === 29)!

export type WeekGateFailReason = 'coins' | EssentialKey

export type ActiveWeekGateFail = WeekGateCheckpoint & { reason: WeekGateFailReason }

/**
 * Motivo da reprovação no portão: moedas abaixo do mínimo acumulado ou essencial
 * (treino/dieta/sono) abaixo do piso da semana. `essentials` null = não avalia piso (DEV).
 */
export function evaluateWeekGate(
  gate: WeekGateCheckpoint,
  totalCoins: number,
  essentials?: WeekEssentials | null,
): ActiveWeekGateFail | null {
  if (totalCoins < gate.minCoins) return { ...gate, reason: 'coins' }
  if (essentials) {
    const shortfall = essentialShortfall(essentials)
    if (shortfall) {
      return {
        ...gate,
        reason: shortfall.key,
        message: essentialShortfallMessage(gate.goal, shortfall),
      }
    }
  }
  return null
}

/** Portão ativo no dia do desafio, se moedas ou essencial estiverem abaixo do mínimo. */
export function activeWeekGateFail(
  gateDayIndex: number,
  totalCoins: number,
  essentials?: WeekEssentials | null,
): ActiveWeekGateFail | null {
  const gate = WEEK_GATE_CHECKPOINTS.find((g) => g.day === gateDayIndex)
  if (!gate) return null
  return evaluateWeekGate(gate, totalCoins, essentials)
}

/**
 * Portão pendente do usuário: avalia todos os portões já vencidos
 * (8, 15 e 22), em ordem, e devolve o primeiro reprovado — assim pular o dia do portão não
 * escapa da checagem. O fim do ciclo (dia 29+) é tratado pelo ChallengeFinaleHost.
 * No DEV só vale o dia exato (os dias são pulados pelo simulador).
 */
export function pendingWeekGate(opts: {
  gateDayIndex: number
  totalCoins: number
  essentialsForWeek: (week: 1 | 2 | 3 | 4) => WeekEssentials | null
  exactDayOnly?: boolean
}): ActiveWeekGateFail | null {
  for (const gate of WEEK_GATE_CHECKPOINTS) {
    if (gate.day === 29) continue
    if (opts.exactDayOnly ? gate.day !== opts.gateDayIndex : gate.day > opts.gateDayIndex) continue
    const fail = evaluateWeekGate(gate, opts.totalCoins, opts.essentialsForWeek(gate.week))
    if (fail) return fail
  }
  return null
}

/** Semana avaliada se `gateDayIndex` for dia de portão; senão null. */
export function gateWeekForDay(gateDayIndex: number): 1 | 2 | 3 | 4 | null {
  return WEEK_GATE_CHECKPOINTS.find((g) => g.day === gateDayIndex)?.week ?? null
}

/** @deprecated use activeWeekGateFail */
export function isWeek1UnlockFailDay(challengeDay: number, totalCoins: number): boolean {
  const gate = activeWeekGateFail(challengeDay, totalCoins)
  return gate?.day === 8
}

