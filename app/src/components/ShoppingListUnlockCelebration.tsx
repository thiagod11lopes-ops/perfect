import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

type Phase = 'intro' | 'hold' | 'fade'

type Props = {
  unlockedWeek: 2 | 3 | 4
  onDone: () => void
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

/** Celebração ao liberar lista de compras da próxima semana. */
export function ShoppingListUnlockCelebration({ unlockedWeek, onDone }: Props) {
  const [phase, setPhase] = useState<Phase>('intro')
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone

  const sparks = useMemo<Spark[]>(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        id: i,
        x: 8 + Math.random() * 84,
        y: 6 + Math.random() * 60,
        delay: Math.random() * 1.1,
        hue: [28, 38, 42, 18, 200][i % 5]!,
      })),
    [],
  )

  const ribbons = useMemo<Ribbon[]>(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        id: i,
        left: 4 + Math.random() * 92,
        delay: Math.random() * 0.7,
        duration: 1.4 + Math.random() * 1.1,
        hue: [28, 38, 200, 55][i % 4]!,
        rotate: -50 + Math.random() * 100,
      })),
    [],
  )

  useEffect(() => {
    let finished = false
    const timers: number[] = []
    const finish = () => {
      if (finished) return
      finished = true
      onDoneRef.current()
    }
    timers.push(window.setTimeout(() => setPhase('hold'), 900))
    timers.push(window.setTimeout(() => setPhase('fade'), 4200))
    timers.push(window.setTimeout(finish, 4800))
    return () => timers.forEach((id) => window.clearTimeout(id))
  }, [])

  const node = (
    <div
      className={`week-unlock-celeb shop-unlock-celeb${phase === 'fade' ? ' is-fade' : ''}`}
      role="status"
      aria-live="polite"
      aria-label={`Lista de compras da semana ${unlockedWeek} liberada`}
    >
      <div className="week-unlock-veil" />
      <div className="week-unlock-fireworks" aria-hidden>
        {sparks.map((s) => (
          <span
            key={s.id}
            className="week-unlock-spark"
            style={{
              left: `${s.x}%`,
              top: `${s.y}%`,
              animationDelay: `${s.delay}s`,
              ['--spark-hue' as string]: String(s.hue),
            }}
          />
        ))}
        <span className="week-unlock-burst week-unlock-burst-a" />
        <span className="week-unlock-burst week-unlock-burst-b" />
        <span className="week-unlock-burst week-unlock-burst-c" />
      </div>
      {ribbons.map((r) => (
        <span
          key={r.id}
          className="week-unlock-ribbon"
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
      <div className={`week-unlock-center${phase === 'fade' ? ' is-out' : ''}`}>
        <div className="week-unlock-ring" aria-hidden />
        <div className="week-unlock-ring week-unlock-ring-b" aria-hidden />
        <article className="week-unlock-card shop-unlock-card">
          <div className="shop-unlock-badge" aria-hidden>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
              <path
                d="M3.5 5h1.6l1.1 1.2L8.2 14h9.1l2.2-7.2H7.1"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="9.2" cy="18" r="1.35" fill="currentColor" />
              <circle cx="16.4" cy="18" r="1.35" fill="currentColor" />
            </svg>
          </div>
          <h2 className="week-unlock-title">Parabéns</h2>
          <p className="week-unlock-headline">Lista da semana {unlockedWeek} liberada</p>
          <p className="week-unlock-message">
            Lista de compras da próxima semana liberada. Parabéns, você está no caminho certo.
          </p>
        </article>
      </div>
    </div>
  )

  return createPortal(node, document.querySelector('.phone-app') ?? document.body)
}
