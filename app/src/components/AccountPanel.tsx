import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useApp } from '../store/AppContext'
import { googleClientId, hasApi } from '../utils/apiConfig'
import {
  adoptRemoteVersion,
  cloudStore,
  fetchBackup,
  googleLogin,
  logout,
  pushBackup,
  requestEmailCode,
  setCloudBusy,
  verifyEmailCode,
  type RemoteBackup,
} from '../utils/cloud'

type GoogleIdentity = {
  accounts: {
    id: {
      initialize: (cfg: { client_id: string; callback: (r: { credential: string }) => void }) => void
      renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void
    }
  }
}

function loadGoogleScript(): Promise<GoogleIdentity | null> {
  const w = window as unknown as { google?: GoogleIdentity }
  if (w.google?.accounts?.id) return Promise.resolve(w.google)
  return new Promise((resolve) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => resolve(w.google ?? null)
    s.onerror = () => resolve(null)
    document.head.appendChild(s)
  })
}

function formatWhen(ms: number | null | undefined) {
  if (!ms) return 'ainda não salvo'
  return new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

/** Login (e-mail ou Google), backup na nuvem e restauração. Usado em /conta e na tela inicial. */
export function AccountPanel({ onRestored }: { onRestored?: () => void }) {
  const { state, dispatch } = useApp()
  const cloud = useSyncExternalStore(cloudStore.subscribe, cloudStore.getSnapshot)
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [devCode, setDevCode] = useState('')
  const [message, setMessage] = useState('')
  const [working, setWorking] = useState(false)
  const [choice, setChoice] = useState<RemoteBackup | null>(null)
  const googleRef = useRef<HTMLDivElement | null>(null)

  // Aparelho sem inscrição feita: restaura sozinho. Com inscrição própria: sempre pergunta.
  const noLocalProgress = !state.onboardingComplete

  const restore = (backup: RemoteBackup) => {
    if (!backup.state) return
    dispatch({ type: 'RESTORE_STATE', state: backup.state })
    adoptRemoteVersion(backup.version, backup.updatedAt)
    setChoice(null)
    setMessage('Progresso restaurado da nuvem.')
    onRestored?.()
  }

  const afterLogin = async () => {
    const res = await fetchBackup()
    if (!res.ok || !res.backup) {
      setMessage(res.message ?? 'Não foi possível ler o backup.')
      return
    }
    if (!res.backup.exists) {
      if (state.onboardingComplete) {
        const push = await pushBackup(state)
        setMessage(push.ok ? 'Conta criada. Seu progresso já está salvo na nuvem.' : (push.message ?? ''))
      } else {
        setMessage('Conta criada. Termine a inscrição: o progresso será salvo automaticamente.')
      }
      return
    }
    if (noLocalProgress) {
      restore(res.backup)
      return
    }
    setChoice(res.backup)
    setMessage('Há um backup na nuvem e também progresso neste aparelho. Escolha qual manter.')
  }

  const run = async (fn: () => Promise<void>) => {
    setWorking(true)
    setCloudBusy(true)
    setMessage('')
    try {
      await fn()
    } finally {
      setWorking(false)
      setCloudBusy(false)
    }
  }

  const sendCode = () =>
    run(async () => {
      const r = await requestEmailCode(email)
      if (!r.ok) return setMessage(r.message ?? 'Erro ao enviar o código.')
      setCodeSent(true)
      setDevCode(r.devCode ?? '')
      setMessage(r.devCode ? 'Código gerado (ambiente de teste).' : 'Enviamos um código de 6 dígitos para o seu e-mail.')
    })

  const confirmCode = () =>
    run(async () => {
      const r = await verifyEmailCode(email, code)
      if (!r.ok) return setMessage(r.message ?? 'Código inválido.')
      setCodeSent(false)
      setCode('')
      await afterLogin()
    })

  const clientId = googleClientId()
  useEffect(() => {
    if (!hasApi() || !clientId || cloud.auth) return
    let cancelled = false
    void loadGoogleScript().then((g) => {
      if (cancelled || !g || !googleRef.current) return
      g.accounts.id.initialize({
        client_id: clientId,
        callback: (resp) =>
          void run(async () => {
            const r = await googleLogin(resp.credential)
            if (!r.ok) return setMessage(r.message ?? 'Não foi possível entrar com o Google.')
            await afterLogin()
          }),
      })
      g.accounts.id.renderButton(googleRef.current, { theme: 'outline', size: 'large', text: 'continue_with', locale: 'pt-BR' })
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId, cloud.auth])

  if (!hasApi()) {
    return (
      <section className="card stack" data-account="unavailable">
        <p className="eyebrow">Conta e backup</p>
        <p className="muted">
          O backup na nuvem ainda não está ativado nesta versão do app. Seu progresso fica salvo neste aparelho.
        </p>
      </section>
    )
  }

  if (!cloud.auth) {
    return (
      <section className="card stack" data-account="login">
        <p className="eyebrow">Conta e backup</p>
        <h2 className="display h2" style={{ margin: 0 }}>Entrar</h2>
        <p className="muted">
          Entre para guardar seu progresso na nuvem, trocar de aparelho sem perder nada e manter o
          horário das cartas protegido.
        </p>
        {clientId ? <div ref={googleRef} className="account-google" /> : null}
        {!codeSent ? (
          <>
            <label className="field">
              <span>E-mail</span>
              <input
                id="account-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@exemplo.com"
              />
            </label>
            <button type="button" className="btn btn-primary btn-block" disabled={working || !email.includes('@')} onClick={sendCode}>
              {working ? 'Enviando…' : 'Enviar código por e-mail'}
            </button>
          </>
        ) : (
          <>
            <label className="field">
              <span>Código de 6 dígitos enviado para {email}</span>
              <input
                id="account-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
              />
            </label>
            {devCode ? <p className="muted">Código de teste: <strong data-dev-code>{devCode}</strong></p> : null}
            <button type="button" className="btn btn-primary btn-block" disabled={working || code.length !== 6} onClick={confirmCode}>
              {working ? 'Entrando…' : 'Entrar'}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setCodeSent(false); setCode('') }}>
              Usar outro e-mail
            </button>
          </>
        )}
        {message ? <p className="account-message" role="status">{message}</p> : null}
      </section>
    )
  }

  return (
    <section className="card stack" data-account="logged">
      <p className="eyebrow">Conta e backup</p>
      <h2 className="display h2" style={{ margin: 0 }}>{cloud.auth.email}</h2>
      <p className="muted">
        Último backup: {formatWhen(cloud.sync.lastSyncAt)}
        {cloud.busy ? ' · salvando…' : ''}
      </p>
      {cloud.sync.conflict && !choice ? (
        <div className="card soft stack-sm" data-account="conflict">
          <strong>O backup mudou em outro aparelho.</strong>
          <p className="muted" style={{ margin: 0 }}>Escolha qual versão manter para voltar a salvar automaticamente.</p>
          <div className="prize-actions">
            <button type="button" className="btn btn-primary" onClick={() => run(async () => {
              const res = await fetchBackup()
              if (res.ok && res.backup?.exists) setChoice(res.backup)
              else setMessage(res.message ?? 'Não foi possível ler o backup.')
            })}>Ver opções</button>
          </div>
        </div>
      ) : null}
      {choice ? (
        <div className="card soft stack-sm" data-account="choice">
          <p className="muted" style={{ margin: 0 }}>
            Nuvem: salvo em {formatWhen(choice.updatedAt)}. Este aparelho: {state.coins.toLocaleString('pt-BR')} moedas.
          </p>
          <div className="prize-actions">
            <button type="button" className="btn btn-primary" onClick={() => restore(choice)}>Usar o backup da nuvem</button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => run(async () => {
                const r = await pushBackup(state, { force: true })
                setChoice(null)
                setMessage(r.ok ? 'Este aparelho agora é a versão salva na nuvem.' : (r.message ?? ''))
              })}
            >
              Manter este aparelho e sobrescrever a nuvem
            </button>
          </div>
        </div>
      ) : null}
      <div className="prize-actions">
        <button
          type="button"
          className="btn btn-ghost"
          disabled={working || cloud.sync.conflict}
          onClick={() => run(async () => {
            const r = await pushBackup(state)
            setMessage(r.ok ? 'Backup salvo.' : (r.message ?? ''))
          })}
        >
          Salvar agora
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={working}
          onClick={() => run(async () => {
            const res = await fetchBackup()
            if (!res.ok || !res.backup) return setMessage(res.message ?? 'Não foi possível ler o backup.')
            if (!res.backup.exists) return setMessage('Ainda não há backup na nuvem.')
            setChoice(res.backup)
          })}
        >
          Restaurar da nuvem
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { logout(); setMessage('') }}>
          Sair da conta
        </button>
      </div>
      {cloud.sync.error ? <p className="form-error">{cloud.sync.error}</p> : null}
      {message ? <p className="account-message" role="status">{message}</p> : null}
    </section>
  )
}
