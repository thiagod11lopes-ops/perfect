import type { DailyChallenge } from './dailyChallenges'

/** Catálogo dos jogos especiais diários (roleta, desafio WV, futuros slots game-3…7). */
export type DayGameId =
  | 'slot-machine'
  | 'workout-vision'
  | 'neonophis'
  | 'memory-match'
  | 'word-search'
  | 'quiz'
  | 'scratch-card'
  | 'game-3'
  | 'game-4'
  | 'game-5'
  | 'game-6'
  | 'game-7'

export interface DayGameDef {
  id: DayGameId
  title: string
  description: string
  proofHint: string
  coins: number
  /** Caminho servido em /public (iframe no modal). */
  embedPath: string | null
  enabled: boolean
}

export const DAY_GAMES: DayGameDef[] = [
  {
    id: 'slot-machine',
    title: 'Roleta da sorte',
    description:
      'Carta especial! Aposte 30, 60 ou 90 moedas e gire 3 vezes — prêmio de 10 a 30 moedas na maioria das rodadas.',
    proofHint: 'Escolha a aposta, gire a roleta e encerre a carta ao terminar.',
    coins: 0,
    embedPath: '/games/slot-machine/index.html',
    /** Removida do ciclo diário — mantida no catálogo desligada. */
    enabled: false,
  },
  {
    id: 'workout-vision',
    title: 'Desafio do dia',
    description:
      'Carta-estrela: filme o exercício do dia no WorkoutVision e confirme as repetições. Aberta até 1h antes do sono.',
    proofHint: 'Toque em Fazer agora, filme a série e conclua quando confirmar as reps.',
    coins: 30,
    embedPath: '/games/workout-vision/index.html',
    enabled: true,
  },
  {
    id: 'neonophis',
    title: 'Missão de Habilidade',
    description:
      'Neon Ophis: colete 10 moedas (maçãs) em 1 minuto para creditar na carteira principal.',
    proofHint: 'Jogue agora, atinja a meta de moedas no tempo e a carta conclui sozinha.',
    coins: 10,
    embedPath: '/games/neonophis/index.html',
    enabled: true,
  },
  {
    id: 'memory-match',
    title: 'Memória do treino',
    description:
      'Missão de Habilidade: encontre os pares dos exercícios em 1 minuto (níveis 1–3, até 20 moedas).',
    proofHint: 'Escolha o nível, memore os exercícios e conclua antes do tempo.',
    coins: 10,
    embedPath: null,
    enabled: true,
  },
  {
    id: 'word-search',
    title: 'Caça-palavras',
    description:
      'Encontre os nomes dos exercícios na grade (3, 6 ou 9 palavras · 30, 40 ou 50 moedas).',
    proofHint: 'Vire a carta, escolha o nível e marque cada palavra arrastando no tabuleiro.',
    coins: 30,
    embedPath: null,
    enabled: true,
  },
  {
    id: 'quiz',
    title: 'Quiz',
    description: 'Assista ao movimento do exercício e escolha o nome certo entre 4 opções (+10 moedas).',
    proofHint: 'Toque na carta, veja a animação e marque o exercício correto.',
    coins: 10,
    embedPath: null,
    enabled: true,
  },
  {
    id: 'scratch-card',
    title: 'Raspadinha do treino',
    description:
      'Raspe os 9 desenhos: 3 iguais = 30 moedas, 4 = 40, 6 = 60. Entra no ciclo das cartas-estrela de jogo.',
    proofHint: 'Abra a carta, raspe todas as células e receba o prêmio dos iguais.',
    coins: 30,
    embedPath: null,
    enabled: true,
  },
  {
    id: 'game-3',
    title: 'Jogo 3',
    description: 'Em breve.',
    proofHint: 'Em breve.',
    coins: 15,
    embedPath: null,
    enabled: false,
  },
  {
    id: 'game-4',
    title: 'Jogo 4',
    description: 'Em breve.',
    proofHint: 'Em breve.',
    coins: 15,
    embedPath: null,
    enabled: false,
  },
  {
    id: 'game-5',
    title: 'Jogo 5',
    description: 'Em breve.',
    proofHint: 'Em breve.',
    coins: 15,
    embedPath: null,
    enabled: false,
  },
  {
    id: 'game-6',
    title: 'Jogo 6',
    description: 'Em breve.',
    proofHint: 'Em breve.',
    coins: 15,
    embedPath: null,
    enabled: false,
  },
  {
    id: 'game-7',
    title: 'Jogo 7',
    description: 'Em breve.',
    proofHint: 'Em breve.',
    coins: 15,
    embedPath: null,
    enabled: false,
  },
]

