import type { DayGameId } from '../data/dayGames'
import { publicUrl } from '../utils/publicUrl'

const COVER_BY_GAME: Partial<Record<DayGameId, string>> = {
  neonophis: '/games/covers/neonophis.png',
  'workout-vision': '/games/covers/workout-vision.png',
  'memory-match': '/games/covers/memory-match.png',
  'word-search': '/games/covers/word-search.png',
  quiz: '/games/covers/quiz.png',
  'scratch-card': '/games/covers/scratch-card.png',
  'slot-machine': '/games/covers/slot-machine.png',
}

type Props = {
  gameId: DayGameId | null | undefined
  alt?: string
}

/** Print real do minijogo exibido na intro da carta. */
export function GamePreviewShot({ gameId, alt }: Props) {
  if (!gameId) return null
  const src = COVER_BY_GAME[gameId]
  if (!src) return null
  return (
    <div className="game-preview-shot">
      <img
        className="game-preview-shot__img"
        src={publicUrl(src)}
        alt={alt ?? 'Print do jogo'}
        loading="lazy"
        draggable={false}
        onError={(e) => {
          const wrap = e.currentTarget.closest('.game-preview-shot')
          if (wrap instanceof HTMLElement) wrap.hidden = true
        }}
      />
    </div>
  )
}
