// Cadastro (item 6): campos obrigatórios, 18+, triagem de saúde, termos, privacidade e consentimento da IA.
import { chromium } from 'playwright'

const base = process.env.PERFECT_URL || 'http://localhost:5173'
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 420, height: 900 } })
const results = []
const check = (name, ok, extra = '') => {
  results.push(ok)
  console.log(`${ok ? 'OK  ' : 'FALHA'} ${name}${extra ? ` — ${extra}` : ''}`)
}
const text = async () => (await page.locator('body').innerText()).replace(/\s+/g, ' ')
const has = async (re) => re.test(await text())
const KEY = 'zero-ao-topo-mvp-v1'

await page.goto(`${base}/onboarding`, { waitUntil: 'domcontentloaded' })
await page.evaluate(() => localStorage.clear())
await page.reload({ waitUntil: 'networkidle' })
await page.getByRole('button', { name: 'Começar inscrição' }).click()

const next = page.getByRole('button', { name: 'Continuar para as regras' })
const onRules = () => page.getByRole('heading', { name: '10 regras de ouro' }).isVisible().catch(() => false)
const onFotos = () => page.getByRole('heading', { name: 'Fotos iniciais' }).isVisible().catch(() => false)

// 1) vazio: todos os obrigatórios acusam erro e não avança
await next.click()
check('nome obrigatório', await has(/Informe seu nome\./))
check('apelido obrigatório', await has(/Apelido com pelo menos/))
check('nascimento obrigatório', await has(/Informe sua data de nascimento\./))
check('sexo obrigatório', await has(/Informe o sexo\./))
check('peso obrigatório', await has(/Informe seu peso em kg\./))
check('altura obrigatória', await has(/Altura em cm, entre/))
check('triagem obrigatória', await has(/Responda todas as perguntas de saúde\./))
check('não avança com cadastro vazio', !(await onFotos()) && !(await onRules()))

// 2) menor de 18 anos
await page.fill('#profile-name', 'Maria Teste')
await page.fill('#profile-nickname', `Maria${Date.now().toString(36)}`.slice(0, 16))
const year = new Date().getFullYear()
await page.fill('#profile-birth', `${year - 17}-01-01`)
check('menor de 18 é barrado', await has(/apenas para maiores de 18 anos/))
await page.fill('#profile-birth', `${year - 30}-01-01`)
check('idade automática', (await has(/Idade: 30 anos/)) || (await has(/Idade: 31 anos/)))
check('mensagem de menor some com data válida', !(await has(/apenas para maiores de 18 anos/)))

// 3) valores absurdos (meta agora é slider 0–5 kg nos 28 dias)
await page.selectOption('#profile-sex', 'F')
await page.fill('#profile-weight', '5')
await page.fill('#profile-height', '20')
const goalInput = page.locator('#profile-goal')
check('meta limitada a 5 kg no seletor', (await goalInput.getAttribute('max')) === '5')
await goalInput.fill('5')
check('peso absurdo recusado', await has(/Peso deve ficar entre/))
check('altura absurda recusada', await has(/Altura em cm/))
await page.fill('#profile-weight', '78,5')
await page.fill('#profile-height', '165')
await goalInput.fill('5')
check('slider define meta de 5 kg', (await goalInput.inputValue()) === '5')
await page.getByRole('button', { name: 'Sem meta' }).click()
check('botão Sem meta zera a meta', (await goalInput.inputValue()) === '0')
await goalInput.fill('5')

// 4) triagem: gestante bloqueia
const radio = (id, v) => page.locator(`input[name="screening-${id}"][value="${v}"]`)
for (const r of await page.locator('input[type="radio"][value="nao"]').all()) await r.check()
await radio('pregnant', 'sim').check()
check('gestante/lactante: mensagem de bloqueio', (await page.locator('[data-screening-result="blocked"]').count()) === 1)
await next.click()
check('gestante/lactante não avança', !(await onFotos()) && !(await onRules()))
// Masculino não vê a pergunta de gravidez e ela não bloqueia
await page.selectOption('#profile-sex', 'M')
check('masculino não vê a pergunta de gravidez', (await radio('pregnant', 'sim').count()) === 0)
check('masculino: bloqueio por gravidez some', (await page.locator('[data-screening-result="blocked"]').count()) === 0)
await page.selectOption('#profile-sex', 'F')
check('feminino volta a ver a pergunta, já zerada para "Não"', (await radio('pregnant', 'sim').count()) === 1 && (await radio('pregnant', 'nao').isChecked()))
await radio('pregnant', 'nao').check()

// 5) triagem: problema de coração exige liberação médica
await radio('heart', 'sim').check()
check('problema de coração pede liberação médica', (await page.locator('[data-screening-result="clearance"]').count()) === 1)
await next.click()
check('sem liberação médica não avança', !(await onFotos()) && !(await onRules()))
await page.locator('#medical-clearance').check()

