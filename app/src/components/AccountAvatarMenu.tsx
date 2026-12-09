import { useEffect, useId, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { useAppBase } from '../hooks/useAppBase'
import { useApp } from '../store/AppContext'
import { cloudStore, logout } from '../utils/cloud'
import { formatCoins } from '../utils/format'

function emailInitial(email: string | undefined | null): string {
  const ch = (email ?? '').trim().charAt(0)
  return ch ? ch.toUpperCase() : '?'
}

function formatWhen(ms: number | null | undefined) {
  if (!ms) return 'ainda não salvo'
  return new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

/** Avatar circular com a inicial do e-mail + painel rápido da conta. */
export function AccountAvatarMenu() {
  const { state } = useApp()
  const { path } = useAppBase()
  const cloud = useSyncExternalStore(cloudStore.subscribe, cloudStore.getSnapshot)
  const [open, setOpen] = useState(false)
  const titleId = useId()
  const email = cloud.auth?.email ?? ''
  const initial = emailInitial(email)
  const loggedIn = cloud.auth != null

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const sheet = open
    ? createPortal(
        <div className="account-avatar-overlay" role="presentation" onClick={() => setOpen(false)}>
          <div
            className="account-avatar-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="account-avatar-sheet__glow" aria-hidden />
            <div className="account-avatar-sheet__head">
              <span className="account-avatar-sheet__orb" aria-hidden>
                {initial}
              </span>
              <div className="account-avatar-sheet__titles">
                <p className="eyebrow" style={{ margin: 0 }}>
                  Conta
                </p>
                <h2 id={titleId} className="display h2 account-avatar-sheet__email">
                  {loggedIn ? email : 'Não conectado'}
                </h2>
              </div>
            </div>

            {loggedIn ? (
              <dl className="account-avatar-sheet__facts">
                <div>
                  <dt>Status</dt>
                  <dd>{cloud.auth?.verified ? 'E-mail confirmado' : 'Confirme o e-mail'}</dd>
                </div>
                <div>
                  <dt>Nome</dt>
                  <dd>{state.profile.name.trim() || '—'}</dd>
                </div>
                <div>
                  <dt>Apelido</dt>
                  <dd>{state.profile.nickname.trim() || '—'}</dd>
                </div>
                <div>
                  <dt>Moedas</dt>
                  <dd>{formatCoins(state.coins)}</dd>
                </div>
                <div>
                  <dt>Último backup</dt>
                  <dd>{formatWhen(cloud.sync.lastSyncAt)}</dd>
                </div>
              </dl>
            ) : (
              <p className="muted" style={{ margin: 0 }}>
                Entre na conta para ver e-mail, backup e sincronização.
              </p>
            )}

            <div className="account-avatar-sheet__actions">
              <Link
                to={path('/conta')}
                className="btn btn-primary"
                onClick={() => setOpen(false)}
              >
                {loggedIn ? 'Abrir conta' : 'Entrar / criar conta'}
              </Link>
              {loggedIn ? (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    void logout()
                    setOpen(false)
                  }}
                >
                  Sair
                </button>
              ) : null}
            </div>
          </div>
        </div>,
        document.querySelector('.phone-app') ?? document.body,
      )
    : null

  return (
    <>
      <button
        type="button"
        className="account-avatar-btn"
        aria-label={loggedIn ? `Conta de ${email}` : 'Abrir conta'}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <span className="account-avatar-btn__glow" aria-hidden />
        <span className="account-avatar-btn__letter">{initial}</span>
      </button>
      {sheet}
    </>
  )
}
