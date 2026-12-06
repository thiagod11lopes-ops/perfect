// Item 5: relógio do servidor corrige aparelho com hora errada (e ignora desvios pequenos).
// Executar: npx tsx scripts/verify-server-clock.mjs   (com o Functions Emulator em :5001; ver run-firebase-e2e.mjs)
import { pathToFileURL, fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
}
globalThis.PERFECT_ENV = {
  VITE_FIREBASE_API_KEY: 'emulador',
  VITE_FIREBASE_PROJECT_ID: 'zero-ao-topo-app',
  VITE_FIREBASE_APP_ID: 'emulador',
  VITE_FIREBASE_EMULATOR: '1',
}
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const load = (rel) => import(pathToFileURL(join(root, rel)).href)

const results = []
const check = (name, ok, extra = '') => {
  results.push(ok)
  console.log(`${ok ? 'OK  ' : 'FALHA'} ${name}${extra ? ` — ${extra}` : ''}`)
}

// Cenário 1: aparelho atrasado 1 h → resolveAppDate usa o horário do servidor.
store.set('zero-ao-topo-server-offset-v1', String(3_600_000))
let clock = await load('src/utils/serverClock.ts')
let dates = await load('src/utils/dates.ts')
let diff = dates.resolveAppDate({ startDate: '2026-12-07' }).getTime() - Date.now()
check('aparelho 1 h atrasado: app usa +1 h', Math.abs(diff - 3_600_000) < 2000, `${diff} ms`)

// Cenário 2: desvio pequeno (30 s) é ignorado.
store.set('zero-ao-topo-server-offset-v1', '30000')
// (módulo já carregado: o offset é lido na carga) → reimporta com query para forçar nova carga
clock = await import(pathToFileURL(join(root, 'src/utils/serverClock.ts')).href + '?small')
check('desvio de 30 s é ignorado', clock.serverOffsetMs() === 0, String(clock.serverOffsetMs()))

// Cenário 3: sincroniza de verdade com o servidor local.
store.clear()
const proc = await import(pathToFileURL(join(root, 'src/utils/serverClock.ts')).href + '?live')
const measured = await proc.syncServerClock()
check('sincroniza com a função /time quando o Firebase está configurado', measured !== null && Math.abs(measured) < 5000, `medido=${measured}`)

const failed = results.filter((x) => !x).length
console.log(`\n${results.length - failed}/${results.length} verificações ok`)
process.exit(failed ? 1 : 0)
