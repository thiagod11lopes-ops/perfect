import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { GateWeek } from '../data/gateUnlockCelebrate'

type Phase = 'approach' | 'insert' | 'turn' | 'open' | 'fade'

type Props = {
  gateWeek: GateWeek
  onDone: () => void
}

const COPY: Record<GateWeek, { title: string; sub: string }> = {
  1: { title: 'Portão 1 liberado', sub: 'A semana de Nutrição está aberta.' },
  2: { title: 'Portão 2 liberado', sub: 'A semana de Força está aberta.' },
  3: { title: 'Portão 3 liberado', sub: 'A Arena de Finalização está aberta.' },
}

/** Animação ultra-moderna: chave entra no cadeado do portão e destrava. */
export function GateUnlockCelebration({ gateWeek, onDone }: Props) {
  const copy = COPY[gateWeek]
  const [phase, setPhase] = useState<Phase>('approach')
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone

  useEffect(() => {
    let finished = false
    const timers: number[] = []
    const finish = () => {
      if (finished) return
      finished = true
      onDoneRef.current()
    }
    timers.push(window.setTimeout(() => setPhase('insert'), 700))
    timers.push(window.setTimeout(() => setPhase('turn'), 1400))
    timers.push(window.setTimeout(() => setPhase('open'), 2200))
    timers.push(window.setTimeout(() => setPhase('fade'), 3600))
    timers.push(window.setTimeout(finish, 4200))
    return () => timers.forEach((id) => window.clearTimeout(id))
  }, [])

  const node = (
    <div
      className={`gate-unlock-celeb is-${phase}`}
      role="status"
      aria-live="polite"
      aria-label={copy.title}
      data-gate-unlock={gateWeek}
    >
      <div className="gate-unlock-veil" aria-hidden />
      <div className="gate-unlock-grid" aria-hidden />
      <div className="gate-unlock-scan" aria-hidden />

      <div className="gate-unlock-stage" aria-hidden>
        <div className="gate-unlock-beam gate-unlock-beam-a" />
        <div className="gate-unlock-beam gate-unlock-beam-b" />
        <div className="gate-unlock-beam gate-unlock-beam-c" />

        <div className="gate-unlock-lock">
          <span className="gate-unlock-shackle" />
          <span className="gate-unlock-body">
            <span className="gate-unlock-keyhole" />
            <span className="gate-unlock-ring" />
          </span>
        </div>

        <div className="gate-unlock-key">
          <span className="gate-unlock-key-bow" />
          <span className="gate-unlock-key-shaft" />
          <span className="gate-unlock-key-bit" />
        </div>

        <div className="gate-unlock-burst" />
      </div>

      <div className="gate-unlock-copy">
        <p className="gate-unlock-eyebrow">Sistema de segurança</p>
        <h2 className="gate-unlock-title">{copy.title}</h2>
        <p className="gate-unlock-sub">{copy.sub}</p>
      </div>
    </div>
  )

  return createPortal(node, document.querySelector('.phone-app') ?? document.body)
}