export function isGameCard(card: { kind?: string; challengeId?: string; proofMode?: string }) {
  return card.kind === 'jogo' || card.proofMode === 'game' || !!card.challengeId?.includes('-jogo-')
}

export function getDayGame(id: string | undefined | null): DayGameDef | null {
  if (!id) return null
  return DAY_GAMES.find((g) => g.id === id) ?? null
}

/** Hash estável a partir da data (mesmo baralho o dia inteiro). */
export function hashDateKey(dateKey: string): number {
  let h = 2166136261
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/**
 * Um jogo por dia no ciclo (além do Desafio do dia, que é estrela fixa).
 * Seg→memória, ter→quiz, qua→Neon Ophis, qui→caça-palavras, sex→raspadinha; depois reinicia.
 */
export const ENTERTAINMENT_GAME_CYCLE: DayGameId[] = [
  'memory-match',
  'quiz',
  'neonophis',
  'word-search',
  'scratch-card',
]

export function weekdayFromDateKey(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number)
  return new Date(y, m - 1, d).getDay()
}

/** Índice 0 = segunda-feira … 6 = domingo (Date.getDay(): 0=dom, 1=seg). */
export function weekdayIndexFromMonday(weekday: number): number {
  return (weekday + 6) % 7
}

export function entertainmentGameForWeekday(weekday: number): DayGameId {
  const fromMon = weekdayIndexFromMonday(weekday)
  return ENTERTAINMENT_GAME_CYCLE[fromMon % ENTERTAINMENT_GAME_CYCLE.length]!
}

/**
 * Cartas-estrela de jogo do dia:
 * - Desafio do dia (WorkoutVision) — sempre
 * - 1 jogo do ciclo (memória / quiz / Neon Ophis / caça-palavras / raspadinha)
 */
export function dailyStarGameIds(weekday: number): DayGameId[] {
  return ['workout-vision', entertainmentGameForWeekday(weekday)]
}

export function isWorkoutVisionCard(card: {
  challengeId?: string
  kind?: string
  proofMode?: string
}): boolean {
  return gameIdFromChallengeId(card.challengeId ?? '') === 'workout-vision'
}

/** Carta comum de foto a caminho da academia (rotina, não estrela). */
export function isPreGymCard(card: { challengeId?: string }): boolean {
  const id = card.challengeId ?? ''
  return id.includes('caminho-treino') || id.includes('estrela-pre-treino')
}

/** @deprecated Use isPreGymCard */
export function isPreGymStarCard(card: { challengeId?: string }): boolean {
  return isPreGymCard(card)
}

/** Missões de foto com janela (abs / aula coletiva). */
export function isMissionStarCard(card: { challengeId?: string }): boolean {
  const id = card.challengeId ?? ''
  return id.includes('estrela-abs') || id.includes('estrela-aula')
}

/** Story do Instagram marcando o coach (print da galeria). */
export function isStoryStarCard(card: { challengeId?: string }): boolean {
  return (card.challengeId ?? '').includes('estrela-story')
}

export function isScratchStarCard(card: {
  challengeId?: string
  kind?: string
  proofMode?: string
}): boolean {
  return gameIdFromChallengeId(card.challengeId ?? '') === 'scratch-card'
}

