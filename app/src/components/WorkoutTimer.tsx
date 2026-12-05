import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

type Phase =
  | 'rest'
  | 'prompt'
  | 'play'
  | 'cardio-prompt'
  | 'cardio-countdown'
  | 'cardio-go'
  | 'cardio-play'
  | 'continuous-prompt'
  | 'continuous-countdown'
  | 'continuous-go'
  | 'continuous-play'
  | 'bridge-prep'

const GUIDED_JACKS_PRESTART_SECONDS = 5
const GUIDED_JACKS_GO_SECONDS = 2
const GUIDED_BRIDGE_PREP_SECONDS = 8
const GUIDED_BRIDGE_REST_SECONDS = 60

function JacksClockFace({
  secondsLeft,
  totalSeconds,
}: {
  secondsLeft: number
  totalSeconds: number
}) {
  const r = 52
  const c = 2 * Math.PI * r
  const elapsed = Math.max(0, totalSeconds - secondsLeft)
  const offset = c * (1 - elapsed / totalSeconds)

  return (
    <div className="rest-timer-jacks-clock" aria-hidden={secondsLeft <= 0}>
      <svg className="rest-timer-jacks-clock-svg" viewBox="0 0 120 120">
        <circle className="rest-timer-jacks-clock-track" cx="60" cy="60" r={r} />
        <circle
          className="rest-timer-jacks-clock-progress"
          cx="60"
          cy="60"
          r={r}
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
        <circle className="rest-timer-jacks-clock-hand-shadow" cx="60" cy="60" r="4" />
      </svg>
      <p className="rest-timer-jacks-clock-num" key={secondsLeft}>
        {secondsLeft}
      </p>
    </div>
  )
}

/** O que vem depois do descanso. */
type AfterRest = 'prompt' | 'cardio-prompt' | 'continuous-prompt' | 'complete'

