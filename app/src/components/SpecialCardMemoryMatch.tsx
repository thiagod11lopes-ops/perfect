import { useCallback, useEffect, useState } from 'react'
import { CoinIcon } from './CoinIcon'
import { DeckBriefText } from './DeckBriefText'
import { GamePreviewShot } from './GamePreviewShot'
import { MemoryMatchBoard } from './MemoryMatchBoard'
import {
  MEMORY_MATCH_LEVELS,
  memoryLevelDef,
  type MemoryMatchLevel,
} from '../data/memoryMatchLevels'

const INTRO_COPY =
  'Encontre os pares de exercícios em 1 minuto. Escolha o nível:'

export type MemoryMatchPhase = 'intro' | 'play'

export type MemoryMatchWinPayload = {
  totalReward: number
  lastLevel: MemoryMatchLevel
}

type Props = {
  phase: MemoryMatchPhase
  onPhaseChange: (phase: MemoryMatchPhase) => void
  onBusyChange?: (busy: boolean) => void
  onWin: (payload: MemoryMatchWinPayload) => void
  onExit?: () => void
}

export function SpecialCardMemoryMatch({
  phase,
  onPhaseChange,
  onBusyChange,
  onWin,
  onExit,
}: Props) {
  const [level, setLevel] = useState<MemoryMatchLevel>(1)
  const [boardKey, setBoardKey] = useState(0)
  const [briefDone, setBriefDone] = useState(false)
  const [pulseIdx, setPulseIdx] = useState(0)

  const handleBriefDone = useCallback(() => {
    setBriefDone(true)
  }, [])

  useEffect(() => {
    if (phase !== 'intro' || !briefDone) return
    const id = window.setInterval(() => {
      setPulseIdx((i) => (i + 1) % MEMORY_MATCH_LEVELS.length)
    }, 900)
    return () => window.clearInterval(id)
  }, [briefDone, phase])

  const startLevel = (lv: MemoryMatchLevel) => {
    setLevel(lv)
    setBoardKey((k) => k + 1)
    onPhaseChange('play')
    onBusyChange?.(true)
  }

  const handleBoardWin = (wonLevel: MemoryMatchLevel) => {
    const reward = memoryLevelDef(wonLevel).reward
    onBusyChange?.(false)
    onWin({ totalReward: reward, lastLevel: wonLevel })
  }

  if (phase === 'play') {
    return (
      <div className="skill-mission skill-mission--embed skill-mission--memory skill-mission--memory-play">
        <MemoryMatchBoard
          level={level}
          levelDef={memoryLevelDef(level)}
          boardKey={boardKey}
          onWin={(wonLevel) => handleBoardWin(wonLevel)}
          onRetry={() => setBoardKey((k) => k + 1)}
          onExit={() => {
            onBusyChange?.(false)
            onExit?.()
          }}
        />
      </div>
    )
  }

  return (
    <div className="skill-mission skill-mission--intro skill-mission--memory-intro">
      <div className="memory-intro-brief deck-brief">
        <DeckBriefText text={INTRO_COPY} onDone={handleBriefDone} />
      </div>
      <GamePreviewShot gameId="memory-match" alt="Memória do treino" />
      <div className="memory-level-pick">
        {MEMORY_MATCH_LEVELS.map((lv, index) => (
          <button
            key={lv.level}
            type="button"
            className={`memory-level-pick-btn${
              briefDone && pulseIdx === index ? ' is-pulse' : ''
            }`}
            onClick={() => startLevel(lv.level)}
          >
            <span className="memory-level-pick-num">Nível {lv.level}</span>
            <span className="memory-level-pick-meta">
              {lv.cards} cartas · +{lv.reward} <CoinIcon size={18} />
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
