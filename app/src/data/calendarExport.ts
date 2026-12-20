import { buildDayChallenges } from './dailyChallenges'
import { getRoutineForWeekday, toleranceForKind, type WeeklyRoutine } from './routine'
import { getWorkoutLetterForDate } from './workouts'
import { addDays, isChallengeRestDay, parseISODate, toISODate } from '../utils/dates'

const CHALLENGE_DAYS = 28
const PRODID = '-//O seu Melhor//Lembretes do desafio//PT-BR'

interface Occurrence {
  weekday: number
  startMin: number
  durationMin: number
  title: string
  description: string
  date: Date
}

function pad(n: number, size = 2) {
  return String(n).padStart(size, '0')
}

/** Horário local "flutuante" (sem fuso): o calendário usa o fuso do aparelho. */
function icsLocal(date: Date) {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(date.getHours())}${pad(date.getMinutes())}00`
}

function icsUtcStamp(date: Date) {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
}

function escapeText(text: string) {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** Dobra linhas em 75 octetos (RFC 5545), sem quebrar caracteres multibyte. */
function foldLine(line: string): string[] {
  const encoder = new TextEncoder()
  if (encoder.encode(line).length <= 75) return [line]
  const out: string[] = []
  let current = ''
  let bytes = 0
  for (const ch of line) {
    const size = encoder.encode(ch).length
    const limit = out.length === 0 ? 75 : 74
    if (bytes + size > limit) {
      out.push(out.length === 0 ? current : ` ${current}`)
      current = ''
      bytes = 0
    }
    current += ch
    bytes += size
  }
  out.push(out.length === 0 ? current : ` ${current}`)
  return out
}

function fmtHm(min: number) {
  return `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}`
}

function collectOccurrences(
  startDate: string,
  routine: WeeklyRoutine,
  profileWeight: string | undefined,
  fromDateKey: string | undefined,
  restDateKeys?: Record<string, boolean> | null,
): Occurrence[] {
  const start = parseISODate(startDate)
  const result: Occurrence[] = []
  for (let i = 0; i < CHALLENGE_DAYS; i++) {
    const date = addDays(start, i)
    if (fromDateKey && toISODate(date) < fromDateKey) continue
    const week = Math.min(4, Math.floor(i / 7) + 1) as 1 | 2 | 3 | 4
    const weekday = date.getDay()
    const rest = isChallengeRestDay(date, restDateKeys)
    const letter = rest ? null : getWorkoutLetterForDate(date)
    const deck = buildDayChallenges(
      week,
      weekday,
      rest,
      letter,
      getRoutineForWeekday(routine, weekday),
      profileWeight,
    )
    for (const card of deck) {
      const span = (card.windowEndMinutes - card.windowStartMinutes + 1440) % 1440
      const tolMin = toleranceForKind(card.kind)
      const durationMin = card.windowKind === 'tolerance' || span === 0 ? tolMin : span
      result.push({
        weekday,
        startMin: card.windowStartMinutes,
        durationMin,
        title: card.title,
        description:
          card.windowKind === 'tolerance'
            ? `A carta fica aberta por ${tolMin} minutos (${fmtHm(card.windowStartMinutes)}–${fmtHm(card.windowStartMinutes + tolMin)}). Abra o app e conclua agora.`
            : `Janela da carta: ${fmtHm(card.windowStartMinutes)}–${fmtHm(card.windowEndMinutes)}. Abra o app e conclua.`,
        date,
      })
    }
  }
  return result
}

interface Series {
  first: Occurrence
  count: number
}

/** Agrupa ocorrências iguais que se repetem a cada 7 dias em séries (RRULE semanal). */
function groupSeries(occurrences: Occurrence[]): Series[] {
  const groups = new Map<string, Occurrence[]>()
  for (const o of occurrences) {
    const key = `${o.weekday}|${o.startMin}|${o.durationMin}|${o.title}`
    const list = groups.get(key)
    if (list) list.push(o)
    else groups.set(key, [o])
  }
  const series: Series[] = []
  for (const list of groups.values()) {
    list.sort((a, b) => a.date.getTime() - b.date.getTime())
    let runStart = 0
    for (let i = 1; i <= list.length; i++) {
      const consecutive =
        i < list.length &&
        Math.round((list[i].date.getTime() - list[i - 1].date.getTime()) / 86_400_000) === 7
      if (!consecutive) {
        series.push({ first: list[runStart], count: i - runStart })
        runStart = i
      }
    }
  }
  return series.sort(
    (a, b) =>
      a.first.date.getTime() - b.first.date.getTime() || a.first.startMin - b.first.startMin,
  )
}

/**
 * Gera um .ics com um lembrete (alarme na hora de abertura) para cada carta de horário
 * dos 28 dias, a partir da rotina e do dia de início. `fromDateKey` ignora dias passados.
 */
export function buildChallengeIcs(opts: {
  startDate: string
  routine: WeeklyRoutine
  profileWeight?: string
  fromDateKey?: string
  restDateKeys?: Record<string, boolean> | null
  now?: Date
}): { content: string; eventCount: number; occurrenceCount: number } {
  const occurrences = collectOccurrences(
    opts.startDate,
    opts.routine,
    opts.profileWeight,
    opts.fromDateKey,
    opts.restDateKeys,
  )
  const series = groupSeries(occurrences)
  const stamp = icsUtcStamp(opts.now ?? new Date())

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:${PRODID}`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:O seu Melhor',
  ]

  series.forEach((s, idx) => {
    const begin = new Date(s.first.date)
    begin.setHours(0, s.first.startMin, 0, 0)
    const end = new Date(begin.getTime() + s.first.durationMin * 60_000)
    const title = `O seu Melhor · ${s.first.title}`
    lines.push(
      'BEGIN:VEVENT',
      `UID:zat-${opts.startDate}-${idx}-${s.first.weekday}-${s.first.startMin}@zeroaotopo`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icsLocal(begin)}`,
      `DTEND:${icsLocal(end)}`,
      `SUMMARY:${escapeText(title)}`,
      `DESCRIPTION:${escapeText(s.first.description)}`,
    )
    if (s.count > 1) lines.push(`RRULE:FREQ=WEEKLY;COUNT=${s.count}`)
    lines.push(
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeText(title)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    )
  })
  lines.push('END:VCALENDAR')

  return {
    content: lines.flatMap(foldLine).join('\r\n') + '\r\n',
    eventCount: series.length,
    occurrenceCount: occurrences.length,
  }
}

export interface ReminderItem {
  /** Id numérico estável (cabe em int32), exigido pelas notificações locais nativas. */
  id: number
  at: Date
  title: string
  body: string
}

function stableId(text: string): number {
  let h = 0
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0
  return Math.abs(h) % 2_000_000_000
}

/**
 * Próximos lembretes (abertura de cada carta de horário) entre `from` e `from + hours`.
 * Função pura: serve tanto às notificações locais nativas quanto às do navegador.
 */
export function buildReminderPlan(opts: {
  startDate: string
  routine: WeeklyRoutine
  profileWeight?: string
  from: Date
  hours: number
  restDateKeys?: Record<string, boolean> | null
}): ReminderItem[] {
  const fromKey = toISODate(opts.from)
  const until = opts.from.getTime() + opts.hours * 3_600_000
  const items: ReminderItem[] = []
  for (const occ of collectOccurrences(
    opts.startDate,
    opts.routine,
    opts.profileWeight,
    fromKey,
    opts.restDateKeys,
  )) {
    const at = new Date(occ.date)
    at.setHours(0, occ.startMin, 0, 0)
    const ms = at.getTime()
    if (ms <= opts.from.getTime() || ms > until) continue
    const endMin = occ.startMin + occ.durationMin
    items.push({
      id: stableId(`${toISODate(at)}|${occ.startMin}|${occ.title}`),
      at,
      title: `O seu Melhor · ${occ.title}`,
      body: `Carta aberta até ${fmtHm(endMin)}. Abra o app e conclua agora.`,
    })
  }
  return items.sort((a, b) => a.at.getTime() - b.at.getTime())
}