import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import {
  buildScratchBoard,
  maxScratchMatchCount,
  scratchRewardForMatchCount,
  scratchSymbolMeta,
  SCRATCH_CELL_COUNT,
  type ScratchSymbolId,
} from '../data/scratchCard'
import { formatCoins } from '../utils/format'
import { CoinIcon } from './CoinIcon'

type SpecialCardScratchProps = {
  dateKey: string
  disabled?: boolean
  onWin: (reward: number) => void
}

const BRUSH = 22

export function SpecialCardScratch({ dateKey, disabled = false, onWin }: SpecialCardScratchProps) {
  const board = useMemo(() => buildScratchBoard(dateKey), [dateKey])
  const [revealed, setRevealed] = useState(() => Array.from({ length: SCRATCH_CELL_COUNT }, () => false))
  const [settled, setSettled] = useState(false)
  const [reward, setReward] = useState(0)
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([])
  const drawing = useRef(false)
  const activeCell = useRef<number | null>(null)
  const finished = useRef(false)

  const paintCover = (canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const w = canvas.width
    const h = canvas.height
    const grad = ctx.createLinearGradient(0, 0, w, h)
    grad.addColorStop(0, '#c4c4c8')
    grad.addColorStop(0.45, '#9a9aa3')
    grad.addColorStop(1, '#6e6e78')
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = 'rgba(255,255,255,0.22)'
    for (let i = 0; i < 10; i++) {
      const x = ((i * 47) % Math.max(1, w))
      const y = ((i * 73) % Math.max(1, h))
      ctx.beginPath()
      ctx.arc(x, y, 2 + (i % 3), 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = 'rgba(40,40,48,0.55)'
    ctx.font = '600 12px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('RASPE', w / 2, h / 2)
  }

  const syncCanvas = useCallback((index: number) => {
    const el = canvasRefs.current[index]
    if (!el || revealed[index] || settled) return
    const rect = el.getBoundingClientRect()
    if (rect.width < 2 || rect.height < 2) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const nextW = Math.max(1, Math.floor(rect.width * dpr))
    const nextH = Math.max(1, Math.floor(rect.height * dpr))
    if (el.width !== nextW || el.height !== nextH || el.dataset.ready !== '1') {
      el.width = nextW
      el.height = nextH
      paintCover(el)
      el.dataset.ready = '1'
    }
  }, [revealed, settled])

  useEffect(() => {
    for (let i = 0; i < SCRATCH_CELL_COUNT; i++) syncCanvas(i)
    const onResize = () => {
      for (let i = 0; i < SCRATCH_CELL_COUNT; i++) {
        const el = canvasRefs.current[i]
        if (el) el.dataset.ready = '0'
        syncCanvas(i)
      }
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [syncCanvas, board])

  const finishIfDone = useCallback(
    (nextRevealed: boolean[]) => {
      if (finished.current || !nextRevealed.every(Boolean)) return
      finished.current = true
      const match = maxScratchMatchCount(board)
      const won = scratchRewardForMatchCount(match)
      setReward(won)
      setSettled(true)
      window.setTimeout(() => onWin(won), 900)
    },
    [board, onWin],
  )

  const scratchAt = (index: number, clientX: number, clientY: number) => {
    if (disabled || settled || revealed[index]) return
    const canvas = canvasRefs.current[index]
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const rect = canvas.getBoundingClientRect()
    const x = ((clientX - rect.left) / rect.width) * canvas.width
    const y = ((clientY - rect.top) / rect.height) * canvas.height
    ctx.globalCompositeOperation = 'destination-out'
    ctx.beginPath()
    ctx.arc(x, y, BRUSH * (canvas.width / Math.max(1, rect.width)), 0, Math.PI * 2)
    ctx.fill()

    const sample = ctx.getImageData(0, 0, canvas.width, canvas.height).data
    let cleared = 0
    for (let i = 3; i < sample.length; i += 16) {
      if (sample[i]! < 40) cleared++
    }
    const total = Math.ceil(sample.length / 16)
    if (cleared / total > 0.55) {
      setRevealed((prev) => {
        if (prev[index]) return prev
        const next = [...prev]
        next[index] = true
        finishIfDone(next)
        return next
      })
    }
  }

  const onPointerDown = (index: number, e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (disabled || settled) return
    drawing.current = true
    activeCell.current = index
    e.currentTarget.setPointerCapture?.(e.pointerId)
    scratchAt(index, e.clientX, e.clientY)
  }

  const onPointerMove = (index: number, e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current || activeCell.current !== index) return
    scratchAt(index, e.clientX, e.clientY)
  }

  const onPointerUp = () => {
    drawing.current = false
    activeCell.current = null
  }

  return (
    <div className="scratch-card-panel" data-scratch-card>
      <p className="scratch-card-title">Raspadinha do treino</p>
      <p className="muted scratch-card-hint">
        Raspe as 9 células. 3 iguais = 30 · 4 = 40 · 5 = 50 · 6 = 60 moedas.
      </p>
      <div className="scratch-card-grid" role="list">
        {board.map((symbolId: ScratchSymbolId, index) => {
          const meta = scratchSymbolMeta(symbolId)
          return (
            <div
              key={`${symbolId}-${index}`}
              className={`scratch-card-cell${revealed[index] ? ' is-revealed' : ''}`}
              role="listitem"
            >
              <div className="scratch-card-symbol" aria-hidden>
                <span className="scratch-card-emoji">{meta.emoji}</span>
                <span className="scratch-card-symbol-label">{meta.label}</span>
              </div>
              {!revealed[index] && !settled ? (
                <canvas
                  className="scratch-card-cover"
                  ref={(el) => {
                    canvasRefs.current[index] = el
                    if (el) syncCanvas(index)
                  }}
                  onPointerDown={(e) => onPointerDown(index, e)}
                  onPointerMove={(e) => onPointerMove(index, e)}
                  onPointerUp={onPointerUp}
                  onPointerCancel={onPointerUp}
                />
              ) : null}
            </div>
          )
        })}
      </div>
      {settled ? (
        <div className="scratch-card-result" role="status">
          {reward > 0 ? (
            <>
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
          Reveladas {revealed.filter(Boolean).length}/{SCRATCH_CELL_COUNT}
        </p>
      )}
    </div>
  )
}