/** Estrela / “moedas extras” — inclui Desafio do dia e jogos; não inclui A caminho do treino. */
export function isStarExtraCard(card: {
  challengeId?: string
  kind?: string
  proofMode?: string
}): boolean {
  if (isPreGymCard(card)) return false
  if (isMissionStarCard(card) || isStoryStarCard(card)) return true
  return isGameCard(card)
}

/**
 * Estrelas jogáveis o dia todo (Desafio do dia + jogos + Story).
 * Missões abs/aula seguem a própria janela.
 * Prazo visual: 1h antes do sono.
 */
export function isFreePlayStarCard(card: {
  challengeId?: string
  kind?: string
  proofMode?: string
}): boolean {
  return isStarExtraCard(card) && !isMissionStarCard(card)
}

export function enabledDayGames(): DayGameDef[] {
  return DAY_GAMES.filter(
    (g) =>
      g.enabled &&
      (g.embedPath ||
        g.id === 'memory-match' ||
        g.id === 'word-search' ||
        g.id === 'quiz' ||
        g.id === 'scratch-card'),
  )
}

const PRE_GYM_COINS = 20
/** Abre sempre 1h antes do início do treino. */
const PRE_GYM_LEAD_MIN = 60

/**
 * Carta comum da rotina: foto a caminho da academia.
 * Disponível de 1h antes do treino até o fim da janela de treino.
 */
export function buildPreGymChallenge(
  week: 1 | 2 | 3 | 4,
  treinoStartMin: number,
  treinoEndMin: number,
): DailyChallenge {
  const start = (treinoStartMin - PRE_GYM_LEAD_MIN + 1440) % 1440
  const end = ((treinoEndMin % 1440) + 1440) % 1440
  const durationMin = end >= start ? end - start : 1440 - start + end
  return {
    id: `w${week}-caminho-treino`,
    week,
    band: 'dia',
    unlockHour: Math.floor(start / 60) % 24,
    unlockMinutes: start,
    windowStartMinutes: start,
    windowEndMinutes: end,
    windowKind: 'interval',
    flexible: true,
    skipRestDay: true,
    title: 'A caminho do treino',
    description:
      'Tire uma foto com roupa de academia e a garrafa de água na mão — mostre que está indo treinar.',
    proofHint: 'Selfie ou foto de corpo: roupa esportiva + garrafa de água visível na mão.',
    coins: PRE_GYM_COINS,
    durationMin,
    kind: 'habito',
    proofMode: 'photo',
  }
}

/** @deprecated Use buildPreGymChallenge */
export function buildPreGymStarChallenge(
  week: 1 | 2 | 3 | 4,
  treinoStartMin: number,
  treinoEndMin: number = treinoStartMin,
): DailyChallenge {
  return buildPreGymChallenge(week, treinoStartMin, treinoEndMin)
}

export function buildScratchStarChallenge(week: 1 | 2 | 3 | 4): DailyChallenge {
  const game = getDayGame('scratch-card')!
  return buildGameChallenge(week, game)
}

const STAR_CARD_DAY_END_MIN = 23 * 60 + 50

/** Carta-estrela: sem horário na rotina; janela interna cobre o dia inteiro. */
export function buildGameChallenge(week: 1 | 2 | 3 | 4, game: DayGameDef): DailyChallenge {
  return {
    id: `w${week}-jogo-${game.id}`,
    week,
    band: 'dia',
    unlockHour: 0,
    unlockMinutes: 0,
    windowStartMinutes: 0,
    windowEndMinutes: STAR_CARD_DAY_END_MIN,
    windowKind: 'interval',
    flexible: true,
    title: `✦ ${game.title}`,
    description: game.description,
    proofHint: game.proofHint,
    coins: game.coins,
    durationMin: STAR_CARD_DAY_END_MIN,
    kind: 'jogo',
    proofMode: 'game',
    confirmLabel: 'Concluir jogo',
  }
}