function format(total: number) {
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/** Extrai segundos de descanso a partir do texto “Depois” (ex.: “1 min descanso + …”). */
export function parseRestSeconds(after: string, fallback = 60): number {
  const m = /(\d+)\s*min(?:uto)?s?\s*descanso/i.exec(after)
  if (m) return Math.max(1, Number(m[1]) * 60)
  const sec = /(\d+)\s*s(?:eg(?:undos?)?)?\s*descanso/i.exec(after)
  if (sec) return Math.max(1, Number(sec[1]))
  return fallback
}

/** Extrai o número de séries de textos como “3 × 10 • força”. */
export function parseSetsCount(sets: string, fallback = 3): number {
  const m = /(\d+)\s*[x×]/i.exec(sets)
  if (m) return Math.max(1, Number(m[1]))
  return fallback
}

/** Extrai nome + rounds × segundos de “Polichinelos | 2 × 45 s”. */
export function parseActiveCardio(activeCardio: string): {
  name: string
  rounds: number
  seconds: number
} {
  const raw = activeCardio.trim()
  const timed =
    /^(.+?)\s*\|\s*(\d+)\s*[x×]\s*(\d+)\s*s(?:eg(?:undos?)?)?\s*$/i.exec(raw) ||
    /^(.+?)\s+(\d+)\s*[x×]\s*(\d+)\s*s(?:eg(?:undos?)?)?\s*$/i.exec(raw)
  if (timed) {
    return {
      name: timed[1].trim(),
      rounds: Math.max(1, Number(timed[2])),
      seconds: Math.max(1, Number(timed[3])),
    }
  }
  const onlyTime = /(\d+)\s*[x×]\s*(\d+)\s*s(?:eg(?:undos?)?)?/i.exec(raw)
  if (onlyTime) {
    return {
      name: raw.replace(onlyTime[0], '').replace(/\|/g, '').trim() || 'Cardio ativo',
      rounds: Math.max(1, Number(onlyTime[1])),
      seconds: Math.max(1, Number(onlyTime[2])),
    }
  }
  return { name: raw || 'Cardio ativo', rounds: 1, seconds: 45 }
}

/** Extrai cardio contínuo de “1 min descanso + 3 min esteira”. */
export function parseContinuousCardio(after: string): { name: string; seconds: number } {
  const m =
    /(\d+)\s*min(?:uto)?s?\s+(esteira|bicicleta|el[ií]ptico|bike|marcha(?:\s+\w+)*)/i.exec(
      after,
    )
  if (m) {
    const raw = m[2]
    const name = raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase()
    return { name, seconds: Math.max(1, Number(m[1]) * 60) }
  }
  return { name: 'Cardio contínuo', seconds: 180 }
}

export function TimerIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M9 2.75h6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M12 2.75v2.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="12" cy="13.25" r="7.5" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 9.5v4l2.6 1.6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function PlayIcon() {
  return (
    <svg className="rest-timer-play-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M8 5.14v13.72L19.12 12 8 5.14Z" />
    </svg>
  )
}

function PauseIcon() {
  return (
    <svg className="rest-timer-play-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M6 5h4v14H6V5Zm8 0h4v14h-4V5Z" />
    </svg>
  )
}

function lockScroll() {
  const body = document.body
  const phone = document.querySelector('.phone-app') as HTMLElement | null
  const mains = [
    ...document.querySelectorAll<HTMLElement>('.phone-app .mobile-main, .phone-app .main, .app-shell'),
  ]
  const prev = {
    bodyOverflow: body.style.overflow,
    bodyTouch: body.style.touchAction,
    phoneOverflow: phone?.style.overflow ?? '',
    mains: mains.map((el) => ({
      el,
      overflow: el.style.overflow,
      overflowY: el.style.overflowY,
      touchAction: el.style.touchAction,
    })),
  }
  body.style.overflow = 'hidden'
  body.style.touchAction = 'none'
  if (phone) phone.style.overflow = 'hidden'
  mains.forEach((el) => {
    el.style.overflow = 'hidden'
    el.style.overflowY = 'hidden'
    el.style.touchAction = 'none'
  })
  return () => {
    body.style.overflow = prev.bodyOverflow
    body.style.touchAction = prev.bodyTouch
    if (phone) phone.style.overflow = prev.phoneOverflow
    prev.mains.forEach(({ el, overflow, overflowY, touchAction }) => {
      el.style.overflow = overflow
      el.style.overflowY = overflowY
      el.style.touchAction = touchAction
    })
  }
}

function ordinalSetLabel(n: number) {
  return `${n}ª`
}

function formatLoadLabel(value?: string, unit?: 'kg' | 'placas') {
  const raw = (value ?? '').trim()
  if (!raw) return ''
  return unit === 'placas' ? `${raw} placas` : `${raw} kg`
}

export function WorkoutTimer({
  restSeconds,
  totalSets,
  exerciseName,
  activeCardio,
  afterText,
  stillSrc,
  animationSrc,
  loadValue,
  loadUnit = 'kg',
  entry = 'after-set',
  guidedMode = false,
  cardioVideoSrc,
  treadmillVideoSrc,
  nextBlockExercise,
  onClose,
  onAllSetsComplete,
  onTransitionRestComplete,
}: {
  restSeconds: number
  totalSets: number
  exerciseName: string
  activeCardio: string
  afterText: string
  stillSrc?: string
  animationSrc?: string
  loadValue?: string
  loadUnit?: 'kg' | 'placas'
  /** fresh = 1ª série · after-set = descanso entre séries · transition = descanso entre blocos */
  entry?: 'after-set' | 'fresh' | 'transition'
  /** Modo guiado: cardio ativo/contínuo com vídeo com cronômetro após play (sem descanso entre séries de força). */
  guidedMode?: boolean
  cardioVideoSrc?: string
  treadmillVideoSrc?: string
  /** Nome do exercício do próximo bloco (bridge pós-esteira). */
  nextBlockExercise?: string
  onClose: () => void
  onAllSetsComplete?: () => void
  /** Descanso entre blocos terminou — não abre o próximo bloco automaticamente. */
  onTransitionRestComplete?: () => void
}) {
  const cardio = useMemo(() => parseActiveCardio(activeCardio), [activeCardio])
  const continuous = useMemo(() => parseContinuousCardio(afterText), [afterText])

  const startsOnRest = entry !== 'fresh'
  const initialSet = entry === 'after-set' ? 2 : 1

  const [phase, setPhase] = useState<Phase>(startsOnRest ? 'rest' : 'prompt')
  const [nextSet, setNextSet] = useState(initialSet)
  const [cardioRound, setCardioRound] = useState(1)
  const [left, setLeft] = useState(Math.max(1, restSeconds))
  const [running, setRunning] = useState(startsOnRest)
  const [restPreview, setRestPreview] = useState(
    startsOnRest
      ? entry === 'transition'
        ? `Próximo bloco: ${exerciseName} · 1 de ${totalSets}`
        : `Próxima série: ${exerciseName} · 2 de ${totalSets}`
      : '',
  )
  /** No descanso, anima o próximo exercício de força quando for o caso. */
  const [restShowsExercise, setRestShowsExercise] = useState(startsOnRest)
  const [intervalLeft, setIntervalLeft] = useState(0)
  const [intervalRunning, setIntervalRunning] = useState(false)
  const [prestartLeft, setPrestartLeft] = useState(0)
  const [prestartRunning, setPrestartRunning] = useState(false)
  const [goLeft, setGoLeft] = useState(0)
  const [goRunning, setGoRunning] = useState(false)
  const [bridgePrepLeft, setBridgePrepLeft] = useState(0)
  const [bridgePrepRunning, setBridgePrepRunning] = useState(false)
  const intervalZeroHandledRef = useRef(false)
  const prestartZeroHandledRef = useRef(false)
  const goZeroHandledRef = useRef(false)
  const bridgePrepZeroHandledRef = useRef(false)
  const jacksVideoResetRef = useRef(false)
  const treadmillVideoResetRef = useRef(false)
  const cardioVideoRef = useRef<HTMLVideoElement>(null)
  const treadmillVideoRef = useRef<HTMLVideoElement>(null)

  const restSecondsRef = useRef(Math.max(1, restSeconds))
  restSecondsRef.current = Math.max(1, restSeconds)
  const afterRestRef = useRef<AfterRest>('prompt')
  const cardioRoundRef = useRef(1)
  const zeroHandledRef = useRef(false)
  const onAllSetsCompleteRef = useRef(onAllSetsComplete)
  onAllSetsCompleteRef.current = onAllSetsComplete
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const onTransitionRestCompleteRef = useRef(onTransitionRestComplete)
  onTransitionRestCompleteRef.current = onTransitionRestComplete
  const entryRef = useRef(entry)
  entryRef.current = entry

  const finishBlock = () => {
    if (onAllSetsCompleteRef.current) onAllSetsCompleteRef.current()
    else onCloseRef.current()
  }

  const previewFor = (after: AfterRest, followingSet: number | null, round: number) => {
    if (after === 'prompt' && followingSet != null) {
      return `Próxima série: ${exerciseName} · ${followingSet} de ${totalSets}`
    }
    if (after === 'cardio-prompt') {
      return `Próxima série: ${cardio.name} ${cardio.seconds}s · ${round} de ${cardio.rounds}`
    }
    if (after === 'continuous-prompt') {
      return `Próxima série: ${continuous.name} ${Math.round(continuous.seconds / 60)} min`
    }
    return ''
  }

  /** Cronômetro = somente descanso. */
  const beginRest = (followingSet: number | null, after: AfterRest) => {
    if (followingSet != null) setNextSet(followingSet)
    afterRestRef.current = after
    setRestShowsExercise(after === 'prompt')
    setRestPreview(previewFor(after, followingSet, cardioRoundRef.current))
    zeroHandledRef.current = false
    setLeft(restSecondsRef.current)
    setRunning(true)
    setPhase('rest')
  }

  const showCardioPrompt = (round: number) => {
    cardioRoundRef.current = round
    setCardioRound(round)
    setRunning(false)
    resetIntervalTimer()
    setPhase('cardio-prompt')
  }

  const showContinuousPrompt = () => {
    setRunning(false)
    setPhase('continuous-prompt')
  }

  useEffect(() => {
    if (entry === 'transition') {
      afterRestRef.current = 'prompt'
      zeroHandledRef.current = false
    }
  }, [entry])

  useEffect(() => {
    const unlock = lockScroll()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    const blockTouchScroll = (e: TouchEvent) => {
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('touchmove', blockTouchScroll, { passive: false })
    return () => {
      unlock()
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('touchmove', blockTouchScroll)
    }
  }, [onClose])

  // Countdown só no descanso
  useEffect(() => {
    if (phase !== 'rest' || !running) return
    const id = window.setInterval(() => {
      setLeft((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => window.clearInterval(id)
  }, [phase, running])

  // Modo guiado — contagem 5 s antes dos polichinelos / esteira
  useEffect(() => {
    const isPrestart =
      phase === 'cardio-countdown' || phase === 'continuous-countdown'
    if (!guidedMode || !isPrestart || !prestartRunning) return
    const id = window.setInterval(() => {
      setPrestartLeft((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => window.clearInterval(id)
  }, [guidedMode, phase, prestartRunning])

  useEffect(() => {
    const isPrestart =
      phase === 'cardio-countdown' || phase === 'continuous-countdown'
    if (!guidedMode || !isPrestart || !prestartRunning) return
    if (prestartLeft > 0) {
      prestartZeroHandledRef.current = false
      return
    }
    if (prestartZeroHandledRef.current) return
    prestartZeroHandledRef.current = true
    setPrestartRunning(false)
    goZeroHandledRef.current = false
    setGoLeft(GUIDED_JACKS_GO_SECONDS)
    setGoRunning(true)
    setPhase(phase === 'continuous-countdown' ? 'continuous-go' : 'cardio-go')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guidedMode, prestartLeft, prestartRunning, phase])

  useEffect(() => {
    const isGo = phase === 'cardio-go' || phase === 'continuous-go'
    if (!guidedMode || !isGo || !goRunning) return
    const id = window.setInterval(() => {
      setGoLeft((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => window.clearInterval(id)
  }, [guidedMode, phase, goRunning])

  useEffect(() => {
    const isGo = phase === 'cardio-go' || phase === 'continuous-go'
    if (!guidedMode || !isGo || !goRunning) return
    if (goLeft > 0) {
      goZeroHandledRef.current = false
      return
    }
    if (goZeroHandledRef.current) return
    goZeroHandledRef.current = true
    setGoRunning(false)
    if (phase === 'continuous-go') {
      treadmillVideoResetRef.current = true
      setPhase('continuous-play')
      startGuidedInterval(continuous.seconds)
      return
    }
    jacksVideoResetRef.current = true
    setPhase('cardio-play')
    startGuidedInterval(cardio.seconds)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guidedMode, goLeft, goRunning, phase])

  // Modo guiado — play após montar o <video> em cardio-play (evita ref inválido no fim do countdown)
  useEffect(() => {
    if (!guidedMode || !cardioVideoSrc) return
    if (phase !== 'cardio-play' || !intervalRunning) return

    const video = cardioVideoRef.current
    if (!video) return

    if (jacksVideoResetRef.current) {
      jacksVideoResetRef.current = false
      try {
        video.currentTime = 0
      } catch {
        /* ignore */
      }
    }

    const play = () => {
      void video.play().catch(() => {})
    }

    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      play()
      return
    }

    const onReady = () => play()
    video.addEventListener('loadeddata', onReady, { once: true })
    video.addEventListener('canplay', onReady, { once: true })
    return () => {
      video.removeEventListener('loadeddata', onReady)
      video.removeEventListener('canplay', onReady)
    }
  }, [guidedMode, cardioVideoSrc, phase, intervalRunning])

  // Pré-carrega o vídeo durante a contagem 5 s (mesmo elemento até os 42 s)
  useEffect(() => {
    if (!guidedMode || !cardioVideoSrc) return
    if (phase !== 'cardio-countdown' && phase !== 'cardio-go') return
    const video = cardioVideoRef.current
    if (!video) return

    if (phase === 'cardio-go') {
      video.pause()
      return
    }

    const warm = () => {
      video.pause()
      try {
        video.currentTime = 0
      } catch {
        /* ignore */
      }
      void video.load()
    }

    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) {
      warm()
      return
    }

    video.addEventListener('loadedmetadata', warm, { once: true })
    return () => {
      video.removeEventListener('loadedmetadata', warm)
    }
  }, [guidedMode, cardioVideoSrc, phase])

  // Pré-carrega o vídeo da esteira durante a contagem 5 s
  useEffect(() => {
    if (!guidedMode || !treadmillVideoSrc) return
    if (phase !== 'continuous-countdown' && phase !== 'continuous-go') return
    const video = treadmillVideoRef.current
    if (!video) return

    if (phase === 'continuous-go') {
      video.pause()
      return
    }

    const warm = () => {
      video.pause()
      try {
        video.currentTime = 0
      } catch {
        /* ignore */
      }
      void video.load()
    }

    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) {
      warm()
      return
    }

    video.addEventListener('loadedmetadata', warm, { once: true })
    return () => {
      video.removeEventListener('loadedmetadata', warm)
    }
  }, [guidedMode, treadmillVideoSrc, phase])

  // Modo guiado — esteira: play após montar vídeo nos 3 min
  useEffect(() => {
    if (!guidedMode || !treadmillVideoSrc) return
    if (phase !== 'continuous-play' || !intervalRunning) return

    const video = treadmillVideoRef.current
    if (!video) return

    if (treadmillVideoResetRef.current) {
      treadmillVideoResetRef.current = false
      try {
        video.currentTime = 0
      } catch {
        /* ignore */
      }
    }

    const play = () => {
      void video.play().catch(() => {})
    }

    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      play()
      return
    }

    const onReady = () => play()
    video.addEventListener('loadeddata', onReady, { once: true })
    video.addEventListener('canplay', onReady, { once: true })
    return () => {
      video.removeEventListener('loadeddata', onReady)
      video.removeEventListener('canplay', onReady)
    }
  }, [guidedMode, treadmillVideoSrc, phase, intervalRunning])

  // Modo guiado — polichinelos / esteira após play
  useEffect(() => {
    if (!guidedMode) return
    const isTimed =
      (phase === 'cardio-play' || phase === 'continuous-play') && intervalRunning
    if (!isTimed) return
    const id = window.setInterval(() => {
      setIntervalLeft((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => window.clearInterval(id)
  }, [guidedMode, phase, intervalRunning])

  useEffect(() => {
    if (!guidedMode || !intervalRunning) return
    if (intervalLeft > 0) {
      intervalZeroHandledRef.current = false
      return
    }
    if (intervalZeroHandledRef.current) return
    intervalZeroHandledRef.current = true
    setIntervalRunning(false)
    const video = cardioVideoRef.current
    if (video) video.pause()
    const treadmillVideo = treadmillVideoRef.current
    if (treadmillVideo) treadmillVideo.pause()

    if (phase === 'cardio-play') {
      setNextSet((s) => s + 1)
      setPhase('prompt')
      return
    }
    if (phase === 'continuous-play') {
      if (guidedMode) {
        bridgePrepZeroHandledRef.current = false
        setBridgePrepLeft(GUIDED_BRIDGE_PREP_SECONDS)
        setBridgePrepRunning(true)
        setPhase('bridge-prep')
        return
      }
      finishBlock()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guidedMode, intervalLeft, intervalRunning, phase])

  const beginGuidedBridgeRest = () => {
    afterRestRef.current = 'complete'
    setRestShowsExercise(false)
    setRestPreview(
      nextBlockExercise
        ? `Próximo bloco: ${nextBlockExercise}`
        : 'O próximo bloco já vai começar',
    )
    zeroHandledRef.current = false
    setLeft(GUIDED_BRIDGE_REST_SECONDS)
    setRunning(true)
    setPhase('rest')
  }

  // Modo guiado — modal 8 s após esteira, depois descanso 1 min
  useEffect(() => {
    if (!guidedMode || phase !== 'bridge-prep' || !bridgePrepRunning) return
    const id = window.setInterval(() => {
      setBridgePrepLeft((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => window.clearInterval(id)
  }, [guidedMode, phase, bridgePrepRunning])

  useEffect(() => {
    if (!guidedMode || phase !== 'bridge-prep' || !bridgePrepRunning) return
    if (bridgePrepLeft > 0) {
      bridgePrepZeroHandledRef.current = false
      return
    }
    if (bridgePrepZeroHandledRef.current) return
    bridgePrepZeroHandledRef.current = true
    setBridgePrepRunning(false)
    beginGuidedBridgeRest()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guidedMode, bridgePrepLeft, bridgePrepRunning, phase])

  // Transições quando o cronômetro de descanso zera
  useEffect(() => {
    if (left > 0) {
      zeroHandledRef.current = false
      return
    }
    if (phase !== 'rest') return
    if (zeroHandledRef.current) return
    zeroHandledRef.current = true
    setRunning(false)

    const after = afterRestRef.current
    if (after === 'prompt') {
      if (entryRef.current === 'transition') {
        onTransitionRestCompleteRef.current?.()
        return
      }
      if (nextSet > totalSets) {
        onCloseRef.current()
        return
      }
      setPhase('prompt')
      return
    }
    if (after === 'cardio-prompt') {
      showCardioPrompt(cardioRoundRef.current)
      return
    }
    if (after === 'continuous-prompt') {
      showContinuousPrompt()
      return
    }
    finishBlock()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, phase])

  const onOkPrompt = () => setPhase('play')

  const resetPrestart = () => {
    prestartZeroHandledRef.current = false
    goZeroHandledRef.current = false
    setPrestartLeft(0)
    setPrestartRunning(false)
    setGoLeft(0)
    setGoRunning(false)
  }

  const resetIntervalTimer = () => {
    intervalZeroHandledRef.current = false
    setIntervalLeft(0)
    setIntervalRunning(false)
    resetPrestart()
  }

  const onCardioOk = () => {
    resetIntervalTimer()
    if (guidedMode && cardioVideoSrc) {
      prestartZeroHandledRef.current = false
      setPrestartLeft(GUIDED_JACKS_PRESTART_SECONDS)
      setPrestartRunning(true)
      setPhase('cardio-countdown')
      return
    }
    setPhase('cardio-play')
  }

  const toggleGuidedCardioPause = () => {
    const video = cardioVideoRef.current
    if (intervalRunning) {
      setIntervalRunning(false)
      video?.pause()
      return
    }
    setIntervalRunning(true)
    void video?.play().catch(() => {})
  }

  const startGuidedInterval = (seconds: number) => {
    intervalZeroHandledRef.current = false
    setIntervalLeft(seconds)
    setIntervalRunning(true)
  }

  const onCardioPlayDone = () => {
    const round = cardioRoundRef.current
    if (round < cardio.rounds) {
      // descanso → próximo round de cardio ativo
      cardioRoundRef.current = round + 1
      setCardioRound(round + 1)
      beginRest(null, 'cardio-prompt')
      return
    }
    // último round → descanso → esteira (OK + Play, sem cronômetro)
    beginRest(null, 'continuous-prompt')
  }

  const onContinuousOk = () => {
    resetIntervalTimer()
    treadmillVideoResetRef.current = true
    setPhase('continuous-play')
  }

  const onContinuousIniciar = () => {
    resetIntervalTimer()
    if (guidedMode && treadmillVideoSrc) {
      prestartZeroHandledRef.current = false
      setPrestartLeft(GUIDED_JACKS_PRESTART_SECONDS)
      setPrestartRunning(true)
      setPhase('continuous-countdown')
      return
    }
    onContinuousOk()
  }

  const onContinuousPlayDone = () => {
    finishBlock()
  }

  const onPlayDone = () => {
    if (guidedMode) {
      if (nextSet < totalSets) {
        cardioRoundRef.current = nextSet
        setCardioRound(nextSet)
        showCardioPrompt(nextSet)
        return
      }
      showContinuousPrompt()
      return
    }
    if (nextSet >= totalSets) {
      cardioRoundRef.current = 1
      setCardioRound(1)
      beginRest(null, 'cardio-prompt')
      return
    }
    beginRest(nextSet + 1, 'prompt')
  }

  const still = stillSrc || (animationSrc ? animationSrc.replace(/-animacao\.mp4$/i, '-boneco.jpg') : undefined)
  const loadLabel = formatLoadLabel(loadValue, loadUnit)

  const timerSkipVisible =
    (phase === 'rest' && left > 0) ||
    (guidedMode && phase === 'bridge-prep' && bridgePrepRunning && bridgePrepLeft > 0) ||
    (guidedMode &&
      (phase === 'cardio-countdown' || phase === 'continuous-countdown') &&
      prestartRunning &&
      prestartLeft > 0) ||
    (guidedMode &&
      (phase === 'cardio-go' || phase === 'continuous-go') &&
      goRunning &&
      goLeft > 0) ||
    (guidedMode &&
      (phase === 'cardio-play' || phase === 'continuous-play') &&
      intervalRunning &&
      intervalLeft > 0)

  const skipActiveTimer = () => {
    if (phase === 'rest' && left > 0) {
      zeroHandledRef.current = false
      setRunning(false)
      setLeft(0)
      return
    }
    if (guidedMode && phase === 'bridge-prep' && bridgePrepLeft > 0) {
      bridgePrepZeroHandledRef.current = false
      setBridgePrepLeft(0)
      return
    }
    if (
      guidedMode &&
      (phase === 'cardio-countdown' || phase === 'continuous-countdown') &&
      prestartLeft > 0
    ) {
      prestartZeroHandledRef.current = false
      setPrestartLeft(0)
      return
    }
    if (
      guidedMode &&
      (phase === 'cardio-go' || phase === 'continuous-go') &&
      goLeft > 0
    ) {
      goZeroHandledRef.current = false
      setGoLeft(0)
      return
    }
    if (
      guidedMode &&
      (phase === 'cardio-play' || phase === 'continuous-play') &&
      intervalRunning &&
      intervalLeft > 0
    ) {
      intervalZeroHandledRef.current = false
      setIntervalLeft(0)
    }
  }

  const node = (
    <div
      className="rest-timer-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Cronômetro do bloco"
      onTouchMove={(e) => e.preventDefault()}
    >
      <button type="button" className="rest-timer-close" onClick={onClose} aria-label="Fechar">
        ×
      </button>

      {timerSkipVisible ? (
        <button
          type="button"
          className="rest-timer-skip-btn"
          onClick={skipActiveTimer}
          aria-label="Pular cronômetro"
          title="Pular cronômetro"
        >
          Pular
        </button>
      ) : null}

      {phase === 'rest' ? (
        <button
          type="button"
          className="rest-timer-display"
          onClick={() => setRunning((r) => !r)}
          aria-label={running ? 'Pausar' : 'Continuar'}
        >
          <span className="rest-timer-kicker">Descanso</span>
          <span className="rest-timer-time">{format(left)}</span>
          {restShowsExercise && animationSrc ? (
            <span className="rest-timer-next-media">
              <video
                className="rest-timer-next-anim"
                src={animationSrc}
                autoPlay
                loop
                muted
                playsInline
                aria-label={`Próximo exercício: ${exerciseName}`}
              />
            </span>
          ) : restShowsExercise && still ? (
            <span className="rest-timer-next-media">
              <img
                className="rest-timer-next-anim"
                src={still}
                alt={`Próximo exercício: ${exerciseName}`}
              />
            </span>
          ) : null}
          {restPreview ? <span className="rest-timer-preview">{restPreview}</span> : null}
          <span className="rest-timer-hint">{running ? 'toque para pausar' : 'toque para continuar'}</span>
        </button>
      ) : null}

      {phase === 'prompt' ? (
        <div className="rest-timer-prompt">
          {animationSrc ? (
            <video
              className="rest-timer-still"
              src={animationSrc}
              autoPlay
              loop
              muted
              playsInline
              aria-label={exerciseName}
            />
          ) : still ? (
            <img className="rest-timer-still" src={still} alt={exerciseName} />
          ) : (
            <div className="rest-timer-still rest-timer-still-fallback" aria-hidden />
          )}
          <p className="rest-timer-set-msg">Inicie a {ordinalSetLabel(nextSet)} Série</p>
          <p className="rest-timer-exercise">
            <span>{exerciseName}</span>
            {loadLabel ? <span className="rest-timer-load">{loadLabel}</span> : null}
          </p>
          <p className="rest-timer-sets-meta">
            Série {nextSet} de {totalSets}
          </p>
          <button type="button" className="btn btn-primary rest-timer-ok" onClick={onOkPrompt}>
            Iniciar Exercício
          </button>
        </div>
      ) : null}

      {phase === 'play' ? (
        <div className="rest-timer-play-stage">
          {animationSrc ? (
            <video
              className="rest-timer-play-video"
              src={animationSrc}
              autoPlay
              loop
              muted
              playsInline
              aria-label={exerciseName}
            />
          ) : still ? (
            <img className="rest-timer-play-video" src={still} alt={exerciseName} />
          ) : (
            <div className="rest-timer-play-video rest-timer-still-fallback" aria-hidden />
          )}
          <p className="rest-timer-play-exercise">
            <span>
              {guidedMode ? `${exerciseName} 10 repetições` : exerciseName}
            </span>
            {loadLabel ? <span className="rest-timer-load">{loadLabel}</span> : null}
          </p>
          {guidedMode ? (
            <button
              type="button"
              className="rest-timer-next-exercise-btn"
              onClick={onPlayDone}
              aria-label={
                nextSet < totalSets
                  ? `Próximo exercício: ${cardio.name}`
                  : `Próximo exercício: ${continuous.name}`
              }
            >
              <span className="rest-timer-next-exercise-btn-shine" aria-hidden />
              <span className="rest-timer-next-exercise-btn-label">Próximo Exercício</span>
            </button>
          ) : (
            <button
              type="button"
              className="rest-timer-play"
              onClick={onPlayDone}
              aria-label="Concluir série e iniciar descanso"
            >
              <span className="rest-timer-play-triangle">
                <PlayIcon />
              </span>
              <span className="rest-timer-play-label">
                Aperte play para iniciar o tempo de descanso
              </span>
            </button>
          )}
        </div>
      ) : null}

      {phase === 'cardio-prompt' ? (
        <div
          className={`rest-timer-prompt rest-timer-cardio${
            guidedMode && cardioVideoSrc ? ' rest-timer-jacks-prompt' : ''
          }`}
        >
          {guidedMode && cardioVideoSrc ? (
            <video
              className="rest-timer-still rest-timer-cardio-demo"
              src={cardioVideoSrc}
              autoPlay
              loop
              muted
              playsInline
              preload="auto"
              aria-label={`Demonstração: ${cardio.name}`}
            />
          ) : null}
          <p className="rest-timer-kicker">Cardio ativo</p>
          <p className="rest-timer-set-msg">
            {cardioRound} de {cardio.rounds}
          </p>
          <p className="rest-timer-cardio-task">
            {cardio.name} {cardio.seconds}s
          </p>
          <p className="rest-timer-sets-meta">
            {guidedMode && cardioVideoSrc
              ? `${cardioRound} de ${cardio.rounds} · ${cardio.rounds}×${cardio.seconds}s · toque INICIAR`
              : guidedMode
                ? `${cardioRound} de ${cardio.rounds} · ${cardio.rounds}×${cardio.seconds}s · toque OK para começar`
                : `${cardioRound} de ${cardio.rounds} · ${cardio.rounds}×${cardio.seconds}s · faça e toque OK`}
          </p>
          <button
            type="button"
            className={
              guidedMode && cardioVideoSrc ? 'rest-timer-iniciar-btn' : 'btn btn-primary rest-timer-ok'
            }
            onClick={onCardioOk}
          >
            {guidedMode && cardioVideoSrc ? 'INICIAR' : 'OK'}
          </button>
        </div>
      ) : null}

      {guidedMode &&
      cardioVideoSrc &&
      (phase === 'cardio-countdown' || phase === 'cardio-go' || phase === 'cardio-play') ? (
        <div
          className={`rest-timer-play-stage rest-timer-jacks-play${
            phase === 'cardio-countdown'
              ? ' rest-timer-jacks-stage is-jacks-prestart'
              : phase === 'cardio-go'
                ? ' is-jacks-go'
                : ''
          }`}
        >
          <video
            ref={cardioVideoRef}
            className="rest-timer-play-video"
            src={cardioVideoSrc}
            preload="auto"
            loop
            muted
            playsInline
            aria-label={cardio.name}
          />
          {phase === 'cardio-countdown' ? (
            <div className="rest-timer-jacks-attention" aria-live="polite">
              <p className="rest-timer-jacks-attention-label">Atenção</p>
              <JacksClockFace
                secondsLeft={prestartLeft}
                totalSeconds={GUIDED_JACKS_PRESTART_SECONDS}
              />
            </div>
          ) : phase === 'cardio-go' ? (
            <p className="rest-timer-jacks-go" aria-live="assertive">
              Vai
            </p>
          ) : (
            <>
              <p className="rest-timer-play-exercise">
                <span>
                  {cardio.name} · {cardio.seconds}s
                </span>
              </p>
              {intervalLeft > 0 ? (
                <div className="rest-timer-jacks-timer-stack">
                  <p className="rest-timer-time rest-timer-interval-time">{format(intervalLeft)}</p>
                  <button
                    type="button"
                    className="rest-timer-pause-btn"
                    onClick={toggleGuidedCardioPause}
                    aria-label={intervalRunning ? `Pausar ${cardio.name}` : `Continuar ${cardio.name}`}
                  >
                    <span className="rest-timer-play-triangle" aria-hidden>
                      {intervalRunning ? <PauseIcon /> : <PlayIcon />}
                    </span>
                    <span className="rest-timer-play-label">
                      {intervalRunning ? 'Pausar' : 'Continuar'}
                    </span>
                  </button>
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : phase === 'cardio-play' ? (
        <div className="rest-timer-play-stage">
          {animationSrc ? (
            <video
              className="rest-timer-play-video"
              src={animationSrc}
              autoPlay
              loop
              muted
              playsInline
              aria-label={exerciseName}
            />
          ) : still ? (
            <img className="rest-timer-play-video" src={still} alt={exerciseName} />
          ) : (
            <div className="rest-timer-play-video rest-timer-still-fallback" aria-hidden />
          )}
          <p className="rest-timer-play-exercise">
            <span>{exerciseName}</span>
            {loadLabel ? <span className="rest-timer-load">{loadLabel}</span> : null}
          </p>
          <button
            type="button"
            className="rest-timer-play"
            onClick={onCardioPlayDone}
            aria-label="Concluir cardio ativo e iniciar descanso"
          >
            <span className="rest-timer-play-triangle">
              <PlayIcon />
            </span>
            <span className="rest-timer-play-label">Aperte play para iniciar o tempo de descanso</span>
          </button>
        </div>
      ) : null}

      {phase === 'continuous-prompt' ? (
        <div
          className={`rest-timer-prompt rest-timer-cardio${
            guidedMode && treadmillVideoSrc ? ' rest-timer-treadmill-prompt' : ''
          }`}
        >
          {guidedMode && treadmillVideoSrc ? (
            <video
              className="rest-timer-still rest-timer-cardio-demo"
              src={treadmillVideoSrc}
              autoPlay
              loop
              muted
              playsInline
              preload="auto"
              aria-label={`Demonstração: ${continuous.name}`}
            />
          ) : null}
          <p className="rest-timer-kicker">Cardio contínuo</p>
          <p className="rest-timer-set-msg">{continuous.name}</p>
          <p className="rest-timer-cardio-task">
            {Math.round(continuous.seconds / 60)} min · {continuous.name}
          </p>
          <p className="rest-timer-sets-meta">
            {guidedMode && treadmillVideoSrc
              ? `Toque INICIAR para os ${Math.round(continuous.seconds / 60)} minutos`
              : 'Faça e toque OK'}
          </p>
          <button
            type="button"
            className={
              guidedMode && treadmillVideoSrc ? 'rest-timer-iniciar-btn' : 'btn btn-primary rest-timer-ok'
            }
            onClick={guidedMode && treadmillVideoSrc ? onContinuousIniciar : onContinuousOk}
          >
            {guidedMode && treadmillVideoSrc ? 'INICIAR' : 'OK'}
          </button>
        </div>
      ) : null}

      {guidedMode &&
      treadmillVideoSrc &&
      (phase === 'continuous-countdown' ||
        phase === 'continuous-go' ||
        phase === 'continuous-play') ? (
        <div
          className={`rest-timer-play-stage rest-timer-continuous-stage rest-timer-jacks-play rest-timer-treadmill-play${
            phase === 'continuous-countdown'
              ? ' rest-timer-jacks-stage is-jacks-prestart'
              : phase === 'continuous-go'
                ? ' is-jacks-go'
                : ''
          }`}
        >
          <video
            ref={treadmillVideoRef}
            className="rest-timer-play-video"
            src={treadmillVideoSrc}
            preload="auto"
            loop
            muted
            playsInline
            aria-label={continuous.name}
          />
          {phase === 'continuous-countdown' ? (
            <div className="rest-timer-jacks-attention" aria-live="polite">
              <p className="rest-timer-jacks-attention-label">Atenção</p>
              <JacksClockFace
                secondsLeft={prestartLeft}
                totalSeconds={GUIDED_JACKS_PRESTART_SECONDS}
              />
            </div>
          ) : phase === 'continuous-go' ? (
            <p className="rest-timer-jacks-go" aria-live="assertive">
              Vai
            </p>
          ) : (
            <>
              <p className="rest-timer-play-exercise">
                <span>
                  {continuous.name} · {Math.round(continuous.seconds / 60)} min
                </span>
              </p>
              {intervalLeft > 0 ? (
                <p className="rest-timer-time rest-timer-interval-time">{format(intervalLeft)}</p>
              ) : null}
            </>
          )}
        </div>
      ) : phase === 'continuous-play' ? (
        <div className="rest-timer-play-stage rest-timer-continuous-stage">
          <p className="rest-timer-kicker">Cardio contínuo</p>
          <p className="rest-timer-set-msg">{continuous.name}</p>
          <button
            type="button"
            className="rest-timer-play"
            onClick={onContinuousPlayDone}
            aria-label="Concluir cardio contínuo"
          >
            <span className="rest-timer-play-triangle">
              <PlayIcon />
            </span>
            <span className="rest-timer-play-label">
              {`Aperte play ao terminar · ${continuous.name}`}
            </span>
          </button>
        </div>
      ) : null}

      {phase === 'bridge-prep' ? (
        <div className="rest-timer-bridge-prep" role="status" aria-live="polite">
          <div className="rest-timer-bridge-prep-glow" aria-hidden />
          <div className="rest-timer-bridge-prep-card">
            <p className="rest-timer-bridge-prep-eyebrow">Transição</p>
            <p className="rest-timer-bridge-prep-title">
              Prepare-se para o descanso, o próximo bloco já vai começar.
            </p>
            <div className="rest-timer-bridge-prep-meter" aria-hidden>
              <span
                className="rest-timer-bridge-prep-meter-fill"
                style={{
                  transform: `scaleX(${Math.max(0, bridgePrepLeft) / GUIDED_BRIDGE_PREP_SECONDS})`,
                }}
              />
            </div>
            <p className="rest-timer-bridge-prep-count">{bridgePrepLeft}s</p>
          </div>
        </div>
      ) : null}
    </div>
  )

  return createPortal(node, document.querySelector('.phone-app') ?? document.body)
}
