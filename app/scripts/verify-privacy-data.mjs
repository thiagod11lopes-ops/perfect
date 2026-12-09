// Item 10: lembretes (notificações), revogar consentimento de IA, exportar e apagar dados.
// Executar: npx tsx scripts/verify-privacy-data.mjs   (app em :5173; a parte da nuvem usa :5174 + emuladores Firebase)
import { chromium } from 'playwright'
import { fillSignupAndAccept } from './_onboard.mjs'
import { confirmEmail } from './_firebase-emu.mjs'
import { readFileSync } from 'node:fs'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const { buildReminderPlan } = await import(pathToFileURL(join(root, 'src/data/calendarExport.ts')).href)
const { exampleWeeklyRoutine } = await import(pathToFileURL(join(root, 'src/data/routine.ts')).href)

let ok = 0
let bad = 0
const check = (name, cond, extra = '') => {
  if (cond) ok++
  else bad++
  console.log(`${cond ? 'OK  ' : 'FALHA'} ${name}${extra ? ` — ${extra}` : ''}`)
}

// ---- 1) unidade: plano de lembretes ----
{
  const from = new Date(2026, 11, 8, 5, 50, 0) // terça 05:50
  const plan = buildReminderPlan({
    startDate: '2026-12-08',
    routine: exampleWeeklyRoutine(),
    profileWeight: '70',
    from,
    hours: 24,
  })
  check('plano tem lembretes nas próximas 24h', plan.length >= 8, `n=${plan.length}`)
  check('todos no futuro e dentro do horizonte', plan.every((p) => p.at > from && p.at.getTime() <= from.getTime() + 24 * 3_600_000))
  check('ordenado por horário', plan.every((p, i) => i === 0 || plan[i - 1].at <= p.at))
  check('ids únicos e int32', new Set(plan.map((p) => p.id)).size === plan.length && plan.every((p) => p.id >= 0 && p.id < 2 ** 31))
  check('título padronizado', plan.every((p) => p.title.startsWith('Zero ao Topo · ')))
  const none = buildReminderPlan({ startDate: '2026-12-08', routine: exampleWeeklyRoutine(), from, hours: 0 })
  check('horizonte 0 → vazio', none.length === 0)
}

// ---- 2) E2E no navegador ----
const base = process.env.PERFECT_URL || 'http://localhost:5173'
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['notifications'], acceptDownloads: true })
await ctx.addInitScript(() => {
  window.__notified = []
  function Fake(title, opts) {
    window.__notified.push({ title, body: opts && opts.body })
  }
  Fake.permission = 'granted'
  Fake.requestPermission = async () => 'granted'
  window.Notification = Fake
})
const page = await ctx.newPage()
const t0 = new Date()
const at = (d, h, m, s = 0) => new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + d, h, m, s)
await page.clock.install({ time: at(0, 15, 0) })
await page.goto(`${base}/onboarding`, { waitUntil: 'domcontentloaded' })
await page.evaluate(() => localStorage.clear())
await page.reload({ waitUntil: 'networkidle' })
await fillSignupAndAccept(page, 'Maria Teste', '70')
await page.getByRole('button', { name: 'Continuar para a rotina' }).click()
await page.getByRole('button', { name: 'Concluir e entrar' }).click()
await page.getByText('Dia de preparação').waitFor()

const notified = () => page.evaluate(() => window.__notified.length)
const appState = () => page.evaluate(() => JSON.parse(localStorage.getItem('zero-ao-topo-mvp-v1')))

// tela e atalho em Mais → Configurações
await page.goto(`${base}/mais`, { waitUntil: 'networkidle' })
await page.getByRole('button', { name: /Configurações/i }).click()
check(
  'Mais tem o atalho "Privacidade e dados"',
  (await page.getByRole('link', { name: /Privacidade e dados/i }).count()) > 0,
)
await page.goto(`${base}/dados`, { waitUntil: 'networkidle' })
check('tela /dados abre', (await page.locator('[data-section="reminders"]').count()) === 1)
check('lembretes começam desligados', /desligados/i.test(await page.locator('[data-status="reminders"]').innerText()))

// lembretes: liga, chega a hora e a notificação dispara
await page.locator('[data-action="toggle-reminders"]').click()
await page.waitForTimeout(500)
check('lembretes ligados', /ligados/i.test(await page.locator('[data-status="reminders"]').innerText()) && !/desligados/i.test(await page.locator('[data-status="reminders"]').innerText()))
check('preferência guardada', (await page.evaluate(() => localStorage.getItem('zero-ao-topo-notif-v1'))) === '1')

