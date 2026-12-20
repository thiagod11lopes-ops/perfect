import type { PrizeRecord } from './prize'
import type { WeeklyRoutine } from './routine'

export type {
  DailyRoutine,
  WeeklyRoutine,
  WeekdayIndex,
  RoutineSlot,
  RoutineIntervalSlot,
  RoutinePointSlot,
  TimeInterval,
} from './routine'

export type { CycleProgress, ProgressPoseId } from './progressCycle'

export type MealKey = 'cafe' | 'almoco' | 'lanche' | 'jantar'
export type WorkoutLetter = 'A' | 'B' | 'C'
export type Sex = 'F' | 'M' | 'Outro'

export interface FoodItem {
  name: string
  amount: string
  note?: string
}

export interface MealPlan {
  key: MealKey
  time: string
  title: string
  items: FoodItem[]
  prep?: string
}

export interface WeekDiet {
  week: 1 | 2 | 3 | 4
  phase: string
  kcal: number
  meals: MealPlan[]
}

export type LoadUnit = 'kg' | 'placas'

export interface WorkoutBlock {
  id: number
  exercise: string
  sets: string
  /** Carga sugerida / registrada (número ou texto curto). */
  load?: string
  /** Unidade da carga. */
  loadUnit?: LoadUnit
  activeCardio: string
  after: string
}

export interface WorkoutLoadEntry {
  value: string
  unit: LoadUnit
}

export interface WeekWorkout {
  week: 1 | 2 | 3 | 4
  phase: string
  letter: WorkoutLetter
  days: string
  blocks: WorkoutBlock[]
}

export interface MissionTask {
  label: string
  detail: string
}

export interface WeekMission {
  week: 1 | 2 | 3 | 4
  title: string
  theme: string
  summary: string
  tasks: MissionTask[]
  validation: string
  records: number
}

export interface ShoppingItem {
  id: string
  name: string
  weeklyTotal: string
  buy: string
}

export interface WeekShopping {
  week: 1 | 2 | 3 | 4
  phase: string
  kcal: number
  costUsed: string
  costBuy: string
  items: ShoppingItem[]
}

export interface SubstitutionRow {
  original: string
  option1: string
  option2: string
}

export interface WeekSubstitutions {
  week: 1 | 2 | 3 | 4
  meals: Record<MealKey, SubstitutionRow[]>
}

export interface Profile {
  name: string
  /** Apelido público do ranking (único no sistema). */
  nickname: string
  birthDate: string
  age: string
  sex: Sex | ''
  weight: string
  height: string
  goalKg: string
  health: string
  meds: string
  allergies: string
  /** Triagem de saúde (respostas sim/não por pergunta). */
  screening?: Record<string, 'sim' | 'nao'>
  /** Marcou que tem liberação médica (obrigatório se a triagem indicar). */
  medicalClearance?: boolean
}

/** Aceite dos termos/privacidade e consentimento para enviar fotos à IA. */
export interface Consents {
  version: string
  acceptedAt: string
  aiPhotos: boolean
}

export interface DayLog {
  meals: Partial<Record<MealKey, boolean>>
  workoutDone: boolean
  waterMl: number
}

export type DayCardStatus = 'locked' | 'active' | 'completed' | 'expired' | 'analyzing'
export type DayBand = 'manha' | 'dia' | 'tarde' | 'noite'

export type CardProofMode = 'photo' | 'confirm' | 'game'

export interface DayCard {
  challengeId: string
  title: string
  description: string
  proofHint: string
  kind: string
  band: DayBand
  unlockHour: number
  /** Minutos desde 00:00 — início da janela. */
  unlockMinutes: number
  /** Início/fim da janela ativa (minutos desde 00:00). */
  windowStartMinutes: number
  windowEndMinutes: number
  /** interval = janela da rotina; tolerance = horário fixo + tolerância (30 min). */
  windowKind: 'interval' | 'tolerance'
  flexible: boolean
  /** photo = câmera; confirm = só botão (acordar / sono). */
  proofMode: CardProofMode
  /** Texto do botão quando proofMode = confirm. */
  confirmLabel?: string
  coins: number
  durationMin: number
  /** Volume de água desta carta (ml), quando kind = agua / missão água. */
  waterMl?: number
  status: DayCardStatus
  /** timestamp ms — prazo do card ativo */
  deadlineAt: number | null
  photoDataUrl?: string
  aiMessage?: string
  coinsAwarded: number
  /** DEV/replay: alinhado a AppState.devGameCardReplayEpoch ao concluir ou reiniciar. */
  gamePlayEpoch?: number
  /** Líquido da roleta (±moedas) — usado para desfazer saldo ao reiniciar a carta. */
  gameSettleNet?: number
  /** Foto enviada dentro da janela, mas o verificador estava indisponível: valida depois. */
  pendingVerification?: { capturedAt: number; since: number }
  /** Foto tirada dentro da janela: a carta não expira até este instante (tempo p/ concluir). */
  captureGraceUntil?: number
}

