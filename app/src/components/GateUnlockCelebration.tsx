import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import type { GateWeek } from '../data/gateUnlockCelebrate'

type Phase = 'approach' | 'charge' | 'insert' | 'turn' | 'open' | 'fade'

type Props = {
  gateWeek: GateWeek
  onDone: () => void
}

const COPY: Record<GateWeek, { title: string; sub: string }> = {
  1: { title: 'Portão 1 liberado', sub: 'A semana de Nutrição está aberta.' },
  2: { title: 'Portão 2 liberado', sub: 'A semana de Força está aberta.' },
  3: { title: 'Portão 3 liberado', sub: 'A Arena de Finalização está aberta.' },
}

/** Celebração do portão: arco grande + cadeado do portão (distinta do dia). */
export function GateUnlockCelebration({ gateWeek, onDone }: Props) {
  const copy = COPY[gateWeek]
  const [phase, setPhase] = useState<Phase>('approach')
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone
  const uid = useId().replace(/:/g, '')

  useEffect(() => {
    let finished = false
    const timers: number[] = []
    const finish = () => {
      if (finished) return
      finished = true
      onDoneRef.current()
    }
    timers.push(window.setTimeout(() => setPhase('charge'), 650))
    timers.push(window.setTimeout(() => setPhase('insert'), 1400))
    timers.push(window.setTimeout(() => setPhase('turn'), 2100))
    timers.push(window.setTimeout(() => setPhase('open'), 2900))
    timers.push(window.setTimeout(() => setPhase('fade'), 4200))
    timers.push(window.setTimeout(finish, 4900))
    return () => timers.forEach((id) => window.clearTimeout(id))
  }, [])

  // Geometria do arco (viewBox 200×240) — portão grande no centro.
  const W = 200
  const H = 240
  const gCx = 100
  const pierW = 22
  const archThick = 16
  const gOuterL = 28
  const gOuterR = W - 28
  const gInnerL = gOuterL + pierW
  const gInnerR = gOuterR - pierW
  const gFloor = H - 8
  const springY = 118
  const archPeak = 28
  const springYIn = 112
  const archPeakIn = archPeak + archThick + 2
  const voidTop = archPeakIn + 10
  const lockY = (voidTop + gFloor) / 2
  const beams = [lockY - 28, lockY, lockY + 28]

  const portalPath = [
    `M ${gOuterL} ${gFloor}`,
    `L ${gOuterL} ${springY}`,
    `Q ${gCx} ${archPeak} ${gOuterR} ${springY}`,
    `L ${gOuterR} ${gFloor}`,
    `L ${gInnerR} ${gFloor}`,
    `L ${gInnerR} ${springYIn}`,
    `Q ${gCx} ${archPeakIn} ${gInnerL} ${springYIn}`,
    `L ${gInnerL} ${gFloor}`,
    'Z',
  ].join(' ')

  const node = (
    <div
      className={`gate-portal-celeb is-${phase}`}
      role="status"
      aria-live="polite"
      aria-label={copy.title}
      data-gate-unlock={gateWeek}
    >
      <div className="gate-portal-veil" aria-hidden />
      <div className="gate-portal-grid" aria-hidden />
      <div className="gate-portal-scan" aria-hidden />
      <div className="gate-portal-ring gate-portal-ring-a" aria-hidden />
      <div className="gate-portal-ring gate-portal-ring-b" aria-hidden />

      <div className="gate-portal-stage" aria-hidden>
        <svg
          className="gate-portal-svg"
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            <linearGradient id={`${uid}-arch`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4a4034" />
              <stop offset="40%" stopColor="#1c1814" />
              <stop offset="100%" stopColor="#0a0806" />
            </linearGradient>
            <linearGradient id={`${uid}-beam`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="rgba(255,120,20,0.1)" />
              <stop offset="18%" stopColor="rgba(255,180,60,0.95)" />
              <stop offset="50%" stopColor="rgba(255,245,190,1)" />
              <stop offset="82%" stopColor="rgba(255,180,60,0.95)" />
              <stop offset="100%" stopColor="rgba(255,120,20,0.1)" />
            </linearGradient>
            <radialGradient id={`${uid}-aura`} cx="50%" cy="55%" r="55%">
              <stop offset="0%" stopColor="rgba(255,180,60,0.55)" />
              <stop offset="65%" stopColor="rgba(255,120,20,0.12)" />
              <stop offset="100%" stopColor="rgba(255,100,0,0)" />
            </radialGradient>
            <filter id={`${uid}-glow`} x="-50%" y="-80%" width="200%" height="260%">
              <feGaussianBlur stdDeviation="2.4" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Muro / base */}
          <rect x="8" y={gFloor - 4} width="48" height="10" rx="2" fill="#16141a" stroke="rgba(255,150,50,0.45)" />
          <rect x="144" y={gFloor - 4} width="48" height="10" rx="2" fill="#16141a" stroke="rgba(255,150,50,0.45)" />
          <rect x="8" y={gFloor + 2} width="184" height="3" rx="1" fill="rgba(255,140,40,0.55)" />

          <g className="gate-portal-arch">
            <path
              d={portalPath}
              fill={`url(#${uid}-arch)`}
              stroke="rgba(255,160,55,0.9)"
              strokeWidth="2"
            />
            <path
              d={`M ${gOuterL + 4} ${springY - 2} Q ${gCx} ${archPeak + 6} ${gOuterR - 4} ${springY - 2}`}
              fill="none"
              stroke="rgba(255,190,80,0.98)"
              strokeWidth="4"
              className="gate-portal-neon"
            />
            <rect
              x={gOuterL + 5}
              y={springY}
              width="4"
              height={gFloor - springY - 2}
              fill="rgba(255,180,70,0.95)"
              className="gate-portal-neon"
            />
            <rect
              x={gOuterR - 9}
              y={springY}
              width="4"
              height={gFloor - springY - 2}
              fill="rgba(255,180,70,0.95)"
              className="gate-portal-neon"
            />
          </g>

          <ellipse
            cx={gCx}
            cy={lockY}
            rx="52"
            ry="48"
            fill={`url(#${uid}-aura)`}
            className="gate-portal-aura"
          />

          <g className="gate-portal-beams" filter={`url(#${uid}-glow)`}>
            {beams.map((y) => (
              <g key={y}>
                <line
                  x1={gInnerL + 6}
                  y1={y}
                  x2={gInnerR - 6}
                  y2={y}
                  stroke={`url(#${uid}-beam)`}
                  strokeWidth="6"
                  strokeLinecap="round"
                  opacity="0.4"
                />
                <line
                  x1={gInnerL + 6}
                  y1={y}
                  x2={gInnerR - 6}
                  y2={y}
                  stroke={`url(#${uid}-beam)`}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </g>
            ))}
          </g>

          {/* Cadeado do portão (grande) */}
          <g className="gate-portal-lock" transform={`translate(${gCx} ${lockY})`}>
            <circle
              className="gate-portal-lock-halo"
              r="34"
              fill="none"
              stroke="rgba(255,180,60,0.45)"
              strokeWidth="1.5"
            />
            <circle r="26" fill="rgba(8,8,12,0.94)" stroke="rgba(255,175,60,1)" strokeWidth="2.2" />
            <path
              className="gate-portal-shackle"
              d="M -11 -6 v -10 c 0 -5.5 4.2 -10 11 -10 s 11 4.5 11 10 V -6"
              fill="none"
              stroke="rgba(255,215,120,1)"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <rect
              x="-14"
              y="-6"
              width="28"
              height="22"
              rx="3.5"
              fill="#1a1410"
              stroke="rgba(255,175,60,0.98)"
              strokeWidth="2"
            />
            <circle cx="0" cy="2.5" r="3.2" fill="rgba(255,225,150,0.98)" />
            <rect x="-1.3" y="5" width="2.6" height="6" rx="0.8" fill="rgba(255,225,150,0.95)" />
          </g>

          {/* Chave — transform em user units do viewBox */}
          <g
            className="gate-portal-key"
            style={
              {
                transformBox: 'view-box',
                transformOrigin: '0px 0px',
                transform:
                  phase === 'approach' || phase === 'charge'
                    ? `translate(${gCx + 78}px, ${lockY}px) rotate(-18deg)`
                    : phase === 'insert'
                      ? `translate(${gCx}px, ${lockY}px) rotate(0deg)`
                      : `translate(${gCx}px, ${lockY}px) rotate(90deg)`,
                opacity: phase === 'open' || phase === 'fade' ? 0.25 : 1,
              } as CSSProperties
            }
          >
            <circle cx="22" cy="0" r="9" fill="none" stroke="#ffe08a" strokeWidth="3.5" />
            <rect
              x="-18"
              y="-3.2"
              width="34"
              height="6.4"
              rx="2"
              fill={`url(#${uid}-beam)`}
            />
            <path
              d="M -26 -3 L -14 -3 L -14 8 L -22 8 L -22 2 L -26 2 Z"
              fill="#ffd27a"
            />
          </g>

          <circle className="gate-portal-burst" cx={gCx} cy={lockY} r="10" />
        </svg>
      </div>

      <div className="gate-portal-copy">
        <p className="gate-portal-eyebrow">Sistema de segurança</p>
        <h2 className="gate-portal-title">{copy.title}</h2>
        <p className="gate-portal-sub">{copy.sub}</p>
      </div>
    </div>
  )

  return createPortal(node, document.querySelector('.phone-app') ?? document.body)
}
