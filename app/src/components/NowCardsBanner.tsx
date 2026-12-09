import { formatUnlockTime } from '../data/dailyChallenges'
import type { DayCard } from '../data/types'
import { formatCoins } from '../utils/format'

const KIND_LABEL: Record<string, string> = {
  dieta: 'Refeição',
  agua: 'Água',
  treino: 'Treino',
  habito: 'Hábito',
  missao: 'Missão',
}

const MAX_ROWS = 4
const URGENT_MS = 3 * 60_000

function formatRemain(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function etaParts(startMinutes: number, nowMinutes: number) {
  const diff = startMinutes - nowMinutes
  if (diff <= 0) return { mode: 'now' as const }
  if (diff < 60) return { mode: 'min' as const, minutes: diff }
  return {
    mode: 'hm' as const,
    hours: Math.floor(diff / 60),
    minutes: diff % 60,
  }
}

function EtaBadge({
  startMinutes,
  nowMinutes,
}: {
  startMinutes: number
  nowMinutes: number
}) {
  const eta = etaParts(startMinutes, nowMinutes)
  if (eta.mode === 'now') {
    return (
      <span className="now-eta is-now" aria-label="agora">
        <span className="now-eta__label">Status</span>
        <span className="now-eta__value">agora</span>
      </span>
    )
  }
  if (eta.mode === 'min') {
    return (
      <span className="now-eta" aria-label={`em ${eta.minutes} minutos`}>
        <span className="now-eta__label">Em</span>
        <span className="now-eta__value">
          {eta.minutes}
          <span className="now-eta__unit">min</span>
        </span>
      </span>
    )
  }
  return (
    <span
      className="now-eta"
      aria-label={`em ${eta.hours} horas${eta.minutes ? ` e ${eta.minutes} minutos` : ''}`}
    >
      <span className="now-eta__label">Em</span>
      <span className="now-eta__value">
        {eta.hours}
        <span className="now-eta__unit">h</span>
        {eta.minutes > 0 ? (
          <>
            {String(eta.minutes).padStart(2, '0')}
            <span className="now-eta__unit">m</span>
          </>
        ) : null}
      </span>
    </span>
  )
}

interface Props {
  /** Cartas de rotina do dia (sem cartas-estrela), na ordem do baralho. */
  cards: DayCard[]
  nowMs: number
  clockMinutes: number
  onOpen: (card: DayCard, el: HTMLElement) => void
  /** Cartas-estrela já reveladas no fim do baralho. */
  extrasUnlocked?: boolean
  onJumpToExtras?: () => void
}

/** "Carta do momento": o que fazer agora, sem precisar rolar pelas cartas já perdidas. */
export function NowCardsBanner({
  cards,
  nowMs,
  clockMinutes,
  onOpen,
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

  if (openNow.length === 0 && !next) return null

  if (openNow.length === 0 && next) {
    return (
      <section className="now-cards now-cards--idle" aria-label="Próxima carta">
        <div className="now-cards-next">
          <div className="now-cards-next__copy">
            <p className="eyebrow now-cards-next__status">Nenhuma carta aberta agora</p>
            <div className="now-cards-next__main">
              <span className="now-cards-next__label">Próxima</span>
              <strong>{next.title}</strong>
              <span className="now-cards-next__dot" aria-hidden="true">
                ·
              </span>
              <span className="now-cards-next__at">
                às {formatUnlockTime(next.windowStartMinutes)}
              </span>
            </div>
          </div>
          <EtaBadge startMinutes={next.windowStartMinutes} nowMinutes={clockMinutes} />
        </div>
        {extrasUnlocked && onJumpToExtras ? (
          <button
            type="button"
            className="now-cards-extras-jump"
            onClick={onJumpToExtras}
          >
            <span className="now-cards-extras-jump__shine" aria-hidden />
            <span className="now-cards-extras-jump__text">Cartas extras desbloqueadas</span>
          </button>
        ) : null}
      </section>
    )
  }

  const rows = openNow.slice(0, MAX_ROWS)
  const hidden = openNow.length - rows.length
  return (
    <section className="now-cards" aria-label="Cartas abertas agora">
      <p className="eyebrow">{openNow.length === 1 ? 'Faça agora' : `Abertas agora (${openNow.length})`}</p>
      <div className="now-cards-list">
        {rows.map((card) => {
          const remain = card.deadlineAt != null ? card.deadlineAt - nowMs : null
          const urgent = remain != null && remain <= URGENT_MS
          return (
            <div className="now-card-row" key={card.challengeId}>
              <div className="now-card-info">
                <strong>{card.title}</strong>
                <span className="muted">
                  {KIND_LABEL[card.kind] ?? card.kind} · +{formatCoins(card.coins)} moedas
                </span>
              </div>
              {remain != null ? (
                <span
                  className={`now-eta now-eta--live${urgent ? ' is-urgent' : ''}`}
                  aria-label={`restam ${formatRemain(remain)}`}
                >
                  <span className="now-eta__label">Restam</span>
                  <span className="now-eta__value">{formatRemain(remain)}</span>
                </span>
              ) : (
                <span className="now-eta is-now">
                  <span className="now-eta__label">Status</span>
                  <span className="now-eta__value">livre</span>
                </span>
              )}
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={(e) => onOpen(card, e.currentTarget)}
              >
                {card.status === 'analyzing' ? 'Continuar' : 'Fazer agora'}
              </button>
            </div>
          )
        })}
      </div>
      {hidden > 0 ? <p className="muted now-cards-more">+{hidden} aberta{hidden > 1 ? 's' : ''} no baralho abaixo</p> : null}
    </section>
  )
}
