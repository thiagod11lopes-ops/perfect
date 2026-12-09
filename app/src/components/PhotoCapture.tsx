import { useCallback, useEffect, useRef, useState } from 'react'
import { fileToResizedDataUrl, videoFrameToResizedDataUrl } from '../utils/imageResize'
import type { PhotoScene } from '../utils/photoScene'

const sceneCopy: Record<PhotoScene, { label: string; hint: string; note?: string }> = {
  meal: { label: 'Foto da refeição', hint: 'Enquadre o prato completo, com boa luz.' },
  workout: { label: 'Foto do treino', hint: 'Mostre você treinando ou o equipamento usado.' },
  water: {
    label: 'Foto da água',
    hint: 'Fotografe de cima, com a garrafa aberta, mostrando a água por dentro.',
    // Confere água real, não mede ml; foto só ao vivo (sem galeria).
    note: 'Confere se a foto é real e mostra água. Não mede ml. Tirada na hora, sem galeria.',
  },
  pre_gym: {
    label: 'Foto a caminho',
    hint: 'Roupa de academia e a garrafa de água na mão — mostre que está indo treinar.',
  },
  story: {
    label: 'Print do Story',
    hint: 'Importe o print do Instagram Stories com @drcristianosantos marcado.',
    note: 'Use um print da galeria. A IA confere se a marcação @drcristianosantos aparece.',
  },
  habit: { label: 'Foto do check-in', hint: 'Tire uma foto que comprove a missão.' },
}

/** Aviso fixo nas demais cartas: a prova é só a câmera ao vivo, nunca a galeria. */
const LIVE_ONLY_NOTE = 'Foto na hora, com a câmera do aparelho — sem galeria.'

export type PhotoVerifyStatus = 'idle' | 'scanning' | 'approved' | 'rejected' | 'held'

function cameraErrorMessage(err: unknown): string {
  const name = err instanceof DOMException || err instanceof Error ? err.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'A câmera está bloqueada. Libere o acesso à câmera nas configurações do navegador ou do app e tente de novo. Sem a câmera não dá para concluir a carta.'
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'Não encontrei uma câmera neste aparelho. Sem a câmera não dá para concluir a carta.'
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return 'Não consegui abrir a câmera: outro app pode estar usando. Feche-o e tente de novo.'
  }
  return 'Não consegui abrir a câmera. Tente de novo.'
}

