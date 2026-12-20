import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { fileToResizedDataUrl, videoFrameToResizedDataUrl } from '../utils/imageResize'
import type { PhotoScene } from '../utils/photoScene'

const sceneCopy: Record<PhotoScene, { note?: string }> = {
  meal: {},
  workout: {},
  water: {
    note: 'Confere se a foto é real e mostra água. Não mede ml. Tirada na hora, sem galeria.',
  },
  pre_gym: {},
  story: {
    note: 'Use um print da galeria. A IA confere se a marcação @drcristianosantos aparece.',
  },
  habit: {},
}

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

function cameraOverlayHost(): HTMLElement {
  return document.querySelector<HTMLElement>('.phone-app') ?? document.body
}

export function PhotoCapture({
  scene,
  disabled = false,
  preview,
  verifyStatus = 'idle',
  verifyMessage = '',
  allowGalleryImport = false,
  onCapture,
  onRetake: _onRetake,
  onDismiss,
  onResultAck,
}: {
  scene: PhotoScene
  disabled?: boolean
  preview: string | null
  verifyStatus?: PhotoVerifyStatus
  verifyMessage?: string
  allowGalleryImport?: boolean
  onCapture: (dataUrl: string, capturedAt: number) => void
  onRetake: () => void
  /** Fecha a carta (verso) se a conferência já começou. */
  onDismiss?: () => void
  /** Confirma o resultado na câmera e volta ao verso. */
  onResultAck?: () => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const mountedRef = useRef(true)
  const openGenRef = useRef(0)
  const [state, setState] = useState<'off' | 'starting' | 'live'>('off')
  const [ready, setReady] = useState(false)
  const [camError, setCamError] = useState('')
  const [frozenShot, setFrozenShot] = useState<string | null>(null)
  const [okPressed, setOkPressed] = useState(false)
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')
  const facingRef = useRef<'environment' | 'user'>('environment')
  const copy = sceneCopy[scene]
  const scanning = verifyStatus === 'scanning'
  const approved = verifyStatus === 'approved'
  const rejected = verifyStatus === 'rejected'
  const held = verifyStatus === 'held'
  const blocked = disabled || scanning
  const importPreferred = scene === 'story'
  const canDevImport =
    allowGalleryImport &&
    (scene === 'water' || scene === 'meal' || scene === 'workout' || scene === 'pre_gym')
  const canImport = importPreferred || canDevImport
  const shot = frozenShot || preview
  const decided = approved || rejected || held
  const verifying = Boolean(shot) && (scanning || decided)
  const overlayOpen = state === 'starting' || state === 'live' || verifying

  useEffect(() => {
    if (!preview && verifyStatus === 'idle') {
      setFrozenShot(null)
      setOkPressed(false)
    }
  }, [preview, verifyStatus])

  useEffect(() => {
    if (!decided) setOkPressed(false)
  }, [decided])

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

  useEffect(() => {
    if (state !== 'live') return
    const video = videoRef.current
    const stream = streamRef.current
    if (!video || !stream) return
    video.srcObject = stream
    void video.play().catch(() => undefined)
  }, [state])

  const startStream = async (nextFacing: 'environment' | 'user', allowFallback: boolean) => {
    const media = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined
    if (!media?.getUserMedia) {
      setCamError(
        'Este navegador não permite usar a câmera ao vivo (precisa de conexão segura). Abra o app no Chrome ou Safari atualizado, ou use o aplicativo instalado.',
      )
      setState('off')
      return false
    }
    const gen = ++openGenRef.current
    stopStream()
    setReady(false)
    setState('starting')
    const video = {
      facingMode: allowFallback ? { ideal: nextFacing } : { exact: nextFacing },
      width: { ideal: 1280 },
      height: { ideal: 960 },
    }
    try {
      const stream = await media.getUserMedia({ video, audio: false })
      if (!mountedRef.current || gen !== openGenRef.current) {
        stream.getTracks().forEach((t) => t.stop())
        return false
      }
      const reported = stream.getVideoTracks()[0]?.getSettings().facingMode
      if (reported && reported !== nextFacing) {
        stream.getTracks().forEach((t) => t.stop())
        if (!allowFallback) return startStream(nextFacing, true)
        setState('off')
        setCamError('Não encontrei essa câmera neste aparelho.')
        return false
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
      facingRef.current = nextFacing
      setFacing(nextFacing)
      setState('live')
      return true
    } catch (err) {
      if (!mountedRef.current || gen !== openGenRef.current) return false
      if (!allowFallback) return startStream(nextFacing, true)
      setState('off')
      setCamError(cameraErrorMessage(err))
      return false
    }
  }

  const openCamera = async () => {
    if (blocked || state !== 'off') return
    setCamError('')
    facingRef.current = 'environment'
    setFacing('environment')
    await startStream('environment', true)
  }

  const flipCamera = async () => {
    if (blocked || shot || (state !== 'live' && state !== 'starting')) return
    const previous = facingRef.current
    const next = previous === 'environment' ? 'user' : 'environment'
    setCamError('')
    const ok = await startStream(next, false)
    if (!ok && mountedRef.current) {
      setCamError('Não consegui virar a câmera. A câmera anterior continua aberta.')
      await startStream(previous, true)
    }
  }

  const closeCamera = () => {
    if (decided) {
      onResultAck?.()
      return
    }
    openGenRef.current += 1
    stopStream()
    setReady(false)
    setState('off')
    facingRef.current = 'environment'
    setFacing('environment')
    if (verifying) {
      setFrozenShot(null)
      onDismiss?.()
    }
  }

  const takePhoto = () => {
    const video = videoRef.current
    if (!video || !ready || blocked) return
    try {
      const dataUrl = videoFrameToResizedDataUrl(video, undefined, undefined, facingRef.current === 'user')
      stopStream()
      setReady(false)
      setState('off')
      setFrozenShot(dataUrl)
      onCapture(dataUrl, Date.now())
    } catch (err) {
      setCamError(err instanceof Error ? err.message : 'Não consegui tirar a foto. Tente de novo.')
    }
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
      setFrozenShot(dataUrl)
      onCapture(dataUrl, Date.now())
    } catch (err) {
      if (!mountedRef.current) return
      setCamError(err instanceof Error ? err.message : 'Não consegui abrir essa imagem.')
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const overlay = overlayOpen
    ? createPortal(
        <div
          className={`photo-camera-overlay${cameraOverlayHost().classList.contains('phone-app') ? ' is-phone' : ' is-page'}${shot ? ' is-shot' : ''}${verifying ? ' is-verifying' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-label="Câmera"
          data-camera-overlay
        >
          <div className="photo-camera-frame">
            {shot ? (
              <img className="photo-capture-shot photo-camera-video" src={shot} alt="Foto tirada" />
            ) : state === 'live' ? (
              <video
                ref={videoRef}
                className={`photo-capture-video photo-camera-video${facing === 'user' ? ' is-front' : ''}`}
                autoPlay
                playsInline
                muted
                aria-label="Câmera ao vivo"
                onPlaying={() => setReady(true)}
                onLoadedData={() => setReady(true)}
                onLoadedMetadata={() => setReady(true)}
              />
            ) : (
              <div className="photo-camera-waiting">Abrindo câmera…</div>
            )}
            {!shot ? <div className="photo-camera-grid" aria-hidden /> : null}
            {scanning ? (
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
            {decided ? (
              <div
                className={`photo-verify-result${approved ? ' is-ok' : rejected ? ' is-bad' : ' is-held'}`}
                data-photo-verify={approved ? 'approved' : rejected ? 'rejected' : 'held'}
                aria-live="polite"
              >
                <div className={`photo-verify-stamp${rejected ? ' is-bad' : held ? ' is-held' : ''}`} aria-hidden>
                  {approved ? '✓' : rejected ? '✕' : '…'}
                </div>
                <p className="photo-verify-result-msg" data-photo-verify-message>
                  {verifyMessage ||
                    (approved
                      ? 'Imagem aprovada.'
                      : rejected
                        ? 'A foto não foi aprovada.'
                        : 'Foto guardada. A conferência continua depois.')}
                </p>
                <button
                  type="button"
                  className={`btn btn-primary btn-block photo-verify-ok-btn${okPressed ? ' is-pressed' : ''}`}
                  data-photo-verify-ok
                  disabled={okPressed}
                  onClick={() => {
                    if (okPressed) return
                    setOkPressed(true)
                    window.setTimeout(() => onResultAck?.(), 280)
                  }}
                >
                  OK
                </button>
              </div>
            ) : null}
            {decided ? null : (
              <button
                type="button"
                className="photo-camera-close"
                aria-label="Fechar câmera"
                onClick={closeCamera}
              >
                ✕
              </button>
            )}
            {!shot && !decided ? (
              <button
                type="button"
                className="photo-camera-flip"
                aria-label={facing === 'user' ? 'Usar câmera de trás' : 'Usar câmera da frente'}
                disabled={blocked || state !== 'live'}
                onClick={() => void flipCamera()}
              >
                Virar
              </button>
            ) : null}
            {!shot ? (
              <button
                type="button"
                className="photo-camera-shutter"
                aria-label="Tirar foto"
                disabled={blocked || state !== 'live' || !ready}
                onClick={takePhoto}
              >
                <span className="photo-camera-shutter-ring" aria-hidden />
              </button>
            ) : null}
          </div>
        </div>,
        cameraOverlayHost(),
      )
    : null

  return (
    <div
      className={`photo-capture${blocked ? ' is-disabled' : ''} is-compact`}
      data-camera-state={state}
      data-admin-import={canImport ? '1' : '0'}
    >
      {overlay}

      {copy.note ? (
        <p className="photo-capture-note photo-capture-note-strong" data-photo-note={scene} role="note">
          {copy.note}
        </p>
      ) : (
        <p className="photo-capture-note" data-photo-note="live-only">
          {LIVE_ONLY_NOTE}
        </p>
      )}
      {canDevImport && !shot ? (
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
        {importPreferred ? (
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
            disabled={blocked || overlayOpen}
            onClick={() => void openCamera()}
          >
            {state === 'starting' ? 'Abrindo câmera…' : 'Abrir câmera'}
          </button>
        )}
        {canDevImport && !shot && !overlayOpen ? (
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
      </div>
    </div>
  )
}