export type BuildStarOpts = {
  isRest?: boolean
  /** Início do treino (minutos do dia); obrigatório em dia de treino. */
  treinoStartMin?: number | null
  /** Fim do treino (minutos do dia); usado na carta A caminho do treino. */
  treinoEndMin?: number | null
  /** Horário de acordar (minutos do dia); usado na estrela de abdominais. */
  wakeMin?: number | null
}

const ABS_STAR_WEEKDAYS = [1, 3, 5] as const
const AULA_STAR_WEEKDAYS = [1, 4] as const
const STORY_STAR_WEEKDAYS: Record<1 | 2 | 3 | 4, readonly number[] | 'all'> = {
  1: [1, 3, 5],
  2: 'all',
  3: [1, 3, 5],
  4: [1, 4],
}
const ABS_STAR_OFFSET_MIN = 30
const ABS_STAR_DURATION_MIN = 120
const AULA_STAR_DURATION_MIN = 720
const MISSION_STAR_COINS = 100
const STORY_STAR_COINS = 40

function storyStarScheduled(week: 1 | 2 | 3 | 4, weekday: number): boolean {
  const days = STORY_STAR_WEEKDAYS[week]
  return days === 'all' || days.includes(weekday)
}

/** Semana 3: estrela de abdominais (seg/qua/sex), ~2 h a partir de acordar+30 min. */
export function buildAbsStarChallenge(week: 1 | 2 | 3 | 4, wakeMin: number): DailyChallenge {
  const start = (wakeMin + ABS_STAR_OFFSET_MIN) % 1440
  const end = (start + ABS_STAR_DURATION_MIN) % 1440
  return {
    id: `w${week}-estrela-abs`,
    week,
    band: 'manha',
    unlockHour: Math.floor(start / 60) % 24,
    unlockMinutes: start,
    windowStartMinutes: start,
    windowEndMinutes: end,
    windowKind: 'interval',
    flexible: true,
    title: '✦ Abdominais remadores',
    description: 'Faça 4 × 20 abdominais remadores e envie foto ou vídeo curto da execução.',
    proofHint: 'Foto ou vídeo curto da execução.',
    coins: MISSION_STAR_COINS,
    durationMin: ABS_STAR_DURATION_MIN,
    kind: 'missao',
    proofMode: 'photo',
  }
}

/** Semana 4: estrela de aula coletiva (seg/qui), na janela de treino. */
export function buildAulaStarChallenge(week: 1 | 2 | 3 | 4, treinoStartMin: number): DailyChallenge {
  const start = treinoStartMin % 1440
  const end = (start + AULA_STAR_DURATION_MIN) % 1440
  return {
    id: `w${week}-estrela-aula`,
    week,
    band: 'dia',
    unlockHour: Math.floor(start / 60) % 24,
    unlockMinutes: start,
    windowStartMinutes: start,
    windowEndMinutes: end,
    windowKind: 'interval',
    flexible: true,
    title: '✦ Aula coletiva',
    description: 'Participe de spinning, jump, step ou dança e envie foto na aula ou na academia.',
    proofHint: 'Foto na aula ou na academia.',
    coins: MISSION_STAR_COINS,
    durationMin: AULA_STAR_DURATION_MIN,
    kind: 'missao',
    proofMode: 'photo',
  }
}

/** Story marcando o coach: print da galeria, jogável o dia todo. */
export function buildStoryStarChallenge(week: 1 | 2 | 3 | 4): DailyChallenge {
  return {
    id: `w${week}-estrela-story`,
    week,
    band: 'dia',
    unlockHour: 0,
    unlockMinutes: 0,
    windowStartMinutes: 0,
    windowEndMinutes: STAR_CARD_DAY_END_MIN,
    windowKind: 'interval',
    flexible: true,
    title: '✦ Story do desafio',
    description:
      'Publique um Story no Instagram marcando @drcristianosantos e importe o print da tela para comprovar.',
    proofHint: 'Print do Story com @drcristianosantos visível na marcação.',
    coins: STORY_STAR_COINS,
    durationMin: STAR_CARD_DAY_END_MIN,
    kind: 'missao',
    proofMode: 'photo',
  }
}

