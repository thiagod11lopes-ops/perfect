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