export function PhotoCapture({
  scene,
  disabled = false,
  preview,
  verifyStatus = 'idle',
  /** Modo administrador: permite importar arquivo (água/alimentação) além da câmera. */
  allowGalleryImport = false,
  onCapture,
  onRetake,
}: {
  scene: PhotoScene
  disabled?: boolean
  preview: string | null
  /** Animação de conferência em cima da foto (após o clique em Tirar foto). */
  verifyStatus?: PhotoVerifyStatus
  allowGalleryImport?: boolean
  onCapture: (dataUrl: string, capturedAt: number) => void
  onRetake: () => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const mountedRef = useRef(true)
  const [state, setState] = useState<'off' | 'starting' | 'live'>('off')
  const [ready, setReady] = useState(false)
  const [camError, setCamError] = useState('')
  const copy = sceneCopy[scene]
  const scanning = verifyStatus === 'scanning'
  const approved = verifyStatus === 'approved'
  const rejected = verifyStatus === 'rejected'
  const held = verifyStatus === 'held'
  const blocked = disabled || scanning
  const canImport =
    scene === 'story' || (allowGalleryImport && (scene === 'water' || scene === 'meal'))
  const importPreferred = scene === 'story'

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      stopStream()
    }
  }, [stopStream])

  // Liga o fluxo da câmera no <video> assim que ele existe.
  useEffect(() => {
    if (state !== 'live') return
    const video = videoRef.current
    const stream = streamRef.current
    if (!video || !stream) return
    video.srcObject = stream
    void video.play().catch(() => undefined)
  }, [state])

  const openCamera = async () => {
    if (blocked || state !== 'off') return
    setCamError('')
    const media = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined
    if (!media?.getUserMedia) {
      setCamError(
        'Este navegador não permite usar a câmera ao vivo (precisa de conexão segura). Abra o app no Chrome ou Safari atualizado, ou use o aplicativo instalado.',
      )
      return
    }
    setState('starting')
    try {
      const stream = await media.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      })
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      stream.getVideoTracks().forEach((track) =>
        track.addEventListener('ended', () => {
          if (streamRef.current !== stream) return
          stopStream()
          setReady(false)
          setState('off')
          setCamError('A câmera foi desligada. Toque em "Abrir câmera" para continuar.')
        }),
      )
      streamRef.current = stream
      setReady(false)
      setState('live')
    } catch (err) {
      if (!mountedRef.current) return
      setState('off')
      setCamError(cameraErrorMessage(err))
    }
  }

  const closeCamera = () => {
    stopStream()
    setReady(false)
    setState('off')
  }

  const takePhoto = () => {
    const video = videoRef.current
    if (!video || !ready || blocked) return
    try {
      const dataUrl = videoFrameToResizedDataUrl(video)
      stopStream()
      setReady(false)
      setState('off')
      onCapture(dataUrl, Date.now())
    } catch (err) {
      setCamError(err instanceof Error ? err.message : 'Não consegui tirar a foto. Tente de novo.')
    }
  }

  const captureTestPhoto = async () => {
    if (!import.meta.env.DEV || blocked) return
    const { renderSimPhoto } = await import('../dev/simPhoto')
    const stamp = new Date().toLocaleTimeString('pt-BR')
    const dataUrl = renderSimPhoto(scene, stamp)
    if (dataUrl) onCapture(dataUrl, Date.now())
  }

  const importFromFile = async (file: File | undefined) => {
    if (!canImport || blocked || !file) return
    setCamError('')
    try {
      stopStream()
      setReady(false)
      setState('off')
      const dataUrl = await fileToResizedDataUrl(file)
      if (!mountedRef.current) return
      onCapture(dataUrl, Date.now())
    } catch (err) {
      if (!mountedRef.current) return
      setCamError(err instanceof Error ? err.message : 'Não consegui abrir essa imagem.')
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const cameraOn = state !== 'off' && !preview

  return (
    <div
      className={`photo-capture${blocked ? ' is-disabled' : ''}`}
      data-camera-state={state}
      data-admin-import={canImport ? '1' : '0'}
    >
      <div className="photo-capture-top">
        <span className="photo-capture-badge">{copy.label}</span>
      </div>

      <div
        className={`photo-capture-viewfinder${scanning ? ' is-scanning' : ''}${approved ? ' is-approved' : ''}${rejected ? ' is-rejected' : ''}${held ? ' is-held' : ''}`}
        aria-label={copy.hint}
        data-verify-status={verifyStatus}
      >
        {preview ? (
          <img className="photo-capture-shot" src={preview} alt="Foto tirada" />
        ) : cameraOn ? (
          <video
            ref={videoRef}
            className="photo-capture-video"
            autoPlay
            playsInline
            muted
            aria-label="Câmera ao vivo"
            onPlaying={() => setReady(true)}
            onLoadedData={() => setReady(true)}
          />
        ) : (
          <div className="photo-capture-empty">
            <span className="photo-capture-icon" aria-hidden>
              📷
            </span>
            <p>{copy.hint}</p>
          </div>
        )}
        <div className="photo-capture-frame" aria-hidden />
        {preview && scanning ? (
          <div className="photo-verify-overlay" data-photo-verify="scanning" aria-live="polite">
            <div className="photo-verify-grid" aria-hidden />
            <div className="photo-verify-beam" aria-hidden />
            <div className="photo-verify-ring" aria-hidden />
            <div className="photo-verify-corners" aria-hidden>
              <span />
              <span />
              <span />
              <span />
            </div>
            <p className="photo-verify-label">
              <span className="photo-verify-pulse" aria-hidden />
              Conferindo imagem…
            </p>
          </div>
        ) : null}
        {preview && approved ? (
          <div className="photo-verify-overlay is-ok" data-photo-verify="approved" aria-live="polite">
            <div className="photo-verify-stamp" aria-hidden>
              ✓
            </div>
            <p className="photo-verify-label is-ok">Imagem aprovada</p>
          </div>
        ) : null}
        {preview && rejected ? (
          <div className="photo-verify-overlay is-bad" data-photo-verify="rejected" aria-live="polite">
            <div className="photo-verify-stamp is-bad" aria-hidden>
              ✕
            </div>
            <p className="photo-verify-label is-bad">Não aprovada</p>
          </div>
        ) : null}
        {preview && held ? (
          <div className="photo-verify-overlay is-held" data-photo-verify="held" aria-live="polite">
            <div className="photo-verify-stamp is-held" aria-hidden>
              …
            </div>
            <p className="photo-verify-label is-held">Foto guardada · conferência depois</p>
          </div>
        ) : null}
      </div>

      {copy.note ? (
        <p className="photo-capture-note photo-capture-note-strong" data-photo-note={scene} role="note">
          {copy.note}
        </p>
      ) : (
        <p className="photo-capture-note" data-photo-note="live-only">
          {LIVE_ONLY_NOTE}
        </p>
      )}
      {canImport && !importPreferred ? (
        <p className="photo-capture-note" data-photo-note="admin-import" role="note">
          Modo administrador: você também pode importar uma imagem para testar.
        </p>
      ) : null}

      {camError ? (
        <p className="form-error" role="alert" data-camera-error>
          {camError}
        </p>
      ) : null}

      {canImport ? (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="sr-only"
          data-admin-file-input
          tabIndex={-1}
          onChange={(e) => void importFromFile(e.target.files?.[0])}
        />
      ) : null}

      <div className="photo-capture-controls">
        {preview ? (
          <button type="button" className="btn btn-ghost btn-block" disabled={blocked} onClick={onRetake}>
            Tirar outra
          </button>
        ) : state === 'live' ? (
          <>
            <button
              type="button"
              className="btn btn-primary btn-block"
              disabled={blocked || !ready}
              onClick={takePhoto}
            >
              {ready ? 'Tirar foto' : 'Preparando câmera…'}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={blocked} onClick={closeCamera}>
              Fechar câmera
            </button>
          </>
        ) : state === 'starting' ? (
          <button type="button" className="btn btn-primary btn-block" disabled>
            Abrindo câmera…
          </button>
        ) : importPreferred ? (
          <button
            type="button"
            className="btn btn-primary btn-block"
            disabled={blocked}
            data-story-import-btn
            onClick={() => fileInputRef.current?.click()}
          >
            Importar print do Story
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary btn-block"
            disabled={blocked}
            onClick={() => void openCamera()}
          >
            Abrir câmera
          </button>
        )}
        {canImport && !importPreferred && !preview && state === 'off' ? (
          <button
            type="button"
            className="btn btn-ghost btn-block"
            disabled={blocked}
            data-admin-import-btn
            onClick={() => fileInputRef.current?.click()}
          >
            Importar imagem
          </button>
        ) : null}
        {importPreferred && !preview && state === 'off' ? (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={blocked}
            onClick={() => void openCamera()}
          >
            Usar câmera (opcional)
          </button>
        ) : null}
        {import.meta.env.DEV && !preview && state === 'off' ? (
          <button type="button" className="btn btn-ghost btn-sm" disabled={blocked} onClick={() => void captureTestPhoto()}>
            Foto de teste (somente dev)
          </button>
        ) : null}
      </div>
    </div>
  )
}
