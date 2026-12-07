import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { brand } from '../data/content'
import { usePhoneUi } from '../hooks/usePhoneUi'
import { hasApi } from '../utils/apiConfig'
import { cloudStore } from '../utils/cloud'
import { publicUrl } from '../utils/publicUrl'
import { AccountPanel } from './AccountPanel'
import { PhoneAppRoot } from './PhoneAppRoot'

const PUBLIC_PATHS = /^(\/celular)?\/(termos|privacidade)\/?$/

/**
 * Porta de entrada: com o backend ativo, ninguém usa o app sem entrar (e-mail e senha ou Google).
 * Quem já tem sessão salva passa direto. Sem backend configurado (testes locais), não bloqueia.
 */
export function LoginGate({ children }: { children: ReactNode }) {
  const cloud = useSyncExternalStore(cloudStore.subscribe, cloudStore.getSnapshot)
  const { pathname } = useLocation()
  const phone = usePhoneUi()
  // Quem abriu o app já logado não vê a porta; quem entra por ela só sai depois de ler os avisos.
  const [holding, setHolding] = useState(() => cloudStore.getSnapshot().auth == null)
  const loggedIn = cloud.auth != null

  useEffect(() => {
    if (!loggedIn) setHolding(true)
  }, [loggedIn])

  if (!hasApi() || PUBLIC_PATHS.test(pathname)) return children
  if (loggedIn && !holding) return children

  const gate = (
    <div className="app-shell" data-login-gate>
      <main className="main fade-in" style={{ maxWidth: 520 }}>
        <div className="hero-panel stack">
          <img className="logo-mark" src={publicUrl('/logo.png?v=do-zero-cinza-solido')} alt={brand.name} />
          <p className="eyebrow">Bem-vindo ao desafio</p>
          <h1 className="display h1">Entre para começar</h1>
          <p className="muted" style={{ margin: 0 }}>
            Use seu e-mail e senha ou a sua conta Google. Assim o seu progresso fica guardado e você
            continua de onde parou em qualquer aparelho.
          </p>
        </div>
        <div className="stack" style={{ marginTop: '1.1rem' }}>
          <AccountPanel
            onDone={(needsAttention) => {
              if (!needsAttention) setHolding(false)
            }}
            onRestored={() => setHolding(false)}
          />
          {loggedIn ? (
            <button
              type="button"
              className="btn btn-primary btn-block"
              data-login-gate-continue
              disabled={cloud.busy}
              onClick={() => setHolding(false)}
            >
              Continuar para o app
            </button>
          ) : null}
          <p className="muted" style={{ textAlign: 'center', fontSize: '0.85rem' }}>
            Ao entrar você concorda com os <Link to="/termos">Termos de uso</Link> e a{' '}
            <Link to="/privacidade">Política de Privacidade</Link>.
          </p>
        </div>
      </main>
    </div>
  )

  return phone ? <PhoneAppRoot>{gate}</PhoneAppRoot> : gate
}
