import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageCoinsChip } from '../components/CoinsDisplay'
import { brand } from '../data/content'
import { isPrizeExpired, PRIZE_CONFIG, prizeExpiresAt, type PrizeRecord } from '../data/prize'
import { useAppBase } from '../hooks/useAppBase'
import { useApp } from '../store/AppContext'

function formatDate(d: Date) {
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function PrizeCard({ prize }: { prize: PrizeRecord }) {
  const { dispatch } = useApp()
  const [copied, setCopied] = useState(false)
  const expired = isPrizeExpired(prize)
  const message = `Olá! Concluí o desafio ${brand.name} e quero resgatar meu prêmio. Meu código: ${prize.code}`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    } catch {
      // Sem permissão de área de transferência: o código continua visível na tela.
    }
  }

  return (
    <section className="card accent stack prize-card" data-prize-code={prize.code}>
      <p className="eyebrow">
        Conquistado em {formatDate(new Date(prize.earnedAt))}
        {prize.redeemedAt ? ' · resgatado' : expired ? ' · expirado' : ''}
      </p>
      <h2 className="display h2" style={{ margin: 0 }}>{PRIZE_CONFIG.title}</h2>
      <div className="prize-code" aria-label="Código do prêmio">{prize.code}</div>
      {prize.redeemedAt ? (
        <p className="muted">Resgatado em {formatDate(new Date(prize.redeemedAt))}. Parabéns!</p>
      ) : expired ? (
        <p className="muted">
          O prazo de {PRIZE_CONFIG.validityDays} dias terminou em {formatDate(prizeExpiresAt(prize))}.
          Fale com o coach para saber se ainda é possível usar.
        </p>
      ) : (
        <>
          <p className="muted">Válido até {formatDate(prizeExpiresAt(prize))}.</p>
          <ol className="prize-steps">
            <li>Toque em “Copiar mensagem” abaixo.</li>
            <li>Abra o Instagram do coach ({PRIZE_CONFIG.instagramHandle}) e envie a mensagem no direct.</li>
            <li>A equipe confirma seu código e agenda a consulta com o desconto.</li>
          </ol>
          <div className="prize-actions">
            <button type="button" className="btn btn-primary" onClick={copy}>
              {copied ? 'Mensagem copiada ✓' : 'Copiar mensagem'}
            </button>
            <a
              className="btn btn-ghost"
              href={PRIZE_CONFIG.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Abrir Instagram {PRIZE_CONFIG.instagramHandle}
            </a>
            {PRIZE_CONFIG.contactUrl ? (
              <a
                className="btn btn-ghost"
                href={PRIZE_CONFIG.contactUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {PRIZE_CONFIG.contactLabel}
              </a>
            ) : null}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => dispatch({ type: 'MARK_PRIZE_REDEEMED', code: prize.code })}
            >
              Já resgatei
            </button>
          </div>
        </>
      )}
    </section>
  )
}

export function Prize() {
  const { state } = useApp()
  const { path } = useAppBase()
  const prizes = [...state.prizes].sort((a, b) => b.earnedAt.localeCompare(a.earnedAt))

  return (
    <div className="stack fade-in">
      <header className="stack-sm">
        <div className="page-eyebrow-row">
          <p className="eyebrow">Recompensa</p>
          <PageCoinsChip />
        </div>
        <h1 className="display h1">Meu prêmio</h1>
        <p className="muted">{PRIZE_CONFIG.title}</p>
      </header>

      {prizes.length === 0 ? (
        <section className="card stack">
          <p className="eyebrow">Ainda não conquistado</p>
          <p className="muted">
            O prêmio é liberado ao cruzar os 28 dias com 12.000+ moedas. Quando isso acontecer, o
            código aparece aqui com o passo a passo para resgatar.
          </p>
          <Link to={path('/')} className="btn btn-ghost btn-sm" style={{ width: 'fit-content' }}>
            Ir para as cartas de hoje
          </Link>
        </section>
      ) : (
        prizes.map((p) => <PrizeCard key={p.code} prize={p} />)
      )}
    </div>
  )
}
