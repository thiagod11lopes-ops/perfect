import { useEffect, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { PageCoinsChip } from '../components/CoinsDisplay'
import { useAppBase } from '../hooks/useAppBase'
import { useApp } from '../store/AppContext'
import { cloudStore, deleteRemoteAccount, logout } from '../utils/cloud'
import { buildDataExport, downloadJson, wipeLocalData } from '../utils/dataTools'
import {
  clearReminders,
  notifyChannel,
  reminderPermission,
  REMINDERS_EVENT,
  remindersEnabled,
  requestReminderPermission,
  setRemindersEnabled,
  type ReminderPermission,
} from '../utils/notifications'

const CONFIRM_WORD = 'APAGAR'

function RemindersSection() {
  const [on, setOn] = useState(remindersEnabled())
  const [permission, setPermission] = useState<ReminderPermission>('default')
  const [message, setMessage] = useState('')
  const channel = notifyChannel()

  useEffect(() => {
    void reminderPermission().then(setPermission)
    const sync = () => setOn(remindersEnabled())
    window.addEventListener(REMINDERS_EVENT, sync)
    return () => window.removeEventListener(REMINDERS_EVENT, sync)
  }, [])

  const toggle = async () => {
    setMessage('')
    if (on) {
      setRemindersEnabled(false)
      setOn(false)
      return
    }
    const result = await requestReminderPermission()
    setPermission(result)
    if (result === 'granted') {
      setRemindersEnabled(true)
      setOn(true)
    } else {
      setMessage(
        result === 'unsupported'
          ? 'Este aparelho não suporta notificações.'
          : 'Permissão negada. Libere as notificações nas configurações do aparelho/navegador e tente de novo.',
      )
    }
  }

  return (
    <section className="card stack-sm" data-section="reminders">
      <p className="eyebrow">Lembretes</p>
      <p style={{ margin: 0 }}>
        Receba um aviso na hora em que cada carta abre (refeições, água, treino, acordar e dormir).
      </p>
      <p className="muted" style={{ margin: 0, fontSize: '0.82rem' }}>
        {channel === 'native'
          ? 'No app instalado, os avisos tocam mesmo com o app fechado.'
          : channel === 'web'
            ? 'No navegador, os avisos só aparecem enquanto o app estiver aberto ou em segundo plano. Para avisos com o app fechado, instale o app ou baixe os lembretes no calendário (tela inicial).'
            : 'Este aparelho não suporta notificações. Use os lembretes do calendário.'}
      </p>
      <button
        type="button"
        className={on ? 'btn btn-ghost btn-block' : 'btn btn-primary btn-block'}
        onClick={() => void toggle()}
        disabled={channel === 'none'}
        data-action="toggle-reminders"
        aria-pressed={on}
      >
        {on ? 'Desligar lembretes' : 'Ligar lembretes'}
      </button>
      <p className="muted" style={{ margin: 0, fontSize: '0.8rem' }} role="status" data-status="reminders">
        {on && permission === 'granted' ? 'Lembretes ligados.' : 'Lembretes desligados.'}
        {message ? ` ${message}` : ''}
      </p>
    </section>
  )
}

export function DataPrivacy() {
  const { state, dispatch } = useApp()
  const { base, path } = useAppBase()
  const cloud = useSyncExternalStore(cloudStore.subscribe, cloudStore.getSnapshot)
  const [confirm, setConfirm] = useState('')
  const [alsoCloud, setAlsoCloud] = useState(true)
  const [message, setMessage] = useState('')
  const [working, setWorking] = useState(false)
  const aiOn = state.consents?.aiPhotos === true
  const loggedIn = !!cloud.auth

  const exportData = () => {
    const stamp = new Date().toISOString().slice(0, 10)
    downloadJson(`zero-ao-topo-meus-dados-${stamp}.json`, buildDataExport(state))
    setMessage('Arquivo baixado com todos os seus dados deste aparelho.')
  }

  const eraseAll = async () => {
    if (confirm.trim().toUpperCase() !== CONFIRM_WORD || working) return
    setWorking(true)
    setMessage('')
    if (loggedIn && alsoCloud) {
      const r = await deleteRemoteAccount()
      if (!r.ok) {
        setMessage(`${r.message ?? 'Não foi possível apagar a conta na nuvem.'} Nada foi apagado do aparelho.`)
        setWorking(false)
        return
      }
    } else if (loggedIn) {
      await logout()
    }
    await clearReminders()
    wipeLocalData()
    // Recarrega do zero: a próxima abertura volta ao cadastro.
    window.location.replace(`${import.meta.env.BASE_URL}${base ? 'celular' : ''}`)
  }

  return (
    <div className="stack fade-in">
      <header className="stack-sm">
        <div className="page-eyebrow-row">
          <p className="eyebrow">Central do participante</p>
          <PageCoinsChip />
        </div>
        <h1 className="display h1">Privacidade e dados</h1>
        <p className="muted">Você controla seus lembretes, suas fotos e seus dados.</p>
      </header>

      <RemindersSection />

      <section className="card stack-sm" data-section="ai-consent">
        <p className="eyebrow">Fotos e IA</p>
        <p style={{ margin: 0 }}>
          Fotos de evolução (Progresso) ficam só neste aparelho e nunca sobem para a nuvem nem para a
          IA. Já as fotos de comprovante das cartas são enviadas a um serviço de IA só para conferir a
          missão. Sem essa autorização, cartas com foto não podem ser concluídas.
        </p>
        <button
          type="button"
          className={aiOn ? 'btn btn-ghost btn-block' : 'btn btn-primary btn-block'}
          onClick={() => dispatch({ type: 'SET_AI_CONSENT', aiPhotos: !aiOn })}
          data-action="toggle-ai-consent"
          aria-pressed={aiOn}
        >
          {aiOn ? 'Revogar autorização de fotos para a IA' : 'Autorizar fotos para a IA'}
        </button>
        <p className="muted" style={{ margin: 0, fontSize: '0.8rem' }} data-status="ai-consent">
          {aiOn ? 'Autorização ativa.' : 'Autorização revogada: cartas com foto ficam bloqueadas.'}
        </p>
      </section>

      <section className="card stack-sm" data-section="export">
        <p className="eyebrow">Exportar meus dados</p>
        <p style={{ margin: 0 }}>Baixe uma cópia (JSON) de tudo o que o app guarda sobre você neste aparelho.</p>
        <button type="button" className="btn btn-primary btn-block" onClick={exportData} data-action="export-data">
          Baixar meus dados
        </button>
      </section>

      <section className="card stack-sm" data-section="erase">
        <p className="eyebrow">Apagar meus dados</p>
        <p style={{ margin: 0 }}>
          Remove seu perfil, progresso, moedas, fotos e preferências deste aparelho
          {loggedIn ? ' e, se você marcar abaixo, também a conta e o backup na nuvem' : ''}. Isso não pode ser
          desfeito.
        </p>
        {loggedIn ? (
          <label className="check-row" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={alsoCloud}
              onChange={(e) => setAlsoCloud(e.target.checked)}
              data-field="erase-cloud"
            />
            <span>Apagar também a conta e o backup na nuvem ({cloud.auth?.email})</span>
          </label>
        ) : null}
        <label className="stack-sm" htmlFor="erase-confirm">
          <span className="muted" style={{ fontSize: '0.82rem' }}>
            Para confirmar, digite {CONFIRM_WORD}
          </span>
          <input
            id="erase-confirm"
            className="input"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="off"
          />
        </label>
        <button
          type="button"
          className="btn btn-primary btn-block"
          onClick={() => void eraseAll()}
          disabled={confirm.trim().toUpperCase() !== CONFIRM_WORD || working}
          data-action="erase-data"
        >
          {working ? 'Apagando…' : 'Apagar tudo'}
        </button>
      </section>

      {message ? (
        <p className="muted" role="status" data-status="data-message" style={{ margin: 0 }}>
          {message}
        </p>
      ) : null}

      <p className="muted" style={{ fontSize: '0.8rem' }}>
        Veja também a <Link to={path('/privacidade')}>Política de Privacidade</Link> e os{' '}
        <Link to={path('/termos')}>Termos de Uso</Link>.
      </p>
    </div>
  )
}
