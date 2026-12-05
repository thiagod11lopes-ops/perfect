import { useRef, useState } from 'react'
import { fileToResizedDataUrl } from '../utils/imageResize'
import type { PhotoScene } from '../utils/photoScene'

const sceneCopy: Record<PhotoScene, { label: string; hint: string }> = {
  meal: { label: 'Foto da refeição', hint: 'Enquadre o prato completo, com boa luz.' },
  workout: { label: 'Foto do treino', hint: 'Mostre você treinando ou o equipamento usado.' },
  water: { label: 'Foto da água', hint: 'Mostre o copo ou a garrafa com a água.' },
  habit: { label: 'Foto do check-in', hint: 'Tire uma foto que comprove a missão.' },
}

export function PhotoCapture({
  scene,
  disabled = false,
  preview,
  onCapture,
  onRetake,
}: {
  scene: PhotoScene
  disabled?: boolean
  preview: string | null
  onCapture: (dataUrl: string, capturedAt: number) => void
  onRetake: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [reading, setReading] = useState(false)
  const [readError, setReadError] = useState('')
  const copy = sceneCopy[scene]
  const blocked = disabled || reading

  const openCamera = () => {
    if (blocked) return
    setReadError('')
    inputRef.current?.click()
  }

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    setReading(true)
    setReadError('')
    try {
      const dataUrl = await fileToResizedDataUrl(file)
      onCapture(dataUrl, Date.now())
    } catch (err) {
      setReadError(err instanceof Error ? err.message : 'Não consegui ler a foto. Tente de novo.')
    } finally {
      setReading(false)
      // Permite escolher a mesma foto outra vez após "Tirar outra".
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const captureTestPhoto = async () => {
    if (!import.meta.env.DEV || blocked) return
    const { renderSimPhoto } = await import('../dev/simPhoto')
    const stamp = new Date().toLocaleTimeString('pt-BR')
    const dataUrl = renderSimPhoto(scene, stamp)
    if (dataUrl) onCapture(dataUrl, Date.now())
  }

  return (
    <div className={`photo-capture${blocked ? ' is-disabled' : ''}`}>
      <div className="photo-capture-top">
        <span className="photo-capture-badge">{copy.label}</span>
      </div>

      <div className="photo-capture-viewfinder" aria-label={copy.hint}>
        {preview ? (
          <img className="photo-capture-shot" src={preview} alt="Foto tirada" />
        ) : (
          <div className="photo-capture-empty">
            <span className="photo-capture-icon" aria-hidden>
              📷
            </span>
            <p>{copy.hint}</p>
          </div>
        )}
        <div className="photo-capture-frame" aria-hidden />
      </div>

      <input
        ref={inputRef}
        className="photo-capture-input"
        type="file"
        accept="image/*"
        capture="environment"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />

      {readError ? (
        <p className="form-error" role="alert">
          {readError}
        </p>
      ) : null}

      <div className="photo-capture-controls">
        {preview ? (
          <button type="button" className="btn btn-ghost btn-block" disabled={blocked} onClick={onRetake}>
            Tirar outra
          </button>
        ) : (
          <button type="button" className="btn btn-primary btn-block" disabled={blocked} onClick={openCamera}>
            {reading ? 'Preparando foto…' : 'Abrir câmera'}
          </button>
        )}
        {import.meta.env.DEV && !preview ? (
          <button type="button" className="btn btn-ghost btn-sm" disabled={blocked} onClick={() => void captureTestPhoto()}>
            Foto de teste (somente dev)
          </button>
        ) : null}
      </div>
    </div>
  )
}
