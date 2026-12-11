import type { DayGameId } from '../data/dayGames'
import { publicUrl } from '../utils/publicUrl'

type PreviewMedia =
  | { kind: 'image'; src: string }
  | { kind: 'video'; src: string; poster?: string }

const PREVIEW_BY_GAME: Partial<Record<DayGameId, PreviewMedia>> = {
  neonophis: {
    kind: 'video',
    src: '/games/perfect-snake/assets/gym-cobra-win.mp4',
    poster: '/games/perfect-snake/assets/gym-cobra-win.png',
  },
  'workout-vision': { kind: 'image', src: '/games/covers/workout-vision.png?v=body-scan-20260311' },
  'memory-match': { kind: 'image', src: '/games/covers/memory-match.png' },
  'word-search': { kind: 'image', src: '/games/covers/word-search.png' },
  quiz: { kind: 'image', src: '/games/covers/quiz.png' },
  'scratch-card': { kind: 'image', src: '/games/covers/scratch-card.png' },
  'slot-machine': { kind: 'image', src: '/games/covers/slot-machine.png' },
}

type Props = {
  gameId: DayGameId | null | undefined
  alt?: string
}

/** Preview do minijogo na intro da carta (print ou vídeo). */
export function GamePreviewShot({ gameId, alt }: Props) {
  if (!gameId) return null
  const media = PREVIEW_BY_GAME[gameId]
  if (!media) return null

  const hideOnError = (el: HTMLElement | null) => {
    const wrap = el?.closest('.game-preview-shot')
    if (wrap instanceof HTMLElement) wrap.hidden = true
  }

  if (media.kind === 'video') {
    return (
      <div className="game-preview-shot game-preview-shot--video">
        <video
          className="game-preview-shot__video"
          src={publicUrl(media.src)}
          poster={media.poster ? publicUrl(media.poster) : undefined}
          aria-label={alt ?? 'Vídeo do jogo'}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          controls={false}
          disablePictureInPicture
          onError={(e) => hideOnError(e.currentTarget)}
        />
      </div>
    )
  }

  return (
    <div className="game-preview-shot">
      <img
        className="game-preview-shot__img"
        src={publicUrl(media.src)}
        alt={alt ?? 'Print do jogo'}
        loading="lazy"
        draggable={false}
        onError={(e) => hideOnError(e.currentTarget)}
      />
    </div>
  )
}
