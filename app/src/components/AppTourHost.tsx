import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import warmupArt from '../assets/journey/phase1-week1.webp'
import { LEGAL_CONFIG } from '../data/legal'
import { useAppBase } from '../hooks/useAppBase'
import { useAppClock } from '../hooks/useAppClock'
import { useApp } from '../store/AppContext'
import { CommonCardBack, CommonCardFront, StarCardBack, StarCardFront } from './TourCardExamples'
import { parseISODate, weekdayLabel } from '../utils/dates'

export const APP_TOUR_EVENT = 'perfect-app-tour'

export type AppTourDetail = {
  deck?: boolean
  shop?: boolean
}

type TourStep = {
  id: string
  route: string
  target: string
  title: string
  body: string
  deck: boolean
  shop: boolean
  /** Desafio ainda não começou: mostra uma prévia do mapa para destacar. */
  preview?: boolean
  /** Carta de exemplo que vira e desvira dentro do balão. */
  example?: 'common' | 'star'
}

type Hole = { top: number; left: number; width: number; height: number }

function tourRoot(): HTMLElement {
  return document.querySelector<HTMLElement>('.phone-app') ?? document.body
}

function visibleTarget(selector: string): HTMLElement | null {
  const nodes = [...document.querySelectorAll<HTMLElement>(selector)]
  return (
    nodes.find((node) => {
      const rect = node.getBoundingClientRect()
      const style = getComputedStyle(node)
      return rect.width > 2 && rect.height > 2 && style.visibility !== 'hidden' && style.display !== 'none'
    }) ?? null
  )
}

/** Alvo especial: toda a área do mapa (abaixo do cabeçalho, acima da barra de abas). */
const MAP_AREA = '@map-area'

function mapAreaRect(): DOMRect | null {
  const card = document.querySelector<HTMLElement>('[data-journey-hud] .journey-hud-card')
  const nav = document.querySelector<HTMLElement>('.bottom-nav')
  const scroller = card?.closest<HTMLElement>('.mobile-main, .main')
  if (!card || !nav || !scroller) return null
  const c = card.getBoundingClientRect()
  const n = nav.getBoundingClientRect()
  const s = scroller.getBoundingClientRect()
  const top = c.bottom + 6
  const bottom = n.top - 6
  if (bottom - top < 80) return null
  return new DOMRect(s.left + 4, top, s.width - 8, bottom - top)
}

/** Carta de exemplo (mesmo visual do app) que começa virada e depois desvira, em loop. */
function FlipExample({ kind }: { kind: 'common' | 'star' }) {
  const star = kind === 'star'
  return (
    <div className="app-tour-flip-wrap" aria-hidden>
      <div className={`app-tour-flip${star ? ' is-star' : ''}`}>
        <div className="app-tour-flip-inner">
          <div className="app-tour-flip-face is-back">
            <div className="app-tour-tile">{star ? <StarCardBack /> : <CommonCardBack />}</div>
          </div>
          <div className="app-tour-flip-face is-front">
            <div className="app-tour-modal">{star ? <StarCardFront /> : <CommonCardFront />}</div>
          </div>
        </div>
      </div>
      <div className="app-tour-flip-caps">
        <span className="is-cap-back">Virada: ainda fechada</span>
        <span className="is-cap-front">Desvirada: veja a tarefa e confirme</span>
      </div>
    </div>
  )
}

/** Prévia do mapa (dia de preparação): mesmo visual do mapa, com as vidas na lateral. */
function MapPreview({ top }: { top: number }) {
  return (
    <div className="app-tour-preview" style={{ top }} aria-hidden>
      <div
        className="app-tour-preview-map"
        data-tour-preview-map
        style={{ backgroundImage: `url(${warmupArt})` }}
      >
      </div>
      <div className="journey-lives-rail app-tour-preview-lives" data-tour-preview-lives>
        <span className="journey-hud-lives-label">Vidas diárias</span>
        <span className="journey-hud-slot is-lives">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="ico journey-heart">
              ❤️
            </span>
          ))}
        </span>
      </div>
    </div>
  )
}

