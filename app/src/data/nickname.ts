/** Apelido público do ranking (não é o nome completo do cadastro). */

export const NICKNAME_MIN = 3
export const NICKNAME_MAX = 16

const NICK_RE = /^[a-zA-Z0-9_\u00C0-\u024F]+$/u

export function normalizeNickname(raw: string): string {
  return raw.trim().normalize('NFC').toLowerCase()
}

export function displayNickname(raw: string): string {
  return raw.trim().normalize('NFC')
}

/** Erro de formato local (antes da checagem de disponibilidade). */
export function nicknameFormatError(raw: string): string | null {
  const display = displayNickname(raw)
  if (display.length < NICKNAME_MIN) {
    return `Apelido com pelo menos ${NICKNAME_MIN} caracteres.`
  }
  if (display.length > NICKNAME_MAX) {
    return `Apelido com no máximo ${NICKNAME_MAX} caracteres.`
  }
  if (/\s/.test(display)) return 'Apelido sem espaços. Use _ se quiser separar.'
  if (!NICK_RE.test(display)) {
    return 'Use só letras, números e underscore (_).'
  }
  return null
}

export function isNicknameFormatOk(raw: string): boolean {
  return nicknameFormatError(raw) == null
}
