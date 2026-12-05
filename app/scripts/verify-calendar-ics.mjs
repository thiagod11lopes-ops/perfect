// Verifica o .ics dos lembretes (estrutura, contagem de ocorrências, horários) e o download na UI.
import { chromium } from 'playwright'

const base = process.env.PERFECT_URL || 'http://localhost:5173'
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
const fail = (m) => {
  console.error('FALHOU:', m)
  process.exit(1)
}
await page.goto(base, { waitUntil: 'domcontentloaded' })

// 1) Conteúdo do arquivo
const r = await page.evaluate(async () => {
  const { buildChallengeIcs } = await import('/src/data/calendarExport.ts')
  const { exampleWeeklyRoutine } = await import('/src/data/routine.ts')
  const { buildDayChallenges } = await import('/src/data/dailyChallenges.ts')
  const { getWorkoutLetterForDate } = await import('/src/data/workouts.ts')
  const routine = exampleWeeklyRoutine()
  const startDate = '2026-12-07' // segunda
  const out = buildChallengeIcs({ startDate, routine, profileWeight: '70', now: new Date(Date.UTC(2026, 11, 5, 12, 0, 0)) })
  let expected = 0
  for (let i = 0; i < 28; i++) {
    const d = new Date(2026, 11, 7 + i)
    const w = Math.min(4, Math.floor(i / 7) + 1)
    const letter = getWorkoutLetterForDate(d)
    expected += buildDayChallenges(w, d.getDay(), letter === null, letter, routine[d.getDay()], '70').length
  }
  const from = buildChallengeIcs({ startDate, routine, profileWeight: '70', fromDateKey: '2026-12-21' })
  return { ...out, expected, fromCount: from.occurrenceCount }
})

const lines = r.content.split('\r\n')
if (lines.at(-1) !== '') fail('arquivo deve terminar em CRLF')
const body = lines.slice(0, -1)
if (body[0] !== 'BEGIN:VCALENDAR' || body.at(-1) !== 'END:VCALENDAR') fail('envelope VCALENDAR')
if (r.content.replace(/\r\n/g, '').includes('\n')) fail('quebras LF soltas')
for (const l of body) if (Buffer.byteLength(l, 'utf8') > 75) fail(`linha > 75 octetos: ${l.slice(0, 40)}`)

// desdobra linhas
const unfolded = []
for (const l of body) {
  if (l.startsWith(' ') && unfolded.length) unfolded[unfolded.length - 1] += l.slice(1)
  else unfolded.push(l)
}
const count = (s) => unfolded.filter((l) => l === s).length
if (count('BEGIN:VEVENT') !== count('END:VEVENT')) fail('VEVENT desbalanceado')
if (count('BEGIN:VALARM') !== count('BEGIN:VEVENT')) fail('cada evento deve ter 1 alarme')
if (count('BEGIN:VEVENT') !== r.eventCount) fail('eventCount divergente')

// soma de ocorrências via RRULE == número real de cartas nos 28 dias
let occ = 0
let cur = null
const events = []
for (const l of unfolded) {
  if (l === 'BEGIN:VEVENT') cur = { count: 1 }
  else if (l.startsWith('RRULE:') && cur) cur.count = Number(/COUNT=(\d+)/.exec(l)[1])
  else if (l.startsWith('SUMMARY:') && cur) cur.summary = l.slice(8)
  else if (l.startsWith('DTSTART:') && cur) cur.start = l.slice(8)
  else if (l.startsWith('DTEND:') && cur) cur.end = l.slice(6)
  else if (l === 'END:VEVENT' && cur) {
    occ += cur.count
    events.push(cur)
    cur = null
  }
}
if (occ !== r.expected) fail(`ocorrências ${occ} != cartas esperadas ${r.expected}`)
if (r.occurrenceCount !== r.expected) fail('occurrenceCount divergente')
if (!(r.fromCount < r.expected && r.fromCount > 0)) fail(`fromDateKey não filtrou (${r.fromCount})`)

// Check-in às 06:00 na segunda, 10 min, repetindo 4 semanas
const checkin = events.find((e) => /Check-in da manhã/.test(e.summary) && e.start === '20261207T060000')
if (!checkin) fail('check-in de segunda 06:00 ausente')
if (checkin.end !== '20261207T061000') fail(`fim do check-in: ${checkin.end}`)
if (checkin.count !== 4) fail(`check-in deveria repetir 4 semanas, repete ${checkin.count}`)
if (!events.every((e) => /^\d{8}T\d{6}$/.test(e.start) && /^\d{8}T\d{6}$/.test(e.end))) fail('formato DTSTART/DTEND')
if (!events.every((e) => e.end > e.start)) fail('evento com fim <= início')

// 2) Download pela UI (tela de preparação)
await page.goto(`${base}/onboarding`, { waitUntil: 'domcontentloaded' })
await page.evaluate(() => localStorage.clear())
await page.reload({ waitUntil: 'networkidle' })
await page.getByRole('button', { name: 'Começar inscrição' }).click()
await page.fill('#profile-name', 'Maria Teste')
await page.fill('#profile-weight', '70')
await page.getByRole('button', { name: 'Continuar para as regras' }).click()
await page.locator('input[type="checkbox"]').check()
await page.getByRole('button', { name: 'Continuar para a rotina' }).click()
await page.getByRole('button', { name: 'Concluir e entrar' }).click()
await page.getByText('Dia de preparação').waitFor()
const [download] = await Promise.all([
  page.waitForEvent('download'),
  page.getByRole('button', { name: 'Baixar lembretes no calendário' }).click(),
])
if (download.suggestedFilename() !== 'zero-ao-topo-lembretes.ics') fail(`nome do arquivo: ${download.suggestedFilename()}`)
const stream = await download.createReadStream()
let data = ''
for await (const chunk of stream) data += chunk
if (!data.startsWith('BEGIN:VCALENDAR') || !data.includes('Check-in da manh')) fail('conteúdo baixado inválido')

await browser.close()
console.log(`OK (${r.eventCount} eventos / ${r.occurrenceCount} ocorrências)`)
