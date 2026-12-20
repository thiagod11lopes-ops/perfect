import {
  createContext,
  useContext,
  useEffect,
  useReducer,
  type ReactNode,
} from 'react'
import { sanitizePrizes } from '../data/prize'
import { CloudSyncHost } from '../components/CloudSyncHost'
import { DevModeGuard } from '../components/DevModeGuard'
import { PendingVerificationHost } from '../components/PendingVerificationHost'
import { Week1RestartScheduler } from '../components/Week1RestartScheduler'
import {
  type DailyChallenge,
  getWindowPhase,
  isMainWorkoutCard,
  mealKeyFromChallengeId,
  resolveChallengeDateKey,
  windowEndDeadlineMs,
} from '../data/dailyChallenges'
import {
  COIN_ECONOMY_SCALE_FROM_V1,
  COIN_ECONOMY_VERSION,
  roundCoinsNearest10,
} from '../data/coinEconomy'
import {
  applyDevRoutineOutcomes,
  devWalletRoutineGreensFromQueues,
} from '../data/devRoutineOutcomes'
import { failedDateKeys, shouldFailDay } from '../data/dayLives'
import {
  challengeDayIndexForDateKey,
  finaleResult,
  finaleRoutineChallengeId,
  isSonoRoutineChallengeId,
  shouldTriggerChallengeFinale,
} from '../data/challengeFinale'
import { logChallengeFinaleFinishTrace } from '../data/challengeFinaleDebug'
import {
  gameIdFromChallengeId,
  isGameCard,
  isFreePlayStarCard,
  isStarExtraCard,
  isStoryStarCard,
} from '../data/dayGames'
import {
  currentCycleProgress,
  emptyCycleProgress,
  upsertCycleProgress,
  type CycleProgress,
} from '../data/progressCycle'
import {
  exampleWeeklyRoutine,
  emptyWeeklyRoutine,
  migrateWeeklyRoutine,
  nowMinutes,
  sleepForChallengeDateKey,
} from '../data/routine'
import { persistState } from '../data/persistState'
import { loadRealSnapshot } from '../utils/adminSnapshot'
import { devToolsAllowed, isAdminSession } from '../utils/devTools'
import type {
  AppState,
  Consents,
  DayCard,
  DayLog,
  DayQueue,
  LoadUnit,
  Profile,
  WeeklyRoutine,
  WorkoutLoadEntry,
} from '../data/types'
import {
  WATER_MISSION_BONUS_COINS,
  crossedWaterMissionGoal,
  parseWeightKg,
  waterMlFromQueue,
  waterMissionGoalMl,
} from '../data/waterMission'
import {
  addDays,
  dateForChallengeDay,
  devSimulatedChallengeDateKey,
  minutesToDevClockTime,
  normalizeClockTimeWithSeconds,
  resolveAppDate,
  resolveAppMinutes,
  toISODate,
} from '../utils/dates'

export const STORAGE_KEY = 'zero-ao-topo-mvp-v1'

function upsertCycleKeepingPhotos(
  cycles: CycleProgress[] | undefined,
  next: CycleProgress,
): CycleProgress[] {
  return upsertCycleProgress(cycles ?? [], next)
}

/** Backup na nuvem sobe sem fotos; ao restaurar, mantém as fotos que já estão no aparelho. */
function mergeLocalProgressPhotos(
  local: CycleProgress[] | undefined,
  remote: CycleProgress[],
): CycleProgress[] {
  const locals = local ?? []
  const merged = remote.map((r) => {
    const match =
      locals.find((c) => c.startDate === r.startDate) ??
      locals.find((c) => c.cycle === r.cycle)
    const localPhotos = match?.photos ?? {}
    if (Object.keys(localPhotos).length === 0) return { ...r, photos: { ...(r.photos ?? {}) } }
    return { ...r, photos: { ...localPhotos } }
  })
  for (const c of locals) {
    const already =
      merged.some((m) => m.startDate === c.startDate) || merged.some((m) => m.cycle === c.cycle)
    if (!already && Object.keys(c.photos ?? {}).length > 0) merged.push(c)
  }
  return merged.sort((a, b) => a.cycle - b.cycle)
}

function migrateProgressCycles(raw: Partial<AppState>): CycleProgress[] {
  const listed = Array.isArray(raw.progressCycles) ? raw.progressCycles : []
  if (listed.length > 0) {
    return listed.map((c, i) => ({
      cycle: typeof c.cycle === 'number' ? c.cycle : i + 1,
      startDate: typeof c.startDate === 'string' ? c.startDate : raw.startDate || '',
      weightFinal: typeof c.weightFinal === 'string' ? c.weightFinal : '',
      photos:
        c.photos && typeof c.photos === 'object'
          ? { ...(c.photos as CycleProgress['photos']) }
          : {},
    }))
  }
  if (raw.startDate) {
    return [
      {
        cycle: 1,
        startDate: raw.startDate,
        weightFinal: typeof raw.weightFinal === 'string' ? raw.weightFinal : '',
        photos: {},
      },
    ]
  }
  return []
}

const emptyProfile: Profile = {
  name: '',
  nickname: '',
  birthDate: '',
  age: '',
  sex: '',
  weight: '',
  height: '',
  goalKg: '',
  health: '',
  meds: '',
  allergies: '',
}

const devProfile: Profile = {
  name: 'Ana Desenvolvedora',
  nickname: 'AnaDev',
  birthDate: '1994-08-22',
  age: '31',
  sex: 'F',
  weight: '72',
  height: '168',
  goalKg: '',
  health: 'Nenhum',
  meds: 'Não',
  allergies: 'Nenhuma',
}

const initialState: AppState = {
  onboardingComplete: false,
  appTourSeen: false,
  onboardingTest: false,
  acceptedRules: false,
  startDate: toISODate(new Date()),
  profile: emptyProfile,
  routine: emptyWeeklyRoutine(),
  restDateKeys: {},
  weightFinal: '',
  progressCycles: [],
  coins: 0,
  coinEconomyVersion: COIN_ECONOMY_VERSION,
  devMode: false,
  devForceAnyCard: false,
  devDay: 1,
  devTime: '08:00:00',
  devClockAnchoredAt: Date.now(),
  devClockPaused: false,
  devGameCardReplayEpoch: 0,
  devNeonophisGridW: 12,
  devNeonophisGridH: 20,
  devNeonophisCellPx: 16,
  dayQueues: {},
  starCardsRevealed: {},
  devDayQueueSealed: {},
  daily: {},
  shopping: {},
  workoutLoads: {},
  pendingWeek1RestartAfterDateKey: null,
  challengeFinalePending: null,
  challengeFinaleAwaitingCoins: false,
  prizes: [],
  consents: null,
}

function sanitizeRestDateKeys(raw: unknown): Record<string, boolean> {
  if (!raw || typeof raw !== 'object') return {}
  const next: Record<string, boolean> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (value && /^\d{4}-\d{2}-\d{2}$/.test(key)) next[key] = true
  }
  return next
}

function emptyDay(): DayLog {
  return {
    meals: {},
    workoutDone: false,
    waterMl: 0,
  }
}

function toDayCard(c: DailyChallenge): DayCard {
  const unlockMinutes = c.unlockMinutes ?? c.unlockHour * 60
  const windowStartMinutes = c.windowStartMinutes ?? unlockMinutes
  const windowEndMinutes = c.windowEndMinutes ?? unlockMinutes
  const windowKind = c.windowKind ?? (c.flexible ? 'interval' : 'tolerance')
  return {
    challengeId: c.id,
    title: c.title,
    description: c.description,
    proofHint: c.proofHint,
    kind: c.kind,
    band: c.band,
    unlockHour: c.unlockHour,
    unlockMinutes: windowStartMinutes,
    windowStartMinutes,
    windowEndMinutes,
    windowKind,
    flexible: windowKind === 'interval',
    proofMode:
      c.proofMode === 'confirm' ? 'confirm' : c.proofMode === 'game' ? 'game' : 'photo',
    confirmLabel: c.confirmLabel,
    coins: c.coins,
    durationMin: c.durationMin,
    waterMl: c.waterMl,
    status: 'locked',
    deadlineAt: null,
    coinsAwarded: 0,
  }
}

function activateCard(card: DayCard, dateKey: string): DayCard {
  return {
    ...card,
    status: 'active',
    deadlineAt: windowEndDeadlineMs(dateKey, card.windowStartMinutes, card.windowEndMinutes),
  }
}

function expireCard(card: DayCard): DayCard {
  return {
    ...card,
    status: 'expired',
    coinsAwarded: 0,
    aiMessage: 'Fora da janela de horário — moedinhas perdidas.',
    deadlineAt: null,
  }
}

function lockCard(card: DayCard): DayCard {
  return {
    ...card,
    status: 'locked',
    deadlineAt: null,
    aiMessage: undefined,
    photoDataUrl: undefined,
    coinsAwarded: 0,
    ...(isGameCard(card)
      ? { gameSettleNet: undefined as number | undefined, gamePlayEpoch: undefined as number | undefined }
      : {}),
  }
}

/** Tempo para tocar em concluir depois de tirar a foto dentro da janela. */
const CAPTURE_GRACE_MS = 3 * 60_000

type WindowStateOpts = {
  devMode?: boolean
  devGameCardReplayEpoch?: number
  /**
   * Só no SET_DEV_CLOCK: reaplica o baralho ao horário (futuro sem tarja;
   * passado verde/vermelho). Fora disso, sorteio DEV mantém tarjas.
   */
  devClockScrub?: boolean
}

function windowStateOpts(state: AppState, extra?: Pick<WindowStateOpts, 'devClockScrub'>): WindowStateOpts {
  return {
    devMode: state.devMode,
    devGameCardReplayEpoch: state.devGameCardReplayEpoch,
    ...extra,
  }
}

