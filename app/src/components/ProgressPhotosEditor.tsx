import { useRef, useState } from 'react'
import {
  PROGRESS_POSES,
  type ProgressPoseId,
} from '../data/progressCycle'
import { fileToResizedDataUrl } from '../utils/imageResize'

type ProgressPhotosEditorProps = {
  photos: Partial<Record<ProgressPoseId, string>>
  onChange: (photos: Partial<Record<ProgressPoseId, string>>) => void
  /** Texto de apoio sob o título. */
  hint?: string
  disabled?: boolean
}

/** Grade das 4 poses de evolução — só no aparelho (sem envio à nuvem). */
export function ProgressPhotosEditor({
  photos,
  onChange,
  hint = 'Opcional. Quatro posições · ficam só neste aparelho, nunca na nuvem.',
  disabled = false,
}: ProgressPhotosEditorProps) {
  const inputRefs = useRef<Partial<Record<ProgressPoseId, HTMLInputElement | null>>>({})
  const [busyPose, setBusyPose] = useState<ProgressPoseId | null>(null)
  const [error, setError] = useState('')

  const setPose = async (pose: ProgressPoseId, file: File | undefined) => {
    if (!file || disabled) return
    setError('')
    setBusyPose(pose)
    try {
      const dataUrl = await fileToResizedDataUrl(file, 960, 0.82)
      onChange({ ...photos, [pose]: dataUrl })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não consegui usar esta foto.')
    } finally {
      setBusyPose(null)
    }
  }

  const clearPose = (pose: ProgressPoseId) => {
    if (disabled) return
    const next = { ...photos }
    delete next[pose]
    onChange(next)
  }

  return (
    <div className="stack-sm progress-photos-editor" data-progress-photos>
      <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>
        {hint}
      </p>
      <div className="progress-photos-grid">
        {PROGRESS_POSES.map(({ id, label }) => {
          const src = photos[id]
          return (
            <div key={id} className="progress-photo-slot">
              <p className="progress-photo-label">{label}</p>
              {src ? (
                <button
                  type="button"
                  className="progress-photo-thumb"
                  disabled={disabled}
                  onClick={() => inputRefs.current[id]?.click()}
                  aria-label={`Trocar foto ${label}`}
                >
                  <img src={src} alt="" />
                </button>
              ) : (
                <button
                  type="button"
                  className="progress-photo-empty"
                  disabled={disabled || busyPose === id}
                  onClick={() => inputRefs.current[id]?.click()}
                >
                  {busyPose === id ? '…' : '+ Foto'}
                </button>
              )}
              <input
                ref={(el) => {
                  inputRefs.current[id] = el
                }}
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                disabled={disabled}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  void setPose(id, file)
                }}
              />
              {src ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm progress-photo-clear"
                  disabled={disabled}
                  onClick={() => clearPose(id)}
                >
                  Remover
                </button>
              ) : null}
            </div>
          )
        })}
      </div>
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
