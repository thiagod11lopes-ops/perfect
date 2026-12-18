import type { JourneyProgressPt } from '../data/journeyPathDraw'
import type { JourneyProgressPathDoc } from '../data/journeyProgressPath'
import type { ZonePt } from '../data/journey'

/** Índices monotônicos no polyline para os dias 1–28. */
export function computeDayMarks(
  points: readonly JourneyProgressPt[],
  dayTargets: ReadonlyMap<number, JourneyProgressPt>,
): number[] {
  const marks: number[] = []
  let minIdx = 0
  for (let day = 1; day <= 28; day += 1) {
    const target = dayTargets.get(day)
    let best = minIdx
    let bestD = Infinity
    for (let i = minIdx; i < points.length; i += 1) {
      const p = points[i]
      if (!target) {
        best = i
        break
      }
      const weekPenalty = p.week === target.week ? 0 : 80
      const d = Math.hypot(p.x - target.x, p.y - target.y) + weekPenalty
      if (d < bestD) {
        bestD = d
        best = i
      }
    }
    marks.push(best)
    minIdx = best
  }
  return marks
}

/** Trecho do path oficial na semana, até o dia atual (coords da arte). */
export function progressTrailFromOfficial(
  doc: JourneyProgressPathDoc,
  zoneWeek: number,
  currentDay: number,
): ZonePt[] {
  const firstDay = (zoneWeek - 1) * 7 + 1
  if (currentDay < firstDay || doc.points.length < 2) return []

  const endDay = Math.min(28, Math.max(firstDay, currentDay))
  const endIdx = doc.dayMarks[endDay - 1] ?? doc.points.length - 1

  // Semana já concluída: até o último dia da semana.
  const weekEndDay = zoneWeek * 7
  const capDay = currentDay > weekEndDay ? weekEndDay : endDay
  const capIdx = doc.dayMarks[capDay - 1] ?? endIdx

  const startDay = firstDay
  const startIdx = zoneWeek === 1 ? 0 : (doc.dayMarks[startDay - 1] ?? 0)

  // Inclui um pouco antes do 1º dia da semana para costura visual.
  const from = zoneWeek === 1 ? 0 : Math.max(0, startIdx - 2)
  const slice = doc.points.slice(from, capIdx + 1).filter((p) => p.week === zoneWeek)
  if (slice.length < 2) {
    // fallback: quaisquer pontos da semana até capIdx
    return doc.points
      .slice(0, capIdx + 1)
      .filter((p) => p.week === zoneWeek)
      .map((p) => ({ x: p.x, y: p.y }))
  }
  return slice.map((p) => ({ x: p.x, y: p.y }))
}
