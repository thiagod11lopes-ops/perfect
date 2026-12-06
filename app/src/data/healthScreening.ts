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
}

export const MIN_AGE_YEARS = 18

export const SCREENING_QUESTIONS: ScreeningQuestion[] = [
  { id: 'pregnant', text: 'Você está grávida, tentando engravidar ou amamentando?', severity: 'block' },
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

export function screeningOutcome(answers: ScreeningAnswers | undefined): ScreeningOutcome {
  const a = answers ?? {}
  if (SCREENING_QUESTIONS.some((q) => a[q.id] !== 'sim' && a[q.id] !== 'nao')) return 'incomplete'
  if (SCREENING_QUESTIONS.some((q) => q.severity === 'block' && a[q.id] === 'sim')) return 'blocked'
  if (SCREENING_QUESTIONS.some((q) => q.severity === 'clearance' && a[q.id] === 'sim')) return 'clearance'
  return 'ok'
}

export const SCREENING_BLOCKED_MESSAGE =
  'Pelo que você informou, este desafio (dieta com restrição calórica e treinos) não é indicado para você agora. ' +
  'Converse com seu médico ou nutricionista para um acompanhamento individual — sua saúde vem primeiro.'

export const SCREENING_CLEARANCE_MESSAGE =
  'Antes de começar, procure seu médico e obtenha liberação para dieta e exercícios. ' +
  'Só avance se você já tiver essa liberação.'
