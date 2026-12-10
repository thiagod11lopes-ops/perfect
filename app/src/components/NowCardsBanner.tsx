import { formatUnlockTime, windowStartMs } from '../data/dailyChallenges'
import type { DayCard } from '../data/types'

function formatHmsCountdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function NextCountdown({
  dateKey,
  startMinutes,
  nowMs,
}: {
  dateKey: string
  startMinutes: number
  nowMs: number
}) {
  const remainMs = Math.max(0, windowStartMs(dateKey, startMinutes) - nowMs)
  const ready = remainMs <= 0
  return (
    <span
      className={`now-countdown${ready ? ' is-now' : ''}`}
      aria-label={ready ? 'agora' : `em ${formatHmsCountdown(remainMs)}`}
    >
      <span className="now-countdown__label">{ready ? 'Status' : 'Em'}</span>
      <span className="now-countdown__value">
        {ready ? 'agora' : formatHmsCountdown(remainMs)}
      </span>
    </span>
  )
}

function ExtrasJumpButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="now-cards-extras-jump" onClick={onClick}>
      <span className="now-cards-extras-jump__shine" aria-hidden />
      <span className="now-cards-extras-jump__text">Clique aqui e desbloqueie cartas extras</span>
    </button>
  )
}

interface Props {
  /** Cartas de rotina do dia (sem cartas-estrela), na ordem do baralho. */
  cards: DayCard[]
  dateKey: string
  nowMs: number
  clockMinutes: number
  /** Rola até a primeira carta aberta no baralho. */
  onJumpToOpen?: (card: DayCard) => void
  /** Cartas-estrela já reveladas no fim do baralho. */
  extrasUnlocked?: boolean
  onJumpToExtras?: () => void
}

/** "Carta do momento": o que fazer agora, sem precisar rolar pelas cartas já perdidas. */
export function NowCardsBanner({
  cards,
  dateKey,
  nowMs,
  clockMinutes,
  onJumpToOpen,
  extrasUnlocked = false,
  onJumpToExtras,
}: Props) {
  const openNow = cards
    .filter((c) => (c.status === 'active' || c.status === 'analyzing') && !c.pendingVerification)
    .sort((a, b) => (a.deadlineAt ?? Infinity) - (b.deadlineAt ?? Infinity))
  const next =
    openNow.length === 0
      ? cards
          .filter((c) => c.status === 'locked' && c.windowStartMinutes >= clockMinutes)
          .sort((a, b) => a.windowStartMinutes - b.windowStartMinutes)[0]
      : undefined

  const showExtras = extrasUnlocked && !!onJumpToExtras

  if (openNow.length === 0 && !next && !showExtras) return null

  if (openNow.length === 0 && next) {
    return (
      <section
        className={`now-cards now-cards--idle${showExtras ? ' has-extras' : ''}`}
        aria-label="Próxima carta"
      >
        <div className="now-cards-panel">
          <p className="eyebrow now-cards-next__status">Nenhuma carta aberta agora</p>
          <div className="now-cards-next">
            <div className="now-cards-next__copy">
              <span className="now-cards-next__label">Próxima</span>
              <strong className="now-cards-next__title">{next.title}</strong>
              <span className="now-cards-next__at">
                às {formatUnlockTime(next.windowStartMinutes)}
              </span>
            </div>
            <NextCountdown
              dateKey={dateKey}
              startMinutes={next.windowStartMinutes}
              nowMs={nowMs}
            />
          </div>
        </div>
        {showExtras ? (
          <div className="now-cards-jump-stack">
            <ExtrasJumpButton onClick={onJumpToExtras!} />
          </div>
        ) : null}
      </section>
    )
  }

  if (openNow.length === 0 && showExtras) {
    return (
      <section className="now-cards now-cards--open-jump" aria-label="Cartas extras">
        <div className="now-cards-jump-stack">
          <ExtrasJumpButton onClick={onJumpToExtras!} />
        </div>
      </section>
    )
  }

  const firstOpen = openNow[0]
  const count = openNow.length
  return (
    <section className="now-cards now-cards--open-jump" aria-label="Cartas abertas agora">
      <div className="now-cards-jump-stack">
        <button
          type="button"
          className="now-cards-open-jump"
          onClick={() => {
            if (firstOpen && onJumpToOpen) onJumpToOpen(firstOpen)
          }}
        >
          <span className="now-cards-open-jump__shine" aria-hidden />
          <span className="now-cards-open-jump__text">Cartas abertas agora</span>
          <span className="now-cards-open-jump__count" aria-label={`${count} cartas`}>
            <span className="now-cards-open-jump__count-plus" aria-hidden>
              +
            </span>
            {count}
          </span>
        </button>
        {showExtras ? <ExtrasJumpButton onClick={onJumpToExtras!} /> : null}
      </div>
    </section>
  )
}
