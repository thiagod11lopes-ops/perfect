import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AdminControlCard } from '../components/AdminControl'
import { PageCoinsChip } from '../components/CoinsDisplay'
import { NumberDraftInput } from '../components/NumberDraftInput'
import { goldenRules } from '../data/content'
import { resetDayUnlockState } from '../data/dayUnlockCelebrate'
import { resetGateUnlockState } from '../data/gateUnlockCelebrate'
import { resetWeekUnlockCelebrationState } from '../data/weekUnlockCelebrate'
import { useAppBase } from '../hooks/useAppBase'
import { useAppClock } from '../hooks/useAppClock'
import { useApp } from '../store/AppContext'
import { loadRealSnapshot, saveRealSnapshot } from '../utils/adminSnapshot'
import { DEV_TOOLS_ENABLED } from '../utils/devTools'
import { formatCoins } from '../utils/format'
import { publicUrl } from '../utils/publicUrl'

type Tab = 'menu' | 'settings' | 'rules' | 'dev'

export function More() {
  const { state, dispatch } = useApp()
  const { path } = useAppBase()
  const navigate = useNavigate()
  const { ctx, devMode, devDay, devTime, devTimeLive, setDevDay, setDevTime } = useAppClock()
  const [tab, setTab] = useState<Tab>('menu')
  const [simDay, setSimDay] = useState(1)
  const [simTime, setSimTime] = useState('08:00:00')
  const [simCoins, setSimCoins] = useState(0)
  const [devCoinsDraft, setDevCoinsDraft] = useState(String(state.coins))

  const startDev = (day = simDay, time = simTime, coins = simCoins) => {
    const safeDay = Math.min(28, Math.max(1, Number(day) || 1))
    const safeTime = time || '08:00:00'
    const safeCoins = Math.max(0, Math.floor(Number(coins) || 0))
    // Baseline 0 para celebrar desbloqueios ao iniciar já acima de 3000/6000/9000.
    resetWeekUnlockCelebrationState(0)
    dispatch({ type: 'LOAD_DEV_MODE', day: safeDay, time: safeTime, coins: safeCoins })
    navigate(path('/'))
  }

  useEffect(() => {
    if (devMode) setDevCoinsDraft(String(state.coins))
  }, [devMode, state.coins])

  const applyDevCoins = () => {
    const value = Math.max(0, Math.floor(Number(devCoinsDraft) || 0))
    dispatch({ type: 'SET_DEV_COINS', coins: value })
    setDevCoinsDraft(String(value))
  }

  if (tab === 'settings') {
    return (
      <div className="stack fade-in">
        <button type="button" className="btn btn-ghost btn-sm" style={{ width: 'fit-content' }} onClick={() => setTab('menu')}>
          ← Voltar
        </button>
        <header className="stack-sm">
          <h1 className="display h1">Configurações</h1>
          <p className="muted" style={{ margin: 0 }}>
            Privacidade, dados da conta, backup e saída do app.
          </p>
        </header>
        <div className="stack-sm">
          <Link to={path('/privacidade')} className="check-row">
            <span className="check-box">🔒</span>
            <span>
              <strong>Privacidade e termos</strong>
              <br />
              <span className="muted">Política de Privacidade e Termos de Uso</span>
            </span>
            <span className="muted">abrir</span>
          </Link>
          <Link to={path('/dados')} className="check-row">
            <span className="check-box">🛡</span>
            <span>
              <strong>Privacidade e dados</strong>
              <br />
              <span className="muted">Lembretes, exportar e apagar meus dados</span>
            </span>
            <span className="muted">abrir</span>
          </Link>
          <Link to={path('/conta')} className="check-row">
            <span className="check-box">☁</span>
            <span>
              <strong>Conta e backup</strong>
              <br />
              <span className="muted">Entrar, salvar na nuvem, trocar de aparelho</span>
            </span>
            <span className="muted">abrir</span>
          </Link>
          <button
            type="button"
            className="check-row"
            onClick={() => {
              if (!confirm('Sair e excluir todos os dados salvos neste dispositivo?')) return
              dispatch({ type: 'RESET' })
              localStorage.removeItem('zero-ao-topo-mvp-v1')
              window.location.href = publicUrl(path('/onboarding'))
            }}
          >
            <span className="check-box">⎋</span>
            <span>
              <strong>Sair</strong>
              <br />
              <span className="muted">Exclui todos os dados deste dispositivo</span>
            </span>
            <span className="muted">sair</span>
          </button>
        </div>
      </div>
    )
  }

  if (tab === 'rules') {
    return (
      <div className="stack fade-in">
        <button type="button" className="btn btn-ghost btn-sm" style={{ width: 'fit-content' }} onClick={() => setTab('menu')}>
          ← Voltar
        </button>
        <h1 className="display h1">10 regras de ouro</h1>
        <div className="stack">
          {goldenRules.map((rule, i) => (
            <article key={rule.title} className="card soft">
              <p className="eyebrow">{String(i + 1).padStart(2, '0')}</p>
              <h3 style={{ margin: '0 0 0.35rem' }}>{rule.title}</h3>
              <p className="muted" style={{ margin: 0 }}>{rule.text}</p>
            </article>
          ))}
        </div>
      </div>
    )
  }

  if (tab === 'dev' && DEV_TOOLS_ENABLED) {
    return (
      <div className="stack fade-in">
        <button type="button" className="btn btn-ghost btn-sm" style={{ width: 'fit-content' }} onClick={() => setTab('menu')}>
          ← Voltar
        </button>
        <h1 className="display h1">Desenvolvimento</h1>
        <p className="muted">
          Simula uma participante nos 28 dias, com inscrição e rotina já preenchidas. Na aba Hoje, altere
          dia e hora ao lado das moedas para testar as janelas das cartas.
        </p>

        <div className="card stack-sm">
          <p className="eyebrow">Persona</p>
          <p style={{ margin: 0 }}><strong>Ana Desenvolvedora</strong> · 31 anos · 72 kg</p>
          <p className="muted" style={{ margin: 0 }}>
            Rotina do formulário · treino e sono aparecem nas cartas do baralho
          </p>
        </div>

        {devMode ? (
          <div className="card accent stack">
            <p className="eyebrow">Modo ativo</p>
            <p style={{ margin: 0 }}>
              Dia {devDay}/28 · {devTimeLive} · {formatCoins(state.coins)} moedas · semana {ctx.week}
              {ctx.weekLocked ? ` (cal. ${ctx.calendarWeek})` : ''}
              {' · '}
              {ctx.unlockProgress.nextWeek
                ? `faltam ${formatCoins(ctx.unlockProgress.remaining)} → sem. ${ctx.unlockProgress.nextWeek}`
                : 'semanas liberadas'}
              {' · crescimento '}
              {ctx.challenge.percent}% · {ctx.challenge.lost} perdidas
            </p>
            <p className="muted" style={{ margin: 0, fontSize: '0.82rem' }}>
              Rotina por dia da semana · treino e sono saem do dia atual nas cartas
            </p>
            <div className="form-row">
              <div className="field">
                <label htmlFor="dev-day-more">Dia do desafio</label>
                <div className="dev-day-input">
                  <NumberDraftInput
                    id="dev-day-more"
                    min={1}
                    max={28}
                    value={devDay}
                    onCommit={setDevDay}
                  />
                  <span className="dev-day-suffix">/ 28</span>
                </div>
              </div>
              <div className="field">
                <label htmlFor="dev-time-more">Hora</label>
                <input
                  id="dev-time-more"
                  type="time"
                  step={1}
                  value={devTime}
                  onChange={(e) => setDevTime(e.target.value || '08:00:00')}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="dev-coins-more">Moedas já ganhas</label>
              <div className="dev-coins-row">
                <input
                  id="dev-coins-more"
                  type="number"
                  min={0}
                  step={1}
                  value={devCoinsDraft}
                  onChange={(e) => setDevCoinsDraft(e.target.value)}
                  onFocus={() => setDevCoinsDraft(String(state.coins))}
                />
                <button type="button" className="btn btn-ghost btn-sm" onClick={applyDevCoins}>
                  Aplicar
                </button>
              </div>
            </div>
            <div className="row" style={{ gap: '0.55rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary" onClick={() => navigate(path('/'))}>
                Ir para Hoje
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  dispatch({ type: 'EXIT_DEV_MODE' })
                }}
              >
                Sair do modo DEV
              </button>
            </div>
          </div>
        ) : (
          <div className="card stack">
            <p className="eyebrow">Iniciar simulação</p>
            <p className="muted" style={{ margin: 0 }}>
              Escolha o dia (1–28) e a hora. Substitui os dados deste dispositivo pela persona de teste.
            </p>
            <div className="form-row">
              <div className="field">
                <label htmlFor="sim-day-start">Dia do desafio</label>
                <div className="dev-day-input">
                  <NumberDraftInput
                    id="sim-day-start"
                    min={1}
                    max={28}
                    value={simDay}
                    onCommit={setSimDay}
                  />
                  <span className="dev-day-suffix">/ 28</span>
                </div>
              </div>
              <div className="field">
                <label htmlFor="sim-time-start">Hora</label>
                <input
                  id="sim-time-start"
                  type="time"
                  step={1}
                  value={simTime}
                  onChange={(e) => setSimTime(e.target.value || '08:00:00')}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="sim-coins-start">Moedas já ganhas</label>
              <NumberDraftInput
                id="sim-coins-start"
                min={0}
                value={simCoins}
                onCommit={setSimCoins}
              />
            </div>
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={() => startDev(simDay, simTime, simCoins)}
            >
              Iniciar no dia {simDay}/28 · {simTime} · {formatCoins(simCoins)} moedas
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-block"
              data-dev-onboarding-test
              onClick={() => {
                if (!loadRealSnapshot() && !saveRealSnapshot(state)) {
                  window.alert('Não consegui guardar seus dados reais neste aparelho. O teste não começou.')
                  return
                }
                try {
                  sessionStorage.removeItem('perfect-onboard-draft')
                  sessionStorage.removeItem('perfect-onboard-step')
                } catch {
                  /* sessionStorage indisponível */
                }
                resetWeekUnlockCelebrationState(0)
                resetGateUnlockState()
                resetDayUnlockState()
                dispatch({ type: 'START_ONBOARDING_TEST' })
                navigate(path('/onboarding'))
              }}
            >
              Tester Onboarding
            </button>
            <p className="muted" style={{ margin: 0, fontSize: '0.78rem' }}>
              Atalhos
            </p>
            <div className="row" style={{ gap: '0.45rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setSimDay(1)
                  setSimTime('08:00:00')
                }}
              >
                1/28 · 08:00
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setSimDay(8)
                  setSimTime('12:30')
                }}
              >
                8/28 · 12:30
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setSimDay(15)
                  setSimTime('18:00')
                }}
              >
                15/28 · 18:00
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setSimDay(22)
                  setSimTime('07:00')
                }}
              >
                22/28 · 07:00
              </button>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="stack fade-in">
      <header className="stack-sm">
        <div className="page-eyebrow-row">
          <p className="eyebrow">Central do participante</p>
          <PageCoinsChip />
        </div>
        <h1 className="display h1">Mais</h1>
      </header>

      <AdminControlCard />

      <div className="stack-sm">
        <button type="button" className="check-row" onClick={() => setTab('settings')}>
          <span className="check-box">⚙</span>
          <span>
            <strong>Configurações</strong>
            <br />
            <span className="muted">Privacidade, termos, dados, conta e sair</span>
          </span>
          <span className="muted">abrir</span>
        </button>
        <Link to={path('/progresso')} className="check-row">
          <span className="check-box">↗</span>
          <span><strong>Progresso e fotos</strong><br /><span className="muted">Peso e registros semanais</span></span>
          <span className="muted">abrir</span>
        </Link>
        <Link to={path('/missao')} className="check-row">
          <span className="check-box">★</span>
          <span>
            <strong>Missões</strong>
            <br />
            <span className="muted">Panorama jejum, água e superação</span>
          </span>
          <span className="muted">abrir</span>
        </Link>
        <Link to={path('/ranking')} className="check-row">
          <span className="check-box">#</span>
          <span>
            <strong>Ranking</strong>
            <br />
            <span className="muted">Classificação, feitos e prêmios</span>
          </span>
          <span className="muted">abrir</span>
        </Link>
        <button
          type="button"
          className="check-row"
          onClick={() => {
            dispatch({ type: 'SET_APP_TOUR_SEEN', seen: false })
            navigate(path('/'))
          }}
        >
          <span className="check-box">◎</span>
          <span>
            <strong>Ver o tour do app</strong>
            <br />
            <span className="muted">Mapa, cartas, abas e lista de compras</span>
          </span>
          <span className="muted">abrir</span>
        </button>
        <button type="button" className="check-row" onClick={() => setTab('rules')}>
          <span className="check-box">✦</span>
          <span><strong>10 regras de ouro</strong><br /><span className="muted">Orientações dos 28 dias</span></span>
          <span className="muted">abrir</span>
        </button>
        {DEV_TOOLS_ENABLED ? (
          <button type="button" className="check-row" onClick={() => setTab('dev')}>
            <span className="check-box">{ }</span>
            <span>
              <strong>Desenvolvimento</strong>
              <br />
              <span className="muted">
                {devMode ? `Ativo · dia ${devDay}/28 · ${devTimeLive}` : 'Simular participante em 28 dias'}
              </span>
            </span>
            <span className="muted">{devMode ? 'DEV' : 'abrir'}</span>
          </button>
        ) : null}
      </div>

      <section className="card stack-sm">
        <p className="eyebrow">Conta neste dispositivo</p>
        <p style={{ margin: 0 }}><strong>{state.profile.name || 'Participante'}</strong></p>
        <p className="muted" style={{ margin: 0 }}>
          Início: {state.startDate} · {state.profile.weight} kg · objetivo −{state.profile.goalKg} kg
          {devMode ? ' · modo DEV' : ''}
        </p>
      </section>
    </div>
  )
}
