// Ajudante dos scripts de verificação: preenche a inscrição obrigatória (item 6).
export async function fillSignupAndAccept(page, name = 'Maria Teste', weight = '70') {
  await page.getByRole('button', { name: 'Começar inscrição' }).click()
  await page.fill('#profile-name', name)
  await page.fill('#profile-birth', '1990-05-14')
  await page.selectOption('#profile-sex', 'F')
  await page.fill('#profile-weight', weight)
  await page.fill('#profile-height', '165')
  for (const r of await page.locator('input[type="radio"][value="nao"]').all()) await r.check()
  await page.getByRole('button', { name: 'Continuar para as regras' }).click()
  for (const c of await page.locator('#accept-rules, #accept-legal, #accept-ai').all()) await c.check()
}