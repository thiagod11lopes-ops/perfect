/** Barra DEV no topo da carta: forçar perder / concluir. */
export function AdminForceCardBar({
  onLose,
  onComplete,
  disabled = false,
}: {
  onLose: () => void
  onComplete: () => void
  disabled?: boolean
}) {
  return (
    <div className="deck-admin-force" role="group" aria-label="Controle admin da carta">
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        data-admin-force-lose
        disabled={disabled}
        onClick={onLose}
      >
        Perder carta
      </button>
      <button
        type="button"
        className="btn btn-primary btn-sm"
        data-admin-force-complete
        disabled={disabled}
        onClick={onComplete}
      >
        Concluir carta
      </button>
    </div>
  )
}
