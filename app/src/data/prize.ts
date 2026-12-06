import { brand } from './content'

/**
 * Configuração do prêmio do desafio. O coach preenche `contactUrl` / `contactLabel`
 * (ex.: WhatsApp da clínica) quando tiver o canal definitivo — até lá, o resgate é pelo Instagram.
 */
export const PRIZE_CONFIG = {
  title: brand.prize,
  instagramHandle: brand.handle,
  instagramUrl: `https://instagram.com/${brand.handle.replace(/^@/, '')}`,
  /** Ex.: 'https://wa.me/55DDDNUMERO?text=...'. Vazio = botão não aparece. */
  contactUrl: '',
  contactLabel: 'Falar com a equipe',
  /** Dias de validade a partir da conquista. */
  validityDays: 30,
} as const

export type PrizeRecord = {
  code: string
  /** ISO (data/hora da conquista). */
  earnedAt: string
  /** Data de início do ciclo que gerou o prêmio — evita prêmio duplicado. */
  cycleStart: string
  redeemedAt?: string
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function makePrizeCode(): string {
  const bytes = new Uint8Array(8)
  crypto.getRandomValues(bytes)
  const chars = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length])
  return `ZT-${chars.slice(0, 4).join('')}-${chars.slice(4).join('')}`
}

export function prizeExpiresAt(prize: PrizeRecord): Date {
  const d = new Date(prize.earnedAt)
  d.setDate(d.getDate() + PRIZE_CONFIG.validityDays)
  return d
}

export function isPrizeExpired(prize: PrizeRecord, now = new Date()): boolean {
  return !prize.redeemedAt && now.getTime() > prizeExpiresAt(prize).getTime()
}

export function sanitizePrizes(raw: unknown): PrizeRecord[] {
  if (!Array.isArray(raw)) return []
  return raw.filter(
    (p): p is PrizeRecord =>
      !!p &&
      typeof p === 'object' &&
      typeof (p as PrizeRecord).code === 'string' &&
      typeof (p as PrizeRecord).earnedAt === 'string' &&
      typeof (p as PrizeRecord).cycleStart === 'string',
  )
}
