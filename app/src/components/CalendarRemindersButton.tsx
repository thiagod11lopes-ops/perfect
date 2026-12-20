import { useState } from 'react'
import { buildChallengeIcs } from '../data/calendarExport'
import { useApp } from '../store/AppContext'
import { toISODate } from '../utils/dates'

interface Props {
  className?: string
  children?: React.ReactNode
}

/** Baixa um .ics com um alarme em cada horário de carta; o celular abre no app de calendário. */
export function CalendarRemindersButton({ className = 'btn btn-primary btn-block', children }: Props) {
  const { state } = useApp()
  const [message, setMessage] = useState('')

  const download = () => {
    const { content, occurrenceCount } = buildChallengeIcs({
      startDate: state.startDate,
      routine: state.routine,
      profileWeight: state.profile.weight,
      fromDateKey: toISODate(new Date()),
      restDateKeys: state.restDateKeys,
    })
    if (occurrenceCount === 0) {
      setMessage('Não há mais cartas futuras para agendar.')
      return
    }
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'zero-ao-topo-lembretes.ics'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
    setMessage(
      'Arquivo baixado. Abra-o para adicionar ao calendário: os alarmes tocam na hora em que cada carta abre.',
    )
  }

  return (
    <div className="stack-sm">
      <button type="button" className={className} onClick={download}>
        {children ?? 'Baixar lembretes no calendário'}
      </button>
      {message ? (
        <p className="muted" style={{ margin: 0, fontSize: '0.82rem' }} role="status">
          {message}
        </p>
      ) : null}
    </div>
  )
}
