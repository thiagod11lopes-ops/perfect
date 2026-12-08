/** Temporada ativa do ranking (placar separado do acumulado total). */
export type SeasonDef = {
  id: string
  title: string
  /** dateKey inclusive (YYYY-MM-DD) — cartas deste dia em diante contam na temporada. */
  startsOn: string
}

/** Lançamento: temporada Ano Novo 2026. */
export const CURRENT_SEASON: SeasonDef = {
  id: '2026-ano-novo',
  title: 'Ano Novo 2026',
  startsOn: '2026-01-01',
}

export function isCurrentSeasonId(id: string | null | undefined): boolean {
  return id === CURRENT_SEASON.id
}