export interface DayQueue {
  dateKey: string
  cards: DayCard[]
  /** Perdeu todos os corações: o dia fica bloqueado e será refeito no dia seguinte. */
  failedAt?: number
  /** O jogador já viu o aviso de dia reprovado. */
  failAck?: boolean
}

export interface AppState {
  onboardingComplete: boolean
  /** Tour do mapa, cartas, abas e lista de compras já foi visto ou pulado. */
  appTourSeen: boolean
  /** Administrador está percorrendo o onboarding de teste; os dados reais ficam no snapshot. */
  onboardingTest: boolean
  acceptedRules: boolean
  startDate: string
  profile: Profile
  /** Rotina por dia da semana (seg–dom) usada para liberar as cartas. */
  routine: WeeklyRoutine
  /** Datas (YYYY-MM-DD) marcadas no check-out como dia sem treino. */
  restDateKeys: Record<string, boolean>
  /**
   * @deprecated Preferir progressCycles[].weightFinal do ciclo atual.
   * Mantido para migração de saves antigos.
   */
  weightFinal: string
  /** Histórico por ciclo de 28 dias (fotos só no aparelho; nuvem stripa). */
  progressCycles: import('./progressCycle').CycleProgress[]
  coins: number
  /**
   * Versão da economia de moedas (v2 = valores ×10).
   * Usado na migração do localStorage para não multiplicar de novo.
   */
  coinEconomyVersion: number
  /** Modo desenvolvimento: simula participante nos 28 dias. */
  devMode: boolean
  /**
   * DEV: permite virar qualquer carta e forçar concluir/perder
   * (só vale com modo teste ligado).
   */
  devForceAnyCard: boolean
  /** Dia do desafio (1–28) no modo desenvolvimento. */
  devDay: number
  /** Horário-base simulado HH:MM:SS no modo desenvolvimento (âncora). */
  devTime: string
  /** Timestamp real em que o horário-base foi fixado — o relógio corre a partir daí. */
  devClockAnchoredAt: number
  /** Se true, o relógio simulado fica congelado (pause). */
  devClockPaused: boolean
  /**
   * Incrementado ao mudar dia/hora no DEV; força replay da carta especial
   * e remonta a roleta no modal.
   */
  devGameCardReplayEpoch: number
  /** Colunas da grade Neonophis no embed PERFECT (modo dev). */
  devNeonophisGridW: number
  /** Linhas da grade Neonophis no embed PERFECT (modo dev). */
  devNeonophisGridH: number
  /** Tamanho em px de cada célula da grade Neonophis no embed (modo dev / celular). */
  devNeonophisCellPx: number
  /** baralho do dia por faixas / horário */
  dayQueues: Record<string, DayQueue>
  /** Cartas-estrela já reveladas (animação feita) por dateKey do baralho. */
  starCardsRevealed: Record<string, boolean>
  /**
   * DEV: dia do desafio já teve sorteio de rotina ou conclusão — ao avançar de dia
   * não zera esse baralho; dias só visitados ficam livres para abrir às 05:00.
   */
  devDayQueueSealed: Record<string, boolean>
  daily: Record<string, DayLog>
  shopping: Record<string, Record<string, boolean>>
  /** Carga registrada por bloco de treino (chave: week-letter-blockId). */
  workoutLoads: Record<string, WorkoutLoadEntry>
  /** dateKey do dia em que o usuário escolheu recomeçar semana 1; aplica no dia seguinte. */
  pendingWeek1RestartAfterDateKey: string | null
  /** Após tarja na última rotina do dia 28, aguarda fim da animação de moedas. */
  challengeFinalePending: { outcome: 'success' | 'fail'; message?: string } | null
  /** Prêmios conquistados ao fim de cada ciclo de 28 dias (sobrevivem ao reinício do ciclo). */
  prizes: PrizeRecord[]
  /** null = ainda não aceitou (ou o texto mudou de versão). */
  consents: Consents | null
  /** true entre FINISH da última carta e o fim da celebração de moedas. */
  challengeFinaleAwaitingCoins: boolean
}
