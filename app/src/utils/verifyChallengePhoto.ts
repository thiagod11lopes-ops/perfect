import type { WeekNum } from '../data/coinEconomy'
import {
  hasGeminiVerifyConfigured,
  verifyDietMealPhoto,
  verifyWaterPhoto,
} from './geminiVerifyPhoto'
import { simulateChallengeAi, type AiVerdict } from './simulateChallengeAi'

export type { AiVerdict }

export async function verifyChallengePhoto(input: {
  kind: string
  week: WeekNum
  challengeId: string
  challengeTitle: string
  photoDataUrl: string
  waterMl?: number
  fileName?: string
  capturedAt?: number
}): Promise<AiVerdict> {
  const looksLikeImage = input.photoDataUrl.startsWith('data:image/')
  if (!looksLikeImage || input.photoDataUrl.length < 800) {
    return {
      approved: false,
      confidence: 0.18,
      message: 'A imagem não parece válida. Envie outra foto mais nítida.',
    }
  }

  const kind = input.kind.toLowerCase()
  const wantsGemini = kind === 'dieta' || kind === 'agua'

  if (wantsGemini) {
    if (!hasGeminiVerifyConfigured()) {
      return {
        approved: false,
        confidence: 0,
        message:
          'Verificação Gemini indisponível neste build. Configure VITE_GEMINI_PROXY_URL (Worker) ou rode em modo dev com GEMINI_API_KEY no .env.',
      }
    }

    try {
      if (kind === 'dieta') {
        return await verifyDietMealPhoto({
          week: input.week,
          challengeId: input.challengeId,
          challengeTitle: input.challengeTitle,
          photoDataUrl: input.photoDataUrl,
        })
      }
      return await verifyWaterPhoto({
        challengeTitle: input.challengeTitle,
        waterMl: input.waterMl,
        photoDataUrl: input.photoDataUrl,
      })
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'erro desconhecido'
      return {
        approved: false,
        confidence: 0.1,
        message: `Falha na verificação Gemini: ${detail}`,
      }
    }
  }

  // Treino / hábito / demais: mantém simulação local até haver regras específicas.
  return simulateChallengeAi({
    challengeTitle: input.challengeTitle,
    photoDataUrl: input.photoDataUrl,
    fileName: input.fileName,
    capturedAt: input.capturedAt,
  })
}