function applyWindowState(
  card: DayCard,
  dateKey: string,
  _minutes: number,
  nowMs: number = Date.now(),
  opts?: WindowStateOpts,
): DayCard {
  // Fase com data absoluta — overnight (23h–6h) não marca o dia inteiro como passado
  const phase = getWindowPhase(
    dateKey,
    card.windowStartMinutes,
    card.windowEndMinutes,
    nowMs,
  )
  const before = phase === 'before'
  const inWindow = phase === 'in'
  const past = phase === 'past'

  const windowDeadline = windowEndDeadlineMs(
    dateKey,
    card.windowStartMinutes,
    card.windowEndMinutes,
  )

  // Estrelas free-play (Desafio do dia + jogos do ciclo + Story): jogáveis o dia todo.
  // Prazo visual: 1h antes do sono. Pré-treino (foto) segue a própria janela.
  if (isFreePlayStarCard(card)) {
    if (card.status === 'completed') {
      // Só jogos voltam a ficar jogáveis quando o relógio de teste muda.
      // A carta do Story concluída permanece virada, como as demais.
      if (opts?.devMode && isGameCard(card)) {
        const epoch = opts.devGameCardReplayEpoch ?? 0
        const playEpoch = card.gamePlayEpoch ?? 0
        if (playEpoch < epoch) {
          return { ...activateCard(lockCard(card), dateKey), deadlineAt: null }
        }
      }
      return card
    }
    if (card.status === 'expired') {
      // No teste, a carta do Story perdida permanece virada, como as demais.
      if (opts?.devMode && isStoryStarCard(card)) return card
      return { ...activateCard(lockCard(card), dateKey), deadlineAt: null }
    }
    if (card.status === 'analyzing') return card
    if (card.status === 'active') {
      if (card.deadlineAt == null) return card
      return { ...card, deadlineAt: null }
    }
    return { ...activateCard(card, dateKey), deadlineAt: null }
  }

  // Treino principal: antecipar ou atrasar ainda permite concluir (não vira Carta Perdida).
  if (isMainWorkoutCard(card)) {
    // Concluída (incl. antecipação) permanece estável — tarja verde e moedas.
    // No scrub do relógio admin: futuro volta ao verso sem tarja.
    if (card.status === 'completed') {
      if (opts?.devMode && opts.devClockScrub && before) return lockCard(card)
      return card
    }
    // Não interrompe análise em andamento (foto / verificação).
    if (card.status === 'analyzing') return card
    if (before) {
      if (opts?.devMode && opts.devClockScrub && (card.status === 'active' || card.status === 'expired')) {
        return lockCard(card)
      }
      return card
    }
    // Na janela ou em atraso: permanece ativa para concluir (+ penalidade só no atraso).
    if (card.status === 'active') {
      const nextDeadline = past ? null : windowDeadline
      if (card.deadlineAt === nextDeadline) return card
      return { ...card, deadlineAt: nextDeadline }
    }
    return {
      ...activateCard(card, dateKey),
      deadlineAt: past ? null : windowDeadline,
    }
  }

  // Foto já enviada dentro da janela: a análise (ou a espera pelo verificador) não pode perder a carta.
  if (card.status === 'analyzing') return card
  // Foto tirada dentro da janela: dá alguns minutos para tocar em concluir.
  if (card.status === 'active' && card.captureGraceUntil != null && nowMs < card.captureGraceUntil) {
    return card
  }

  // Concluída: estável; carta de jogo no DEV pode voltar a jogar após mudar o relógio.
  if (card.status === 'completed') {
    if (isGameCard(card) && opts?.devMode) {
      if (before) return card
      const epoch = opts.devGameCardReplayEpoch ?? 0
      const playEpoch = card.gamePlayEpoch ?? 0
      if (playEpoch < epoch) {
        const cleared = lockCard(card)
        if (inWindow) return activateCard(cleared, dateKey)
        return cleared
      }
      return card
    }
    // Scrub do relógio admin: futuro sem tarja. Caso contrário DEV mantém verde (sorteio).
    if (opts?.devMode && opts.devClockScrub && before) return lockCard(card)
    if (opts?.devMode) return card
    if (before) return card
    return card
  }

  // Perdida: estável no passado / no minuto final pós-timer.
  // Se o relógio voltar para dentro da janela (ainda com tempo), reativa.
  if (card.status === 'expired') {
    if (opts?.devMode) {
      // Scrub: futuro → verso; na janela → reabre; passado → vermelha.
      if (opts.devClockScrub) {
        if (before) return lockCard(card)
        if (inWindow && nowMs < windowDeadline) return activateCard(card, dateKey)
        return card
      }
      // Tick/sorteio: tarja vermelha fixa até scrub ou mudar o dia.
      return card
    }
    if (before) return lockCard(card)
    if (inWindow && nowMs < windowDeadline) return activateCard(card, dateKey)
    return card
  }

  // Timer zerou (deadlineAt) ou janela já passou → Carta Perdida
  const deadlinePassed =
    card.status === 'active' &&
    card.deadlineAt != null &&
    nowMs >= card.deadlineAt
  if (deadlinePassed || past) {
    return expireCard(card)
  }

  if (inWindow) {
    if (card.status === 'active') {
      if (card.deadlineAt === windowDeadline) return card
      return { ...card, deadlineAt: windowDeadline }
    }
    // locked (ou outro) dentro da janela → ativa
    return activateCard(card, dateKey)
  }

  if (before) {
    // Antes da janela: verso normal. No scrub, limpa ativa residual do horário antigo.
    if (opts?.devMode && opts.devClockScrub && card.status === 'active') return lockCard(card)
    return card
  }

  if (card.status === 'locked' && card.deadlineAt == null && !card.aiMessage && !card.photoDataUrl) {
    return card
  }
  return lockCard(card)
}

function mergePreservedCard(base: DayCard, prev: DayCard | undefined): DayCard {
  if (!prev) return base
  if (isGameCard(base)) {
    if (prev.status === 'completed') {
      return {
        ...base,
        status: 'completed',
        photoDataUrl: prev.photoDataUrl,
        aiMessage: prev.aiMessage,
        coinsAwarded: prev.coinsAwarded,
        deadlineAt: null,
        gameSettleNet: prev.gameSettleNet,
        gamePlayEpoch: prev.gamePlayEpoch,
      }
    }
    if (prev.status === 'expired') {
      return {
        ...base,
        status: 'expired',
        photoDataUrl: prev.photoDataUrl,
        aiMessage: prev.aiMessage,
        coinsAwarded: prev.coinsAwarded,
        deadlineAt: prev.deadlineAt,
        gameSettleNet: prev.gameSettleNet,
        gamePlayEpoch: prev.gamePlayEpoch,
      }
    }
    if (
      prev.status === 'active' ||
      prev.status === 'analyzing' ||
      prev.status === 'locked'
    ) {
      return {
        ...base,
        status: prev.status,
        photoDataUrl: prev.photoDataUrl,
        aiMessage: prev.aiMessage,
        coinsAwarded: prev.coinsAwarded,
        deadlineAt: prev.deadlineAt,
        gameSettleNet: prev.gameSettleNet,
        gamePlayEpoch: prev.gamePlayEpoch,
      }
    }
    return base
  }
  if (prev.status === 'completed') {
    return {
      ...base,
      status: 'completed',
      photoDataUrl: prev.photoDataUrl,
      aiMessage: prev.aiMessage,
      coinsAwarded: prev.coinsAwarded,
      deadlineAt: null,
    }
  }
  if (prev.status === 'expired' || prev.status === 'active' || prev.status === 'locked') {
    return {
      ...base,
      status: prev.status,
      photoDataUrl: prev.photoDataUrl,
      aiMessage: prev.aiMessage,
      coinsAwarded: prev.coinsAwarded,
      deadlineAt: prev.deadlineAt,
      captureGraceUntil: prev.captureGraceUntil,
    }
  }
  // Análise em curso (IA / aguardando “Concluir carta”) ou pendência de rede: preservar.
  if (prev.status === 'analyzing') {
    return {
      ...base,
      status: 'analyzing',
      photoDataUrl: prev.photoDataUrl,
      aiMessage: prev.aiMessage,
      coinsAwarded: prev.coinsAwarded,
      deadlineAt: prev.deadlineAt,
      captureGraceUntil: prev.captureGraceUntil,
      pendingVerification: prev.pendingVerification,
    }
  }
  return base
}

function sortCardsBySchedule(cards: DayCard[]): DayCard[] {
  return [...cards].sort((a, b) => {
    const aStar = isStarExtraCard(a)
    const bStar = isStarExtraCard(b)
    if (aStar !== bStar) return aStar ? 1 : -1
    if (!aStar && a.windowStartMinutes !== b.windowStartMinutes) {
      return a.windowStartMinutes - b.windowStartMinutes
    }
    if (!aStar && a.windowEndMinutes !== b.windowEndMinutes) {
      return a.windowEndMinutes - b.windowEndMinutes
    }
    return a.challengeId.localeCompare(b.challengeId)
  })
}

function buildQueue(
  dateKey: string,
  challenges: DailyChallenge[],
  minutes: number,
  previous?: DayCard[],
  nowMs: number = Date.now(),
  opts?: WindowStateOpts,
): DayQueue {
  const prevMap = new Map((previous ?? []).map((c) => [c.challengeId, c]))
  const cards = sortCardsBySchedule(
    challenges.map((c) => {
      const merged = mergePreservedCard(toDayCard(c), prevMap.get(c.id))
      return applyWindowState(merged, dateKey, minutes, nowMs, opts)
    }),
  )
  return { dateKey, cards }
}

function syncUnlocks(
  queue: DayQueue,
  minutes: number,
  nowMs: number = Date.now(),
  opts?: WindowStateOpts,
): DayQueue {
  const cards = sortCardsBySchedule(
    queue.cards.map((card) => applyWindowState(card, queue.dateKey, minutes, nowMs, opts)),
  )
  return { ...queue, cards }
}

function expireOverdue(
  queue: DayQueue,
  minutes: number,
  nowMs: number = Date.now(),
  opts?: WindowStateOpts,
): DayQueue {
  const cards = sortCardsBySchedule(
    queue.cards.map((card) => applyWindowState(card, queue.dateKey, minutes, nowMs, opts)),
  )
  return { ...queue, cards }
}

function appNowMs(state: AppState) {
  return resolveAppDate(state).getTime()
}

function sealDevDayQueue(
  sealed: Record<string, boolean>,
  dateKey: string,
): Record<string, boolean> {
  if (sealed[dateKey]) return sealed
  return { ...sealed, [dateKey]: true }
}

/** DEV: ao avançar o dia, solta baralho não “selado” para abrir cartas novas às 05:00. */
function openFreshDevDayQueues(
  state: AppState,
  fromDay: number,
  toDay: number,
): Pick<AppState, 'dayQueues' | 'starCardsRevealed'> {
  if (!state.devMode || toDay <= fromDay) {
    return { dayQueues: state.dayQueues, starCardsRevealed: state.starCardsRevealed }
  }
  const dateKey = devSimulatedChallengeDateKey(state.startDate, toDay)
  if (state.devDayQueueSealed[dateKey]) {
    return { dayQueues: state.dayQueues, starCardsRevealed: state.starCardsRevealed }
  }
  const dayQueues = { ...state.dayQueues }
  const starCardsRevealed = { ...state.starCardsRevealed }
  delete dayQueues[dateKey]
  delete starCardsRevealed[dateKey]
  return { dayQueues, starCardsRevealed }
}

function effectiveQueueDateKey(state: AppState): string {
  if (state.devMode) {
    return devSimulatedChallengeDateKey(state.startDate, state.devDay)
  }
  const now = resolveAppDate(state)
  return resolveChallengeDateKey(
    now,
    sleepForChallengeDateKey(state.routine, now),
    state.startDate,
  )
}

/** Modo DEV: reinicia só cartas de jogo no baralho indicado (roleta jogável de novo). */
function resetGameCardsInQueues(
  state: AppState,
  dateKeys: string[],
): Record<string, DayQueue> {
  const minutes = resolveAppMinutes(state)
  const nowMs = resolveAppDate(state).getTime()
  let dayQueues = state.dayQueues
  for (const dateKey of dateKeys) {
    const queue = dayQueues[dateKey]
    if (!queue) continue
    let touched = false
    const cards = queue.cards.map((card) => {
      if (!isGameCard(card)) return card
      touched = true
      const fresh: DayCard = {
        ...card,
        status: 'locked',
        photoDataUrl: undefined,
        aiMessage: undefined,
        coinsAwarded: 0,
        deadlineAt: null,
        gameSettleNet: undefined,
        gamePlayEpoch: state.devGameCardReplayEpoch,
      }
      return applyWindowState(fresh, dateKey, minutes, nowMs, windowStateOpts(state))
    })
    if (touched) {
      dayQueues = {
        ...dayQueues,
        [dateKey]: { ...queue, cards: sortCardsBySchedule(cards) },
      }
    }
  }
  return dayQueues
}