function buildSteps(started: boolean, startLabel: string): TourStep[] {
  const steps: TourStep[] = []
  const add = (
    id: string,
    target: string,
    title: string,
    body: string,
    extra: Partial<Pick<TourStep, 'route' | 'shop' | 'preview' | 'example'>> = {},
  ) => steps.push({ id, route: '/', target, title, body, deck: false, shop: false, ...extra })

  add('coins', '[data-coin-chip]', 'Moedas', 'As moedas das cartas liberam as próximas semanas e entram no ranking.')
  add(
    'tab-hidratacao',
    '[data-tour-tab="hidratacao"]',
    'Aba Hidratação',
    'Mostra quanto de água você já bebeu hoje em relação à meta. O copo na aba enche conforme você registra a água.',
  )
  add(
    'tab-treino',
    '[data-tour-tab="treino"]',
    'Aba Treino',
    'Tem o cronômetro do treino e as referências dos exercícios para você acompanhar a sessão.',
  )
  add(
    'tab-mapa',
    '[data-tour-tab="mapa"]',
    'Aba Mapa',
    'É a jornada dos 28 dias. Toque no dia de hoje para abrir as cartas e acompanhar o seu progresso no caminho.',
  )
  add(
    'tab-dieta',
    '[data-tour-tab="dieta"]',
    'Aba Dieta',
    'Mostra o cardápio do dia e, daqui, você abre a lista de compras da semana.',
  )
  add('tab-mais', '[data-tour-tab="mais"]', 'Aba +', 'Reúne missões, ranking, progresso e os ajustes da sua conta.')
  add(
    'shop-btn',
    '[data-tour="shop-btn"]',
    'Lista de compras',
    'A lista de compras não é uma aba. O botão fica em Dieta e abre a lista da semana.',
    { route: '/dieta' },
  )
  add(
    'shop-list',
    '[data-tour="shop-list"], .shop-list-item, [data-tour="shop-btn"]',
    'Marcar a compra',
    'Marque o que já comprou. A lista da semana 1 já está liberada. As semanas seguintes podem ficar bloqueadas até o dia e as moedas.',
    { route: '/dieta', shop: true },
  )

  // O mapa fecha o tour.
  if (!started) {
    add(
      'map-later',
      '[data-tour-preview-map]',
      'Mapa da jornada',
      'No dia de início, o mapa dos 28 dias aparece assim. O dia de hoje fica em destaque: toque nele para abrir as cartas. O caminho liga um dia ao outro, e o cadeado marca o dia que ainda está fechado.',
      { preview: true },
    )
    add(
      'lives-later',
      '[data-tour-preview-lives]',
      'Vidas diárias',
      'Os corações na lateral do mapa são as vidas do dia: metade das cartas do dia, no mínimo uma. Cada carta perdida tira um coração. Se acabarem, o dia é reprovado e não conta.',
      { preview: true },
    )
  } else {
    add(
      'map',
      MAP_AREA,
      'Mapa da jornada',
      'Este é o mapa dos 28 dias. O dia de hoje fica em destaque. Toque nele para abrir as cartas. O caminho liga um dia ao outro, e o cadeado marca o dia que ainda está fechado.',
    )
    add('lives', '[data-journey-lives-rail]', 'Vidas diárias', 'Os corações na lateral do mapa são as vidas do dia: metade das cartas do dia, no mínimo uma. Cada carta perdida tira um coração. Se acabarem, o dia é reprovado e não conta.')
  }
  add(
    'common-card',
    '',
    'Cartas comuns',
    'São as cartas da sua rotina, como esta de água. Ela começa virada; no horário da rotina você a vira, vê o que fazer e confirma com foto ou confirmação dentro da janela para ganhar as moedas. Se o horário passar, a carta é perdida e tira uma vida.',
    { example: 'common' },
  )
  add(
    'star-card',
    '',
    'Cartas-estrela',
    'As estrelas são extras, como este jogo da memória (também há o desafio do dia e outros jogos). Não seguem o horário da rotina: ficam abertas durante o dia, até 1h antes do sono. Valem moedas a mais; passou do prazo, ficam perdidas.',
    { example: 'star' },
  )
  if (!started) {
    add(
      'prep',
      '[data-tour="prep"]',
      'Dia de preparação',
      `O desafio começa em ${startLabel}. Hoje o mapa e as cartas ainda não abrem, e nenhuma carta é perdida.`,
    )
  }
  return steps
}

