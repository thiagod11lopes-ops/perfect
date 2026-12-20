import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { LEGAL_CONFIG } from '../data/legal'
import { useAppBase } from '../hooks/useAppBase'
import { useAppClock } from '../hooks/useAppClock'
import { useApp } from '../store/AppContext'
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

function buildSteps(started: boolean, startLabel: string): TourStep[] {
  const steps: TourStep[] = []
  if (!started) {
    steps.push({
      id: 'prep',
      route: '/',
      target: '[data-tour="prep"]',
      title: 'Dia de preparação',
      body: `O desafio começa em ${startLabel}. Hoje o mapa e as cartas ainda não abrem, e nenhuma carta é perdida.`,
      deck: false,
      shop: false,
    })
    steps.push({
      id: 'cards-later',
      route: '/',
      target: '[data-tour="prep"]',
      title: 'Mapa e cartas',
      body: 'No dia de início, o mapa aparece aqui. Toque no dia de hoje para abrir as cartas. Cada carta libera no horário da sua rotina. Foto ou confirmação dentro da janela vale moedas. Fora da janela, a carta é perdida.',
      deck: false,
      shop: false,
    })
  } else {
    steps.push({
      id: 'map',
      route: '/',
      target: '[data-journey-node="current"]',
      title: 'Mapa da jornada',
      body: 'Este é o mapa dos 28 dias. O dia de hoje fica em destaque. Toque nele para abrir as cartas. O caminho liga um dia ao outro, e o cadeado marca o dia que ainda está fechado.',
      deck: false,
      shop: false,
    })
    steps.push({
      id: 'cards',
      route: '/',
      target: '.home-deck-view [data-challenge-id]',
      title: 'Cartas do dia',
      body: 'Cada carta abre no horário da sua rotina. Dentro da janela, foto ou confirmação vale moedas. Se o horário passar, a carta é perdida.',
      deck: true,
      shop: false,
    })
  }

  steps.push({
    id: 'coins',
    route: '/',
    target: '[data-coin-chip]',
    title: 'Moedas',
    body: 'As moedas das cartas liberam as próximas semanas e entram no ranking.',
    deck: false,
    shop: false,
  })
  steps.push({
    id: 'tabs',
    route: '/',
    target: '[data-tour="bottom-nav"], .side-nav',
    title: 'Abas',
    body: 'Hidratação mostra a água. Treino tem o cronômetro e as referências. Mapa abre a jornada. Dieta mostra o cardápio. O + abre missões, ranking e progresso.',
    deck: false,
    shop: false,
  })
  steps.push({
    id: 'shop-btn',
    route: '/dieta',
    target: '[data-tour="shop-btn"]',
    title: 'Lista de compras',
    body: 'A lista de compras não é uma aba. O botão fica em Dieta e abre a lista da semana.',
    deck: false,
    shop: false,
  })
  steps.push({
    id: 'shop-list',
    route: '/dieta',
      target: '[data-tour="shop-list"], .shop-list-item, [data-tour="shop-btn"]',
    title: 'Marcar a compra',
    body: 'Marque o que já comprou. A lista da semana 1 já está liberada. As semanas seguintes podem ficar bloqueadas até o dia e as moedas.',
    deck: false,
    shop: true,
  })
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
      const target = visibleTarget(step.target)
      if (!target) {
        setHole(null)
        if (Date.now() - startedAt < 2500) timer = window.setTimeout(measure, 60)
        return
      }
      if (!scrolled) {
        scrolled = true
        target.scrollIntoView({ block: 'center', inline: 'nearest' })
        timer = window.setTimeout(measure, 80)
        return
      }
      const rect = target.getBoundingClientRect()
      const pad = 6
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

  if (!active || !step) return null

  const finish = () => {
    dispatch({ type: 'SET_APP_TOUR_SEEN', seen: true })
    emitTour({ deck: false, shop: false })
    navigate(path('/'))
  }

  const last = index >= steps.length - 1
  const cardBelow = hole ? hole.top + hole.height + 12 : 0
  const cardTop = hole
    ? cardBelow + 210 < rootBox.height
      ? cardBelow
      : Math.max(12, hole.top - 222)
    : Math.max(12, rootBox.height / 2 - 110)
  const cardWidth = Math.min(352, Math.max(240, rootBox.width - 24))
  const cardLeft = hole
    ? Math.min(Math.max(12, hole.left), Math.max(12, rootBox.width - cardWidth - 12))
    : 12

  return createPortal(
    <div className="app-tour" role="dialog" aria-modal="true" aria-labelledby="app-tour-title">
      <div className="app-tour-blocker" />
      {hole ? (
        <div
          className="app-tour-hole"
          style={{ top: hole.top, left: hole.left, width: hole.width, height: hole.height }}
        />
      ) : null}
      <div
        className="app-tour-card"
        style={{ top: cardTop, left: cardLeft, width: cardWidth }}
      >
        <p className="app-tour-step">
          {index + 1} de {steps.length}
        </p>
        <h2 id="app-tour-title">{step.title}</h2>
        <p>{step.body}</p>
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
