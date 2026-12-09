import { MIN_AGE_YEARS } from './healthScreening'
import { nicknameFormatError } from './nickname'
import type { Profile } from './types'

export type ProfileField = 'name' | 'nickname' | 'birthDate' | 'sex' | 'weight' | 'height' | 'goalKg'
export type ProfileErrors = Partial<Record<ProfileField, string>>

export const WEIGHT_RANGE_KG = { min: 30, max: 300 } as const
export const HEIGHT_RANGE_CM = { min: 100, max: 250 } as const
/** Máximo de perda no desafio de 28 dias. */
export const MAX_GOAL_KG = 5
export const AGE_RANGE_YEARS = { min: MIN_AGE_YEARS, max: 100 } as const

/** Aceita "78", "78.5" e "78,5". Retorna null se vazio ou inválido. */
export function parseDecimal(raw: string | undefined): number | null {
  const text = String(raw ?? '').trim().replace(',', '.')
  if (!text) return null
  const n = Number(text)
  return Number.isFinite(n) ? n : null
}

/** Idade completa em anos na data `today`; null se a data for vazia/inválida/futura. */
export function ageFromBirthDate(iso: string, today: Date = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  const birth = new Date(year, month - 1, day)
  if (birth.getFullYear() !== year || birth.getMonth() !== month - 1 || birth.getDate() !== day) return null
  if (birth.getTime() > today.getTime()) return null
  let age = today.getFullYear() - year
  const hadBirthday =
    today.getMonth() > month - 1 || (today.getMonth() === month - 1 && today.getDate() >= day)
  if (!hadBirthday) age -= 1
  return age
}

export function validateProfile(profile: Profile, today: Date = new Date()): ProfileErrors {
  const errors: ProfileErrors = {}

  if (profile.name.trim().length < 2) errors.name = 'Informe seu nome.'

  const nickErr = nicknameFormatError(profile.nickname ?? '')
  if (nickErr) errors.nickname = nickErr

  if (!profile.birthDate) {
    errors.birthDate = 'Informe sua data de nascimento.'
  } else {
    const age = ageFromBirthDate(profile.birthDate, today)
    if (age == null) errors.birthDate = 'Data de nascimento inválida.'
    else if (age < AGE_RANGE_YEARS.min) {
      errors.birthDate = `O desafio é apenas para maiores de ${AGE_RANGE_YEARS.min} anos.`
    } else if (age > AGE_RANGE_YEARS.max) {
      errors.birthDate = 'Idade fora do esperado. Confira a data de nascimento.'
    }
  }

  if (!profile.sex) errors.sex = 'Informe o sexo.'

  const weight = parseDecimal(profile.weight)
  if (weight == null) errors.weight = 'Informe seu peso em kg.'
  else if (weight < WEIGHT_RANGE_KG.min || weight > WEIGHT_RANGE_KG.max) {
    errors.weight = `Peso deve ficar entre ${WEIGHT_RANGE_KG.min} e ${WEIGHT_RANGE_KG.max} kg.`
  }

  const height = parseDecimal(profile.height)
  if (height == null || height < HEIGHT_RANGE_CM.min || height > HEIGHT_RANGE_CM.max) {
    errors.height = `Altura em cm, entre ${HEIGHT_RANGE_CM.min} e ${HEIGHT_RANGE_CM.max}.`
  }

  if (profile.goalKg.trim()) {
    const goal = parseDecimal(profile.goalKg)
    if (goal == null || goal <= 0 || goal > MAX_GOAL_KG || (weight != null && goal >= weight)) {
      errors.goalKg = `Meta entre 0,5 e ${MAX_GOAL_KG} kg nos 28 dias (menor que seu peso).`
    }
  }

  return errors
}

export function isProfileValid(profile: Profile, today: Date = new Date()): boolean {
  return Object.keys(validateProfile(profile, today)).length === 0
}