await page.clock.setFixedTime(at(2, 5, 50))
await page.goto(`${base}/dados`, { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
const before = await notified()
await page.clock.runFor(11 * 60_000)
await page.waitForTimeout(500)
const after = await notified()
check('nada antes da hora', before === 0, `before=${before}`)
check('notificação disparou na hora da carta', after >= 1, `after=${after}`)
const first = await page.evaluate(() => window.__notified[0])
check('conteúdo da notificação', first?.title?.startsWith('Zero ao Topo · ') && /Carta aberta até \d{2}:\d{2}/.test(first?.body ?? ''), JSON.stringify(first))

// desligar para de notificar
await page.locator('[data-action="toggle-reminders"]').click()
await page.waitForTimeout(400)
check('lembretes desligados', (await page.evaluate(() => localStorage.getItem('zero-ao-topo-notif-v1'))) === null)
const pendingTimers = await page.evaluate(async () => (await import('/src/utils/notifications.ts')).pendingWebReminders())
check('desligado → nenhum lembrete agendado', pendingTimers === 0, 'timers=' + pendingTimers)
const n1 = await notified()
await page.clock.runFor(30_000)
check('desligado → nenhuma notificação nova', (await notified()) === n1)

// consentimento de IA
check('consentimento de IA ativo', (await appState()).consents.aiPhotos === true)
await page.locator('[data-action="toggle-ai-consent"]').click()
await page.waitForTimeout(300)
check('revogar → estado atualizado', (await appState()).consents.aiPhotos === false)
check('texto avisa o bloqueio', /revogada/i.test(await page.locator('[data-status="ai-consent"]').innerText()))
await page.locator('[data-action="toggle-ai-consent"]').click()
await page.waitForTimeout(300)
check('autorizar de novo', (await appState()).consents.aiPhotos === true)

// exportar
const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="export-data"]').click()])
const exported = JSON.parse(readFileSync(await download.path(), 'utf8'))
check('arquivo .json com nome esperado', /^zero-ao-topo-meus-dados-\d{4}-\d{2}-\d{2}\.json$/.test(download.suggestedFilename()), download.suggestedFilename())
check('export tem formato e data', exported.format === 'zero-ao-topo-export-v1' && !!exported.exportedAt)
check('export traz perfil e consentimentos', exported.data.profile?.name === 'Maria Teste' && exported.data.consents?.aiPhotos === true)
check('export não traz modo DEV nem token', !('devMode' in exported.data) && !JSON.stringify(exported).includes('"token"'))

// apagar: botão só habilita com a palavra
const eraseBtn = page.locator('[data-action="erase-data"]')
check('apagar começa desabilitado', await eraseBtn.isDisabled())
await page.fill('#erase-confirm', 'talvez')
check('palavra errada continua desabilitado', await eraseBtn.isDisabled())
await page.fill('#erase-confirm', 'apagar')
check('palavra certa habilita (sem diferenciar maiúsculas)', await eraseBtn.isEnabled())
await page.evaluate(() => localStorage.setItem('zero-ao-topo-photohash-v1', '{"x":{"h":"00","t":1}}'))
await Promise.all([page.waitForURL((u) => !u.pathname.endsWith('/dados')), eraseBtn.click()])
await page.waitForLoadState('networkidle')
await page.waitForTimeout(800)
const afterErase = await appState()
check('após apagar, volta ao cadastro', /onboarding/.test(page.url()), page.url())
check('perfil apagado', !afterErase.onboardingComplete && !afterErase.profile?.name)
check('hashes de foto apagados', (await page.evaluate(() => localStorage.getItem('zero-ao-topo-photohash-v1'))) === null)
check('preferência de lembrete apagada', (await page.evaluate(() => localStorage.getItem('zero-ao-topo-notif-v1'))) === null)
await ctx.close()

// ---- 2b) canal NATIVO (app Capacitor): notificações locais agendadas no sistema ----
{
  const ctxN = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await ctxN.addInitScript(() => {
    window.__native = { schedule: [], cancel: 0, perms: 0 }
    window.__zatNativeNotifications = {
      checkPermissions: async () => ({ display: 'granted' }),
      requestPermissions: async () => {
        window.__native.perms++
        return { display: 'granted' }
      },
      getPending: async () => ({ notifications: window.__native.schedule.map((n) => ({ id: n.id })) }),
      cancel: async () => {
        window.__native.cancel++
        window.__native.schedule = []
      },
      schedule: async ({ notifications }) => {
        window.__native.schedule = notifications
      },
    }
  })
  const pn = await ctxN.newPage()
  await pn.clock.install({ time: at(0, 15, 0) })
  await pn.goto(`${base}/onboarding`, { waitUntil: 'domcontentloaded' })
  await pn.evaluate(() => localStorage.clear())
  await pn.reload({ waitUntil: 'networkidle' })
  await fillSignupAndAccept(pn, 'Maria Nativa', '70')
  await pn.getByRole('button', { name: 'Continuar para a rotina' }).click()
  await pn.getByRole('button', { name: 'Concluir e entrar' }).click()
  await pn.getByText('Dia de preparação').waitFor()
  await pn.clock.setFixedTime(at(2, 5, 50))
  await pn.goto(`${base}/dados`, { waitUntil: 'networkidle' })
  check('canal nativo: texto explica que toca com app fechado', /mesmo com o app fechado/i.test(await pn.locator('[data-section="reminders"]').innerText()))
  await pn.locator('[data-action="toggle-reminders"]').click()
  await pn.waitForTimeout(1200)
  const nat = await pn.evaluate(() => window.__native)
  check('canal nativo: pediu permissão', nat.perms === 1)
  check('canal nativo: agendou lembretes (≤ 60) no sistema', nat.schedule.length >= 10 && nat.schedule.length <= 60, `n=${nat.schedule.length}`)
  const pageNow = await pn.evaluate(() => Date.now())
  const span = Math.max(...nat.schedule.map((n) => new Date(n.schedule.at).getTime())) - pageNow
  check('canal nativo: horizonte de ~48 h', span > 24 * 3_600_000 && span <= 48 * 3_600_000, `span=${Math.round(span / 3_600_000)}h`)
  check('canal nativo: ids únicos', new Set(nat.schedule.map((n) => n.id)).size === nat.schedule.length)
  await pn.locator('[data-action="toggle-reminders"]').click()
  await pn.waitForTimeout(800)
  const off = await pn.evaluate(() => window.__native)
  check('canal nativo: desligar cancela os agendados', off.schedule.length === 0 && off.cancel >= 1)
  await ctxN.close()
}
// ---- 3) apagar também a conta na nuvem (precisa dos emuladores Firebase) ----
const AUTH_ADMIN = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/zero-ao-topo-app/accounts:batchGet?maxResults=500'
const FS = 'http://127.0.0.1:8085/v1/projects/zero-ao-topo-app/databases/(default)/documents'
const cloudBase = process.env.CLOUD_URL || 'http://localhost:5174'
const apiUp = await fetch(AUTH_ADMIN, { headers: { Authorization: 'Bearer owner' } }).then((r) => r.ok, () => false)
if (!apiUp) {
  console.log('(parte da nuvem ignorada: emuladores Firebase não estão ativos)')
} else {
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const p2 = await ctx2.newPage()
  await p2.goto(`${cloudBase}/onboarding`, { waitUntil: 'domcontentloaded' })
  await p2.evaluate(() => localStorage.clear())
  await p2.reload({ waitUntil: 'networkidle' })
  // O app exige login: cria a conta na porta de entrada, confirma o e-mail e só então faz a inscrição.
  const email = `apagar${Date.now()}@example.com`
  check('sem login o app mostra só a porta de entrada', (await p2.locator('[data-login-gate]').count()) === 1)
  await p2.locator('[data-account-toggle]').click()
  await p2.fill('#account-email', email)
  await p2.fill('#account-password', 'senha-segura-123')
  await p2.locator('[data-account-submit]').click()
  await p2.locator('[data-account="verify"]').waitFor()
  await confirmEmail(email)
  await p2.locator('[data-account-verified]').click()
  await p2.locator('[data-login-gate]').waitFor({ state: 'detached', timeout: 20000 })
  await fillSignupAndAccept(p2, 'Maria Nuvem', '70')
  await p2.getByRole('button', { name: 'Continuar para a rotina' }).click()
  await p2.getByRole('button', { name: 'Concluir e entrar' }).click()
  await p2.getByText('Dia de preparação').waitFor()
  const uid = await p2.evaluate(() => JSON.parse(localStorage.getItem('zero-ao-topo-auth-v1'))?.uid)
  const accounts = async () => (await (await fetch(AUTH_ADMIN, { headers: { Authorization: 'Bearer owner' } })).json()).users ?? []
  const backupStatus = async () => (await fetch(`${FS}/users/${uid}/backup/current`, { headers: { Authorization: 'Bearer owner' } })).status
  for (let i = 0; i < 30 && (await backupStatus()) !== 200; i++) await p2.waitForTimeout(1000)
  check('conta existe antes de apagar', (await accounts()).some((u) => u.email === email))
  check('backup existe antes de apagar', (await backupStatus()) === 200)
  await p2.goto(`${cloudBase}/dados`, { waitUntil: 'networkidle' })
  check('opção de apagar a nuvem aparece logado', (await p2.locator('[data-field="erase-cloud"]').count()) === 1)
  await p2.fill('#erase-confirm', 'APAGAR')
  await Promise.all([p2.waitForURL((u) => !u.pathname.endsWith('/dados')), p2.locator('[data-action="erase-data"]').click()])
  await p2.waitForLoadState('networkidle')
  await p2.waitForTimeout(500)
  check('conta apagada no servidor (e-mail não existe mais)', !(await accounts()).some((u) => u.email === email))
  check('backup apagado no servidor', (await backupStatus()) === 404)
  check('sessão local removida', (await p2.evaluate(() => localStorage.getItem('zero-ao-topo-auth-v1'))) === null)
  await ctx2.close()
}

await browser.close()
console.log(`\n${ok}/${ok + bad} verificações ok`)
process.exit(bad ? 1 : 0)
