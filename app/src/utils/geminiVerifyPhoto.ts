import { getEffectiveDiet } from '../data/adminContent'
import { mealKeyFromChallengeId } from '../data/dailyChallenges'
import type { WeekNum } from '../data/coinEconomy'
import type { FoodItem, MealKey } from '../data/types'
import { apiBase } from './apiConfig'
import { getAuthToken } from './cloud'
import type { AiVerdict } from './simulateChallengeAi'

type VerifyMode = 'dieta' | 'agua' | 'atividade'

export type ActivityKind =
  | 'treino'
  | 'movimento'
  | 'descanso'
  | 'checkout'
  | 'abdominais'
  | 'aula'
  | 'habito'

/** Tipo de comprovação (treino/hábitos com foto) a partir do id da carta. */
export function activityKindFromChallengeId(challengeId: string): ActivityKind {
  if (challengeId.endsWith('-treino')) return 'treino'
  if (challengeId.endsWith('-movimento')) return 'movimento'
  if (challengeId.endsWith('-descanso')) return 'descanso'
  if (challengeId.endsWith('-check-noite')) return 'checkout'
  if (challengeId.endsWith('-abs')) return 'abdominais'
  if (challengeId.endsWith('-aula')) return 'aula'
  return 'habito'
}

function proxyBaseUrl(): string {
  const raw = (import.meta.env.VITE_GEMINI_PROXY_URL as string | undefined)?.trim() || ''
  return raw.replace(/\/$/, '')
}

/** Dev usa middleware Vite; produção (Pages/APK/PWA/iOS) usa o Worker via VITE_GEMINI_PROXY_URL. */
/** Logado na conta: a verificação passa pela API (limite diário por usuário). */
function shouldUseAccountVerify(): boolean {
  return apiBase().length > 0 && getAuthToken() != null
}

export function hasGeminiVerifyConfigured(): boolean {
  if (shouldUseAccountVerify()) return true
  if (import.meta.env.DEV) return true
  return proxyBaseUrl().length > 0
}

function verifyEndpoint(): string {
  if (shouldUseAccountVerify()) return `${apiBase()}/api/verify-photo`
  const base = proxyBaseUrl()
  if (base) return `${base}/api/verify-photo`
  return '/api/verify-photo'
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
    res = await fetch(verifyEndpoint(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(shouldUseAccountVerify() ? { Authorization: `Bearer ${getAuthToken()}` } : {}),
      },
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
