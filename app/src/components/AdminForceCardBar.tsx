/** Barra DEV no topo da carta: forçar perder / concluir / concluir todas. */
export function AdminForceCardBar({
  onLose,
  onComplete,
  onCompleteAll,
  disabled = false,
}: {
  onLose: () => void
  onComplete: () => void
  onCompleteAll: () => void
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
      <button
        type="button"
        className="btn btn-primary btn-sm"
        data-admin-force-complete-all
        disabled={disabled}
        onClick={onCompleteAll}
      >
        Concluir todas as cartas
      </button>
    </div>
  )
}
