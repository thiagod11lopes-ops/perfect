import { cloudStore } from './cloud'

/**
 * Ferramentas de desenvolvimento (simulação de dias, painel /adm, "Preencher exemplo").
 * Só existem em `npm run dev`; em build de produção (GitHub Pages / APK) ficam desligadas.
 */
export const DEV_TOOLS_ENABLED: boolean = import.meta.env.DEV

/** Contas de administrador: só elas veem o card "Controle" (dia, hora e moedas de teste). */
export const ADMIN_EMAILS: readonly string[] = [
  'thiagod11lopes@gmail.com',
  'cris.ednut@icloud.com',
  'paulovitorcamillo@gmail.com',
  'cristianosantos.cansultoria@gmail.com',
]

/** Administrador = e-mail da lista, já confirmado (Google confirma sozinho; senha exige o link). */
export function isAdminAuth(auth: { email: string; verified: boolean } | null | undefined): boolean {
  return Boolean(auth && auth.verified && ADMIN_EMAILS.includes(auth.email.trim().toLowerCase()))
}

export function isAdminSession(): boolean {
  return isAdminAuth(cloudStore.getSnapshot().auth)
}

/** Modo de simulação permitido: build de desenvolvimento ou administrador logado. */
export function devToolsAllowed(): boolean {
  return DEV_TOOLS_ENABLED || isAdminSession()
}
