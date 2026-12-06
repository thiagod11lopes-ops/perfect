import { useEffect, useRef } from 'react'
import { weekFromChallengeId } from '../data/coinEconomy'
import { useApp } from '../store/AppContext'
import { dataUrlToThumbnail } from '../utils/imageResize'
import {
  loadPendingPhoto,
  pendingPhotoAgeMs,
  pendingPhotoKey,
  removePendingPhoto,
} from '../utils/pendingPhotos'
import { verifyChallengePhoto } from '../utils/verifyChallengePhoto'

const RETRY_MS = 30_000
/** Depois disso sem resposta do verificador, a carta volta ao fluxo normal (e expira se a janela passou). */
const GIVE_UP_MS = 24 * 60 * 60 * 1000

/**
 * Reenvia, em segundo plano, as fotos que ficaram pendentes porque o verificador
 * estava fora do ar. Aprovada → conclui a carta; recusa real → volta a ativa.
 */
export function PendingVerificationHost() {
  const { state, dispatch } = useApp()
  const stateRef = useRef(state)
  stateRef.current = state
  const busyRef = useRef(false)
  const bootRef = useRef(true)

  const hasPending = Object.values(state.dayQueues).some((q) =>
    q.cards.some((c) => c.pendingVerification),
  )

  useEffect(() => {
    const atBoot = bootRef.current
    bootRef.current = false
    if (!hasPending) return

    const run = async () => {
      if (busyRef.current) return
      busyRef.current = true
      try {
        const pending: { dateKey: string; card: (typeof state.dayQueues)[string]['cards'][number] }[] = []
        for (const [dateKey, queue] of Object.entries(stateRef.current.dayQueues)) {
          for (const card of queue.cards) {
            if (card.pendingVerification && card.status === 'analyzing') pending.push({ dateKey, card })
          }
        }
        for (const { dateKey, card } of pending) {
          const key = pendingPhotoKey(dateKey, card.challengeId)
          const photo = loadPendingPhoto(key)
          if (!photo) {
            dispatch({
              type: 'FINISH_CARD_REJECT',
              dateKey,
              challengeId: card.challengeId,
              aiMessage: 'A foto guardada não está mais disponível. Envie outra, se ainda estiver no prazo.',
            })
            continue
          }
          const age = pendingPhotoAgeMs(key)
          const verdict = await verifyChallengePhoto({
            kind: card.kind,
            week: weekFromChallengeId(card.challengeId, 1) ?? 1,
            challengeId: card.challengeId,
            challengeTitle: card.title,
            photoDataUrl: photo,
            waterMl: card.waterMl,
            description: card.description,
            proofHint: card.proofHint,
            fileName: `foto-${card.pendingVerification?.capturedAt ?? Date.now()}.jpg`,
            capturedAt: card.pendingVerification?.capturedAt,
          })
          if (verdict.unavailable) {
            if (age != null && age > GIVE_UP_MS) {
              removePendingPhoto(key)
              dispatch({
                type: 'FINISH_CARD_REJECT',
                dateKey,
                challengeId: card.challengeId,
                aiMessage: 'Não foi possível verificar a foto a tempo.',
              })
            }
            continue
          }
          removePendingPhoto(key)
          if (verdict.approved) {
            const thumbnail = await dataUrlToThumbnail(photo).catch(() => '')
            dispatch({
              type: 'FINISH_CARD_SUCCESS',
              dateKey,
              challengeId: card.challengeId,
              photoDataUrl: thumbnail,
              aiMessage: `${verdict.message} · Verificado depois.`,
            })
          } else {
            dispatch({
              type: 'FINISH_CARD_REJECT',
              dateKey,
              challengeId: card.challengeId,
              aiMessage: verdict.message,
            })
          }
        }
      } finally {
        busyRef.current = false
      }
    }

    // Ao abrir o app tenta na hora; depois de uma falha nova, espera o próximo ciclo.
    if (atBoot) void run()
    const id = window.setInterval(() => void run(), RETRY_MS)
    const onWake = () => {
      if (document.visibilityState !== 'hidden') void run()
    }
    window.addEventListener('online', onWake)
    document.addEventListener('visibilitychange', onWake)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('online', onWake)
      document.removeEventListener('visibilitychange', onWake)
    }
  }, [hasPending, dispatch])

  return null
}
