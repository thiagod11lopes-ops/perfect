import { useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import type { DayStars } from '../data/journey'

type Props = {
  day: number
  stars: DayStars
  pct: number
  completed: number
  total: number
  onClose: () => void
}

const STAR_STEP_MS = 520

/** Celebração: o dia anterior ganhou estrelas (60% = 1, 80% = 2, 90% = 3). */
export function StarsGainOverlay({ day, stars, pct, completed, total, onClose }: Props) {
  useEffect(() => {
    const id = window.setTimeout(onClose, stars * STAR_STEP_MS + 3600)
    return () => window.clearTimeout(id)
  }, [stars, onClose])

  const sparks = useMemo(
    () => Array.from({ length: 12 }, (_, i) => ({ a: i * 30 + (i % 2) * 8, r: 54 + (i % 3) * 16 })),
    [],
  )

  const target = document.querySelector('.phone-app') ?? document.body

  return createPortal(
    <div
      className="stars-gain"
      role="dialog"
      aria-modal="true"
      aria-label={`Dia ${day}: ${stars} de 3 estrelas`}
      data-stars-gain={stars}
      onClick={onClose}
    >
      <div className="stars-gain-aurora" aria-hidden />
      <div className="stars-gain-card">
        <p className="stars-gain-eyebrow">Dia {day} concluído</p>
        <div className="stars-gain-row">
          {[0, 1, 2].map((i) => {
            const on = i < stars
            return (
              <span
                key={i}
                className={`stars-gain-slot${on ? ' is-on' : ''}`}
                style={{ ['--d' as string]: `${0.45 + i * (STAR_STEP_MS / 1000)}s` }}
              >
                <span className="stars-gain-star" aria-hidden>
                  ★
                </span>
                {on ? (
                  <>
                    <i className="stars-gain-ring" aria-hidden />
                    {sparks.map((s, k) => (
                      <i
                        key={k}
                        className="stars-gain-spark"
                        aria-hidden
                        style={{ ['--a' as string]: `${s.a}deg`, ['--r' as string]: `${s.r}px` }}
                      />
                    ))}
                  </>
                ) : null}
              </span>
            )
          })}
        </div>
        <strong className="stars-gain-title">
          {stars === 1 ? '1 estrela conquistada' : `${stars} estrelas conquistadas`}
        </strong>
        <span className="stars-gain-sub">
          {pct}% das cartas · {completed} de {total}
        </span>
        <span className="stars-gain-hint">Toque para continuar</span>
      </div>
    </div>,
    target,
  )
}
