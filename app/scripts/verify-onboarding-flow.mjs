// Verifica no dev server: validação do cadastro, idade automática e rotina pré-preenchida.
import { chromium } from 'playwright'

const base = process.env.PERFECT_URL || 'http://localhost:5173'
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 420, height: 900 } })
const fail = (m) => {
  console.error('FALHOU:', m)
  process.exit(1)
}

await page.goto(`${base}/onboarding`, { waitUntil: 'domcontentloaded' })
await page.evaluate(() => localStorage.clear())
await page.reload({ waitUntil: 'networkidle' })

await page.getByRole('button', { name: 'Começar inscrição' }).click()

// 1) continuar vazio mostra erros e não avança
const next = page.getByRole('button', { name: 'Continuar para as regras' })
await next.click()
if ((await page.getByText('Informe seu nome.').count()) === 0) fail('erro de nome não apareceu')
if ((await page.getByText('Informe seu peso em kg.').count()) === 0) fail('erro de peso não apareceu')
if ((await page.getByText('10 regras de ouro').count()) > 0) fail('avançou com cadastro vazio')

// 2) valores absurdos
await page.fill('#profile-name', 'Maria Teste')
await page.fill('#profile-weight', '5')
await page.fill('#profile-height', '20')
await page.fill('#profile-goal', '90')
if ((await page.getByText(/Peso deve ficar entre/).count()) === 0) fail('peso absurdo aceito')
if ((await page.getByText(/Altura em cm/).count()) === 0) fail('altura absurda aceita')
if ((await page.getByText(/Meta em kg/).count()) === 0) fail('meta absurda aceita')
await next.click()
if ((await page.getByText('10 regras de ouro').count()) > 0) fail('avançou com dados inválidos')

// 3) nascimento futuro / idade automática
await page.fill('#profile-birth', '2999-01-01')
if ((await page.getByText('Data de nascimento inválida.').count()) === 0) fail('nascimento futuro aceito')
const year = new Date().getFullYear() - 30
await page.fill('#profile-birth', `${year}-01-01`)
if ((await page.getByText('Idade: 30 anos').count()) === 0 && (await page.getByText('Idade: 31 anos').count()) === 0) {
  fail('idade automática não apareceu')
}

// 4) dados válidos (vírgula decimal aceita)
await page.fill('#profile-weight', '78,5')
await page.fill('#profile-height', '175')
await page.fill('#profile-goal', '6')
await next.click()
await page.getByText('10 regras de ouro').first().waitFor({ timeout: 5000 }).catch(() => fail('não avançou com dados válidos'))

await page.locator('input[type="checkbox"]').check()
await page.getByRole('button', { name: 'Continuar para a rotina' }).click()

// 5) rotina já pronta: 7/7 e botão habilitado sem digitar nada
await page.getByText('7/7 dias prontos').waitFor({ timeout: 5000 }).catch(() => fail('rotina não veio pré-preenchida'))
const finish = page.getByRole('button', { name: 'Concluir e entrar' })
if (await finish.isDisabled()) fail('Concluir está desabilitado')
await finish.click()

await page.waitForFunction(() => {
  const raw = localStorage.getItem('zero-ao-topo-mvp-v1')
  return raw && JSON.parse(raw).onboardingComplete === true
})
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('zero-ao-topo-mvp-v1')).profile)
if (saved.weight !== '78,5') fail(`peso salvo inesperado: ${saved.weight}`)
if (!/^3[01]$/.test(saved.age)) fail(`idade salva inesperada: ${saved.age}`)

await browser.close()
console.log('OK')
