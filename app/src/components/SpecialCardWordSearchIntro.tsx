import { useCallback, useEffect, useState } from 'react'
import { CoinIcon } from './CoinIcon'
import { DeckBriefText } from './DeckBriefText'
import { GamePreviewShot } from './GamePreviewShot'
import { WORD_SEARCH_LEVELS, type WordSearchLevel } from '../data/wordSearchLevels'

type Props = {
  onPickLevel: (level: WordSearchLevel) => void
}

const INTRO_COPY =
  'Encontre os nomes dos exercícios na grade. Escolha o nível:'

/** Escolha de nível em tela cheia (modal), não no verso da carta. */
export function SpecialCardWordSearchIntro({ onPickLevel }: Props) {
  const [briefDone, setBriefDone] = useState(false)
  const [pulseIdx, setPulseIdx] = useState(0)

  const handleBriefDone = useCallback(() => {
    setBriefDone(true)
  }, [])

  useEffect(() => {
    if (!briefDone) return
    const id = window.setInterval(() => {
      setPulseIdx((i) => (i + 1) % WORD_SEARCH_LEVELS.length)
    }, 900)
    return () => window.clearInterval(id)
  }, [briefDone])

  return (
    <div className="skill-mission skill-mission--intro skill-mission--wordsearch skill-mission--wordsearch-intro">
      <div className="wordsearch-intro-brief deck-brief">
        <DeckBriefText text={INTRO_COPY} onDone={handleBriefDone} />
      </div>
      <GamePreviewShot gameId="word-search" alt="Caça-palavras" />
      <div className="wordsearch-level-pick memory-level-pick">
        {WORD_SEARCH_LEVELS.map((lv, index) => (
          <button
            key={lv.level}
            type="button"
            className={`wordsearch-level-pick-btn memory-level-pick-btn${
              briefDone && pulseIdx === index ? ' is-pulse' : ''
            }`}
            onClick={() => onPickLevel(lv.level)}
          >
            <span className="memory-level-pick-num">{lv.wordCount} palavras</span>
            <span className="memory-level-pick-meta">
              +{lv.reward} <CoinIcon size={18} />
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
