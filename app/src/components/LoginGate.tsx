import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { brand } from '../data/content'
import { usePhoneUi } from '../hooks/usePhoneUi'
import { hasApi } from '../utils/apiConfig'
import { cloudStore, watchAuth } from '../utils/cloud'
import { publicUrl } from '../utils/publicUrl'
import { AccountPanel } from './AccountPanel'
import { PhoneAppRoot } from './PhoneAppRoot'

const PUBLIC_PATHS = /^(\/celular)?\/(termos|privacidade)\/?$/

/** Em produção o login é obrigatório; em DEV sem Firebase o app local continua testável. */
function loginRequired(): boolean {
  return hasApi() || import.meta.env.PROD
}

/**
 * Porta de entrada: ninguém usa o app (nem a inscrição) sem entrar.
 * Espera o Firebase Auth antes de liberar rotas, para não cair no formulário após atualizar.
 */
export function LoginGate({ children }: { children: ReactNode }) {
  const cloud = useSyncExternalStore(cloudStore.subscribe, cloudStore.getSnapshot)
  const { pathname } = useLocation()
  const phone = usePhoneUi()
  const requireLogin = loginRequired()
  const [authReady, setAuthReady] = useState(() => !requireLogin || !hasApi())
  const [holding, setHolding] = useState(true)
  const sessionChecked = useRef(false)
  const loggedIn = cloud.auth != null

  useEffect(() => {
    if (!requireLogin) {
      setAuthReady(true)
      setHolding(false)
      return
    }
    let alive = true
    void watchAuth().then(() => {
      if (alive) setAuthReady(true)
    })
    return () => {
      alive = false
    }
  }, [requireLogin])

  useEffect(() => {
    if (!loggedIn) {
      setHolding(true)
      sessionChecked.current = false
    }
  }, [loggedIn])

  useEffect(() => {
    if (!authReady || sessionChecked.current) return
    sessionChecked.current = true
    // Só libera automático se a sessão já existia ao confirmar o Auth (refresh/atualizar).
    if (loggedIn) setHolding(false)
  }, [authReady, loggedIn])

  if (PUBLIC_PATHS.test(pathname)) return children
  if (!requireLogin) return children

  if (!authReady || !loggedIn || holding) {
    const gate = (
      <div className="app-shell" data-login-gate>
        <main className="main fade-in" style={{ maxWidth: 520 }}>
          <div className="hero-panel stack">
            <img className="logo-mark" src={publicUrl('/logo.png?v=do-zero-cinza-solido')} alt={brand.name} />
            <p className="eyebrow">Bem-vindo ao desafio</p>
            <h1 className="display h1">{authReady ? 'Entre para começar' : 'Carregando conta…'}</h1>
            <p className="muted" style={{ margin: 0 }}>
              {authReady
                ? 'Use seu e-mail e senha ou a sua conta Google. Assim o seu progresso fica guardado e você continua de onde parou em qualquer aparelho.'
                : 'Confirmando sua sessão. Isso evita abrir a inscrição sem estar logado.'}
            </p>
          </div>
          {authReady ? (
            <div className="stack" style={{ marginTop: '1.1rem' }}>
              {!hasApi() ? (
                <section className="card stack" data-account="unavailable">
                  <p className="eyebrow">Conta obrigatória</p>
                  <p className="muted" style={{ margin: 0 }}>
                    Esta versão não está com o Firebase configurado. Não é possível entrar no app sem
                    login.
                  </p>
                </section>
              ) : (
                <AccountPanel
                  onDone={(needsAttention) => {
                    if (!needsAttention) setHolding(false)
                  }}
                  onRestored={() => setHolding(false)}
                />
              )}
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
          ) : null}
        </main>
      </div>
    )

    return phone ? <PhoneAppRoot>{gate}</PhoneAppRoot> : gate
  }

  return children
}
