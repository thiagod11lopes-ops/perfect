import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  buildScratchBoard,
  maxScratchMatchCount,
  scratchRewardForMatchCount,
  scratchSymbolMeta,
  winningScratchSymbol,
  type ScratchSymbolId,
} from '../data/scratchCard'
import { formatCoins } from '../utils/format'
import { CoinIcon } from './CoinIcon'
import { DayChallengeBackArt } from './DayChallengeBackArt'
import { DeckBriefText } from './DeckBriefText'
import { GamePreviewShot } from './GamePreviewShot'

type SpecialCardScratchProps = {
  dateKey: string
  onWin: (reward: number) => void
  onBusyChange?: (busy: boolean) => void
}

type ScratchPhase = 'intro' | 'play'

const BRUSH = 38
/** Completa e dispara moedas a partir de 95% raspado. */
const COMPLETE_RATIO = 0.95
/** 5 brilhos sincronizados nas cartas iguais antes das moedas. */
const WINNER_GLOW_MS = 2800
const INTRO_COPY = 'Raspe a carta e descubra os símbolos do treino.'

export function SpecialCardScratch({
  dateKey,
  onWin,
  onBusyChange,
}: SpecialCardScratchProps) {
  const [board, setBoard] = useState<ScratchSymbolId[]>(() =>
    buildScratchBoard(dateKey, 'preview'),
  )
  const matchCount = useMemo(() => maxScratchMatchCount(board), [board])
  const winnerId = useMemo(() => winningScratchSymbol(board), [board])
  const [phase, setPhase] = useState<ScratchPhase>('intro')
  const [briefDone, setBriefDone] = useState(false)
  const [scratchPct, setScratchPct] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [settled, setSettled] = useState(false)
  const [reward, setReward] = useState(0)
  const shellRef = useRef<HTMLDivElement | null>(null)
  const coverBackRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const drawing = useRef(false)
  const finished = useRef(false)
  const revealedRef = useRef(false)
  const settledRef = useRef(false)
  const coverLockedRef = useRef(false)
  const lastPctRef = useRef(0)
  const lastSampleAt = useRef(0)
  const maskRafRef = useRef(0)
  const winDelayRef = useRef(0)
  const boardRef = useRef(board)

  revealedRef.current = revealed
  settledRef.current = settled
  boardRef.current = board

  useEffect(() => {
    return () => {
      if (winDelayRef.current) window.clearTimeout(winDelayRef.current)
    }
  }, [])

  const handleBriefDone = useCallback(() => {
    setBriefDone(true)
  }, [])

  const startPlay = () => {
    const playSeed = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`
    const nextBoard = buildScratchBoard(dateKey, playSeed)
    boardRef.current = nextBoard
    setBoard(nextBoard)
    finished.current = false
    coverLockedRef.current = false
    lastPctRef.current = 0
    setScratchPct(0)
    setRevealed(false)
    setSettled(false)
    setReward(0)
    setPhase('play')
    onBusyChange?.(true)
  }

  /** Máscara alfa: branco = verso visível; buracos = símbolos. */
  const applyCoverMask = useCallback(() => {
    const canvas = canvasRef.current
    const back = coverBackRef.current
    if (!canvas || !back || canvas.width < 2 || canvas.height < 2) return
    const url = canvas.toDataURL('image/png')
    back.style.webkitMaskImage = `url(${url})`
    back.style.maskImage = `url(${url})`
    back.style.webkitMaskSize = '100% 100%'
    back.style.maskSize = '100% 100%'
    back.style.webkitMaskRepeat = 'no-repeat'
    back.style.maskRepeat = 'no-repeat'
  }, [])

  const scheduleCoverMask = useCallback(() => {
    if (maskRafRef.current) return
    maskRafRef.current = window.requestAnimationFrame(() => {
      maskRafRef.current = 0
      applyCoverMask()
    })
  }, [applyCoverMask])

  /** Canvas invisível só guarda a máscara de raspagem; o verso HTML é o visual real. */
  const paintMask = (canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    const w = canvas.width
    const h = canvas.height
    if (w < 2 || h < 2) return
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)
  }

  const syncCanvas = useCallback(() => {
    if (coverLockedRef.current) return
    const el = canvasRef.current
    const shell = shellRef.current
    if (!el || !shell || revealedRef.current || settledRef.current) return
    const rect = shell.getBoundingClientRect()
    if (rect.width < 2 || rect.height < 2) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const nextW = Math.max(1, Math.floor(rect.width * dpr))
    const nextH = Math.max(1, Math.floor(rect.height * dpr))
    el.width = nextW
    el.height = nextH
    paintMask(el)
    applyCoverMask()
    coverLockedRef.current = true
  }, [applyCoverMask])

  useEffect(() => {
    if (phase !== 'play') return
    coverLockedRef.current = false
    let frame = 0
    const measure = () => {
      syncCanvas()
      frame = window.requestAnimationFrame(() => syncCanvas())
    }
    measure()

    const shell = shellRef.current
    const ro =
      shell && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (coverLockedRef.current) return
            syncCanvas()
          })
        : null
    if (shell && ro) ro.observe(shell)

    return () => {
      window.cancelAnimationFrame(frame)
      if (maskRafRef.current) window.cancelAnimationFrame(maskRafRef.current)
      maskRafRef.current = 0
      ro?.disconnect()
    }
  }, [syncCanvas, phase])

  const onWinRef = useRef(onWin)
  onWinRef.current = onWin

  const finishReveal = useCallback(() => {
    if (finished.current) return
    finished.current = true
    setScratchPct(100)
    setRevealed(true)
    const match = maxScratchMatchCount(boardRef.current)
    const won = scratchRewardForMatchCount(match)
    setReward(won)
    setSettled(true)

    if (winDelayRef.current) window.clearTimeout(winDelayRef.current)
    // Com prêmio: 5 brilhos nas cartas iguais, depois moedas.
    // Sem prêmio: só um instante para ver o tabuleiro e fechar.
    const delay = won > 0 ? WINNER_GLOW_MS : 420
    winDelayRef.current = window.setTimeout(() => {
      winDelayRef.current = 0
      onWinRef.current(won)
    }, delay)
  }, [])

  const measureCleared = (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => {
    const sample = ctx.getImageData(0, 0, canvas.width, canvas.height).data
    let cleared = 0
    const step = 16
    for (let i = 3; i < sample.length; i += step) {
      if (sample[i]! < 40) cleared++
    }
    const total = Math.ceil(sample.length / step)
    return total > 0 ? cleared / total : 0
  }

  const scratchAt = (clientX: number, clientY: number) => {
    if (settledRef.current || revealedRef.current || finished.current) return
    const canvas = canvasRef.current
    if (!canvas || canvas.width < 2 || canvas.height < 2) return
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    const rect = canvas.getBoundingClientRect()
    if (rect.width < 2 || rect.height < 2) return

    coverLockedRef.current = true

    const x = ((clientX - rect.left) / rect.width) * canvas.width
    const y = ((clientY - rect.top) / rect.height) * canvas.height
    const radius = BRUSH * (canvas.width / Math.max(1, rect.width))

    ctx.globalCompositeOperation = 'destination-out'
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
    scheduleCoverMask()

    const now = performance.now()
    if (now - lastSampleAt.current < 32) return
    lastSampleAt.current = now

    try {
      const ratio = measureCleared(ctx, canvas)
      // Barra chega a 100% no limiar de conclusão (capa praticamente toda raspada).
      const pct = Math.min(100, Math.floor((ratio / COMPLETE_RATIO) * 100))
      if (pct !== lastPctRef.current) {
        lastPctRef.current = pct
        setScratchPct(pct)
      }
      if (ratio >= COMPLETE_RATIO) finishReveal()
    } catch {
      /* keep scratching */
    }
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (settledRef.current || revealedRef.current || finished.current) return
    e.preventDefault()
    drawing.current = true
    e.currentTarget.setPointerCapture?.(e.pointerId)
    scratchAt(e.clientX, e.clientY)
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return
    e.preventDefault()
    scratchAt(e.clientX, e.clientY)
  }

  const sampleProgress = () => {
    if (settledRef.current || revealedRef.current || finished.current) return
    const canvas = canvasRef.current
    if (!canvas || canvas.width < 2 || canvas.height < 2) return
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    scheduleCoverMask()
    try {
      const ratio = measureCleared(ctx, canvas)
      const pct = Math.min(100, Math.floor((ratio / COMPLETE_RATIO) * 100))
      if (pct !== lastPctRef.current) {
        lastPctRef.current = pct
        setScratchPct(pct)
      }
      if (ratio >= COMPLETE_RATIO) finishReveal()
    } catch {
      /* ignore */
    }
  }

  const onPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    drawing.current = false
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId)
    } catch {
      /* already released */
    }
    sampleProgress()
  }

  if (phase === 'intro') {
    return (
      <div className="skill-mission skill-mission--intro skill-mission--scratch-intro">
        <div className="scratch-intro-brief deck-brief">
          <DeckBriefText text={INTRO_COPY} onDone={handleBriefDone} />
        </div>
        <GamePreviewShot gameId="scratch-card" alt="Raspadinha do treino" />
        <button
          type="button"
          className={`btn btn-primary btn-block skill-mission-start scratch-intro-start${
            briefDone ? ' is-pulse' : ''
          }`}
          onClick={startPlay}
        >
          Raspar agora
        </button>
      </div>
    )
  }

  const displayPct = settled ? 100 : scratchPct

  return (
    <div className="scratch-card-panel scratch-card-panel--single" data-scratch-card>
      <div
        className={`scratch-progress${displayPct >= 100 ? ' is-complete' : ''}`}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={displayPct}
        aria-label="Progresso da raspagem"
      >
        <div className="scratch-progress__meta">
          <span>Raspado</span>
          <strong>{displayPct}%</strong>
        </div>
        <div className="scratch-progress__track">
          <div
            className="scratch-progress__fill"
            style={{ width: `${displayPct}%` }}
          />
        </div>
      </div>

      <div
        className={`scratch-single-card${revealed ? ' is-revealed' : ''}${
          settled ? ' is-settled' : ''
        }`}
      >
        <div className="scratch-single-card__shell" ref={shellRef}>
          <div className="scratch-single-card__face">
            <div className="scratch-card-grid scratch-card-grid--inner" role="list">
              {board.map((symbolId: ScratchSymbolId, index) => {
                const meta = scratchSymbolMeta(symbolId)
                const isWinner =
                  settled && winnerId != null && symbolId === winnerId
                return (
                  <div
                    key={`${symbolId}-${index}`}
                    className={[
                      'scratch-card-cell',
                      revealed ? 'is-revealed' : '',
                      isWinner ? 'is-winner' : '',
                      settled && !isWinner && winnerId ? 'is-dim' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    role="listitem"
                    aria-label={meta.label}
                  >
                    <div className="scratch-card-symbol">
                      <div className="scratch-card-media">
                        <video
                          className="scratch-card-video"
                          src={meta.faceSrc}
                          poster={meta.posterSrc}
                          autoPlay={revealed || settled}
                          loop
                          muted
                          playsInline
                          preload={revealed || settled ? 'auto' : 'metadata'}
                          aria-hidden
                        />
                      </div>
                      <span className="scratch-card-symbol-label">{meta.label}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {!revealed && !settled ? (
            <div className="scratch-single-card__cover deck-card is-day-challenge">
              {/* Mesmo verso das cartas-estrela / trabalho do baralho */}
              <div
                className="deck-card-back scratch-deck-back"
                ref={coverBackRef}
                aria-hidden
              >
                <div className="deck-back-pattern" />
                <DayChallengeBackArt large />
                <span className="deck-back-label is-day-challenge-label">Raspadinha</span>
              </div>
              <canvas
                className="scratch-card-cover scratch-single-card__canvas scratch-single-card__canvas--mask"
                aria-label="Raspe para revelar"
                ref={canvasRef}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
              />
            </div>
          ) : null}
        </div>
      </div>

      {settled ? (
        <div
          className={`scratch-card-result${reward > 0 ? ' is-win' : ' is-miss'}`}
          role="status"
        >
          {reward > 0 ? (
            <>
              <span className="scratch-card-result__badge">
                {matchCount} iguais
              </span>
              <strong>Prêmio</strong>
              <span className="scratch-card-reward">
                +{formatCoins(reward)} <CoinIcon />
              </span>
            </>
          ) : (
            <p className="muted">Nenhum trio desta vez — volte no próximo descanso.</p>
          )}
        </div>
      ) : (
        <p className="muted scratch-card-progress">
          Raspe a carta até 95% para revelar o prêmio
        </p>
      )}
    </div>
  )
}
