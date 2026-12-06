// Sobe o app em :5174 apontando para os emuladores Firebase e roda os testes que dependem deles.
// Executar (na pasta firebase/), com os emuladores ativos:
//   npx firebase-tools emulators:exec --only auth,firestore,functions "node ../app/scripts/run-firebase-e2e.mjs"
import { spawn, spawnSync } from 'node:child_process'
import { chromium } from 'playwright'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const PORT = 5174
const URL_ = `http://localhost:${PORT}`
const isWin = process.platform === 'win32'

const env = {
  ...process.env,
  VITE_FIREBASE_API_KEY: 'emulador',
  VITE_FIREBASE_PROJECT_ID: 'zero-ao-topo-app',
  VITE_FIREBASE_APP_ID: 'emulador',
  VITE_FIREBASE_AUTH_DOMAIN: 'localhost',
  VITE_FIREBASE_EMULATOR: '1',
  PERFECT_URL: URL_,
  CLOUD_URL: URL_,
}

const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort', '--host', 'localhost'], {
  cwd: appDir,
  env,
  shell: isWin,
  stdio: ['ignore', 'pipe', 'pipe'],
})
let viteLog = ''
vite.stdout.on('data', (d) => (viteLog += d))
vite.stderr.on('data', (d) => (viteLog += d))

function stopVite() {
  if (isWin) spawnSync('taskkill', ['/pid', String(vite.pid), '/T', '/F'], { stdio: 'ignore' })
  else vite.kill('SIGTERM')
}

async function waitForVite() {
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(URL_)).ok) return true
    } catch {
      // ainda subindo
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  return false
}

/** Esquenta Functions (carga fria do emulador) e Vite (otimização das dependências do Firebase). */
async function warmUp() {
  const fn = 'http://127.0.0.1:5001/zero-ao-topo-app/us-central1/api/time'
  for (let i = 0; i < 30; i++) {
    try {
      if ((await fetch(fn)).ok) break
    } catch {
      // emulador ainda carregando a função
    }
    await new Promise((r) => setTimeout(r, 1000))
  }
  const browser = await chromium.launch()
  const page = await browser.newPage()
  for (let i = 0; i < 2; i++) {
    await page.goto(`${URL_}/conta`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(2500)
  }
  await browser.close()
}

let failed = 0
try {
  if (!(await waitForVite())) {
    console.error('Vite não subiu em 60 s.\n' + viteLog)
    process.exit(1)
  }
  await warmUp()
  for (const script of ['verify-server-clock.mjs', 'verify-account.mjs', 'verify-privacy-data.mjs']) {
    console.log(`\n=== ${script} ===`)
    const r = spawnSync('npx', ['tsx', `scripts/${script}`], { cwd: appDir, env, shell: isWin, stdio: 'inherit' })
    if (r.status !== 0) failed++
  }
} finally {
  stopVite()
}
console.log(failed ? `\n${failed} script(s) com falha` : '\nTodos os scripts dependentes do Firebase passaram')
process.exit(failed ? 1 : 0)
