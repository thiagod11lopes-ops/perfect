export type PhotoScene = 'meal' | 'workout' | 'water' | 'habit' | 'pre_gym' | 'story'

export function resolvePhotoScene(card: {
  kind: string
  title: string
  challengeId: string
}): PhotoScene {
  const id = `${card.challengeId} ${card.title}`.toLowerCase()
  if (card.challengeId.includes('estrela-story') || id.includes('story do desafio')) {
    return 'story'
  }
  if (
    card.challengeId.includes('caminho-treino') ||
    card.challengeId.includes('estrela-pre-treino') ||
    id.includes('caminho do treino')
  ) {
    return 'pre_gym'
  }
  if (card.kind === 'treino' || id.includes('treino')) return 'workout'
  if (card.kind === 'agua' || id.includes('água') || id.includes('agua')) return 'water'
  if (
    card.kind === 'dieta' ||
    id.includes('almo') ||
    id.includes('jantar') ||
    id.includes('caf') ||
    id.includes('lanche') ||
    id.includes('refei')
  ) {
    return 'meal'
  }
  return 'habit'
}

/** Texto curto de “O que fazer” — sem cardápio nem descrição longa. */
export function photoActionBrief(card: {
  kind: string
  title: string
  challengeId: string
}): string {
  switch (resolvePhotoScene(card)) {
    case 'meal':
      return 'Tire a foto enquadrando a refeição'
    case 'water':
      return 'Tire foto do recipiente mostrando a água'
    case 'workout':
      return 'Tire a foto mostrando o treino'
    case 'pre_gym':
      return 'Tire a foto com roupa de academia e a garrafa de água'
    case 'story':
      return 'Importe o print do Story com @drcristianosantos marcado'
    default:
      return 'Tire a foto que comprove a missão'
  }
}
