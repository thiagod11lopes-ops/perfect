import { useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'

export const SHOP_INTRO_SKIP_KEY = 'perfect-shop-intro-skip-v1'

export function shouldSkipShopIntro(): boolean {
  try {
    return localStorage.getItem(SHOP_INTRO_SKIP_KEY) === '1'
  } catch {
    return false
  }
}

function shopIntroPortalRoot(): HTMLElement {
  return document.querySelector<HTMLElement>('.phone-app') ?? document.body
}

type ShoppingListIntroModalProps = {
  open: boolean
  onClose: () => void
  onContinue: () => void
}

/** Aviso antes da lista de compras — preferência “não mostrar” fica no aparelho. */
export function ShoppingListIntroModal({ open, onClose, onContinue }: ShoppingListIntroModalProps) {
  const titleId = useId()
  const [dontShowAgain, setDontShowAgain] = useState(false)

  useEffect(() => {
    if (!open) return
    setDontShowAgain(false)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const confirm = () => {
    if (dontShowAgain) {
      try {
        localStorage.setItem(SHOP_INTRO_SKIP_KEY, '1')
      } catch {
        /* ignore quota */
      }
    }
    onContinue()
  }

  return createPortal(
    <div className="shop-intro-overlay" role="presentation" onClick={onClose}>
      <div
        className="shop-intro-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shop-intro-modal__glow" aria-hidden />
        <div className="shop-intro-modal__icon" aria-hidden>
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none">
            <path
              d="M3.5 5h1.6l1.1 1.2L8.2 14h9.1l2.2-7.2H7.1"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="9.2" cy="18" r="1.35" fill="currentColor" />
            <circle cx="16.4" cy="18" r="1.35" fill="currentColor" />
          </svg>
        </div>
        <p className="eyebrow shop-intro-modal__eyebrow">Lista de compra</p>
        <h2 id={titleId} className="display h2 shop-intro-modal__title">
          Antes de ir ao mercado
        </h2>
        <p className="shop-intro-modal__text">
          Esta lista é uma <strong>base de compras</strong> para a dieta de{' '}
          <strong>uma pessoa</strong> durante <strong>uma semana</strong> do desafio. Use-a como
          referência e ajuste as quantidades se comprar para mais gente ou se já tiver itens em casa.
        </p>
        <label className="shop-intro-modal__check">
          <input
            type="checkbox"
            checked={dontShowAgain}
            onChange={(e) => setDontShowAgain(e.target.checked)}
          />
          <span>Não mostrar novamente</span>
        </label>
        <div className="shop-intro-modal__actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Agora não
          </button>
          <button type="button" className="btn btn-primary shop-intro-modal__cta" onClick={confirm}>
            Ver lista
          </button>
        </div>
      </div>
    </div>,
    shopIntroPortalRoot(),
  )
}