/** Estrelas do dia: Desafio do dia + 1 jogo do ciclo + missões estrela da semana. */
export function buildDailyStarChallenges(
  week: 1 | 2 | 3 | 4,
  weekday: number,
  opts: BuildStarOpts = {},
): DailyChallenge[] {
  const entertainment = dailyStarGameIds(weekday)
    .map((id) => getDayGame(id))
    .filter((g): g is DayGameDef => g != null && g.enabled)
    .map((game) => buildGameChallenge(week, game))

  const missionStars: DailyChallenge[] = []
  if (!opts.isRest) {
    if (
      week === 3 &&
      (ABS_STAR_WEEKDAYS as readonly number[]).includes(weekday) &&
      typeof opts.wakeMin === 'number'
    ) {
      missionStars.push(buildAbsStarChallenge(week, opts.wakeMin))
    }
    if (
      week === 4 &&
      (AULA_STAR_WEEKDAYS as readonly number[]).includes(weekday) &&
      typeof opts.treinoStartMin === 'number'
    ) {
      missionStars.push(buildAulaStarChallenge(week, opts.treinoStartMin))
    }
  }
  if (storyStarScheduled(week, weekday) && (week === 2 || !opts.isRest)) {
    missionStars.push(buildStoryStarChallenge(week))
  }

  return [...entertainment, ...missionStars]
}

function isLegacyOrCurrentPreGymId(id: string) {
  return id.includes('caminho-treino') || id.includes('estrela-pre-treino')
}

/** Rotina cronometrada + cartas-estrela sempre no fim (fora da fila por horário). */
export function mergeRoutineWithStarCards(
  routineChallenges: DailyChallenge[],
  week: 1 | 2 | 3 | 4,
  weekday: number,
  opts: BuildStarOpts = {},
): DailyChallenge[] {
  const routine = routineChallenges.filter(
    (c) =>
      !isLegacyOrCurrentPreGymId(c.id) &&
      /* Desafio do dia agora é estrela (não fica na fila do treino). */
      !c.id.includes('jogo-workout-vision'),
  )
  if (
    !opts.isRest &&
    typeof opts.treinoStartMin === 'number' &&
    typeof opts.treinoEndMin === 'number'
  ) {
    routine.push(buildPreGymChallenge(week, opts.treinoStartMin, opts.treinoEndMin))
    routine.sort((a, b) => {
      if (a.windowStartMinutes !== b.windowStartMinutes) {
        return a.windowStartMinutes - b.windowStartMinutes
      }
      if (a.windowEndMinutes !== b.windowEndMinutes) {
        return a.windowEndMinutes - b.windowEndMinutes
      }
      return a.id.localeCompare(b.id)
    })
  }

  const routineIds = new Set(routine.map((c) => c.id))
  const stars = buildDailyStarChallenges(week, weekday, opts).filter(
    (c) => !routineIds.has(c.id),
  )
  return [...routine, ...stars]
}

/** @deprecated Use mergeRoutineWithStarCards */
export function injectDailyGameCard(
  challenges: DailyChallenge[],
  week: 1 | 2 | 3 | 4,
  _dateKey: string,
  weekday?: number,
): DailyChallenge[] {
  const wday = weekday ?? weekdayFromDateKey(_dateKey)
  return mergeRoutineWithStarCards(
    challenges.filter(
      (c) =>
        !/-jogo-/.test(c.id) &&
        !isLegacyOrCurrentPreGymId(c.id) &&
        !c.id.includes('estrela-abs') &&
        !c.id.includes('estrela-aula') &&
        !c.id.includes('estrela-story'),
    ),
    week,
    wday,
  )
}

export function gameIdFromChallengeId(challengeId: string): DayGameId | null {
  const m = /-jogo-(.+)$/.exec(challengeId)
  return (m?.[1] as DayGameId) ?? null
}
