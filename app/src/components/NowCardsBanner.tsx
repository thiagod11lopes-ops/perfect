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

function minutesUntil(startMinutes: number, nowMinutes: number) {
  const diff = startMinutes - nowMinutes
  if (diff <= 0) return 'agora'
  if (diff < 60) return `em ${diff} min`
  const h = Math.floor(diff / 60)
  const m = diff % 60
  return m ? `em ${h}h${String(m).padStart(2, '0')}` : `em ${h}h`
}

interface Props {
  /** Cartas de rotina do dia (sem cartas-estrela), na ordem do baralho. */
  cards: DayCard[]
  nowMs: number
  clockMinutes: number
  onOpen: (card: DayCard, el: HTMLElement) => void
}

/** "Carta do momento": o que fazer agora, sem precisar rolar pelas cartas já perdidas. */
export function NowCardsBanner({ cards, nowMs, clockMinutes, onOpen }: Props) {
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
        <p className="eyebrow">Nenhuma carta aberta agora</p>
        <p className="now-cards-next">
          Próxima: <strong>{next.title}</strong> às {formatUnlockTime(next.windowStartMinutes)}{' '}
          <span className="muted">({minutesUntil(next.windowStartMinutes, clockMinutes)})</span>
        </p>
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
              <span className={`now-card-timer${urgent ? ' is-urgent' : ''}`}>
                {remain != null ? `restam ${formatRemain(remain)}` : 'Disponível'}
              </span>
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
