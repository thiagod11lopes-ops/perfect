// Ajudante dos scripts de verificação: preenche a inscrição obrigatória (item 6).

/** Apelido único por execução (evita colisão no ranking do emulador). */
export function uniqueTestNickname(prefix = 'T') {
  const raw = `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  return raw.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 16)
}

export async function fillSignupAndAccept(page, name = 'Maria Teste', weight = '70') {
  await page.getByRole('button', { name: 'Começar inscrição' }).click()
  await page.fill('#profile-name', name)
  await page.fill('#profile-nickname', uniqueTestNickname('U'))
  await page.fill('#profile-birth', '1990-05-14')
  await page.selectOption('#profile-sex', 'F')
  await page.fill('#profile-weight', weight)
  await page.fill('#profile-height', '165')
  for (const r of await page.locator('input[type="radio"][value="nao"]').all()) await r.check()
  await page.getByText('Apelido disponível').waitFor({ timeout: 15_000 })
  await page.getByRole('button', { name: 'Continuar para as fotos' }).click()
  await page.getByRole('button', { name: 'Pular' }).click()
  for (const c of await page.locator('#accept-rules, #accept-legal, #accept-ai').all()) await c.check()
}
