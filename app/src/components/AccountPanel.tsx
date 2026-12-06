import { useState, useSyncExternalStore } from 'react'
import { useApp } from '../store/AppContext'
import { hasApi } from '../utils/apiConfig'
import {
  adoptRemoteVersion,
  cloudStore,
  fetchBackup,
  googleLoginSupported,
  logout,
  pushBackup,
  refreshVerification,
  resendVerification,
  sendPasswordReset,
  setCloudBusy,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
  type RemoteBackup,
} from '../utils/cloud'

function formatWhen(ms: number | null | undefined) {
  if (!ms) return 'ainda não salvo'
  return new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

type Mode = 'entrar' | 'criar'

/** Login (e-mail e senha ou Google), backup na nuvem e restauração. Usado em /conta e na tela inicial. */
export function AccountPanel({
  onRestored,
  onDone,
}: {
  onRestored?: () => void
  /** Fim do login: `needsAttention` = há aviso/escolha na tela que a pessoa precisa ler antes de seguir. */
  onDone?: (needsAttention: boolean) => void
}) {
  const { state, dispatch } = useApp()
  const cloud = useSyncExternalStore(cloudStore.subscribe, cloudStore.getSnapshot)
  const [mode, setMode] = useState<Mode>('entrar')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [working, setWorking] = useState(false)
  const [choice, setChoice] = useState<RemoteBackup | null>(null)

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

  const afterLogin = async (created: boolean) => {
    const res = await fetchBackup()
    if (!res.ok || !res.backup) {
      setMessage(
        created
          ? 'Conta criada! Enviamos um link de confirmação para o seu e-mail. Confirme e toque em "Já confirmei" para ativar o backup.'
          : (res.message ?? 'Não foi possível ler o backup.'),
      )
      onDone?.(true)
      return
    }
    if (!res.backup.exists) {
      const prefix = created ? 'Conta criada. ' : 'Você entrou. '
      if (state.onboardingComplete) {
        const push = await pushBackup(state)
        setMessage(push.ok ? `${prefix}Seu progresso já está salvo na nuvem.` : (push.message ?? ''))
        onDone?.(!push.ok)
      } else {
        setMessage(`${prefix}Termine a inscrição: o progresso será salvo automaticamente.`)
        onDone?.(false)
      }
      return
    }
    if (noLocalProgress) {
      restore(res.backup)
      onDone?.(false)
      return
    }
    setChoice(res.backup)
    setMessage('Há um backup na nuvem e também progresso neste aparelho. Escolha qual manter.')
    onDone?.(true)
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

  const submit = () =>
    run(async () => {
      const created = mode === 'criar'
      const r = created ? await signUpWithEmail(email, password) : await signInWithEmail(email, password)
      if (!r.ok) return setMessage(r.message ?? 'Não foi possível continuar.')
      setPassword('')
      await afterLogin(created)
    })

  const google = () =>
    run(async () => {
      const r = await signInWithGoogle()
      if (!r.ok) return setMessage(r.message ?? 'Não foi possível entrar com o Google.')
      await afterLogin(false)
    })

  const forgot = () =>
    run(async () => {
      const r = await sendPasswordReset(email)
      setMessage(
        r.ok
          ? 'Se existir uma conta com este e-mail, enviamos um link para redefinir a senha.'
          : (r.message ?? 'Não foi possível enviar o e-mail.'),
      )
    })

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
    const validEmail = email.includes('@')
    const minLen = mode === 'criar' ? 8 : 1
    return (
      <section className="card stack" data-account="login">
        <p className="eyebrow">Conta e backup</p>
        <h2 className="display h2" style={{ margin: 0 }}>{mode === 'criar' ? 'Criar conta' : 'Entrar'}</h2>
        <p className="muted">
          Entre para guardar seu progresso na nuvem, trocar de aparelho sem perder nada e manter o
          horário das cartas protegido.
        </p>
        {googleLoginSupported() ? (
          <button type="button" className="btn btn-ghost btn-block" data-account-google disabled={working} onClick={google}>
            Continuar com o Google
          </button>
        ) : null}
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
        <label className="field">
          <span>Senha{mode === 'criar' ? ' (mínimo 8 caracteres)' : ''}</span>
          <input
            id="account-password"
            type="password"
            autoComplete={mode === 'criar' ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && validEmail && password.length >= minLen && !working) void submit()
            }}
          />
        </label>
        <button
          type="button"
          className="btn btn-primary btn-block"
          data-account-submit
          disabled={working || !validEmail || password.length < minLen}
          onClick={submit}
        >
          {working ? 'Aguarde…' : mode === 'criar' ? 'Criar conta' : 'Entrar'}
        </button>
        <div className="prize-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            data-account-toggle
            onClick={() => {
              setMode(mode === 'criar' ? 'entrar' : 'criar')
              setMessage('')
            }}
          >
            {mode === 'criar' ? 'Já tenho conta' : 'Criar conta'}
          </button>
          {mode === 'entrar' ? (
            <button type="button" className="btn btn-ghost btn-sm" data-account-forgot disabled={working || !validEmail} onClick={forgot}>
              Esqueci a senha
            </button>
          ) : null}
        </div>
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
      {!cloud.auth.verified ? (
        <div className="card soft stack-sm" data-account="verify">
          <strong>Confirme seu e-mail para ativar o backup.</strong>
          <p className="muted" style={{ margin: 0 }}>
            Enviamos um link para {cloud.auth.email}. Abra o link e depois toque em "Já confirmei".
          </p>
          <div className="prize-actions">
            <button
              type="button"
              className="btn btn-primary"
              data-account-verified
              disabled={working}
              onClick={() => run(async () => {
                const ok = await refreshVerification()
                if (!ok) return setMessage('Ainda não encontramos a confirmação. Abra o link do e-mail e tente de novo.')
                await afterLogin(false)
              })}
            >
              Já confirmei
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              data-account-resend
              disabled={working}
              onClick={() => run(async () => {
                const r = await resendVerification()
                setMessage(r.ok ? 'E-mail de confirmação reenviado. Veja também a caixa de spam.' : (r.message ?? ''))
              })}
            >
              Reenviar e-mail
            </button>
          </div>
        </div>
      ) : null}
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
          disabled={working || cloud.sync.conflict || !cloud.auth.verified}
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
          disabled={working || !cloud.auth.verified}
          onClick={() => run(async () => {
            const res = await fetchBackup()
            if (!res.ok || !res.backup) return setMessage(res.message ?? 'Não foi possível ler o backup.')
            if (!res.backup.exists) return setMessage('Ainda não há backup na nuvem.')
            setChoice(res.backup)
          })}
        >
          Restaurar da nuvem
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { void logout(); setMessage('') }}>
          Sair da conta
        </button>
      </div>
      {cloud.sync.error ? <p className="form-error">{cloud.sync.error}</p> : null}
      {message ? <p className="account-message" role="status">{message}</p> : null}
    </section>
  )
}
