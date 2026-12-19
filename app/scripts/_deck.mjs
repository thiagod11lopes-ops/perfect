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
  const deck = page.locator('.home-deck-view:not([hidden]) button.deck-card')
  const ready = page.locator('[data-journey-node="current"], .home-deck-view:not([hidden]) button.deck-card')
  await ready.first().waitFor({ timeout }).catch(() => {})
  if (await deck.first().isVisible().catch(() => false)) return
  if (await current.count()) {
    await current.scrollIntoViewIfNeeded()
    await current.click()
    await deck.first().waitFor({ state: 'visible', timeout: 4000 }).catch(() => {})
  }
}