/** Ajusta saldo quando uma carta concluída é reiniciada (relógio voltou). */
function coinsDeltaAfterSync(prev: DayCard[] | undefined, next: DayCard[]): number {
  if (!prev?.length) return 0
  let delta = 0
  for (const old of prev) {
    if (old.status !== 'completed') continue
    const neu = next.find((c) => c.challengeId === old.challengeId)
    if (!neu || neu.status !== 'completed') {
      if (isGameCard(old)) {
        const credit = old.gameSettleNet ?? 0
        if (credit <= 0) continue
        delta -= credit
      } else {
        delta -= old.coinsAwarded || 0
      }
    }
  }
  return delta
}

function clockMinutes(state: AppState) {
  return resolveAppMinutes(state)
}

type Action =
  | { type: 'RESET' }
  | {
      type: 'COMPLETE_ONBOARDING'
      profile: Profile
      routine: WeeklyRoutine
      startDate: string
      consents: Consents
      /** Fotos iniciais opcionais (só aparelho). */
      initialProgressPhotos?: import('../data/progressCycle').CycleProgress['photos']
    }
  | { type: 'ACCEPT_CONSENTS'; version: string; aiPhotos: boolean }
  | { type: 'SET_APP_TOUR_SEEN'; seen: boolean }
  | { type: 'START_ONBOARDING_TEST' }
  | { type: 'SET_AI_CONSENT'; aiPhotos: boolean }
  | { type: 'PATCH_PROFILE'; patch: Partial<Profile> }
  | { type: 'SET_START_DATE'; startDate: string }
  | { type: 'SET_ROUTINE'; routine: WeeklyRoutine }
  | { type: 'SET_REST_DATE'; dateKey: string; rest: boolean }
  | { type: 'SET_WATER'; date: string; ml: number }
  | { type: 'ADD_WATER'; date: string; ml: number }
  | { type: 'TOGGLE_SHOP'; week: number; id: string }
  | { type: 'SET_WEIGHT_FINAL'; value: string }
  | { type: 'UPSERT_CYCLE_PROGRESS'; cycle: import('../data/progressCycle').CycleProgress }
  | { type: 'SET_WORKOUT_LOAD'; key: string; value: string; unit: LoadUnit }
  | { type: 'ENSURE_DAY_QUEUE'; dateKey: string; challenges: DailyChallenge[]; minutes: number }
  | { type: 'SYNC_DAY_UNLOCKS'; dateKey: string; minutes: number }
  | { type: 'EXPIRE_OVERDUE_CARDS'; dateKey: string; minutes?: number }
  | { type: 'START_CARD_ANALYSIS'; dateKey: string; challengeId: string; photoDataUrl: string }
  | {
      type: 'FINISH_CARD_SUCCESS'
      dateKey: string
      challengeId: string
      photoDataUrl: string
      aiMessage: string
      coinsAwarded?: number
    }
  | { type: 'FINISH_CARD_REJECT'; dateKey: string; challengeId: string; aiMessage: string }
  /** Foto tirada (at) ou descartada (null): segura a carta ativa por alguns minutos. */
  | { type: 'MARK_CARD_CAPTURED'; dateKey: string; challengeId: string; at: number | null }
  /** Verificador fora do ar: guarda a carta como pendente (não expira) até validar. */
  | {
      type: 'HOLD_CARD_VERIFICATION'
      dateKey: string
      challengeId: string
      capturedAt: number
      aiMessage: string
    }
  | {
      type: 'APPLY_COIN_PENALTY'
      amount: number
      dateKey?: string
      challengeId?: string
      reason?: string
    }
  | { type: 'ADD_COINS'; amount: number }
  | { type: 'DEDUCT_COINS'; amount: number }
  | { type: 'GAME_ROULETTE_SPIN_DELTA'; delta: number }
  | { type: 'START_GAME_ROULETTE_POT'; stake: number }
  | {
      type: 'FINISH_GAME_ROULETTE'
      dateKey: string
      challengeId: string
      aiMessage: string
      stake: number
      prizeTotal: number
      extraLoss: number
      potReturn: number
    }
  | { type: 'LOAD_DEMO' }
  | { type: 'LOAD_DEV_MODE'; day?: number; time?: string; coins?: number }
  | { type: 'SET_DEV_CLOCK'; day?: number; time?: string; pause?: boolean }
  | { type: 'SET_DEV_CLOCK_PAUSED'; paused: boolean; day?: number; time?: string }
  | { type: 'SET_DEV_COINS'; coins: number }
  | { type: 'SET_DEV_FORCE_ANY_CARD'; enabled: boolean }
  | {
      type: 'DEV_FORCE_COMPLETE_CARD'
      dateKey: string
      challengeId: string
      aiMessage?: string
    }
  | {
      type: 'DEV_FORCE_COMPLETE_ALL_CARDS'
      dateKey: string
      aiMessage?: string
    }
  | {
      type: 'DEV_FORCE_LOSE_CARD'
      dateKey: string
      challengeId: string
      aiMessage?: string
    }
  /** Zera progresso DEV (cartas/dias). Moedas do saldo permanecem. week 1–4 ou omitido = geral. */
  | { type: 'DEV_RESET_PROGRESS'; week?: 1 | 2 | 3 | 4 }
  | { type: 'DEV_RESTART_CHALLENGE' }
  | {
      type: 'DEV_SIMULATE_ROUTINE_OUTCOMES'
      dateKey: string
      completedCount: number
      challenges: DailyChallenge[]
      minutes: number
    }
  | { type: 'SET_DEV_NEONOPHIS_GRID'; gridW?: number; gridH?: number; cellPx?: number }
  | { type: 'DEV_PREPARE_GAME_CARD_REPLAY'; dateKey: string; challengeId: string }
  | { type: 'REVEAL_STAR_CARDS'; dateKey: string }
  | { type: 'ACK_DAY_FAIL'; dateKey: string }
  | { type: 'EXIT_DEV_MODE' }
  | { type: 'SCHEDULE_WEEK1_RESTART'; anchorDateKey: string }
  | { type: 'APPLY_WEEK1_RESTART'; startDate: string }
  | { type: 'APPLY_CHALLENGE_CYCLE_RESTART'; startDate?: string }
  | { type: 'RECORD_PRIZE'; code: string; earnedAt: string; cycleStart: string }
  /** Restaura o progresso salvo na nuvem (conta). */
  | { type: 'RESTORE_STATE'; state: Partial<AppState> }
  | { type: 'MARK_PRIZE_REDEEMED'; code: string }
  | { type: 'CHALLENGE_FINALE_COINS_DONE' }
  | { type: 'QUIT_PROGRAM' }

/**
 * Dia 28: se a carta de sono expirar sem confirmação (janela de 30 min), o ciclo
 * encerra mesmo assim — com o resultado calculado (moedas + essencial).
 */
function withFinaleOnSonoExpiry(prev: AppState, next: AppState, dateKey: string): AppState {
  if (next === prev || next.challengeFinalePending || next.devMode) return next
  const dayIndex = challengeDayIndexForDateKey(
    next.startDate,
    dateKey,
    next.devMode,
    next.devDay,
    failedDateKeys(next.dayQueues),
  )
  if (dayIndex !== 28) return next
  const find = (s: AppState) =>
    s.dayQueues[dateKey]?.cards.find((c) => isSonoRoutineChallengeId(c.challengeId))
  const after = find(next)
  if (!after || after.status !== 'expired' || find(prev)?.status === 'expired') return next
  return {
    ...next,
    challengeFinalePending: finaleResult({
      totalCoins: next.coins,
      dayQueues: next.dayQueues,
      startDate: next.startDate,
      restDateKeys: next.restDateKeys,
      devMode: next.devMode,
    }),
    challengeFinaleAwaitingCoins: false,
  }
}

/**
 * Perdeu todos os corações (metade das cartas do dia): o dia é reprovado. Todas as cartas
 * viram "perdidas", as moedas do dia são descontadas e o baralho fica bloqueado até o dia
 * seguinte, quando o mesmo dia do desafio é refeito.
 */
function withDayFailure(state: AppState, dateKey: string): AppState {
  if (state.devMode) return state
  const queue = state.dayQueues[dateKey]
  if (!queue || !shouldFailDay(queue)) return state
  const cards = queue.cards.map((c) =>
    c.status === 'expired'
      ? c
      : { ...expireCard(c), aiMessage: 'Dia reprovado: o progresso do dia foi perdido.' },
  )
  const delta = coinsDeltaAfterSync(queue.cards, cards)
  return {
    ...state,
    coins: Math.max(0, state.coins + delta),
    dayQueues: {
      ...state.dayQueues,
      [dateKey]: { ...queue, cards, failedAt: Date.now(), failAck: false },
    },
  }
}

const FAIL_CHECK_ACTIONS = new Set<Action['type']>([
  'ENSURE_DAY_QUEUE',
  'SYNC_DAY_UNLOCKS',
  'EXPIRE_OVERDUE_CARDS',
  'FINISH_CARD_REJECT',
])

