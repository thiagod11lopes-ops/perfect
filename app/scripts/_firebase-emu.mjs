// Ajudantes para testes com o Auth Emulator: "clica" no link de confirmação de e-mail.
const OOB = 'http://127.0.0.1:9099/emulator/v1/projects/zero-ao-topo-app/oobCodes'

/** Abre (via HTTP) o link de confirmação mais recente enviado para o e-mail. */
export async function confirmEmail(email) {
  for (let i = 0; i < 20; i++) {
    const { oobCodes = [] } = await (await fetch(OOB)).json()
    const mine = oobCodes.filter((c) => c.email === email && c.requestType === 'VERIFY_EMAIL')
    if (mine.length) {
      await fetch(mine[mine.length - 1].oobLink, { redirect: 'manual' })
      return true
    }
    await new Promise((r) => setTimeout(r, 500))
  }
  return false
}
