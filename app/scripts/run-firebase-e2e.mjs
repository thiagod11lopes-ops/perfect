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

// Segundo servidor SEM Firebase (porta 5175): o app logado-obrigatório não deixa usar as telas
// sem entrar, e a parte "local" dos testes de privacidade precisa do app sem backend.
const LOCAL_PORT = 5175
const LOCAL_URL = `http://localhost:${LOCAL_PORT}`
const localEnv = { ...process.env, PERFECT_URL: LOCAL_URL }
for (const key of Object.keys(localEnv)) if (key.startsWith('VITE_FIREBASE_')) delete localEnv[key]

let viteLog = ''
function startVite(port, viteEnv, command = 'vite', extra = []) {
  const child = spawn('npx', [...command.split(' '), '--port', String(port), '--strictPort', '--host', 'localhost', ...extra], {
    cwd: appDir,
    env: viteEnv,
    shell: isWin,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  child.stdout.on('data', (d) => (viteLog += d))
  child.stderr.on('data', (d) => (viteLog += d))
  return child
}
// O app com Firebase roda COMPILADO (como na produção): assim as regras "só o administrador vê o
// Controle" são testadas de verdade (no servidor de desenvolvimento as ferramentas de teste ficam sempre ligadas).
const OUT_DIR = 'dist-e2e'
const build = spawnSync('npx', ['vite', 'build', '--outDir', OUT_DIR, '--emptyOutDir'], {
  cwd: appDir,
  env,
  shell: isWin,
  encoding: 'utf8',
})
if (build.status !== 0) {
  console.error('Falha ao compilar o app para os testes.\n' + build.stdout + build.stderr)
  process.exit(1)
}
const vite = startVite(PORT, env, 'vite preview', ['--outDir', OUT_DIR])
const viteLocal = startVite(LOCAL_PORT, localEnv)

function stopVite() {
  for (const child of [vite, viteLocal]) {
    if (isWin) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
    else child.kill('SIGTERM')
  }
}

async function waitForVite() {
  for (const url of [URL_, LOCAL_URL]) {
    let up = false
    for (let i = 0; i < 120 && !up; i++) {
      try {
        up = (await fetch(url)).ok
      } catch {
        // ainda subindo
      }
      if (!up) await new Promise((r) => setTimeout(r, 500))
    }
    if (!up) return false
  }
  return true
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
  for (const script of ['verify-server-clock.mjs', 'verify-account.mjs', 'verify-admin.mjs', 'verify-privacy-data.mjs']) {
    console.log(`\n=== ${script} ===`)
    // Privacidade: telas locais em :5175 (sem backend) e parte da nuvem em :5174 (CLOUD_URL).
    const scriptEnv = script === 'verify-privacy-data.mjs' ? { ...env, PERFECT_URL: LOCAL_URL } : env
    const r = spawnSync('npx', ['tsx', `scripts/${script}`], { cwd: appDir, env: scriptEnv, shell: isWin, stdio: 'inherit' })
    if (r.status !== 0) failed++
  }
} finally {
  stopVite()
}
console.log(failed ? `\n${failed} script(s) com falha` : '\nTodos os scripts dependentes do Firebase passaram')
process.exit(failed ? 1 : 0)