// 6) fotos são opcionais — inscrição vai direto às regras; termos exigem 3 aceites
await page.getByText('Apelido disponível').waitFor({ timeout: 15_000 })
await next.click()
await page.getByText('10 regras de ouro').first().waitFor({ timeout: 5000 }).catch(() => {})
check('pula fotos e vai às regras', await onRules() && !(await onFotos()))
check('avança com liberação médica marcada', await onRules())
const toRoutine = page.getByRole('button', { name: 'Continuar para a rotina' })
check('botão desabilitado sem nenhum aceite', await toRoutine.isDisabled())
await page.locator('#accept-rules').check()
await page.locator('#accept-legal').check()
check('ainda desabilitado sem o consentimento da IA', await toRoutine.isDisabled())
await page.locator('#accept-ai').check()
check('habilita com os 3 aceites', await toRoutine.isEnabled())
const legalHref = await page.locator('a', { hasText: 'Termos de Uso' }).first().getAttribute('href')
const privHref = await page.locator('a', { hasText: 'Política de Privacidade' }).first().getAttribute('href')
check('links dos documentos legais', legalHref?.endsWith('/termos') && privHref?.endsWith('/privacidade'), `${legalHref} ${privHref}`)
await toRoutine.click()

// 7) rotina pré-preenchida e conclusão
await page.getByText('7/7 dias prontos').waitFor({ timeout: 5000 }).catch(() => {})
check('rotina pré-preenchida (7/7)', await has(/7\/7 dias prontos/))
// Colação saiu da rotina; o fim do sono acompanha o "Acorda"
const dayId = async (suffix) => page.locator(`input[id$="-${suffix}"]`).first()
check('rotina não tem mais o campo Colação', (await page.locator('input[id$="-colacao"]').count()) === 0)
const wakeInput = await dayId('wake')
await wakeInput.fill('05:30')
const sleepEnd = await dayId('sleep-end')
check('mudar o Acorda muda o fim do sono', (await sleepEnd.inputValue()) === '05:30', await sleepEnd.inputValue())
check('fim do sono não é editável à mão', await sleepEnd.evaluate((el) => el.readOnly))

// Trabalho, Descanso, Lazer e Estudo são opcionais: em branco vale; pela metade bloqueia o dia
const finish = page.getByRole('button', { name: 'Concluir e entrar' })
const setOptional = async (key, edge, value) => page.locator(`input[id$="-${key}-${edge}"]`).first().fill(value)
for (const key of ['trabalho', 'descanso', 'lazer', 'estudo']) {
  await setOptional(key, 'start', '')
  await setOptional(key, 'end', '')
}
check('opcionais em branco: continua 7/7', await has(/7\/7 dias prontos/))
check('opcionais em branco: pode concluir', !(await finish.isDisabled()))
await setOptional('lazer', 'start', '21:00')
check('opcional só com início: dia incompleto (6/7)', await has(/6\/7 dias prontos/))
check('opcional só com início: não conclui', await finish.isDisabled())
await setOptional('lazer', 'start', '')
check('opcional limpo de novo: volta a 7/7', await has(/7\/7 dias prontos/) && !(await finish.isDisabled()))

await finish.click()
await page.waitForFunction((k) => {
  const raw = localStorage.getItem(k)
  return raw && JSON.parse(raw).onboardingComplete === true
}, KEY)
const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY)
check('peso com vírgula salvo', saved.profile.weight === '78,5')
check('triagem e liberação médica salvas', saved.profile.screening.heart === 'sim' && saved.profile.medicalClearance === true)
check('consentimentos salvos (versão, data, IA)', !!saved.consents?.version && !!saved.consents?.acceptedAt && saved.consents.aiPhotos === true, JSON.stringify(saved.consents))

// 8) páginas legais públicas
const legal = await browser.newPage({ viewport: { width: 420, height: 900 } })
await legal.goto(`${base}/termos`, { waitUntil: 'networkidle' })
let body = (await legal.locator('body').innerText()).replace(/\s+/g, ' ')
check('página de Termos de Uso', /Termos de Uso/.test(body) && /Não é atendimento médico/.test(body) && /Minuta em revisão/.test(body))
await legal.goto(`${base}/privacidade`, { waitUntil: 'networkidle' })
body = (await legal.locator('body').innerText()).replace(/\s+/g, ' ')
check('página de Política de Privacidade', /Política de Privacidade/.test(body) && /Google \(Gemini\)/.test(body) && /LGPD/.test(body))

// 9) quem já tinha cadastro sem aceite vê a trava e precisa aceitar
await page.evaluate((k) => {
  const s = JSON.parse(localStorage.getItem(k))
  s.consents = null
  localStorage.setItem(k, JSON.stringify(s))
}, KEY)
await page.goto(base, { waitUntil: 'networkidle' })
await page.waitForTimeout(600)
check('cadastro antigo sem aceite vê a trava de termos', (await page.locator('.consent-gate').count()) === 1)
const accept = page.getByRole('button', { name: 'Aceitar e continuar' })
check('botão da trava começa desabilitado', await accept.isDisabled())
await page.locator('#gate-legal').check()
await page.locator('#gate-ai').check()
await accept.click()
await page.waitForTimeout(400)
check('trava some após aceitar', (await page.locator('.consent-gate').count()) === 0)
const after = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).consents, KEY)
check('aceite gravado', after?.aiPhotos === true && !!after?.version)

await browser.close()
const failed = results.filter((x) => !x).length
console.log(`\n${results.length - failed}/${results.length} verificações ok`)
process.exit(failed ? 1 : 0)
