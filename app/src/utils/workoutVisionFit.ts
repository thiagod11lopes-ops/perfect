/**
 * Ajusta a tela de filmagem do WorkoutVision (iframe same-origin) para caber inteira na carta:
 * compacta o layout e, se ainda faltar altura, reduz a escala para que os 3 botões
 * ("Record my set", "Choose a video", "Try with a sample set") fiquem visíveis sem rolar.
 */

import { installWorkoutVisionPt } from './workoutVisionPt'
import { WV_FONT_HREF, WV_THEME_CSS } from './workoutVisionTheme'

const STYLE_ID = 'perfect-wv-fit-style'
const FONT_ID = 'perfect-wv-fit-font'
const MIN_ZOOM = 0.55

const COMPACT_CSS = `
.wv-experience .film-screen .frame {
  width: auto !important;
  height: 20vh !important;
  max-height: 20vh !important;
  margin-inline: auto !important;
}
.wv-experience .film-screen .caption { display: none !important; }
.wv-experience .film-screen .steps { gap: 0.3rem !important; margin: 0.3rem 0 !important; }
.wv-experience .film-screen .actions { margin-top: 0.5rem !important; gap: 0.4rem !important; }
/* Desafio do dia: o exercício é o sorteado, sem botão de trocar de exercício */
.wv-experience .film-screen .film-switch-btn { display: none !important; }
/* Desafio do dia: sem série de exemplo */
.wv-experience .film-screen .film-sample-btn,
.wv-experience .film-screen [data-testid="film-sample-error"] { display: none !important; }
/* Desafio do dia: sem "Versão de teste" nem aviso Experimental/Beta */
.wv-experience .film-screen .pill,
.wv-experience .film-screen .tier { display: none !important; }
/* Contagem filmada: sem seta de voltar; o fechar fica à direita */
.wv-experience .film-screen .topbar > .icon-btn:not(.perfect-wv-close) {
  display: none !important;
}
.wv-experience .film-screen .perfect-wv-close {
  margin-left: auto;
  font-size: 1.05rem;
  font-weight: 800;
  line-height: 1;
  cursor: pointer;
}
`

type FitDoc = Document & { __perfectWvFitCleanup?: () => void }

type FitOptions = {
  /** Nome do exercício já em português (vem do app). */
  exerciseLabel?: string
  /** Chamado ao tocar no botão de fechar da tela de filmagem. */
  onBack?: () => void
}

const CLOSE_CLASS = 'perfect-wv-close'

function syncFilmClose(doc: Document): void {
  const bar = doc.querySelector('.film-screen .topbar')
  if (!bar || bar.querySelector(`:scope > .${CLOSE_CLASS}`)) return
  const btn = doc.createElement('button')
  btn.type = 'button'
  btn.className = `icon-btn press ${CLOSE_CLASS}`
  btn.setAttribute('aria-label', 'Fechar')
  btn.textContent = '✕'
  bar.appendChild(btn)
}

export function installWorkoutVisionFit(iframe: HTMLIFrameElement | null, options: FitOptions = {}): void {
  let doc: FitDoc | null = null
  let win: Window | null = null
  try {
    doc = (iframe?.contentDocument as FitDoc | null) ?? null
    win = iframe?.contentWindow ?? null
  } catch {
    return // outra origem: não dá para ajustar
  }
  if (!doc || !win || !doc.head || !doc.body) return

  doc.__perfectWvFitCleanup?.()

  let style = doc.getElementById(STYLE_ID)
  if (!style) {
    style = doc.createElement('style')
    style.id = STYLE_ID
    doc.head.appendChild(style)
  }
  style.textContent = WV_THEME_CSS + COMPACT_CSS
  if (!doc.getElementById(FONT_ID)) {
    const link = doc.createElement('link')
    link.id = FONT_ID
    link.rel = 'stylesheet'
    link.href = WV_FONT_HREF
    doc.head.appendChild(link)
  }

  const stopPt = installWorkoutVisionPt(doc, win, { exerciseLabel: options.exerciseLabel })

  // O fechar da filmagem volta para a tela inicial da carta.
  const onCloseClick = (ev: Event) => {
    const target = ev.target as Element | null
    const btn = target?.closest?.(`.film-screen .${CLOSE_CLASS}`)
    if (!btn) return
    ev.preventDefault()
    ev.stopPropagation()
    options.onBack?.()
  }
  doc.addEventListener('click', onCloseClick, true)

  const fit = () => {
    if (doc) syncFilmClose(doc)
    const root = doc?.querySelector<HTMLElement>('.wv-experience')
    const wrap = doc?.querySelector<HTMLElement>('.wv-experience .film-screen .wrap')
    if (!root || !wrap) return
    wrap.style.setProperty('zoom', '1')
    const needed = root.scrollHeight
    const available = root.clientHeight
    if (available > 0 && needed > available + 1) {
      const z = Math.max(MIN_ZOOM, Math.floor((available / needed) * 100) / 100)
      wrap.style.setProperty('zoom', String(z))
    }
  }

  let raf = 0
  const schedule = () => {
    if (raf) win?.cancelAnimationFrame(raf)
    raf = win?.requestAnimationFrame(fit) ?? 0
  }

  const observer = new (win as Window & typeof globalThis).MutationObserver(schedule)
  observer.observe(doc.body, { childList: true, subtree: true })
  win.addEventListener('resize', schedule)
  const timers = [150, 600, 1500].map((ms) => win!.setTimeout(schedule, ms))
  schedule()

  doc.__perfectWvFitCleanup = () => {
    observer.disconnect()
    stopPt()
    doc?.removeEventListener('click', onCloseClick, true)
    doc?.querySelector(`.film-screen .${CLOSE_CLASS}`)?.remove()
    win?.removeEventListener('resize', schedule)
    timers.forEach((t) => win?.clearTimeout(t))
    if (raf) win?.cancelAnimationFrame(raf)
  }
}