function emitTour(detail: AppTourDetail) {
  window.dispatchEvent(new CustomEvent<AppTourDetail>(APP_TOUR_EVENT, { detail }))
}

export function AppTourHost() {
  const { state, dispatch } = useApp()
  const { ctx } = useAppClock()
  const { path } = useAppBase()
  const navigate = useNavigate()
  const location = useLocation()
  const [index, setIndex] = useState(0)
  const [hole, setHole] = useState<Hole | null>(null)
  const [rootBox, setRootBox] = useState({ width: 360, height: 640 })
  const cardRef = useRef<HTMLDivElement>(null)
  // Nos passos do mapa o balão fica no topo e o mapa (ou a prévia) desce para logo abaixo dele.
  const [mapTop, setMapTop] = useState(270)
  const [cardH, setCardH] = useState(250)

  const consentsOk = state.consents?.version === LEGAL_CONFIG.version
  // O Playwright abre o app com navigator.webdriver; o tour cobriria a tela e quebraria os testes.
  const automated = typeof navigator !== 'undefined' && navigator.webdriver
  const active =
    state.onboardingComplete &&
    !state.appTourSeen &&
    !state.devMode &&
    !automated &&
    consentsOk &&
    !/\/(termos|privacidade|onboarding)$/.test(location.pathname)

  const startLabel = useMemo(() => {
    const day = parseISODate(state.startDate)
    return `${weekdayLabel(day)}, ${day.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`
  }, [state.startDate])

  const steps = useMemo(() => buildSteps(ctx.started, startLabel), [ctx.started, startLabel])
  const step = steps[Math.min(index, steps.length - 1)]

  useEffect(() => {
    if (!active) return
    setIndex(0)
  }, [active])

  useEffect(() => {
    if (!active || !step) return
    const dest = path(step.route)
    if (location.pathname !== dest) navigate(dest)
    emitTour({ deck: step.deck, shop: step.shop })
    // path muda a cada render; a rota do passo já está em step.route.

    let scrolled = false
    let timer = 0
    const startedAt = Date.now()
    const measure = () => {
      const root = tourRoot()
      const rootRect =
        root === document.body
          ? { top: 0, left: 0, width: window.innerWidth, height: window.innerHeight }
          : root.getBoundingClientRect()
      setRootBox((prev) =>
        prev.width === rootRect.width && prev.height === rootRect.height
          ? prev
          : { width: rootRect.width, height: rootRect.height },
      )
      let rect: DOMRect | null = null
      let pad = 6
      if (step.target === MAP_AREA) {
        rect = mapAreaRect()
        pad = 0
      } else {
        const target = step.target ? visibleTarget(step.target) : null
        if (target) {
          if (!scrolled) {
            scrolled = true
            target.scrollIntoView({ block: 'center', inline: 'nearest' })
            timer = window.setTimeout(measure, 80)
            return
          }
          rect = target.getBoundingClientRect()
        }
      }
      if (!rect) {
        setHole(null)
        if (step.target && Date.now() - startedAt < 2500) timer = window.setTimeout(measure, 60)
        return
      }
      setHole({
        top: rect.top - rootRect.top - pad,
        left: rect.left - rootRect.left - pad,
        width: rect.width + pad * 2,
        height: rect.height + pad * 2,
      })
    }
    timer = window.setTimeout(measure, 40)
    const onResize = () => measure()
    window.addEventListener('resize', onResize)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('resize', onResize)
    }
  }, [active, step?.id, step?.route, step?.deck, step?.shop, step?.target, navigate, location.pathname])

  useEffect(() => {
    if (active) return
    emitTour({ deck: false, shop: false })
  }, [active])

  const mapStep = step?.id === 'map' || step?.id === 'map-later'
  // Passos do mapa e das vidas: balão no topo, para não cobrir o que está destacado.
  const cardOnTop = mapStep || step?.id === 'lives' || step?.id === 'lives-later'
  useLayoutEffect(() => {
    if (!cardRef.current) return
    const h = cardRef.current.offsetHeight
    setCardH((prev) => (prev === h ? prev : h))
    if (!mapStep) return
    const next = 12 + h + 8
    setMapTop((prev) => (prev === next ? prev : next))
  }, [mapStep, step?.id, rootBox.width, rootBox.height, active])

  if (!active || !step) return null

  const finish = () => {
    dispatch({ type: 'SET_APP_TOUR_SEEN', seen: true })
    emitTour({ deck: false, shop: false })
    navigate(path('/'))
  }

  const last = index >= steps.length - 1
  const PREVIEW_BOTTOM = 90
  let shown: Hole | null = hole
  if (step.id === 'map-later') {
    shown = {
      top: mapTop,
      left: 4,
      width: Math.max(0, rootBox.width - 8),
      height: Math.max(0, rootBox.height - mapTop - PREVIEW_BOTTOM),
    }
  } else if (step.id === 'map' && hole) {
    const top = Math.max(hole.top, mapTop)
    shown = { ...hole, top, height: Math.max(0, hole.top + hole.height - top) }
  }
  const cardBelow = shown ? shown.top + shown.height + 12 : 0
  const cardTop = cardOnTop
    ? 12
    : shown
      ? cardBelow + 210 < rootBox.height
        ? cardBelow
        : Math.max(12, shown.top - 222)
      : Math.max(12, (rootBox.height - cardH) / 2)
  const cardWidth = Math.min(352, Math.max(240, rootBox.width - 24))
  const cardLeft = shown
    ? Math.min(Math.max(12, shown.left), Math.max(12, rootBox.width - cardWidth - 12))
    : 12

  // Fundo escurecido e desfocado em 4 faixas em volta do campo explicado, que fica nítido.
  const blockers = shown
    ? [
        { top: 0, left: 0, width: rootBox.width, height: Math.max(0, shown.top) },
        {
          top: shown.top + shown.height,
          left: 0,
          width: rootBox.width,
          height: Math.max(0, rootBox.height - shown.top - shown.height),
        },
        { top: shown.top, left: 0, width: Math.max(0, shown.left), height: shown.height },
        {
          top: shown.top,
          left: shown.left + shown.width,
          width: Math.max(0, rootBox.width - shown.left - shown.width),
          height: shown.height,
        },
      ]
    : null

  return createPortal(
    <div className="app-tour" role="dialog" aria-modal="true" aria-labelledby="app-tour-title">
      {step.preview ? <MapPreview top={mapTop} /> : null}
      {blockers ? (
        blockers.map((box, i) => <div key={i} className="app-tour-blocker is-part" style={box} />)
      ) : (
        <div className="app-tour-blocker" />
      )}
      {shown ? (
        <div
          className="app-tour-hole"
          style={{ top: shown.top, left: shown.left, width: shown.width, height: shown.height }}
        />
      ) : null}
      <div
        ref={cardRef}
        className="app-tour-card"
        style={{ top: cardTop, left: cardLeft, width: cardWidth }}
      >
        <p className="app-tour-step">
          {index + 1} de {steps.length}
        </p>
        <h2 id="app-tour-title">{step.title}</h2>
        <p>{step.body}</p>
        {step.example ? <FlipExample kind={step.example} /> : null}
        <div className="app-tour-actions">
          <button type="button" className="btn btn-ghost" onClick={finish}>
            Pular
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              if (last) finish()
              else setIndex((n) => n + 1)
            }}
          >
            {last ? 'Começar' : 'Próximo'}
          </button>
        </div>
      </div>
    </div>,
    tourRoot(),
  )
}
