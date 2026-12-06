import type { WeekNum } from '../data/coinEconomy'
import {
  hasGeminiVerifyConfigured,
  verifyActivityPhoto,
  verifyDietMealPhoto,
  verifyWaterPhoto,
} from './geminiVerifyPhoto'
import { simulateChallengeAi, type AiVerdict } from './simulateChallengeAi'

export type { AiVerdict }

export const VERIFIER_UNAVAILABLE_MESSAGE =
  'Não consegui falar com o verificador agora. Sua foto foi guardada e será conferida assim que a conexão voltar.'

export type VerifyInput = {
  kind: string
  week: WeekNum
  challengeId: string
  challengeTitle: string
  photoDataUrl: string
  waterMl?: number
  description?: string
  proofHint?: string
  fileName?: string
  capturedAt?: number
}

async function runVerifier(input: VerifyInput, kind: string): Promise<AiVerdict> {
  if (kind === 'dieta') {
    return verifyDietMealPhoto({
      week: input.week,
      challengeId: input.challengeId,
      challengeTitle: input.challengeTitle,
      photoDataUrl: input.photoDataUrl,
    })
  }
  if (kind === 'agua') {
    return verifyWaterPhoto({
      challengeTitle: input.challengeTitle,
      waterMl: input.waterMl,
      photoDataUrl: input.photoDataUrl,
    })
  }
  return verifyActivityPhoto({
    challengeId: input.challengeId,
    challengeTitle: input.challengeTitle,
    description: input.description,
    proofHint: input.proofHint,
    photoDataUrl: input.photoDataUrl,
  })
}

const unavailable = (): AiVerdict => ({
  approved: false,
  confidence: 0,
  unavailable: true,
  message: VERIFIER_UNAVAILABLE_MESSAGE,
})

/**
 * Verifica a foto da carta. `unavailable: true` significa que o verificador não respondeu
 * (rede, limite, servidor) — a foto NÃO foi julgada e a carta não deve ser punida.
 */
export async function verifyChallengePhoto(input: VerifyInput): Promise<AiVerdict> {
  const looksLikeImage = input.photoDataUrl.startsWith('data:image/')
  if (!looksLikeImage || input.photoDataUrl.length < 800) {
    return {
      approved: false,
      confidence: 0.18,
      message: 'A imagem não parece válida. Envie outra foto mais nítida.',
    }
  }

  const kind = input.kind.toLowerCase()
  // Dieta, água, treino, hábitos e missões com foto passam pelo Gemini (via Worker).
  const wantsGemini = ['dieta', 'agua', 'treino', 'habito', 'missao'].includes(kind)

  if (wantsGemini) {
    if (!hasGeminiVerifyConfigured()) return unavailable()
    try {
      const verdict = await runVerifier(input, kind)
      return verdict.unavailable ? unavailable() : verdict
    } catch {
      return unavailable()
    }
  }

  // Tipos sem regra de verificação: mantém a simulação local.
  return simulateChallengeAi({
    challengeTitle: input.challengeTitle,
    photoDataUrl: input.photoDataUrl,
    fileName: input.fileName,
    capturedAt: input.capturedAt,
  })
}