function reducer(state: AppState, action: Action): AppState {
  // Dia reprovado: nada mais muda no baralho daquele dia (só o aviso pode ser confirmado).
  if (
    'dateKey' in action &&
    typeof action.dateKey === 'string' &&
    action.type !== 'ACK_DAY_FAIL' &&
    state.dayQueues[action.dateKey]?.failedAt
  ) {
    return state
  }
  let next = reduceCore(state, action)
  if (
    FAIL_CHECK_ACTIONS.has(action.type) &&
    'dateKey' in action &&
    typeof action.dateKey === 'string'
  ) {
    next = withDayFailure(next, action.dateKey)
  }
  if (action.type === 'EXPIRE_OVERDUE_CARDS' || action.type === 'ENSURE_DAY_QUEUE') {
    return withFinaleOnSonoExpiry(state, next, action.dateKey)
  }
  return next
}
function reduceCore(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'RESET':
      return { ...initialState, startDate: toISODate(new Date()) }
    case 'QUIT_PROGRAM':
      return { ...initialState, startDate: toISODate(new Date()) }
    case 'SCHEDULE_WEEK1_RESTART':
      return {
        ...state,
        pendingWeek1RestartAfterDateKey: action.anchorDateKey,
        coins: 0,
      }
    case 'APPLY_WEEK1_RESTART': {
      const nextCycle = Math.max(1, (state.progressCycles?.length ?? 0) + 1)
      return {
        ...state,
        pendingWeek1RestartAfterDateKey: null,
        challengeFinalePending: null,
        challengeFinaleAwaitingCoins: false,
        startDate: action.startDate,
        coins: 0,
        dayQueues: {},
        starCardsRevealed: {},
        devDayQueueSealed: {},
        daily: {},
        shopping: {},
        workoutLoads: {},
        weightFinal: '',
        progressCycles: upsertCycleKeepingPhotos(state.progressCycles, {
          cycle: nextCycle,
          startDate: action.startDate,
          weightFinal: '',
          photos: {},
        }),
        devGameCardReplayEpoch: state.devGameCardReplayEpoch + 1,
        ...(state.devMode
          ? {
              devDay: 1,
              devTime: '08:00:00',
              devClockAnchoredAt: Date.now(),
              devClockPaused: false,
            }
          : {}),
      }
    }
    case 'RESTORE_STATE': {
      const restored = migrateState({ ...action.state, devMode: false, onboardingTest: false })
      // O teste de onboarding grava fotos novas por cima; ao sair, voltam só as do snapshot.
      if (state.onboardingTest) return restored
      return {
        ...restored,
        progressCycles: mergeLocalProgressPhotos(state.progressCycles, restored.progressCycles ?? []),
      }
    }
    case 'RECORD_PRIZE': {
      // Um prêmio por ciclo (idempotente: o aviso do fim do ciclo pode renderizar várias vezes).
      if (state.prizes.some((p) => p.cycleStart === action.cycleStart)) return state
      return {
        ...state,
        prizes: [...state.prizes, { code: action.code, earnedAt: action.earnedAt, cycleStart: action.cycleStart }],
      }
    }
    case 'MARK_PRIZE_REDEEMED':
      return {
        ...state,
        prizes: state.prizes.map((p) =>
          p.code === action.code && !p.redeemedAt ? { ...p, redeemedAt: new Date().toISOString() } : p,
        ),
      }
    case 'APPLY_CHALLENGE_CYCLE_RESTART': {
      const nextStart = action.startDate ?? state.startDate
      const nextCycle = Math.max(1, (state.progressCycles?.length ?? 0) + 1)
      return {
        ...state,
        challengeFinalePending: null,
        challengeFinaleAwaitingCoins: false,
        pendingWeek1RestartAfterDateKey: null,
        startDate: nextStart,
        coins: 0,
        dayQueues: {},
        starCardsRevealed: {},
        devDayQueueSealed: {},
        daily: {},
        shopping: {},
        workoutLoads: {},
        weightFinal: '',
        progressCycles: upsertCycleKeepingPhotos(state.progressCycles, {
          cycle: nextCycle,
          startDate: nextStart,
          weightFinal: '',
          photos: {},
        }),
        devGameCardReplayEpoch: state.devGameCardReplayEpoch + 1,
        ...(state.devMode
          ? {
              devDay: 1,
              devTime: '05:00:00',
              devClockAnchoredAt: Date.now(),
              devClockPaused: true,
            }
          : {}),
      }
    }
    case 'PATCH_PROFILE':
      return { ...state, profile: { ...state.profile, ...action.patch } }
    case 'SET_START_DATE':
      // Só antes de existir qualquer carta (desafio ainda não começou); evita apagar progresso.
      if (state.devMode || Object.keys(state.dayQueues).length > 0) return state
      if (!/^\d{4}-\d{2}-\d{2}$/.test(action.startDate)) return state
      // O dia atual é de preparação: o desafio só começa do dia seguinte em diante.
      if (action.startDate <= toISODate(new Date())) return state
      return { ...state, startDate: action.startDate }
    case 'SET_APP_TOUR_SEEN':
      return { ...state, appTourSeen: action.seen }
    case 'START_ONBOARDING_TEST':
      return {
        ...state,
        onboardingComplete: false,
        appTourSeen: false,
        onboardingTest: true,
        devMode: false,
        devForceAnyCard: false,
      }
    case 'ACCEPT_CONSENTS':
      return {
        ...state,
        consents: { version: action.version, aiPhotos: action.aiPhotos, acceptedAt: new Date().toISOString() },
      }
    case 'SET_AI_CONSENT':
      return state.consents ? { ...state, consents: { ...state.consents, aiPhotos: action.aiPhotos } } : state
    case 'COMPLETE_ONBOARDING':
      return {
        ...state,
        onboardingComplete: true,
        appTourSeen: false,
        acceptedRules: true,
        consents: action.consents,
        profile: action.profile,
        routine: action.routine,
        startDate: action.startDate,
        dayQueues: {},
        progressCycles: [
          {
            cycle: 1,
            startDate: action.startDate,
            weightFinal: '',
            photos: { ...(action.initialProgressPhotos ?? {}) },
          },
        ],
        weightFinal: '',
        devMode: false,
        devForceAnyCard: false,
        devDay: 1,
        devTime: '08:00:00',
        devClockAnchoredAt: Date.now(),
        devClockPaused: false,
      }
    case 'SET_ROUTINE':
      // O check-out grava só a rotina de amanhã. O baralho de hoje permanece.
      return { ...state, routine: action.routine }
    case 'SET_REST_DATE': {
      // Vale só para a data marcada. O baralho de hoje permanece.
      const restDateKeys = { ...state.restDateKeys }
      if (action.rest) restDateKeys[action.dateKey] = true
      else delete restDateKeys[action.dateKey]
      return { ...state, restDateKeys }
    }
    case 'SET_WATER': {
      const day = state.daily[action.date] ?? emptyDay()
      return {
        ...state,
        daily: {
          ...state.daily,
          [action.date]: { ...day, waterMl: Math.max(0, action.ml) },
        },
      }
    }
    case 'ADD_WATER': {
      const day = state.daily[action.date] ?? emptyDay()
      return {
        ...state,
        daily: {
          ...state.daily,
          [action.date]: { ...day, waterMl: Math.max(0, day.waterMl + action.ml) },
        },
      }
    }
    case 'TOGGLE_SHOP': {
      const key = String(action.week)
      const weekMap = { ...(state.shopping[key] ?? {}) }
      weekMap[action.id] = !weekMap[action.id]
      return { ...state, shopping: { ...state.shopping, [key]: weekMap } }
    }
    case 'SET_WEIGHT_FINAL': {
      const cycles = state.progressCycles ?? []
      const current = currentCycleProgress(cycles, state.startDate)
      return {
        ...state,
        weightFinal: action.value,
        progressCycles: upsertCycleKeepingPhotos(cycles, {
          ...current,
          weightFinal: action.value,
          startDate: state.startDate,
        }),
      }
    }
    case 'UPSERT_CYCLE_PROGRESS': {
      const next = upsertCycleKeepingPhotos(state.progressCycles ?? [], action.cycle)
      const isCurrent = action.cycle.startDate === state.startDate
      return {
        ...state,
        progressCycles: next,
        weightFinal: isCurrent ? action.cycle.weightFinal : state.weightFinal,
      }
    }
    case 'SET_WORKOUT_LOAD': {
      const unit: LoadUnit = action.unit === 'placas' ? 'placas' : 'kg'
      const entry: WorkoutLoadEntry = { value: action.value, unit }
      return {
        ...state,
        workoutLoads: { ...state.workoutLoads, [action.key]: entry },
      }
    }
    case 'ENSURE_DAY_QUEUE': {
      const existing = state.dayQueues[action.dateKey]
      const nowMs = appNowMs(state)
      const nextIds = action.challenges
        .map(
          (c) =>
            `${c.id}:${c.windowStartMinutes}-${c.windowEndMinutes}:${c.windowKind}:${c.title}:${c.coins}:${c.description.slice(0, 48)}`,
        )
        .join('|')
      const prevIds =
        existing?.cards
          .map(
            (c) =>
              `${c.challengeId}:${c.windowStartMinutes}-${c.windowEndMinutes}:${c.windowKind}:${c.title}:${c.coins}:${c.description.slice(0, 48)}`,
          )
          .join('|') ?? ''
      const wOpts = windowStateOpts(state)
      if (existing && prevIds === nextIds) {
        const nextQueue = expireOverdue(
          syncUnlocks(existing, action.minutes, nowMs, wOpts),
          action.minutes,
          nowMs,
          wOpts,
        )
        const delta = coinsDeltaAfterSync(existing.cards, nextQueue.cards)
        return {
          ...state,
          coins: Math.max(0, state.coins + delta),
          dayQueues: {
            ...state.dayQueues,
            [action.dateKey]: nextQueue,
          },
        }
      }
      if (!action.challenges.length) {
        return {
          ...state,
          dayQueues: {
            ...state.dayQueues,
            [action.dateKey]: { dateKey: action.dateKey, cards: [] },
          },
        }
      }
      const rebuilt = expireOverdue(
        buildQueue(action.dateKey, action.challenges, action.minutes, existing?.cards, nowMs, wOpts),
        action.minutes,
        nowMs,
        wOpts,
      )
      const delta = coinsDeltaAfterSync(existing?.cards, rebuilt.cards)
      return {
        ...state,
        coins: Math.max(0, state.coins + delta),
        dayQueues: {
          ...state.dayQueues,
          [action.dateKey]: rebuilt,
        },
      }
    }
    case 'SYNC_DAY_UNLOCKS': {
      const queue = state.dayQueues[action.dateKey]
      if (!queue) return state
      const nowMs = appNowMs(state)
      const wOpts = windowStateOpts(state)
      const nextQueue = expireOverdue(
        syncUnlocks(queue, action.minutes, nowMs, wOpts),
        action.minutes,
        nowMs,
        wOpts,
      )
      const delta = coinsDeltaAfterSync(queue.cards, nextQueue.cards)
      return {
        ...state,
        coins: Math.max(0, state.coins + delta),
        dayQueues: {
          ...state.dayQueues,
          [action.dateKey]: nextQueue,
        },
      }
    }
    case 'EXPIRE_OVERDUE_CARDS': {
      const queue = state.dayQueues[action.dateKey]
      if (!queue) return state
      const minutes = action.minutes ?? clockMinutes(state)
      const nowMs = appNowMs(state)
      const wOpts = windowStateOpts(state)
      const nextQueue = expireOverdue(queue, minutes, nowMs, wOpts)
      const delta = coinsDeltaAfterSync(queue.cards, nextQueue.cards)
      return {
        ...state,
        coins: Math.max(0, state.coins + delta),
        dayQueues: {
          ...state.dayQueues,
          [action.dateKey]: nextQueue,
        },
      }
    }
    case 'START_CARD_ANALYSIS': {
      const queue = state.dayQueues[action.dateKey]
      if (!queue) return state
      const i = queue.cards.findIndex((c) => c.challengeId === action.challengeId)
      if (i < 0) return state
      const card = queue.cards[i]
      const canAnalyze =
        card.status === 'active' ||
        card.status === 'analyzing' ||
        (isMainWorkoutCard(card) && card.status === 'locked')
      if (!canAnalyze) return state
      const cards = queue.cards.map((c, idx) =>
        idx === i
          ? { ...c, status: 'analyzing' as const, photoDataUrl: action.photoDataUrl, aiMessage: 'Analisando…' }
          : c,
      )
      return {
        ...state,
        dayQueues: { ...state.dayQueues, [action.dateKey]: { ...queue, cards } },
      }
    }
    case 'FINISH_CARD_SUCCESS': {
      const queue = state.dayQueues[action.dateKey]
      if (!queue) return state
      const i = queue.cards.findIndex((c) => c.challengeId === action.challengeId)
      if (i < 0) return state
      const card = queue.cards[i]
      const gameId = gameIdFromChallengeId(card.challengeId)
      const isWorkoutVisionGame = isGameCard(card) && gameId === 'workout-vision'
      const isNeonophisGame = isGameCard(card) && gameId === 'neonophis'
      const isMemoryMatchGame = isGameCard(card) && gameId === 'memory-match'
      const isWordSearchGame = isGameCard(card) && gameId === 'word-search'
      const isQuizGame = isGameCard(card) && gameId === 'quiz'
      const isScratchCardGame = isGameCard(card) && gameId === 'scratch-card'
      const canFinish =
        card.status === 'analyzing' ||
        card.status === 'active' ||
        (isMainWorkoutCard(card) && card.status === 'locked') ||
        (isWorkoutVisionGame &&
          card.status !== 'completed' &&
          card.status !== 'expired') ||
        (isNeonophisGame &&
          card.status !== 'completed' &&
          card.status !== 'expired') ||
        (isMemoryMatchGame &&
          card.status !== 'completed' &&
          card.status !== 'expired') ||
        (isWordSearchGame &&
          card.status !== 'completed' &&
          card.status !== 'expired') ||
        (isQuizGame && card.status !== 'completed' && card.status !== 'expired') ||
        (isScratchCardGame &&
          card.status !== 'completed' &&
          card.status !== 'expired')
      if (!canFinish) return state
      const waterGain = card.waterMl ?? 0
      const fromWater = waterMlFromQueue(queue)
      const toWater = fromWater + waterGain
      const waterGoalMl = waterMissionGoalMl(parseWeightKg(state.profile.weight))
      const bonus =
        waterGain > 0 &&
        waterGoalMl != null &&
        crossedWaterMissionGoal(fromWater, toWater, waterGoalMl)
          ? WATER_MISSION_BONUS_COINS
          : 0
      const earned = roundCoinsNearest10(
        Math.max(0, action.coinsAwarded ?? card.coins) + bonus,
      )
      const cards = queue.cards.map((c, idx) =>
        idx === i
          ? {
              ...c,
              status: 'completed' as const,
              photoDataUrl: action.photoDataUrl,
              aiMessage:
                bonus > 0
                  ? `${action.aiMessage} · Meta de água do dia! +${bonus} moedas extras.`
                  : action.aiMessage,
              coinsAwarded: earned,
              deadlineAt: null,
              pendingVerification: undefined,
              captureGraceUntil: undefined,
            }
          : c,
      )
      const day = state.daily[action.dateKey] ?? emptyDay()
      const mealKey = mealKeyFromChallengeId(card.challengeId)
      const dayChanged = waterGain > 0 || isMainWorkoutCard(card) || mealKey != null
      const nextDay = {
        ...day,
        ...(waterGain > 0 ? { waterMl: Math.max(day.waterMl, toWater) } : {}),
        ...(isMainWorkoutCard(card) ? { workoutDone: true } : {}),
        ...(mealKey ? { meals: { ...day.meals, [mealKey]: true } } : {}),
      }
      const nextQueue = { ...queue, cards }
      const nextCoins = state.coins + earned
      const dayIndex = challengeDayIndexForDateKey(
        state.startDate,
        action.dateKey,
        state.devMode,
        state.devDay,
        failedDateKeys(state.dayQueues),
      )
      const triggerFinale = shouldTriggerChallengeFinale(
        nextQueue,
        action.challengeId,
        dayIndex,
      )
      logChallengeFinaleFinishTrace({
        challengeId: action.challengeId,
        dayIndex,
        devDay: state.devDay,
        devMode: state.devMode,
        shouldTrigger: triggerFinale,
        sonoBypass: dayIndex === 28 && isSonoRoutineChallengeId(action.challengeId),
        pending: triggerFinale,
        awaitingCoins: triggerFinale,
        nextCoins,
      })
      return {
        ...state,
        coins: nextCoins,
        dayQueues: { ...state.dayQueues, [action.dateKey]: nextQueue },
        daily: dayChanged
          ? { ...state.daily, [action.dateKey]: nextDay }
          : state.daily,
        challengeFinalePending: triggerFinale
          ? finaleResult({
              totalCoins: nextCoins,
              dayQueues: { ...state.dayQueues, [action.dateKey]: nextQueue },
              startDate: state.startDate,
              restDateKeys: state.restDateKeys,
              devMode: state.devMode,
            })
          : state.challengeFinalePending,
        challengeFinaleAwaitingCoins: triggerFinale
          ? true
          : state.challengeFinaleAwaitingCoins,
      }
    }
    case 'CHALLENGE_FINALE_COINS_DONE': {
      if (!state.challengeFinaleAwaitingCoins && !state.challengeFinalePending) {
        return state
      }
      return { ...state, challengeFinaleAwaitingCoins: false }
    }
    case 'APPLY_COIN_PENALTY': {
      const amount = roundCoinsNearest10(Math.max(0, Math.floor(action.amount) || 0))
      if (amount <= 0) return state
      let dayQueues = state.dayQueues
      if (action.dateKey && action.challengeId) {
        const queue = state.dayQueues[action.dateKey]
        if (queue) {
          const cards = queue.cards.map((c) =>
            c.challengeId === action.challengeId
              ? {
                  ...c,
                  coinsAwarded: Math.max(0, (c.coinsAwarded || 0) - amount),
                  aiMessage: action.reason
                    ? `${c.aiMessage ? `${c.aiMessage} · ` : ''}${action.reason}`
                    : c.aiMessage,
                }
              : c,
          )
          dayQueues = { ...state.dayQueues, [action.dateKey]: { ...queue, cards } }
        }
      }
      return {
        ...state,
        coins: Math.max(0, state.coins - amount),
        dayQueues,
      }
    }
    case 'MARK_CARD_CAPTURED': {
      const queue = state.dayQueues[action.dateKey]
      if (!queue) return state
      const i = queue.cards.findIndex((c) => c.challengeId === action.challengeId)
      if (i < 0) return state
      const card = queue.cards[i]
      if (card.status !== 'active') return state
      const until =
        action.at != null && (card.deadlineAt == null || action.at < card.deadlineAt)
          ? action.at + CAPTURE_GRACE_MS
          : undefined
      if (card.captureGraceUntil === until) return state
      const cards = queue.cards.map((c, idx) =>
        idx === i ? { ...c, captureGraceUntil: until } : c,
      )
      return {
        ...state,
        dayQueues: { ...state.dayQueues, [action.dateKey]: { ...queue, cards } },
      }
    }
    case 'HOLD_CARD_VERIFICATION': {
      const queue = state.dayQueues[action.dateKey]
      if (!queue) return state
      const i = queue.cards.findIndex((c) => c.challengeId === action.challengeId)
      if (i < 0) return state
      const card = queue.cards[i]
      if (card.status !== 'analyzing' && card.status !== 'active') return state
      const cards = queue.cards.map((c, idx) =>
        idx === i
          ? {
              ...c,
              status: 'analyzing' as const,
              aiMessage: action.aiMessage,
              pendingVerification: { capturedAt: action.capturedAt, since: appNowMs(state) },
              captureGraceUntil: undefined,
            }
          : c,
      )
      return {
        ...state,
        dayQueues: { ...state.dayQueues, [action.dateKey]: { ...queue, cards } },
      }
    }
    case 'FINISH_CARD_REJECT': {
      const queue = state.dayQueues[action.dateKey]
      if (!queue) return state
      const i = queue.cards.findIndex((c) => c.challengeId === action.challengeId)
      if (i < 0) return state
      const card = queue.cards[i]
      if (card.status !== 'analyzing' && card.status !== 'active') return state
      const cards = queue.cards.map((c, idx) =>
        idx === i
          ? {
              ...c,
              status: 'active' as const,
              aiMessage: action.aiMessage || undefined,
              photoDataUrl: action.aiMessage ? c.photoDataUrl : undefined,
              pendingVerification: undefined,
              captureGraceUntil: undefined,
            }
          : c,
      )
      return {
        ...state,
        dayQueues: { ...state.dayQueues, [action.dateKey]: { ...queue, cards } },
      }
    }
    case 'LOAD_DEMO': {
      const start = new Date()
      start.setDate(start.getDate() - 3)
      const today = toISODate(new Date())
      const yesterday = toISODate(new Date(Date.now() - 86400000))
      return {
        prizes: state.prizes,
        consents: state.consents,
        onboardingComplete: true,
        appTourSeen: true,
        onboardingTest: false,
        acceptedRules: true,
        startDate: toISODate(start),
        restDateKeys: {},
        profile: {
          name: 'Participante Demo',
          nickname: 'DemoTopo',
          birthDate: '1992-05-14',
          age: '33',
          sex: 'F',
          weight: '78',
          height: '165',
          goalKg: '',
          health: 'Nenhum',
          meds: 'Não',
          allergies: 'Nenhuma',
        },
        routine: exampleWeeklyRoutine(),
        weightFinal: '',
        coins: 0,
        coinEconomyVersion: COIN_ECONOMY_VERSION,
        devMode: false,
        devForceAnyCard: false,
        devDay: 1,
        devTime: '08:00:00',
        devClockAnchoredAt: Date.now(),
        devClockPaused: false,
        devGameCardReplayEpoch: 0,
        devNeonophisGridW: 12,
        devNeonophisGridH: 20,
        devNeonophisCellPx: 16,
        dayQueues: {},
        starCardsRevealed: {},
        devDayQueueSealed: {},
        daily: {
          [yesterday]: {
            meals: { cafe: true, almoco: true, lanche: true, jantar: true },
            workoutDone: true,
            waterMl: 2500,
          },
          [today]: {
            meals: { cafe: true, almoco: true },
            workoutDone: false,
            waterMl: 1200,
          },
        },
        shopping: {},
        progressCycles: [emptyCycleProgress(1, toISODate(start))],
        workoutLoads: {},
        pendingWeek1RestartAfterDateKey: null,
        challengeFinalePending: null,
        challengeFinaleAwaitingCoins: false,
      }
    }
    case 'LOAD_DEV_MODE': {
      const start = new Date()
      start.setHours(0, 0, 0, 0)
      const day = Math.min(28, Math.max(1, action.day ?? 1))
      const time = normalizeClockTimeWithSeconds(action.time ?? '08:00:00')
      const coins =
        typeof action.coins === 'number'
          ? Math.max(0, Math.floor(action.coins))
          : Math.max(0, (day - 1) * 180)
      const daily: Record<string, DayLog> = {}
      for (let i = 0; i < day - 1; i++) {
        const key = toISODate(addDays(start, i))
        daily[key] = {
          meals: { cafe: true, almoco: true, lanche: true, jantar: true },
          workoutDone: i % 7 !== 6,
          waterMl: 2500 + (i % 3) * 200,
        }
      }
      return {
        prizes: state.prizes,
        consents: state.consents,
        onboardingComplete: true,
        appTourSeen: true,
        onboardingTest: false,
        acceptedRules: true,
        startDate: toISODate(start),
        profile: devProfile,
        routine: exampleWeeklyRoutine(),
        restDateKeys: {},
        weightFinal: '',
        coins,
        coinEconomyVersion: COIN_ECONOMY_VERSION,
        devMode: true,
        devForceAnyCard: false,
        devDay: day,
        devTime: time,
        devClockAnchoredAt: Date.now(),
        devClockPaused: false,
        devGameCardReplayEpoch: 0,
        devNeonophisGridW: 12,
        devNeonophisGridH: 20,
        devNeonophisCellPx: 16,
        dayQueues: {},
        starCardsRevealed: {},
        devDayQueueSealed: {},
        daily,
        shopping: {
          '1': { 'w1-1': true, 'w1-2': true },
        },
        progressCycles: [emptyCycleProgress(1, toISODate(start))],
        workoutLoads: {},
        pendingWeek1RestartAfterDateKey: null,
        challengeFinalePending: null,
        challengeFinaleAwaitingCoins: false,
      }
    }
    case 'SET_DEV_FORCE_ANY_CARD': {
      if (!state.devMode) return state
      return { ...state, devForceAnyCard: Boolean(action.enabled) }
    }
    case 'DEV_FORCE_COMPLETE_CARD': {
      if (!state.devMode || !state.devForceAnyCard) return state
      const queue = state.dayQueues[action.dateKey]
      if (!queue) return state
      const i = queue.cards.findIndex((c) => c.challengeId === action.challengeId)
      if (i < 0) return state
      const card = queue.cards[i]
      const alreadyDone = card.status === 'completed'
      const waterGain = alreadyDone ? 0 : (card.waterMl ?? 0)
      const fromWater = waterMlFromQueue(queue)
      const toWater = fromWater + waterGain
      const waterGoalMl = waterMissionGoalMl(parseWeightKg(state.profile.weight))
      const bonus =
        !alreadyDone &&
        waterGain > 0 &&
        waterGoalMl != null &&
        crossedWaterMissionGoal(fromWater, toWater, waterGoalMl)
          ? WATER_MISSION_BONUS_COINS
          : 0
      const earned = alreadyDone
        ? 0
        : roundCoinsNearest10(Math.max(0, card.coins) + bonus)
      const msg =
        action.aiMessage ??
        (alreadyDone
          ? card.aiMessage || 'Concluída (admin).'
          : bonus > 0
            ? `Concluída (admin). · Meta de água do dia! +${bonus} moedas extras.`
            : 'Concluída (admin).')
      const cards = queue.cards.map((c, idx) =>
        idx === i
          ? {
              ...c,
              status: 'completed' as const,
              aiMessage: msg,
              coinsAwarded: alreadyDone ? c.coinsAwarded : earned,
              deadlineAt: null,
              pendingVerification: undefined,
              captureGraceUntil: undefined,
              ...(isGameCard(c)
                ? { gamePlayEpoch: state.devGameCardReplayEpoch }
                : {}),
            }
          : c,
      )
      const day = state.daily[action.dateKey] ?? emptyDay()
      const mealKey = mealKeyFromChallengeId(card.challengeId)
      const dayChanged = waterGain > 0 || isMainWorkoutCard(card) || mealKey != null
      const nextDay = {
        ...day,
        ...(waterGain > 0 ? { waterMl: Math.max(day.waterMl, toWater) } : {}),
        ...(isMainWorkoutCard(card) ? { workoutDone: true } : {}),
        ...(mealKey ? { meals: { ...day.meals, [mealKey]: true } } : {}),
      }
      return {
        ...state,
        coins: state.coins + earned,
        dayQueues: { ...state.dayQueues, [action.dateKey]: { ...queue, cards } },
        daily: dayChanged
          ? { ...state.daily, [action.dateKey]: nextDay }
          : state.daily,
      }
    }
    case 'DEV_FORCE_COMPLETE_ALL_CARDS': {
      if (!state.devMode || !state.devForceAnyCard) return state
      const queue = state.dayQueues[action.dateKey]
      if (!queue) return state
      const waterGoalMl = waterMissionGoalMl(parseWeightKg(state.profile.weight))
      let runningWater = waterMlFromQueue(queue)
      let totalEarned = 0
      let day = state.daily[action.dateKey] ?? emptyDay()
      let dayChanged = false
      const msg = action.aiMessage ?? 'Concluída (admin · todas).'
      const cards = queue.cards.map((c) => {
        if (c.status === 'completed') return c
        const waterGain = c.waterMl ?? 0
        const toWater = runningWater + waterGain
        const bonus =
          waterGain > 0 &&
          waterGoalMl != null &&
          crossedWaterMissionGoal(runningWater, toWater, waterGoalMl)
            ? WATER_MISSION_BONUS_COINS
            : 0
        const earned = roundCoinsNearest10(Math.max(0, c.coins) + bonus)
        totalEarned += earned
        runningWater = toWater
        const mealKey = mealKeyFromChallengeId(c.challengeId)
        if (waterGain > 0 || isMainWorkoutCard(c) || mealKey != null) {
          dayChanged = true
          day = {
            ...day,
            ...(waterGain > 0 ? { waterMl: Math.max(day.waterMl, toWater) } : {}),
            ...(isMainWorkoutCard(c) ? { workoutDone: true } : {}),
            ...(mealKey ? { meals: { ...day.meals, [mealKey]: true } } : {}),
          }
        }
        return {
          ...c,
          status: 'completed' as const,
          aiMessage: bonus > 0 ? `${msg} · Meta de água! +${bonus} moedas extras.` : msg,
          coinsAwarded: earned,
          deadlineAt: null,
          pendingVerification: undefined,
          captureGraceUntil: undefined,
          ...(isGameCard(c) ? { gamePlayEpoch: state.devGameCardReplayEpoch } : {}),
        }
      })
      if (totalEarned === 0 && !dayChanged && cards.every((c, i) => c === queue.cards[i])) {
        return state
      }
      return {
        ...state,
        coins: state.coins + totalEarned,
        dayQueues: { ...state.dayQueues, [action.dateKey]: { ...queue, cards } },
        daily: dayChanged ? { ...state.daily, [action.dateKey]: day } : state.daily,
      }
    }
    case 'DEV_FORCE_LOSE_CARD': {
      if (!state.devMode || !state.devForceAnyCard) return state
      const queue = state.dayQueues[action.dateKey]
      if (!queue) return state
      const i = queue.cards.findIndex((c) => c.challengeId === action.challengeId)
      if (i < 0) return state
      const card = queue.cards[i]
      if (card.status === 'expired') return state
      // Não remove moedas já ganhas no saldo — só marca a carta como perdida.
      const cards = queue.cards.map((c, idx) =>
        idx === i
          ? {
              ...expireCard(c),
              aiMessage: action.aiMessage ?? 'Perdida (admin).',
              // Mantém registro de quanto já tinha sido creditado (saldo não é revertido).
              coinsAwarded: c.status === 'completed' ? c.coinsAwarded : 0,
            }
          : c,
      )
      return {
        ...state,
        dayQueues: { ...state.dayQueues, [action.dateKey]: { ...queue, cards } },
      }
    }
    case 'DEV_RESET_PROGRESS': {
      if (!state.devMode) return state
      const week = action.week
      const failed = failedDateKeys(state.dayQueues)
      const days =
        week == null
          ? Array.from({ length: 28 }, (_, i) => i + 1)
          : Array.from({ length: 7 }, (_, i) => (week - 1) * 7 + i + 1)
      const keys = new Set(
        days.map((d) => toISODate(dateForChallengeDay(state.startDate, d, failed))),
      )
      const dayQueues = { ...state.dayQueues }
      const daily = { ...state.daily }
      const starCardsRevealed = { ...state.starCardsRevealed }
      const devDayQueueSealed = { ...state.devDayQueueSealed }
      for (const key of keys) {
        delete dayQueues[key]
        delete daily[key]
        delete starCardsRevealed[key]
        delete devDayQueueSealed[key]
      }
      const shopping =
        week == null
          ? {}
          : Object.fromEntries(
              Object.entries(state.shopping).filter(([k]) => k !== String(week)),
            )
      return {
        ...state,
        dayQueues,
        daily,
        starCardsRevealed,
        devDayQueueSealed,
        shopping,
        pendingWeek1RestartAfterDateKey:
          week == null || week === 1 ? null : state.pendingWeek1RestartAfterDateKey,
        challengeFinalePending:
          week == null || week === 4 ? null : state.challengeFinalePending,
        challengeFinaleAwaitingCoins:
          week == null || week === 4 ? false : state.challengeFinaleAwaitingCoins,
        // Moedas do saldo permanecem (ganhos de cartas concluídas não são desfeitos).
      }
    }
    case 'SET_DEV_CLOCK': {
      if (!state.devMode) return state
      const nextDay =
        typeof action.day === 'number' ? Math.min(28, Math.max(1, action.day)) : state.devDay
      const dayChanged = nextDay !== state.devDay
      const rawTime = action.time ?? (dayChanged ? '05:00:00' : state.devTime)
      const nextTime = normalizeClockTimeWithSeconds(rawTime)
      const timeChanged = action.time !== undefined && nextTime !== state.devTime
      const shouldPause = Boolean(action.pause) || state.devClockPaused
      const devClockPaused = dayChanged ? true : shouldPause
      const devClockAnchoredAt =
        timeChanged || action.time !== undefined || action.day !== undefined
          ? Date.now()
          : state.devClockAnchoredAt
      const openedQueues = dayChanged
        ? openFreshDevDayQueues(state, state.devDay, nextDay)
        : { dayQueues: state.dayQueues, starCardsRevealed: state.starCardsRevealed }
      const interim: AppState = {
        ...state,
        ...openedQueues,
        devDay: nextDay,
        devTime: nextTime,
        devClockAnchoredAt,
        devClockPaused,
      }
      const replayBump = dayChanged || timeChanged
      const nextReplayEpoch = replayBump
        ? state.devGameCardReplayEpoch + 1
        : state.devGameCardReplayEpoch
      const interimWithEpoch: AppState = {
        ...interim,
        devGameCardReplayEpoch: nextReplayEpoch,
      }
      const dateKey = effectiveQueueDateKey(interimWithEpoch)
      const prevQueue = interim.dayQueues[dateKey]
      let dayQueues = replayBump
        ? resetGameCardsInQueues(interimWithEpoch, [dateKey])
        : interim.dayQueues
      // Ao mudar o horário de teste: libera a janela atual e marca perdidas as que já passaram
      // (tarja vermelha); concluídas ficam verdes; futuras continuam no verso (sem tarja).
      const queueForSync = dayQueues[dateKey]
      let coinsDelta =
        prevQueue && queueForSync
          ? coinsDeltaAfterSync(prevQueue.cards, queueForSync.cards)
          : 0
      if (queueForSync && (dayChanged || timeChanged || action.time !== undefined || action.day !== undefined)) {
        const clockOpts = {
          startDate: interimWithEpoch.startDate,
          devMode: true,
          devDay: nextDay,
          devTime: nextTime,
          devClockAnchoredAt,
          devClockPaused,
        }
        const minutes = resolveAppMinutes(clockOpts)
        const nowMs = resolveAppDate(clockOpts).getTime()
        const wOpts = windowStateOpts(interimWithEpoch, { devClockScrub: true })
        const synced = expireOverdue(
          syncUnlocks(queueForSync, minutes, nowMs, wOpts),
          minutes,
          nowMs,
          wOpts,
        )
        coinsDelta += coinsDeltaAfterSync(queueForSync.cards, synced.cards)
        dayQueues = { ...dayQueues, [dateKey]: synced }
      }
      return {
        ...state,
        devDay: nextDay,
        devTime: nextTime,
        devClockPaused,
        devClockAnchoredAt,
        devGameCardReplayEpoch: nextReplayEpoch,
        dayQueues,
        starCardsRevealed: interim.starCardsRevealed,
        coins: Math.max(0, state.coins + coinsDelta),
        ...(replayBump
          ? {
              challengeFinalePending: null,
              challengeFinaleAwaitingCoins: false,
            }
          : {}),
      }
    }
    case 'SET_DEV_CLOCK_PAUSED': {
      if (!state.devMode) return state
      const paused = Boolean(action.paused)
      if (paused === state.devClockPaused) return state
      if (paused) {
        const nextDay =
          typeof action.day === 'number' ? Math.min(28, Math.max(1, action.day)) : state.devDay
        const nextTime = normalizeClockTimeWithSeconds(action.time ?? state.devTime)
        return {
          ...state,
          devClockPaused: true,
          devDay: nextDay,
          devTime: nextTime,
          devClockAnchoredAt: Date.now(),
        }
      }
      return {
        ...state,
        devClockPaused: false,
        devClockAnchoredAt: Date.now(),
      }
    }
    case 'ADD_COINS': {
      const amount = roundCoinsNearest10(Math.max(0, Math.floor(action.amount) || 0))
      if (amount <= 0) return state
      return {
        ...state,
        coins: state.coins + amount,
      }
    }
    case 'DEDUCT_COINS': {
      const amount = roundCoinsNearest10(Math.max(0, Math.floor(action.amount) || 0))
      if (amount <= 0 || state.coins < amount) return state
      return {
        ...state,
        coins: state.coins - amount,
      }
    }
    case 'GAME_ROULETTE_SPIN_DELTA': {
      const delta = roundCoinsNearest10(Math.floor(action.delta) || 0)
      if (delta === 0) return state
      return {
        ...state,
        coins: Math.max(0, state.coins + delta),
      }
    }
    case 'START_GAME_ROULETTE_POT': {
      const stake = Math.max(0, Math.floor(action.stake) || 0)
      if (stake <= 0 || state.coins < stake) return state
      return {
        ...state,
        coins: state.coins - stake,
      }
    }
    case 'FINISH_GAME_ROULETTE': {
      const extraLoss = roundCoinsNearest10(Math.max(0, Math.floor(action.extraLoss) || 0))
      const potReturn = roundCoinsNearest10(Math.max(0, Math.floor(action.potReturn) || 0))
      const extraDebit = Math.min(state.coins, extraLoss)
      const walletCredit = potReturn - extraDebit
      const nextCoins = Math.max(0, state.coins + walletCredit)

      const queue = state.dayQueues[action.dateKey]
      if (!queue) {
        return { ...state, coins: nextCoins }
      }
      const i = queue.cards.findIndex((c) => c.challengeId === action.challengeId)
      if (i < 0) {
        return { ...state, coins: nextCoins }
      }
      const card = queue.cards[i]
      const canFinish =
        card.status === 'analyzing' ||
        card.status === 'active' ||
        (isMainWorkoutCard(card) && card.status === 'locked') ||
        (isGameCard(card) &&
          card.status !== 'completed' &&
          card.status !== 'expired')
      if (!canFinish) {
        return { ...state, coins: nextCoins }
      }
      const cards = queue.cards.map((c, idx) =>
        idx === i
          ? {
              ...c,
              status: 'completed' as const,
              aiMessage: action.aiMessage,
              coinsAwarded: potReturn,
              deadlineAt: null,
              gamePlayEpoch: state.devGameCardReplayEpoch,
              gameSettleNet: walletCredit,
            }
          : c,
      )
      return {
        ...state,
        coins: nextCoins,
        dayQueues: { ...state.dayQueues, [action.dateKey]: { ...queue, cards } },
      }
    }
    case 'SET_DEV_COINS': {
      if (!state.devMode) return state
      return {
        ...state,
        coins: Math.max(0, Math.floor(action.coins) || 0),
      }
    }
    case 'DEV_RESTART_CHALLENGE': {
      if (!state.devMode) return state
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      return {
        ...state,
        startDate: toISODate(today),
        coins: 0,
        devDay: 1,
        devTime: '05:00:00',
        devClockAnchoredAt: Date.now(),
        devClockPaused: true,
        devGameCardReplayEpoch: state.devGameCardReplayEpoch + 1,
        dayQueues: {},
        starCardsRevealed: {},
        devDayQueueSealed: {},
        daily: {},
        shopping: {},
        workoutLoads: {},
        weightFinal: '',
        pendingWeek1RestartAfterDateKey: null,
        challengeFinalePending: null,
        challengeFinaleAwaitingCoins: false,
      }
    }
    case 'DEV_SIMULATE_ROUTINE_OUTCOMES': {
      if (!state.devMode) return state
      const clearedFinale = {
        challengeFinalePending: null as null,
        challengeFinaleAwaitingCoins: false,
      }
      const isFinaleDevDay = state.devDay === 28
      const routineChallenges = action.challenges.filter((c) => c.kind !== 'jogo')
      const finaleRoutineId = finaleRoutineChallengeId(routineChallenges)
      const finaleRoutineChallenge = finaleRoutineId
        ? routineChallenges.find((c) => c.id === finaleRoutineId)
        : undefined
      const reserveLastRoutine = new Set<string>()
      let effectiveCompletedCount = action.completedCount
      let simMinutes = action.minutes
      let nextDevTime = state.devTime
      let nextDevClockPaused = state.devClockPaused
      let nextDevClockAnchoredAt = state.devClockAnchoredAt

      if (isFinaleDevDay && finaleRoutineChallenge) {
        const start =
          finaleRoutineChallenge.windowStartMinutes ??
          finaleRoutineChallenge.unlockHour * 60
        simMinutes = start
        nextDevTime = minutesToDevClockTime(start)
        nextDevClockAnchoredAt = Date.now()
        nextDevClockPaused = true
        reserveLastRoutine.add(finaleRoutineChallenge.id)
        if (effectiveCompletedCount >= routineChallenges.length) {
          effectiveCompletedCount = Math.max(0, routineChallenges.length - 1)
        }
      }

      const clockState: AppState = {
        ...state,
        devTime: nextDevTime,
        devClockAnchoredAt: nextDevClockAnchoredAt,
        devClockPaused: nextDevClockPaused,
      }
      const existing = state.dayQueues[action.dateKey]
      const nowMs = resolveAppDate(clockState).getTime()
      const wOpts = windowStateOpts(state)
      const nextIds = action.challenges
        .map(
          (c) =>
            `${c.id}:${c.windowStartMinutes}-${c.windowEndMinutes}:${c.windowKind}:${c.title}:${c.coins}:${c.description.slice(0, 48)}`,
        )
        .join('|')
      const prevIds =
        existing?.cards
          .map(
            (c) =>
              `${c.challengeId}:${c.windowStartMinutes}-${c.windowEndMinutes}:${c.windowKind}:${c.title}:${c.coins}:${c.description.slice(0, 48)}`,
          )
          .join('|') ?? ''

      let queue = existing
      if (!queue || prevIds !== nextIds) {
        if (!action.challenges.length) return state
        queue = expireOverdue(
          buildQueue(
            action.dateKey,
            action.challenges,
            simMinutes,
            existing?.cards,
            nowMs,
            wOpts,
          ),
          simMinutes,
          nowMs,
          wOpts,
        )
      } else {
        queue = expireOverdue(
          syncUnlocks(queue, simMinutes, nowMs, wOpts),
          simMinutes,
          nowMs,
          wOpts,
        )
      }

      const outcome = applyDevRoutineOutcomes(
        queue,
        effectiveCompletedCount,
        Math.random,
        reserveLastRoutine.size ? reserveLastRoutine : undefined,
      )
      // Sorteio pinta o dia; sync sem scrub mantém tarjas (completed/expired fixos no DEV).
      const cardsQueue = expireOverdue(
        syncUnlocks({ ...queue, cards: outcome.cards }, simMinutes, nowMs, wOpts),
        simMinutes,
        nowMs,
        wOpts,
      )
      const nextCoins = devWalletRoutineGreensFromQueues(
        state.dayQueues,
        state.devDayQueueSealed,
        action.dateKey,
        outcome.completedSum,
      )

      return {
        ...state,
        ...clearedFinale,
        coins: nextCoins,
        devTime: nextDevTime,
        devClockAnchoredAt: nextDevClockAnchoredAt,
        devClockPaused: nextDevClockPaused,
        dayQueues: {
          ...state.dayQueues,
          [action.dateKey]: cardsQueue,
        },
        devDayQueueSealed: sealDevDayQueue(state.devDayQueueSealed, action.dateKey),
      }
    }
    case 'SET_DEV_NEONOPHIS_GRID': {
      if (!state.devMode) return state
      const nextW = action.gridW ?? state.devNeonophisGridW
      const nextH = action.gridH ?? state.devNeonophisGridH
      const nextCell = action.cellPx ?? state.devNeonophisCellPx
      return {
        ...state,
        devNeonophisGridW: Math.min(48, Math.max(6, Math.floor(nextW) || 12)),
        devNeonophisGridH: Math.min(64, Math.max(6, Math.floor(nextH) || 20)),
        devNeonophisCellPx: Math.min(48, Math.max(6, Math.floor(nextCell) || 16)),
      }
    }
    case 'DEV_PREPARE_GAME_CARD_REPLAY': {
      if (!state.devMode) return state
      const queue = state.dayQueues[action.dateKey]
      if (!queue) return state
      const minutes = clockMinutes(state)
      const nowMs = appNowMs(state)
      const wOpts = windowStateOpts(state)
      let coinsDelta = 0
      const cards = queue.cards.map((card) => {
        if (card.challengeId !== action.challengeId || !isGameCard(card)) return card
        if (card.status === 'completed') {
          coinsDelta -= card.gameSettleNet ?? 0
        }
        const fresh: DayCard = {
          ...card,
          status: 'locked',
          photoDataUrl: undefined,
          aiMessage: undefined,
          coinsAwarded: 0,
          deadlineAt: null,
          gameSettleNet: undefined,
          gamePlayEpoch: state.devGameCardReplayEpoch,
        }
        return applyWindowState(fresh, action.dateKey, minutes, nowMs, wOpts)
      })
      return {
        ...state,
        coins: Math.max(0, state.coins + coinsDelta),
        dayQueues: {
          ...state.dayQueues,
          [action.dateKey]: { ...queue, cards: sortCardsBySchedule(cards) },
        },
      }
    }
    case 'ACK_DAY_FAIL': {
      const queue = state.dayQueues[action.dateKey]
      if (!queue?.failedAt || queue.failAck) return state
      return {
        ...state,
        dayQueues: { ...state.dayQueues, [action.dateKey]: { ...queue, failAck: true } },
      }
    }
    case 'REVEAL_STAR_CARDS': {
      return {
        ...state,
        starCardsRevealed: {
          ...state.starCardsRevealed,
          [action.dateKey]: true,
        },
      }
    }
    case 'EXIT_DEV_MODE':
      return {
        ...state,
        devMode: false,
        devForceAnyCard: false,
        dayQueues: {},
      }
    default:
      return state
  }
}

