import { Link } from 'react-router-dom'
import { MEAL_WATER_TOLERANCE_MIN, POINT_TOLERANCE_MIN } from '../data/routine'
import { wakeTimeFor } from '../data/startDate'
import { useAppBase } from '../hooks/useAppBase'
import { useApp } from '../store/AppContext'
import { parseISODate, weekdayLabel } from '../utils/dates'
import { CalendarRemindersButton } from './CalendarRemindersButton'
import { PageCoinsChip } from './CoinsDisplay'
import { StartDatePicker } from './StartDatePicker'

/** Tela de Hoje enquanto a data de início escolhida ainda não chegou. */
export function ChallengeNotStarted() {
  const { state, dispatch } = useApp()
  const { path } = useAppBase()
  const startDay = parseISODate(state.startDate)
  const wake = wakeTimeFor(state.routine, startDay)
  const firstName = state.profile.name.split(' ')[0] || 'Atleta'
  const dateLabel = `${weekdayLabel(startDay)}, ${startDay.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  })}`

  return (
    <div className="stack fade-in home-simple">
      <header className="home-hero-card">
        <div className="home-hero-main">
          <p className="eyebrow">Dia de preparação</p>
          <h1 className="display h1" style={{ margin: 0 }}>
            Olá, {firstName}
          </h1>
        </div>
        <PageCoinsChip className="home-hero-coins" />
      </header>

      <section className="card accent stack-sm" aria-label="Início do desafio">
        <p className="eyebrow">Seu desafio começa em</p>
        <h2 className="display h2" style={{ margin: 0 }}>
          {dateLabel}
        </h2>
        <p className="muted" style={{ margin: 0 }}>
          Hoje é o dia de configurar e conhecer o app.{' '}
          {wake ? `A primeira carta do Dia 1 abre às ${wake}. ` : ''}Até lá, nenhuma carta é perdida.
        </p>
      </section>

      <section className="card stack-sm">
        <p className="eyebrow">Aproveite para se preparar</p>
        <p style={{ margin: 0 }}>
          • Cada carta de horário abre no horário da sua rotina e fica disponível por{' '}
          <strong>{MEAL_WATER_TOLERANCE_MIN} minutos</strong> (refeições e água) ou{' '}
          <strong>{POINT_TOLERANCE_MIN} minutos</strong> (acordar, dormir e demais). Deixe alarmes no celular.
        </p>
        <p style={{ margin: 0 }}>• Tenha uma garrafa de água à mão: as cartas de água pedem foto.</p>
        <p style={{ margin: 0 }}>
          • Veja o <Link to={path('/dieta')}>cardápio da semana 1</Link> e o{' '}
          <Link to={path('/treino')}>treino</Link> antes de começar.
        </p>
      </section>

      <section className="card stack-sm">
        <p className="eyebrow">Lembretes das cartas</p>
        <p className="muted" style={{ margin: 0 }}>
          O app não envia notificações. Baixe os horários das cartas e adicione ao calendário do
          celular: o alarme toca na hora em que cada carta abre.
        </p>
        <CalendarRemindersButton />
      </section>

      <section className="card stack-sm">
        <StartDatePicker
          id="start-date-home"
          value={state.startDate}
          weekly={state.routine}
          onChange={(startDate) => dispatch({ type: 'SET_START_DATE', startDate })}
        />
      </section>
    </div>
  )
}
