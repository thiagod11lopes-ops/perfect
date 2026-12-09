import type { DayGameId } from '../data/dayGames'

type Props = {
  gameId: DayGameId | null
  title: string
}

/** Ilustração de capa por minijogo (verso → frente da carta). */
export function GameCoverArt({ gameId, title }: Props) {
  return (
    <div className={`game-cover-art game-cover-art--${gameId ?? 'default'}`} aria-hidden>
      <div className="game-cover-art__frame">
        {gameId === 'neonophis' ? (
          <NeonophisArt />
        ) : gameId === 'memory-match' ? (
          <MemoryArt />
        ) : gameId === 'word-search' ? (
          <WordSearchArt />
        ) : gameId === 'quiz' ? (
          <QuizArt />
        ) : gameId === 'scratch-card' ? (
          <ScratchArt />
        ) : gameId === 'workout-vision' ? (
          <WorkoutVisionArt />
        ) : gameId === 'slot-machine' ? (
          <RouletteArt />
        ) : (
          <DefaultArt />
        )}
      </div>
      <span className="game-cover-art__caption">{title.replace(/^✦\s*/, '')}</span>
    </div>
  )
}

function NeonophisArt() {
  return (
    <svg className="game-cover-art__svg" viewBox="0 0 200 160" fill="none">
      <rect width="200" height="160" rx="18" fill="url(#neoBg)" />
      <defs>
        <linearGradient id="neoBg" x1="20" y1="10" x2="180" y2="150">
          <stop stopColor="#10261c" />
          <stop offset="1" stopColor="#1d4d35" />
        </linearGradient>
      </defs>
      <circle cx="42" cy="38" r="4" fill="#6dffb0" opacity="0.7" />
      <circle cx="162" cy="48" r="3" fill="#ffe08a" opacity="0.8" />
      <path
        d="M34 98 C54 70, 78 70, 98 92 C118 114, 142 114, 168 88"
        stroke="#6dffb0"
        strokeWidth="10"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="168" cy="88" r="11" fill="#ffd35a" stroke="#fff4c8" strokeWidth="2" />
      <path d="M164 84 h8 M168 80 v8" stroke="#8a5a00" strokeWidth="1.6" />
    </svg>
  )
}

function MemoryArt() {
  return (
    <svg className="game-cover-art__svg" viewBox="0 0 200 160" fill="none">
      <rect width="200" height="160" rx="18" fill="#1a1420" />
      <rect x="28" y="34" width="58" height="72" rx="10" fill="#2b2140" stroke="#c9a0ff" strokeWidth="2" />
      <rect x="72" y="46" width="58" height="72" rx="10" fill="#35284d" stroke="#ffd35a" strokeWidth="2" />
      <rect x="116" y="34" width="58" height="72" rx="10" fill="#2b2140" stroke="#7ad7ff" strokeWidth="2" />
      <circle cx="57" cy="70" r="10" fill="#c9a0ff" opacity="0.85" />
      <circle cx="101" cy="82" r="10" fill="#ffd35a" opacity="0.9" />
      <circle cx="145" cy="70" r="10" fill="#7ad7ff" opacity="0.85" />
    </svg>
  )
}

function WordSearchArt() {
  return (
    <svg className="game-cover-art__svg" viewBox="0 0 200 160" fill="none">
      <rect width="200" height="160" rx="18" fill="#121820" />
      {[0, 1, 2, 3, 4].map((row) =>
        [0, 1, 2, 3, 4].map((col) => (
          <rect
            key={`${row}-${col}`}
            x={36 + col * 26}
            y={28 + row * 22}
            width="22"
            height="18"
            rx="4"
            fill={row === 2 && col >= 1 && col <= 3 ? '#3ecf8e' : '#243040'}
            opacity={row === 2 && col >= 1 && col <= 3 ? 0.95 : 0.75}
          />
        )),
      )}
    </svg>
  )
}

function QuizArt() {
  return (
    <svg className="game-cover-art__svg" viewBox="0 0 200 160" fill="none">
      <rect width="200" height="160" rx="18" fill="#1b1520" />
      <rect x="48" y="28" width="104" height="64" rx="12" fill="#2a2035" stroke="#ffb45c" strokeWidth="2" />
      <circle cx="100" cy="60" r="16" fill="#ffb45c" opacity="0.9" />
      <text x="100" y="66" textAnchor="middle" fill="#2a1608" fontSize="22" fontWeight="800">
        ?
      </text>
      <rect x="40" y="108" width="50" height="18" rx="6" fill="#3a2a18" />
      <rect x="110" y="108" width="50" height="18" rx="6" fill="#3a2a18" />
    </svg>
  )
}

function ScratchArt() {
  return (
    <svg className="game-cover-art__svg" viewBox="0 0 200 160" fill="none">
      <rect width="200" height="160" rx="18" fill="#201810" />
      {[0, 1, 2].map((row) =>
        [0, 1, 2].map((col) => (
          <rect
            key={`${row}-${col}`}
            x={44 + col * 40}
            y={28 + row * 36}
            width="32"
            height="28"
            rx="6"
            fill={row === 1 && col === 1 ? '#ffe0a0' : '#8a6a38'}
            stroke="#ffd29a"
            strokeWidth="1.5"
          />
        )),
      )}
      <path d="M54 120 C90 96, 130 96, 160 118" stroke="#fff4d4" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

function WorkoutVisionArt() {
  return (
    <svg className="game-cover-art__svg" viewBox="0 0 200 160" fill="none">
      <rect width="200" height="160" rx="18" fill="#14181f" />
      <rect x="52" y="26" width="96" height="108" rx="16" fill="#222833" stroke="#7ad7ff" strokeWidth="3" />
      <circle cx="100" cy="78" r="28" stroke="#7ad7ff" strokeWidth="3" fill="rgba(122,215,255,0.12)" />
      <path d="M88 78 L98 88 L116 68" stroke="#6dffb0" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function RouletteArt() {
  return (
    <svg className="game-cover-art__svg" viewBox="0 0 200 160" fill="none">
      <rect width="200" height="160" rx="18" fill="#1a1210" />
      <circle cx="100" cy="78" r="46" fill="#3a1d12" stroke="#ffb45c" strokeWidth="4" />
      <path d="M100 32 L100 124" stroke="#ffd29a" strokeWidth="2" />
      <path d="M54 78 L146 78" stroke="#ffd29a" strokeWidth="2" />
      <circle cx="100" cy="78" r="10" fill="#ffd35a" />
    </svg>
  )
}

function DefaultArt() {
  return (
    <svg className="game-cover-art__svg" viewBox="0 0 200 160" fill="none">
      <rect width="200" height="160" rx="18" fill="#18140f" />
      <circle cx="100" cy="72" r="36" fill="#ffd35a" opacity="0.9" />
      <path
        d="M100 42 L108 62 L130 62 L112 76 L120 98 L100 84 L80 98 L88 76 L70 62 L92 62 Z"
        fill="#fff4d4"
      />
    </svg>
  )
}
