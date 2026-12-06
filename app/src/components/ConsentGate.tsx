import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { AI_CONSENT_TEXT, LEGAL_CONFIG } from '../data/legal'
import { useAppBase } from '../hooks/useAppBase'
import { useApp } from '../store/AppContext'

/**
 * Para quem já tinha cadastro (ou quando os termos mudam de versão): pede o aceite de
 * Termos, Política e do envio de fotos à IA antes de continuar a usar o app.
 */
export function ConsentGate() {
  const { state, dispatch } = useApp()
  const { path } = useAppBase()
  const { pathname } = useLocation()
  const [legal, setLegal] = useState(false)
  const [ai, setAi] = useState(false)

  const needs = state.onboardingComplete && state.consents?.version !== LEGAL_CONFIG.version
  const onLegalPage = /\/(termos|privacidade)$/.test(pathname)
  if (!needs || onLegalPage) return null

  return createPortal(
    <div className="consent-gate" role="dialog" aria-modal="true" aria-labelledby="consent-gate-title">
      <div className="card stack consent-gate-card">
        <p className="eyebrow">Atualização importante</p>
        <h2 id="consent-gate-title" className="display h2" style={{ margin: 0 }}>Termos e privacidade</h2>
        <p className="muted">
          Para continuar, leia e aceite os documentos abaixo. Eles explicam como usamos seus dados
          (inclusive de saúde) e as suas fotos.
        </p>
        <label className="row" style={{ alignItems: 'flex-start' }}>
          <input type="checkbox" id="gate-legal" checked={legal} onChange={(e) => setLegal(e.target.checked)} />
          <span className="muted">
            Li e aceito os <a href={path('/termos')} target="_blank" rel="noopener noreferrer">Termos de Uso</a> e a{' '}
            <a href={path('/privacidade')} target="_blank" rel="noopener noreferrer">Política de Privacidade</a>.
          </span>
        </label>
        <label className="row" style={{ alignItems: 'flex-start' }}>
          <input type="checkbox" id="gate-ai" checked={ai} onChange={(e) => setAi(e.target.checked)} />
          <span className="muted">{AI_CONSENT_TEXT}</span>
        </label>
        <button
          type="button"
          className="btn btn-primary btn-block"
          disabled={!legal || !ai}
          onClick={() => dispatch({ type: 'ACCEPT_CONSENTS', version: LEGAL_CONFIG.version, aiPhotos: true })}
        >
          Aceitar e continuar
        </button>
      </div>
    </div>,
    document.querySelector('.phone-app') ?? document.body,
  )
}
