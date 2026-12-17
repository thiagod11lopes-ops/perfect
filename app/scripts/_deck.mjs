// A aba Mapa é a tela inicial; o baralho do dia abre ao tocar no nó "hoje".
// enableAllDeckDays: libera o baralho em qualquer dia do mapa (só para testes). Chamar logo após criar a página.
// openTodayDeck: abre o baralho do dia a partir do mapa (no-op se já estiver aberto).
export async function enableAllDeckDays(page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('perfect-e2e-deck-all-days', '1')
    } catch {
      /* ignore */
    }
  })
}

export async function openTodayDeck(page, timeout = 8000) {
  const current = page.locator('[data-journey-node="current"]')
  const back = page.locator('[data-journey-back]')
  const ready = page.locator('[data-journey-node="current"], [data-journey-back]:visible')
  await ready.first().waitFor({ timeout }).catch(() => {})
  if (await back.isVisible().catch(() => false)) return
  if (await current.count()) {
    await current.scrollIntoViewIfNeeded()
    await current.click()
    await back.waitFor({ state: 'visible', timeout: 4000 }).catch(() => {})
  }
}
