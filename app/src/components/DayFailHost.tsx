import { useEffect, useState } from 'react'
import { Week1FailModal } from './Week1FailModal'

type Props = {
  /** Dia reprovado ainda não confirmado pelo usuário. */
  open: boolean
  day: number
  onAck: () => void
}

/** Último coração perdido: coração se parte e depois o aviso de que o dia se repete. */
export function DayFailHost({ open, day, onAck }: Props) {
  const [phase, setPhase] = useState<'break' | 'modal'>('break')

  useEffect(() => {
    if (!open) {
      setPhase('break')
      return
    }
    const id = window.setTimeout(() => setPhase('modal'), 1900)
    return () => window.clearTimeout(id)
  }, [open])

  if (!open) return null

  if (phase === 'break') {
    return (
      <div className="day-fail-break" role="presentation" data-day-fail-break aria-hidden>
        <div className="day-fail-heart">
          <span className="half left">❤️</span>
          <span className="half right">❤️</span>
          <span className="day-fail-spark s1" />
          <span className="day-fail-spark s2" />
          <span className="day-fail-spark s3" />
          <span className="day-fail-spark s4" />
        </div>
      </div>
    )
  }

  return (
    <Week1FailModal
      open
      eyebrow="Sem corações"
      title="Você perdeu todos os corações"
      message={`O progresso de hoje foi perdido e as moedas do dia foram descontadas. Amanhã você repete o dia ${day} inteiro. Só o treino e a dieta seguem o dia da semana, para não atrapalhar sua rotina.`}
      primaryLabel="Entendi"
      onRestartWeek1={onAck}
    />
  )
}
