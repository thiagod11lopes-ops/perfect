import { useEffect, useState } from 'react'

type DeckBriefTextProps = {
  text: string
  onDone?: () => void
}

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Typewriter + soft shine for the “O que fazer” brief. */
export function DeckBriefText({ text, onDone }: DeckBriefTextProps) {
  const [visible, setVisible] = useState(() => (prefersReducedMotion() ? text : ''))
  const [done, setDone] = useState(() => prefersReducedMotion() || text.length === 0)

  useEffect(() => {
    if (prefersReducedMotion() || text.length === 0) {
      setVisible(text)
      setDone(true)
      onDone?.()
      return
    }

    setVisible('')
    setDone(false)
    let i = 0
    const stepMs = text.length > 90 ? 16 : text.length > 55 ? 22 : 28
    const id = window.setInterval(() => {
      i += 1
      setVisible(text.slice(0, i))
      if (i >= text.length) {
        window.clearInterval(id)
        setDone(true)
        onDone?.()
      }
    }, stepMs)

    return () => window.clearInterval(id)
  }, [text, onDone])

  return (
    <p className={`deck-brief__text${done ? ' is-shimmer' : ' is-typing'}`} aria-label={text}>
      <span className="deck-brief__text-ghost" aria-hidden="true">
        {text}
      </span>
      <span className="deck-brief__text-live" aria-hidden="true">
        {visible}
        {!done ? <span className="deck-brief__caret" /> : null}
      </span>
    </p>
  )
}
