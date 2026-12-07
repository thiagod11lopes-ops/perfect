/**
 * Triagem de saúde antes de começar. Rascunho baseado em questionários de prontidão para
 * atividade física (PAR-Q) — as perguntas e regras devem ser revisadas pelo coach/médico
 * responsável antes da publicação.
 *
 *  - `block`: o desafio não é indicado (dieta restritiva / treino) — impede a inscrição.
 *  - `clearance`: exige liberação médica antes de começar.
 */
export type ScreeningSeverity = 'block' | 'clearance'

export type ScreeningQuestion = {
  id: string
  text: string
  severity: ScreeningSeverity
  /** Não se aplica a quem informou sexo masculino: some da tela e não entra na triagem. */
  hideForMale?: boolean
}

export const MIN_AGE_YEARS = 18

export const SCREENING_QUESTIONS: ScreeningQuestion[] = [
  { id: 'pregnant', text: 'Você está grávida, tentando engravidar ou amamentando?', severity: 'block', hideForMale: true },
  {
    id: 'eating-disorder',
    text: 'Você tem ou já teve diagnóstico de transtorno alimentar (anorexia, bulimia, compulsão alimentar)?',
    severity: 'block',
  },
  {
    id: 'heart',
    text: 'Algum médico já disse que você tem problema de coração ou pressão alta?',
    severity: 'clearance',
  },
  {
    id: 'chest-pain',
    text: 'Você sente dor no peito, tontura ou falta de ar ao se exercitar ou em repouso?',
    severity: 'clearance',
  },
  {
    id: 'diabetes',
    text: 'Você tem diabetes ou usa insulina / medicamentos para baixar o açúcar no sangue?',
    severity: 'clearance',
  },
  {
    id: 'kidney-liver',
    text: 'Você tem doença nos rins ou no fígado?',
    severity: 'clearance',
  },
  {
    id: 'injury',
    text: 'Você tem lesão, cirurgia recente ou dor articular que limite exercícios?',
    severity: 'clearance',
  },
]

export type ScreeningAnswers = Record<string, 'sim' | 'nao'>

export type ScreeningOutcome = 'incomplete' | 'ok' | 'clearance' | 'blocked'

/** Perguntas que valem para o sexo informado (masculino não vê a pergunta de gravidez). */
export function screeningQuestionsFor(sex: string | undefined): ScreeningQuestion[] {
  return SCREENING_QUESTIONS.filter((q) => !(q.hideForMale && sex === 'M'))
}

export function screeningOutcome(answers: ScreeningAnswers | undefined, sex?: string): ScreeningOutcome {
  const a = answers ?? {}
  const questions = screeningQuestionsFor(sex)
  if (questions.some((q) => a[q.id] !== 'sim' && a[q.id] !== 'nao')) return 'incomplete'
  if (questions.some((q) => q.severity === 'block' && a[q.id] === 'sim')) return 'blocked'
  if (questions.some((q) => q.severity === 'clearance' && a[q.id] === 'sim')) return 'clearance'
  return 'ok'
}

export const SCREENING_BLOCKED_MESSAGE =
  'Pelo que você informou, este desafio (dieta com restrição calórica e treinos) não é indicado para você agora. ' +
  'Converse com seu médico ou nutricionista para um acompanhamento individual — sua saúde vem primeiro.'

export const SCREENING_CLEARANCE_MESSAGE =
  'Antes de começar, procure seu médico e obtenha liberação para dieta e exercícios. ' +
  'Só avance se você já tiver essa liberação.'
