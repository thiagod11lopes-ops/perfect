type Props = {
  open: boolean
  eyebrow: string
  title?: string
  message: string
  primaryLabel?: string
  onRestartWeek1: () => void
}

export function Week1FailModal({
  open,
  eyebrow,
  title = 'Moedas insuficientes',
  message,
  primaryLabel = 'Recomeçar a semana 1',
  onRestartWeek1,
}: Props) {
  if (!open) return null

  return (
    <div
      className="week1-fail-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="week1-fail-title"
    >
      <div className="week1-fail-veil" aria-hidden />
      <div className="week1-fail-center">
        <div className="week1-fail-card">
          <p className="week1-fail-eyebrow">{eyebrow}</p>
          <h2 id="week1-fail-title" className="week1-fail-title">
            {title}
          </h2>
          <p className="week1-fail-message">{message}</p>
          <div className="week1-fail-actions">
            <button type="button" className="week1-fail-btn week1-fail-btn-primary" onClick={onRestartWeek1}>
              {primaryLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}