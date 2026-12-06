import { useMemo } from 'react'
import { createPortal } from 'react-dom'

type Props = {
  onContinue: () => void
  /** Leva à tela do prêmio (e já reinicia o ciclo). */
  onRedeemPrize?: () => void
}

type Spark = {
  id: number
  x: number
  y: number
  delay: number
  hue: number
}

type Ribbon = {
  id: number
  left: number
  delay: number
  duration: number
  hue: number
  rotate: number
}

export function Challenge28SuccessCelebration({ onContinue, onRedeemPrize }: Props) {
  const sparks = useMemo<Spark[]>(
    () =>
      Array.from({ length: 48 }, (_, i) => ({
        id: i,
        x: 4 + Math.random() * 92,
        y: 4 + Math.random() * 72,
        delay: Math.random() * 1.4,
        hue: [42, 145, 200, 28, 168, 38][i % 6],
      })),
    [],
  )

  const ribbons = useMemo<Ribbon[]>(
    () =>
      Array.from({ length: 22 }, (_, i) => ({
        id: i,
        left: 2 + Math.random() * 96,
        delay: Math.random() * 0.85,
        duration: 1.6 + Math.random() * 1.2,
        hue: [42, 145, 200, 55][i % 4],
        rotate: -55 + Math.random() * 110,
      })),
    [],
  )

  const node = (
    <div
      className="challenge-28-success-celeb"
      role="dialog"
      aria-modal="true"
      aria-labelledby="challenge-28-success-title"
    >
      <div className="challenge-28-success-veil" aria-hidden />

      <div className="challenge-28-success-fireworks" aria-hidden>
        {sparks.map((s) => (
          <span
            key={s.id}
            className="challenge-28-success-spark"
            style={{
              left: `${s.x}%`,
              top: `${s.y}%`,
              animationDelay: `${s.delay}s`,
              ['--spark-hue' as string]: String(s.hue),
            }}
          />
        ))}
        <span className="challenge-28-success-burst challenge-28-success-burst-a" />
        <span className="challenge-28-success-burst challenge-28-success-burst-b" />
        <span className="challenge-28-success-burst challenge-28-success-burst-c" />
        <span className="challenge-28-success-burst challenge-28-success-burst-d" />
      </div>

      {ribbons.map((r) => (
        <span
          key={r.id}
          className="challenge-28-success-ribbon"
          aria-hidden
          style={{
            left: `${r.left}%`,
            animationDelay: `${r.delay}s`,
            animationDuration: `${r.duration}s`,
            ['--ribbon-hue' as string]: String(r.hue),
            ['--ribbon-rot' as string]: `${r.rotate}deg`,
          }}
        />
      ))}

      <div className="challenge-28-success-center">
        <div className="challenge-28-success-ring" aria-hidden />
        <div className="challenge-28-success-ring challenge-28-success-ring-b" aria-hidden />
        <article className="challenge-28-success-card">
          <p className="challenge-28-success-eyebrow">28 dias completos</p>
          <h2 id="challenge-28-success-title" className="challenge-28-success-title">
            Parabéns pela dedicação
          </h2>
          <p className="challenge-28-success-headline">Você cruzou os 28 dias com 12.000+ moedas.</p>
          <p className="challenge-28-success-message">
            Isso é só o começo de uma jornada de vitórias. Mantenha a rotina no sistema — cada ciclo
            fortalece o hábito e abre novas conquistas.
          </p>
          {onRedeemPrize ? (
            <button
              type="button"
              className="challenge-28-success-btn"
              data-action="redeem-prize"
              onClick={onRedeemPrize}
            >
              Resgatar meu prêmio
            </button>
          ) : null}
          <button
            type="button"
            className="challenge-28-success-btn"
            onClick={onContinue}
          >
            Continuar do dia 1/28
          </button>
        </article>
      </div>
    </div>
  )

  return createPortal(node, document.querySelector('.phone-app') ?? document.body)
}