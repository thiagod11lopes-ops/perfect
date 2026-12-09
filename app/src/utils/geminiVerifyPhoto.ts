import { getEffectiveDiet } from '../data/adminContent'
import { mealKeyFromChallengeId } from '../data/dailyChallenges'
import type { WeekNum } from '../data/coinEconomy'
import type { FoodItem, MealKey } from '../data/types'
import { apiBase } from './apiConfig'
import { getApiToken } from './cloud'
import type { AiVerdict } from './simulateChallengeAi'

type VerifyMode = 'dieta' | 'agua' | 'atividade'

export type ActivityKind =
  | 'treino'
  | 'abdominais'
  | 'aula'
  | 'pre_gym'
  | 'story'
  | 'habito'

/** Tipo de comprovação (treino/hábitos com foto) a partir do id da carta. */
export function activityKindFromChallengeId(challengeId: string): ActivityKind {
  if (
    challengeId.includes('caminho-treino') ||
    challengeId.includes('estrela-pre-treino')
  ) {
    return 'pre_gym'
  }
  if (challengeId.includes('estrela-story') || challengeId.endsWith('-story')) return 'story'
  if (challengeId.endsWith('-treino')) return 'treino'
  if (challengeId.endsWith('-abs')) return 'abdominais'
  if (challengeId.endsWith('-aula')) return 'aula'
  return 'habito'
}

/**
 * Com Firebase configurado, a verificação passa pela Cloud Function (limite diário por usuário,
 * conta ou sessão anônima). Sem Firebase, só o servidor de desenvolvimento (Vite) verifica.
 */
function shouldUseAccountVerify(): boolean {
  return apiBase().length > 0
}

export function hasGeminiVerifyConfigured(): boolean {
  return shouldUseAccountVerify() || import.meta.env.DEV
}

function verifyEndpoint(): string {
  return shouldUseAccountVerify() ? `${apiBase()}/verify-photo` : '/api/verify-photo'
}

export function getExpectedMealItems(
  week: WeekNum,
  challengeId: string,
): { mealKey: MealKey; title: string; items: FoodItem[] } | null {
  const mealKey = mealKeyFromChallengeId(challengeId)
  if (!mealKey) return null
  const diet = getEffectiveDiet(week)
  const meal = diet.meals.find((m) => m.key === mealKey)
  if (!meal) return null
  return { mealKey, title: meal.title, items: meal.items }
}

/** O verificador não respondeu (rede, limite de uso, servidor): não é rejeição da foto. */
export class VerifyUnavailableError extends Error {
  constructor(detail: string) {
    super(detail)
    this.name = 'VerifyUnavailableError'
  }
}

const UNAVAILABLE_MESSAGE = /^(Falha na verificação Gemini|Servidor sem GEMINI)/

/** Tempo máximo esperando o verificador; depois disso a foto fica pendente (não trava o app). */
export const VERIFY_TIMEOUT_MS = 20_000

async function postVerify(body: Record<string, unknown>): Promise<AiVerdict> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), VERIFY_TIMEOUT_MS)
  let res: Response
  try {
    let authorization: Record<string, string> = {}
    if (shouldUseAccountVerify()) {
      const token = await getApiToken()
      if (!token) throw new Error('sem sessão')
      authorization = { Authorization: `Bearer ${token}` }
    }
    res = await fetch(verifyEndpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authorization },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
  } catch (err) {
    throw new VerifyUnavailableError(
      controller.signal.aborted ? 'tempo esgotado' : err instanceof Error ? err.message : 'rede',
    )
  } finally {
    clearTimeout(timer)
  }
  if (res.status === 429 || res.status >= 500) {
    throw new VerifyUnavailableError(`HTTP ${res.status}`)
  }
  const data = (await res.json().catch(() => null)) as AiVerdict | null
  if (!data || typeof data.approved !== 'boolean') {
    throw new VerifyUnavailableError(`resposta inválida (HTTP ${res.status})`)
  }
  const unavailable = Boolean(data.unavailable) || UNAVAILABLE_MESSAGE.test(data.message || '')
  return {
    approved: data.approved,
    confidence: Number(data.confidence) || 0,
    message: data.message || (data.approved ? 'Evidência aceita.' : 'Evidência rejeitada.'),
    ...(unavailable ? { unavailable: true } : {}),
  }
}

export async function verifyDietMealPhoto(input: {
  week: WeekNum
  challengeId: string
  challengeTitle: string
  photoDataUrl: string
}): Promise<AiVerdict> {
  const meal = getExpectedMealItems(input.week, input.challengeId)
  if (!meal) {
    return {
      approved: false,
      confidence: 0.2,
      message: 'Não achei o cardápio desta refeição para comparar.',
    }
  }

  return postVerify({
    mode: 'dieta' satisfies VerifyMode,
    photoDataUrl: input.photoDataUrl,
    challengeTitle: input.challengeTitle,
    mealTitle: meal.title,
    expectedItems: meal.items.map((i) => ({ name: i.name, amount: i.amount })),
  })
}

export async function verifyWaterPhoto(input: {
  challengeTitle: string
  waterMl?: number
  photoDataUrl: string
}): Promise<AiVerdict> {
  return postVerify({
    mode: 'agua' satisfies VerifyMode,
    photoDataUrl: input.photoDataUrl,
    challengeTitle: input.challengeTitle,
    waterMl: input.waterMl,
  })
}

export async function verifyActivityPhoto(input: {
  challengeId: string
  challengeTitle: string
  description?: string
  proofHint?: string
  photoDataUrl: string
}): Promise<AiVerdict> {
  return postVerify({
    mode: 'atividade' satisfies VerifyMode,
    activity: activityKindFromChallengeId(input.challengeId),
    photoDataUrl: input.photoDataUrl,
    challengeTitle: input.challengeTitle,
    description: input.description,
    proofHint: input.proofHint,
  })
}
