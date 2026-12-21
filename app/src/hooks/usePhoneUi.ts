import { useEffect, useSyncExternalStore } from 'react'

/**
 * Quando o app deve usar a UI de celular (cartas, abas e botões do modo /celular).
 * Vale para: PWA instalado, tela estreita e aparelho com toque (celular/tablet).
 * No desktop largo fica falso — aí o /celular continua só como simulador com moldura.
 */
export function matchPhoneUi(): boolean {
  if (typeof window === 'undefined') return false
  const mq = window.matchMedia.bind(window)
  if (mq('(display-mode: standalone)').matches) return true
  // F11 no desktop também vira display-mode fullscreen: só conta em aparelho de toque,
  // para o /celular manter a moldura do smartphone no computador.
  if (mq('(display-mode: fullscreen)').matches && mq('(pointer: coarse)').matches) return true
  // iOS Safari "Adicionar à Tela de Início"
  if ('standalone' in navigator && (navigator as Navigator & { standalone?: boolean }).standalone) {
    return true
  }
  if (mq('(max-width: 820px)').matches) return true
  if (mq('(hover: none) and (pointer: coarse) and (max-width: 1100px)').matches) return true
  return false
}

type Listener = () => void
const listeners = new Set<Listener>()
let current = false
let hooked = false

function emit() {
  const next = matchPhoneUi()
  if (next === current) return
  current = next
  document.documentElement.classList.toggle('phone-ui', next)
  listeners.forEach((l) => l())
}

function ensureMediaHooks() {
  if (hooked || typeof window === 'undefined') return
  hooked = true
  current = matchPhoneUi()
  document.documentElement.classList.toggle('phone-ui', current)
  const sync = () => emit()
  const queries = [
    window.matchMedia('(max-width: 820px)'),
    window.matchMedia('(max-width: 1100px)'),
    window.matchMedia('(hover: none) and (pointer: coarse)'),
    window.matchMedia('(display-mode: standalone)'),
    window.matchMedia('(display-mode: fullscreen)'),
    window.matchMedia('(pointer: coarse)'),
  ]
  queries.forEach((q) => q.addEventListener('change', sync))
  window.addEventListener('orientationchange', sync)
}

function subscribe(listener: Listener) {
  ensureMediaHooks()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot() {
  ensureMediaHooks()
  return current
}

function getServerSnapshot() {
  return false
}

/** React: acompanha redimensionamento / rotação. A marca <html class="phone-ui"> é única e compartilhada. */
export function usePhoneUi(): boolean {
  useEffect(() => {
    ensureMediaHooks()
  }, [])
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
