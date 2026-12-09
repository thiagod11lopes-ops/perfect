import { PageCoinsChip } from '../components/CoinsDisplay'
import { AccountPanel } from '../components/AccountPanel'

export function Account() {
  return (
    <div className="stack fade-in">
      <header className="stack-sm">
        <div className="page-eyebrow-row">
          <p className="eyebrow">Central do participante</p>
          <PageCoinsChip />
        </div>
        <h1 className="display h1">Conta</h1>
        <p className="muted">
          Backup do progresso na nuvem e troca de aparelho. Fotos de evolução ficam só no aparelho.
        </p>
      </header>
      <AccountPanel />
    </div>
  )
}
