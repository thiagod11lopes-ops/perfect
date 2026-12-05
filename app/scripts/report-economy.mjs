/**
 * Relatório da economia: máximo por semana (rotina, sem jogos) e quanto cada portão exige.
 * Executar: npx tsx scripts/report-economy.mjs
 */
import { pathToFileURL } from 'node:url'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const load = (rel) => import(pathToFileURL(join(root, rel)).href)

const { getTodayChallenges } = await load('src/data/dailyChallenges.ts')
const { WEEK_UNLOCK_COINS } = await load('src/data/coinEconomy.ts')

const sum = (cards, pred = () => true) =>
  cards.filter(pred).reduce((s, c) => s + (c.coins || 0), 0)

const byKind = {}
let cumulative = 0
console.log('Semana | máx rotina | acumulado | portão | % do máximo')
for (const week of [1, 2, 3, 4]) {
  let weekMax = 0
  for (let weekday = 0; weekday <= 6; weekday++) {
    const cards = getTodayChallenges(week, weekday, weekday === 0)
    weekMax += sum(cards)
    for (const c of cards) byKind[c.kind] = (byKind[c.kind] || 0) + (c.coins || 0)
  }
  cumulative += weekMax
  const gate = WEEK_UNLOCK_COINS * week
  console.log(
    `${week}      | ${String(weekMax).padStart(10)} | ${String(cumulative).padStart(9)} | ${String(gate).padStart(6)} | ${((gate / cumulative) * 100).toFixed(1)}%`,
  )
}
console.log('Por tipo (28 dias):', byKind)