type Ctx = {
  state: AppState
  dispatch: React.Dispatch<Action>
  getDay: (date: string) => DayLog
}

const AppContext = createContext<Ctx | null>(null)

function normalizeWorkoutLoads(raw: unknown): Record<string, WorkoutLoadEntry> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Record<string, WorkoutLoadEntry> = {}
  for (const [key, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!entry || typeof entry !== 'object') continue
    const value = typeof (entry as WorkoutLoadEntry).value === 'string' ? (entry as WorkoutLoadEntry).value : ''
    const unit: LoadUnit = (entry as WorkoutLoadEntry).unit === 'placas' ? 'placas' : 'kg'
    out[key] = { value, unit }
  }
  return out
}

function migrateState(raw: Partial<AppState> & { challengeProofs?: unknown }): AppState {
  const rawQueues = raw.dayQueues ?? {}
  let migratedQueues: Record<string, DayQueue> = {}
  for (const [key, queue] of Object.entries(rawQueues)) {
    if (!queue || !Array.isArray(queue.cards)) continue
    migratedQueues[key] = {
      ...queue,
      // A colação saiu do sistema: remove as cartas dela (comida e água) de baralhos já salvos.
      cards: queue.cards.filter((c) => !/-(agua-)?colacao$/.test(c.challengeId ?? '')).map((c) => {
        const unlockMinutes = typeof c.unlockMinutes === 'number' ? c.unlockMinutes : c.unlockHour * 60
        const windowStartMinutes =
          typeof c.windowStartMinutes === 'number' ? c.windowStartMinutes : unlockMinutes
        const windowEndMinutes =
          typeof c.windowEndMinutes === 'number'
            ? c.windowEndMinutes
            : (unlockMinutes + 10) % 1440
        const windowKind = c.windowKind ?? (c.flexible ? 'interval' : 'tolerance')
        // Análise é efêmera (promise em memória). Persistido = travado → volta a active.
        const status =
          c.status === 'analyzing' && !c.pendingVerification ? ('active' as const) : c.status
        const aiMessage =
          status === 'active' && c.aiMessage === 'Analisando…' ? undefined : c.aiMessage
        const id = c.challengeId ?? ''
        const proofMode =
          c.proofMode === 'confirm' ||
          id.endsWith('-acorde') ||
          id.endsWith('-sono') ||
          id.endsWith('-check-noite') ||
          id.endsWith('-jejum-inicio') ||
          id.endsWith('-jejum-fim')
            ? ('confirm' as const)
            : ('photo' as const)
        const confirmLabel =
          c.confirmLabel ||
          (id.endsWith('-acorde')
            ? 'Acordado'
            : id.endsWith('-sono')
              ? 'Iniciar Sono'
              : id.endsWith('-check-noite')
                ? 'Confirmar rotina de amanhã'
                : id.endsWith('-jejum-inicio')
                  ? 'Iniciar Jejum'
                  : id.endsWith('-jejum-fim')
                    ? 'Finalizar Jejum'
                    : undefined)
        const isWater = c.kind === 'agua' || /-(agua|agua-)/.test(id) || id.includes('-agua')
        return {
          ...c,
          status,
          aiMessage,
          unlockMinutes: windowStartMinutes,
          windowStartMinutes,
          windowEndMinutes,
          windowKind,
          proofMode,
          confirmLabel,
          // Carta de água: sem texto longo de meta; a câmera guia o usuário.
          ...(isWater
            ? {
                description: '',
                proofHint: '',
              }
            : {}),
        }
      }),
    }
  }
  let coins = typeof raw.coins === 'number' ? raw.coins : 0
  const rawVersion =
    typeof (raw as { coinEconomyVersion?: unknown }).coinEconomyVersion === 'number'
      ? (raw as { coinEconomyVersion: number }).coinEconomyVersion
      : 1

  const scaleCoinQueues = (
    queues: Record<string, DayQueue>,
    factor: number,
    mode: 'full' | 'awarded-only',
  ) =>
    Object.fromEntries(
      Object.entries(queues).map(([key, queue]) => [
        key,
        {
          ...queue,
          cards: queue.cards.map((c) => {
            const awarded = Math.max(0, Math.floor((c.coinsAwarded || 0) * factor))
            const face = c.coins || 0
            // full: multiplica face. awarded-only: só se ainda parecer valor antigo (<10 ou não múltiplo de 10).
            const nextFace =
              mode === 'full' || face <= 0
                ? Math.max(0, Math.floor(face * factor))
                : face < 10 || face % 10 !== 0
                  ? Math.max(0, Math.floor(face * factor))
                  : face
            return { ...c, coins: nextFace, coinsAwarded: awarded }
          }),
        },
      ]),
    )

  /** Save marcado como v2 sem ter multiplicado (ex.: awarded 3 com face 30, saldo 252). */
  const looksUnscaledV2 = (queues: Record<string, DayQueue>, balance: number) => {
    if (balance > 0 && balance % 10 !== 0) return true
    for (const queue of Object.values(queues)) {
      for (const c of queue.cards) {
        const awarded = c.coinsAwarded || 0
        if (awarded <= 0) continue
        if (awarded * COIN_ECONOMY_SCALE_FROM_V1 === (c.coins || 0)) return true
        if (awarded < 10 && (c.coins || 0) >= 10) return true
      }
    }
    return false
  }

  // v1 → ×10; v2 inconsistente → repara saldo/awarded ×10; sobe para v3.
  let coinEconomyVersion = rawVersion
  if (coinEconomyVersion < 2) {
    const factor = COIN_ECONOMY_SCALE_FROM_V1
    coins = Math.max(0, Math.floor(coins * factor))
    migratedQueues = scaleCoinQueues(migratedQueues, factor, 'full')
    coinEconomyVersion = COIN_ECONOMY_VERSION
  } else if (coinEconomyVersion < COIN_ECONOMY_VERSION) {
    if (looksUnscaledV2(migratedQueues, coins)) {
      const factor = COIN_ECONOMY_SCALE_FROM_V1
      coins = Math.max(0, Math.floor(coins * factor))
      migratedQueues = scaleCoinQueues(migratedQueues, factor, 'awarded-only')
    }
    coinEconomyVersion = COIN_ECONOMY_VERSION
  }

  const devDayQueueSealed: Record<string, boolean> =
    raw.devDayQueueSealed && typeof raw.devDayQueueSealed === 'object'
      ? { ...raw.devDayQueueSealed }
      : {}
  for (const [key, queue] of Object.entries(migratedQueues)) {
    if (devDayQueueSealed[key]) continue
    const hasRoutineOutcome = queue.cards.some(
      (c) => !isGameCard(c) && (c.status === 'completed' || c.status === 'expired'),
    )
    if (hasRoutineOutcome) devDayQueueSealed[key] = true
  }

  return {
    ...initialState,
    ...raw,
    appTourSeen:
      typeof raw.appTourSeen === 'boolean' ? raw.appTourSeen : Boolean(raw.onboardingComplete),
    onboardingTest: Boolean(raw.onboardingTest),
    coins,
    coinEconomyVersion,
    routine: migrateWeeklyRoutine(raw.routine),
    restDateKeys: sanitizeRestDateKeys(raw.restDateKeys),
    dayQueues: migratedQueues,
    starCardsRevealed:
      raw.starCardsRevealed && typeof raw.starCardsRevealed === 'object'
        ? { ...raw.starCardsRevealed }
        : {},
    devDayQueueSealed,
    daily: raw.daily ?? {},
    shopping: raw.shopping ?? {},
    progressCycles: migrateProgressCycles(raw),
    workoutLoads: normalizeWorkoutLoads(raw.workoutLoads),
    profile: { ...emptyProfile, ...(raw.profile ?? {}) },
    devMode: Boolean(raw.devMode),
    devForceAnyCard: Boolean(raw.devMode) && Boolean(raw.devForceAnyCard),
    devDay: typeof raw.devDay === 'number' ? Math.min(28, Math.max(1, raw.devDay)) : 1,
    devTime:
      typeof raw.devTime === 'string' && raw.devTime
        ? normalizeClockTimeWithSeconds(raw.devTime)
        : '08:00:00',
    // Ao recarregar, parte do horário salvo e começa a correr de novo
    devClockAnchoredAt: Date.now(),
    devClockPaused: Boolean(raw.devClockPaused),
    devGameCardReplayEpoch:
      typeof raw.devGameCardReplayEpoch === 'number' ? raw.devGameCardReplayEpoch : 0,
    devNeonophisGridW:
      typeof raw.devNeonophisGridW === 'number'
        ? Math.min(48, Math.max(6, Math.floor(raw.devNeonophisGridW)))
        : 12,
    devNeonophisGridH:
      typeof raw.devNeonophisGridH === 'number'
        ? Math.min(64, Math.max(6, Math.floor(raw.devNeonophisGridH)))
        : 20,
    devNeonophisCellPx:
      typeof raw.devNeonophisCellPx === 'number'
        ? Math.min(48, Math.max(6, Math.floor(raw.devNeonophisCellPx)))
        : 16,
    pendingWeek1RestartAfterDateKey:
      typeof raw.pendingWeek1RestartAfterDateKey === 'string'
        ? raw.pendingWeek1RestartAfterDateKey
        : null,
    challengeFinalePending: null,
    challengeFinaleAwaitingCoins: false,
    prizes: sanitizePrizes(raw.prizes),
    consents:
      raw.consents && typeof raw.consents.version === 'string' ? { ...raw.consents, aiPhotos: raw.consents.aiPhotos === true } : null,
  }
}

function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return initialState
    const parsed = JSON.parse(raw) as Partial<AppState>
    // Simulação (modo teste) só vale para o administrador logado; fora disso, volta aos dados reais.
    if (parsed.devMode && !devToolsAllowed()) {
      const real = loadRealSnapshot()
      return real ? migrateState({ ...real, devMode: false }) : initialState
    }
    if (parsed.onboardingTest && !devToolsAllowed() && !isAdminSession()) {
      const real = loadRealSnapshot()
      if (real) return migrateState({ ...real, devMode: false, onboardingTest: false })
    }
    return migrateState(parsed)
  } catch {
    return initialState
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, loadState)

  useEffect(() => {
    persistState(STORAGE_KEY, state)
  }, [state])

  const getDay = (date: string) => state.daily[date] ?? emptyDay()

  return (
    <AppContext.Provider value={{ state, dispatch, getDay }}>
      <Week1RestartScheduler />
      <DevModeGuard />
      <PendingVerificationHost />
      <CloudSyncHost />
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}

export { nowMinutes }
/** Exposto para verificação automatizada (scripts/verify-meal-card-sync.mjs). */
export { initialState as __initialStateForTests, reducer as __reducerForTests }
